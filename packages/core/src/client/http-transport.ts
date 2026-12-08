import type { Credentials } from '../credentials.js';
import { safeErrorMessage } from '../redact.js';
import { apiErrorFromResponse, NcpApiError } from './errors.js';
import { S3ObjectStorageReader } from './object-storage.js';
import { assertReadOnly } from './readonly.js';
import { buildPathWithQuery, JSON_FORMAT_SERVICES, SERVICE_HOSTS, type NcpRequest } from './request.js';
import { signedHeaders } from './signer.js';
import type { BucketAcl, BucketSummary, ObjectStorageReader, Transport } from './transport.js';

export interface SignedHttpTransportOptions {
  credentials: Credentials;
  region: string;
  fetch?: typeof fetch;
  clock?: () => number;
  objectStorage?: ObjectStorageReader;
  timeoutMs?: number;
}

export class SignedHttpTransport implements Transport {
  private readonly credentials: Credentials;
  private readonly fetchImpl: typeof fetch;
  private readonly clock: () => number;
  private readonly timeoutMs: number;
  private readonly objectStorage: ObjectStorageReader;

  constructor(options: SignedHttpTransportOptions) {
    this.credentials = options.credentials;
    this.fetchImpl = options.fetch ?? globalThis.fetch;
    this.clock = options.clock ?? Date.now;
    this.timeoutMs = options.timeoutMs ?? 30_000;
    this.objectStorage = options.objectStorage ?? new S3ObjectStorageReader(options.credentials, options.region);
  }

  async request<T = unknown>(req: NcpRequest): Promise<T> {
    assertReadOnly(req);
    const query = JSON_FORMAT_SERVICES.has(req.service) ? { ...req.query, responseFormatType: 'json' } : req.query;
    const pathWithQuery = buildPathWithQuery(req.path, query);
    const headers: Record<string, string> = {
      Accept: 'application/json',
      ...signedHeaders({
        method: req.method,
        pathWithQuery,
        timestamp: String(this.clock()),
        accessKey: this.credentials.accessKey,
        secretKey: this.credentials.secretKey,
      }),
    };
    let body: string | undefined;
    if (req.body !== undefined) {
      headers['Content-Type'] = 'application/json';
      body = JSON.stringify(req.body);
    }

    let response: Response;
    try {
      response = await this.fetchImpl(`${SERVICE_HOSTS[req.service]}${pathWithQuery}`, {
        method: req.method,
        headers,
        body,
        signal: AbortSignal.timeout(this.timeoutMs),
      });
    } catch (error) {
      throw new NcpApiError(0, `네트워크 오류 (${req.service}${req.path}): ${safeErrorMessage(error)}`);
    }

    const text = await response.text();
    const parsed = parseJson(text);
    if (!response.ok) throw apiErrorFromResponse(response.status, parsed ?? text);
    if (parsed === undefined) throw new NcpApiError(response.status, `JSON이 아닌 응답 (${req.service}${req.path})`);
    return parsed as T;
  }

  listBuckets(): Promise<BucketSummary[]> {
    return this.objectStorage.listBuckets();
  }

  getBucketAcl(bucket: string): Promise<BucketAcl> {
    return this.objectStorage.getBucketAcl(bucket);
  }
}

function parseJson(text: string): unknown {
  if (!text) return undefined;
  try {
    return JSON.parse(text);
  } catch {
    return undefined;
  }
}
