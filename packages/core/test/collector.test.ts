import { describe, expect, it } from 'vitest';
import { NcpApiError, NcpCollector, type NcpRequest, type Transport } from '../src/index.js';
import { MOCK_NOW } from './helpers.js';

const CW_SCHEMA = [{ cw_key: 'test-cw-key', prodName: 'System/Server(VPC)' }];

function emptyObjectStorage(): Pick<Transport, 'listBuckets' | 'getBucketAcl'> {
  return {
    listBuckets: async () => [],
    getBucketAcl: async () => ({ grants: [] }),
  };
}

function metricTransport(series: unknown): Transport {
  return {
    ...emptyObjectStorage(),
    request: async <T = unknown>(req: NcpRequest): Promise<T> => {
      if (req.path.endsWith('/schema/system/list')) return CW_SCHEMA as T;
      if (req.path.endsWith('/data/query')) return series as T;
      throw new Error(`unexpected ${req.path}`);
    },
  };
}

function collectorForSeries(series: unknown) {
  return new NcpCollector(metricTransport(series), { region: 'KR', now: MOCK_NOW });
}

function acgResponse(totalRows: number, list: unknown[]) {
  return {
    getAccessControlGroupRuleListResponse: {
      totalRows,
      accessControlGroupRuleList: list,
    },
  };
}

const httpsRule = {
  accessControlGroupNo: '200',
  protocolType: { code: 'TCP' },
  ipBlock: '0.0.0.0/0',
  portRange: '443',
  accessControlGroupRuleType: { code: 'INBND' },
};

const sshOpenRule = {
  accessControlGroupNo: '200',
  protocolType: { code: 'TCP' },
  ipBlock: '0.0.0.0/0',
  portRange: '22',
  accessControlGroupRuleType: { code: 'INBND' },
};

describe('cpuSeries', () => {
  it('converts ratio values (max <= 1) to percent', async () => {
    const points = await collectorForSeries([[1, 0.3678916]]).cpuSeries('1', 7);
    expect(points[0]![1]).toBeCloseTo(36.79, 2);
  });

  it('leaves already-percent values unchanged when max > 1', async () => {
    const points = await collectorForSeries([[1, 31.2]]).cpuSeries('1', 7);
    expect(points[0]![1]).toBe(31.2);
  });

  it('does not multiply mixed series when any value is already percent', async () => {
    const points = await collectorForSeries([
      [1, 0.5],
      [2, 31.2],
    ]).cpuSeries('1', 7);
    expect(points.map(([, v]) => v)).toEqual([0.5, 31.2]);
  });

  it('returns an empty series unchanged', async () => {
    expect(await collectorForSeries([]).cpuSeries('1', 7)).toEqual([]);
  });

  it('reads tuple series wrapped as { data }', async () => {
    const points = await collectorForSeries({ data: [[1, 0.5]] }).cpuSeries('1', 7);
    expect(points[0]![1]).toBeCloseTo(50, 5);
  });

  it('reads QueryDataMultiple-shaped { dps } rows', async () => {
    const points = await collectorForSeries([{ dps: [[1, 0.2], [2, 0.4]] }]).cpuSeries('1', 7);
    expect(points.map(([, v]) => v)).toEqual([20, 40]);
  });

  it('reads a single { dps } object and { data: { dps } } envelopes', async () => {
    const asObject = await collectorForSeries({ dps: [[1, 0.5]] }).cpuSeries('1', 7);
    expect(asObject[0]![1]).toBeCloseTo(50, 5);
    const nested = await collectorForSeries({ data: { dps: [[1, 0.25]] } }).cpuSeries('1', 7);
    expect(nested[0]![1]).toBeCloseTo(25, 5);
  });
});

describe('serverCwKey', () => {
  it('accepts prodName Server(VPC) as well as System/Server(VPC)', async () => {
    const transport: Transport = {
      ...emptyObjectStorage(),
      request: async <T = unknown>(req: NcpRequest): Promise<T> => {
        if (req.path.endsWith('/schema/system/list')) {
          return [{ cw_key: 'alt-key', prodName: 'Server(VPC)' }] as T;
        }
        if (req.path.endsWith('/data/query')) {
          expect((req.body as { cw_key?: string; productName?: string }).cw_key).toBe('alt-key');
          expect((req.body as { productName?: string }).productName).toBe('Server(VPC)');
          return [[1, 0.5]] as T;
        }
        throw new Error(`unexpected ${req.path}`);
      },
    };
    const points = await new NcpCollector(transport, { region: 'KR', now: MOCK_NOW }).cpuSeries('1', 7);
    expect(points).toHaveLength(1);
  });

  it('prefers System/Server(VPC) when both names are present', async () => {
    const transport: Transport = {
      ...emptyObjectStorage(),
      request: async <T = unknown>(req: NcpRequest): Promise<T> => {
        if (req.path.endsWith('/schema/system/list')) {
          return [
            { cw_key: 'alt-key', prodName: 'Server(VPC)' },
            { cw_key: 'sys-key', prodName: 'System/Server(VPC)' },
          ] as T;
        }
        if (req.path.endsWith('/data/query')) {
          expect((req.body as { cw_key?: string; productName?: string }).cw_key).toBe('sys-key');
          expect((req.body as { productName?: string }).productName).toBe('System/Server(VPC)');
          return [[1, 0.5]] as T;
        }
        throw new Error(`unexpected ${req.path}`);
      },
    };
    const points = await new NcpCollector(transport, { region: 'KR', now: MOCK_NOW }).cpuSeries('1', 7);
    expect(points).toHaveLength(1);
  });

  it('reads a schema list wrapped as { data }', async () => {
    const transport: Transport = {
      ...emptyObjectStorage(),
      request: async <T = unknown>(req: NcpRequest): Promise<T> => {
        if (req.path.endsWith('/schema/system/list')) {
          return { data: [{ cw_key: 'wrap-key', prodName: 'System/Server(VPC)' }] } as T;
        }
        if (req.path.endsWith('/data/query')) {
          expect((req.body as { cw_key?: string }).cw_key).toBe('wrap-key');
          return [[1, 0.5]] as T;
        }
        throw new Error(`unexpected ${req.path}`);
      },
    };
    const points = await new NcpCollector(transport, { region: 'KR', now: MOCK_NOW }).cpuSeries('1', 7);
    expect(points).toHaveLength(1);
  });
});

describe('acgRules', () => {
  it('paginates and includes an inbound TCP 22 rule from a later page', async () => {
    const transport: Transport = {
      ...emptyObjectStorage(),
      request: async <T = unknown>(req: NcpRequest): Promise<T> => {
        const pageNo = Number(req.query?.pageNo ?? 0);
        if (pageNo === 1) return acgResponse(2, [httpsRule]) as T;
        if (pageNo === 2) return acgResponse(2, [sshOpenRule]) as T;
        return acgResponse(2, []) as T;
      },
    };
    const rules = await new NcpCollector(transport, { region: 'KR', now: MOCK_NOW }).acgRules('200');
    expect(rules).toEqual(expect.arrayContaining([sshOpenRule]));
  });

  it('throws NcpApiError when pagination hits the page limit before totalRows', async () => {
    const transport: Transport = {
      ...emptyObjectStorage(),
      request: async <T = unknown>(): Promise<T> => acgResponse(3, [{ accessControlGroupNo: '1' }]) as T,
    };
    const collector = new NcpCollector(transport, { region: 'KR', now: MOCK_NOW, maxPages: 1 });
    const err = await collector.acgRules('1').catch((e: unknown) => e);
    expect(err).toBeInstanceOf(NcpApiError);
    expect((err as Error).message).toMatch(/페이지 한도에 도달했지만 전체 목록을 가져오지 못했습니다/);
  });
});

describe('subAccounts', () => {
  it('throws NcpApiError when pagination still has a next page after the limit', async () => {
    const transport: Transport = {
      ...emptyObjectStorage(),
      request: async <T = unknown>(): Promise<T> =>
        ({ items: [{ subAccountId: 'a' }], hasNext: true }) as T,
    };
    const collector = new NcpCollector(transport, { region: 'KR', now: MOCK_NOW, maxPages: 1 });
    const err = await collector.subAccounts().catch((e: unknown) => e);
    expect(err).toBeInstanceOf(NcpApiError);
    expect((err as Error).message).toMatch(/페이지 한도에 도달했지만 전체 목록을 가져오지 못했습니다/);
  });
});
