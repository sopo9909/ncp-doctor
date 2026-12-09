import type { NcpRequest, NcpService, HttpMethod } from './request.js';

export class ReadOnlyViolationError extends Error {
  constructor(req: Pick<NcpRequest, 'service' | 'method' | 'path'>) {
    super(`ncp-doctor는 읽기 전용입니다. 허용되지 않은 호출을 차단했습니다: ${req.method} ${req.service}${req.path}`);
    this.name = 'ReadOnlyViolationError';
  }
}

interface AllowRule {
  service: NcpService;
  method: HttpMethod;
  path: RegExp;
}

/**
 * Every outgoing request must match one of these. NCP action-style APIs accept GET even for
 * create/delete actions, so the action name itself must start with `get`.
 */
const ALLOW_LIST: readonly AllowRule[] = [
  {
    service: 'vserver',
    method: 'GET',
    path: /^\/vserver\/v2\/get(ServerInstanceList|PublicIpInstanceList|BlockStorageInstanceList|BlockStorageSnapshotInstanceList|AccessControlGroupList|AccessControlGroupRuleList)$/,
  },
  { service: 'billing', method: 'GET', path: /^\/billing\/v1\/cost\/getProductDemandCostList$/ },
  { service: 'cloudinsight', method: 'GET', path: /^\/cw_fea\/real\/cw\/api\/schema\/system\/list$/ },
  // Cloud Insight data queries are POST but only read metric data.
  { service: 'cloudinsight', method: 'POST', path: /^\/cw_fea\/real\/cw\/api\/data\/query$/ },
  { service: 'subaccount', method: 'GET', path: /^\/api\/v1\/sub-accounts$/ },
  { service: 'subaccount', method: 'GET', path: /^\/api\/v1\/sub-accounts\/[A-Za-z0-9-]+\/access-keys$/ },
];

export function assertReadOnly(req: Pick<NcpRequest, 'service' | 'method' | 'path'>): void {
  const ok = ALLOW_LIST.some((rule) => rule.service === req.service && rule.method === req.method && rule.path.test(req.path));
  if (!ok) throw new ReadOnlyViolationError(req);
}
