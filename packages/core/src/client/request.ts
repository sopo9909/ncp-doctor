export type NcpService = 'vserver' | 'billing' | 'cloudinsight' | 'subaccount';
export type HttpMethod = 'GET' | 'POST' | 'PUT' | 'DELETE' | 'PATCH';
export type QueryValue = string | number | boolean | undefined;

export interface NcpRequest {
  service: NcpService;
  method: HttpMethod;
  path: string;
  query?: Record<string, QueryValue>;
  body?: unknown;
}

export const SERVICE_HOSTS: Record<NcpService, string> = {
  vserver: 'https://ncloud.apigw.ntruss.com',
  billing: 'https://billingapi.apigw.ntruss.com',
  cloudinsight: 'https://cw.apigw.ntruss.com',
  subaccount: 'https://subaccount.apigw.ntruss.com',
};

/** Action-style APIs return XML unless asked for JSON. */
export const JSON_FORMAT_SERVICES: ReadonlySet<NcpService> = new Set(['vserver', 'billing']);

export function buildPathWithQuery(path: string, query: Record<string, QueryValue> = {}): string {
  const parts = Object.entries(query)
    .filter((entry): entry is [string, string | number | boolean] => entry[1] !== undefined)
    .map(([key, value]) => `${encodeURIComponent(key)}=${encodeURIComponent(String(value))}`);
  return parts.length > 0 ? `${path}?${parts.join('&')}` : path;
}
