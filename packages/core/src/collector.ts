import { NcpApiError } from './client/errors.js';
import type { NcpRequest, QueryValue } from './client/request.js';
import type { BucketAcl, BucketSummary, Transport } from './client/transport.js';

interface Code {
  code?: string;
  codeName?: string;
}

export interface ServerInstance {
  serverInstanceNo: string;
  serverName?: string;
  serverInstanceStatus?: Code;
  serverInstanceStatusName?: string;
  cpuCount?: number;
  serverSpecCode?: string;
  publicIp?: string;
  createDate?: string;
}

export interface PublicIpInstance {
  publicIpInstanceNo: string;
  publicIp?: string;
  serverInstanceNo?: string;
  serverName?: string;
  publicIpDescription?: string;
  createDate?: string;
}

export interface BlockStorageInstance {
  blockStorageInstanceNo: string;
  blockStorageName?: string;
  serverInstanceNo?: string;
  blockStorageSize?: number;
  blockStorageInstanceStatus?: Code;
  blockStorageInstanceStatusName?: string;
  blockStorageDiskDetailType?: Code;
  createDate?: string;
}

export interface SnapshotInstance {
  blockStorageSnapshotInstanceNo: string;
  blockStorageSnapshotName?: string;
  blockStorageSnapshotVolumeSize?: number;
  originalBlockStorageInstanceNo?: string;
  createDate?: string;
}

export interface AccessControlGroup {
  accessControlGroupNo: string;
  accessControlGroupName?: string;
  vpcNo?: string;
}

export interface AccessControlGroupRule {
  accessControlGroupNo: string;
  protocolType?: Code;
  ipBlock?: string;
  portRange?: string;
  accessControlGroupRuleType?: Code;
  accessControlGroupRuleDescription?: string;
}

export interface ProductDemandCost {
  demandMonth: string;
  productDemandType?: Code & { regionCode?: string };
  useAmount?: number;
  demandAmount?: number;
}

export interface SubAccount {
  subAccountId: string;
  loginId?: string;
  name?: string;
  canAPIGatewayAccess?: boolean;
}

export interface SubAccountAccessKey {
  accessKey: string;
  active?: boolean;
  createTime?: string;
}

export type MetricPoint = [timestamp: number, value: number];

const PAGE_SIZE = 1000;
const SERVER_VPC_PRODUCT = 'System/Server(VPC)';
const SERVER_VPC_NAMES = new Set(['System/Server(VPC)', 'Server(VPC)']);

/** Fetches and caches the read-only data rules need, so each API is called at most once per audit. */
export class NcpCollector {
  private readonly memo = new Map<string, Promise<unknown>>();

  constructor(
    private readonly transport: Transport,
    private readonly options: { region: string; now: Date; maxPages?: number },
  ) {}

  servers(): Promise<ServerInstance[]> {
    return this.listAction('getServerInstanceList', 'serverInstanceList');
  }

  publicIps(): Promise<PublicIpInstance[]> {
    return this.listAction('getPublicIpInstanceList', 'publicIpInstanceList');
  }

  blockStorages(): Promise<BlockStorageInstance[]> {
    return this.listAction('getBlockStorageInstanceList', 'blockStorageInstanceList');
  }

  snapshots(): Promise<SnapshotInstance[]> {
    return this.listAction('getBlockStorageSnapshotInstanceList', 'blockStorageSnapshotInstanceList');
  }

  accessControlGroups(): Promise<AccessControlGroup[]> {
    return this.listAction('getAccessControlGroupList', 'accessControlGroupList');
  }

  acgRules(accessControlGroupNo: string): Promise<AccessControlGroupRule[]> {
    return this.cached(`acgRules:${accessControlGroupNo}`, () =>
      this.paginate<AccessControlGroupRule>(
        'vserver',
        '/vserver/v2/getAccessControlGroupRuleList',
        'getAccessControlGroupRuleListResponse',
        'accessControlGroupRuleList',
        { regionCode: this.options.region, accessControlGroupNo },
      ),
    );
  }

  productCosts(startMonth: string, endMonth: string): Promise<ProductDemandCost[]> {
    return this.cached(`costs:${startMonth}:${endMonth}`, () =>
      this.paginate<ProductDemandCost>(
        'billing',
        '/billing/v1/cost/getProductDemandCostList',
        'getProductDemandCostListResponse',
        'productDemandCostList',
        { startMonth, endMonth },
      ),
    );
  }

  /** Average-CPU datapoints for the lookback window; an empty array means Cloud Insight has no data. */
  cpuSeries(serverInstanceNo: string, lookbackDays: number): Promise<MetricPoint[]> {
    return this.cached(`cpu:${serverInstanceNo}:${lookbackDays}`, async () => {
      const product = await this.serverCwProduct();
      const timeEnd = this.options.now.getTime();
      const res = await this.transport.request<unknown>({
        service: 'cloudinsight',
        method: 'POST',
        path: '/cw_fea/real/cw/api/data/query',
        body: {
          timeStart: timeEnd - lookbackDays * 86_400_000,
          timeEnd,
          cw_key: product.cw_key,
          productName: product.prodName,
          metric: 'avg_cpu_used_rto',
          interval: lookbackDays > 1 ? 'Min30' : 'Min5',
          aggregation: 'AVG',
          queryAggregation: 'AVG',
          dimensions: { instanceNo: serverInstanceNo },
        },
      });
      const series = metricPoints(res);
      if (series.length === 0) return series;
      const max = Math.max(...series.map(([, v]) => v));
      if (max > 1) return series;
      return series.map(([t, v]) => [t, v * 100] as MetricPoint);
    });
  }

  subAccounts(): Promise<SubAccount[]> {
    return this.cached('subAccounts', async () => {
      const items: SubAccount[] = [];
      const maxPages = this.options.maxPages ?? 1000;
      let hasNext = false;
      for (let page = 0; page < maxPages; page++) {
        const res = await this.transport.request<{ items?: SubAccount[]; hasNext?: boolean }>({
          service: 'subaccount',
          method: 'GET',
          path: '/api/v1/sub-accounts',
          query: { page, size: 100 },
        });
        items.push(...(res.items ?? []));
        hasNext = Boolean(res.hasNext);
        if (!hasNext) break;
      }
      if (hasNext) {
        throw new NcpApiError(500, '페이지 한도에 도달했지만 전체 목록을 가져오지 못했습니다.');
      }
      return items;
    });
  }

  accessKeys(subAccountId: string): Promise<SubAccountAccessKey[]> {
    return this.cached(`accessKeys:${subAccountId}`, async () => {
      const res = await this.transport.request<SubAccountAccessKey[]>({
        service: 'subaccount',
        method: 'GET',
        path: `/api/v1/sub-accounts/${encodeURIComponent(subAccountId)}/access-keys`,
      });
      return Array.isArray(res) ? res : [];
    });
  }

  buckets(): Promise<BucketSummary[]> {
    return this.cached('buckets', () => this.transport.listBuckets());
  }

  bucketAcl(bucket: string): Promise<BucketAcl> {
    return this.cached(`acl:${bucket}`, () => this.transport.getBucketAcl(bucket));
  }

  private serverCwProduct(): Promise<{ cw_key: string; prodName: string }> {
    return this.cached('cwKey', async () => {
      const list = schemaEntries(
        await this.transport.request<unknown>({
          service: 'cloudinsight',
          method: 'GET',
          path: '/cw_fea/real/cw/api/schema/system/list',
        }),
      );
      const entry =
        list.find((s) => s.prodName === SERVER_VPC_PRODUCT) ?? list.find((s) => SERVER_VPC_NAMES.has(s.prodName));
      if (!entry) throw new NcpApiError(404, `Cloud Insight에서 ${SERVER_VPC_PRODUCT} cw_key를 찾지 못했습니다.`);
      return { cw_key: entry.cw_key, prodName: entry.prodName };
    });
  }

  private listAction<T>(action: string, listField: string): Promise<T[]> {
    return this.cached(action, () =>
      this.paginate<T>('vserver', `/vserver/v2/${action}`, `${action}Response`, listField, { regionCode: this.options.region }),
    );
  }

  private async paginate<T>(
    service: NcpRequest['service'],
    path: string,
    responseField: string,
    listField: string,
    query: Record<string, QueryValue>,
  ): Promise<T[]> {
    const items: T[] = [];
    const maxPages = this.options.maxPages ?? 1000;
    let total = 0;
    for (let pageNo = 1; pageNo <= maxPages; pageNo++) {
      const res = await this.transport.request<Record<string, any>>({
        service,
        method: 'GET',
        path,
        query: { ...query, pageNo, pageSize: PAGE_SIZE },
      });
      const body = res[responseField] ?? {};
      const page = (body[listField] ?? []) as T[];
      items.push(...page);
      total = Number(body.totalRows ?? items.length);
      if (page.length === 0 || items.length >= total) break;
    }
    if (items.length < total) {
      throw new NcpApiError(500, '페이지 한도에 도달했지만 전체 목록을 가져오지 못했습니다.');
    }
    return items;
  }

  private cached<T>(key: string, fn: () => Promise<T>): Promise<T> {
    if (!this.memo.has(key)) {
      const promise = fn();
      promise.catch(() => this.memo.delete(key));
      this.memo.set(key, promise);
    }
    return this.memo.get(key) as Promise<T>;
  }
}

/** QueryData is a tuple array; some envelopes wrap it as `{ data }` or `{ dps }`. */
function metricPoints(res: unknown): MetricPoint[] {
  return flattenMetricPayload(res)
    .filter((p): p is [number, number] => Array.isArray(p) && p.length >= 2 && Number.isFinite(Number(p[1])))
    .map(([t, v]) => [Number(t), Number(v)] as MetricPoint);
}

function flattenMetricPayload(res: unknown): unknown[] {
  if (Array.isArray(res)) {
    const first = res[0];
    if (first && typeof first === 'object' && !Array.isArray(first) && 'dps' in first) {
      return (res as { dps?: unknown }[]).flatMap((row) => flattenMetricPayload(row.dps));
    }
    return res;
  }
  if (res && typeof res === 'object') {
    const rec = res as Record<string, unknown>;
    if ('data' in rec) return flattenMetricPayload(rec.data);
    if ('dps' in rec) return flattenMetricPayload(rec.dps);
  }
  return [];
}

function schemaEntries(raw: unknown): Array<{ cw_key: string; prodName: string }> {
  const list = Array.isArray(raw)
    ? raw
    : raw && typeof raw === 'object' && Array.isArray((raw as { data?: unknown }).data)
      ? (raw as { data: unknown[] }).data
      : [];
  return list.filter(
    (s): s is { cw_key: string; prodName: string } =>
      Boolean(s && typeof s === 'object' && typeof (s as { cw_key?: unknown }).cw_key === 'string'),
  );
}
