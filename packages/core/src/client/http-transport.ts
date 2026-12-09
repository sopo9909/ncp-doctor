import type { Credentials } from '../credentials.js';
import { registerSecret, safeErrorMessage } from '../redact.js';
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
  /** Total attempts for network / 429 / 5xx. Default 3. */
  attempts?: number;
  retryDelayMs?: number;
}

export class SignedHttpTransport implements Transport {
  private readonly credentials: Credentials;
  private readonly region: string;
  private readonly fetchImpl: typeof fetch;
  private readonly clock: () => number;
  private readonly timeoutMs: number;
  private readonly attempts: number;
  private readonly retryDelayMs: number;
  private readonly objectStorage: ObjectStorageReader;

  constructor(options: SignedHttpTransportOptions) {
    this.credentials = options.credentials;
    this.region = options.region.toUpperCase();
    this.fetchImpl = options.fetch ?? globalThis.fetch;
    this.clock = options.clock ?? Date.now;
    this.timeoutMs = options.timeoutMs ?? 30_000;
    this.attempts = Math.max(1, options.attempts ?? 3);
    this.retryDelayMs = options.retryDelayMs ?? 200;
    this.objectStorage = options.objectStorage ?? new S3ObjectStorageReader(options.credentials, this.region);
  }

  async request<T = unknown>(req: NcpRequest): Promise<T> {
    assertReadOnly(req);
    const query = JSON_FORMAT_SERVICES.has(req.service) ? { ...req.query, responseFormatType: 'json' } : req.query;
    const pathWithQuery = buildPathWithQuery(req.path, query);
    let body: string | undefined;
    if (req.body !== undefined) body = JSON.stringify(req.body);

    let lastError: unknown;
    for (let attempt = 1; attempt <= this.attempts; attempt++) {
      const headers: Record<string, string> = {
        Accept: 'application/json',
        'x-ncp-region_code': this.region,
        ...signedHeaders({
          method: req.method,
          pathWithQuery,
          timestamp: String(this.clock()),
          accessKey: this.credentials.accessKey,
          secretKey: this.credentials.secretKey,
        }),
      };
      if (body !== undefined) headers['Content-Type'] = 'application/json';

      let response: Response;
      try {
        response = await this.fetchImpl(`${SERVICE_HOSTS[req.service]}${pathWithQuery}`, {
          method: req.method,
          headers,
          body,
          signal: AbortSignal.timeout(this.timeoutMs),
        });
      } catch (error) {
        this.rememberSecrets();
        lastError = new NcpApiError(0, `네트워크 오류 (${req.service}${req.path}): ${safeErrorMessage(error)}`);
        if (attempt < this.attempts) {
          await delay(this.retryDelayMs * attempt);
          continue;
        }
        throw lastError;
      }

      const text = await response.text();
      const parsed = parseJson(text);
      this.rememberSecrets();
      if (shouldRetryStatus(response.status) && attempt < this.attempts) {
        lastError = apiErrorFromResponse(response.status, parsed ?? text);
        await delay(this.retryDelayMs * attempt);
        continue;
      }
      if (!response.ok) throw apiErrorFromResponse(response.status, parsed ?? text);
      if (parsed === undefined) throw new NcpApiError(response.status, `JSON이 아닌 응답 (${req.service}${req.path})`);
      assertApplicationSuccess(response.status, parsed);
      return parsed as T;
    }
    throw lastError;
  }

  listBuckets(): Promise<BucketSummary[]> {
    return this.objectStorage.listBuckets();
  }

  getBucketAcl(bucket: string): Promise<BucketAcl> {
    return this.objectStorage.getBucketAcl(bucket);
  }

  close(): void | Promise<void> {
    return this.objectStorage.close?.();
  }

  private rememberSecrets(): void {
    registerSecret(this.credentials.accessKey);
    registerSecret(this.credentials.secretKey);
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

function assertApplicationSuccess(status: number, parsed: unknown): void {
  if (Array.isArray(parsed) || parsed === null || typeof parsed !== 'object') return;
  const record = parsed as Record<string, unknown>;
  if (record.responseError !== undefined) throw apiErrorFromResponse(status, parsed);
  for (const value of Object.values(record)) {
    if (isFailedCommonResponse(value)) throw apiErrorFromResponse(status, value);
  }
  if (isFailedCommonResponse(parsed)) throw apiErrorFromResponse(status, parsed);
}

function isFailedCommonResponse(value: unknown): value is Record<string, unknown> {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return false;
  if (!('returnCode' in value)) return false;
  return String((value as { returnCode: unknown }).returnCode) !== '0';
}

function shouldRetryStatus(status: number): boolean {
  return status === 429 || status >= 500;
}

function delay(ms: number): Promise<void> {
  if (ms <= 0) return Promise.resolve();
  return new Promise((resolve) => setTimeout(resolve, ms));
}
