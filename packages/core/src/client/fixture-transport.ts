import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { apiErrorFromResponse, NcpApiError } from './errors.js';
import { assertReadOnly } from './readonly.js';
import type { NcpRequest } from './request.js';
import type { BucketAcl, BucketSummary, Transport } from './transport.js';

export const MOCK_FIXTURE_DIR = fileURLToPath(new URL('../../fixtures/mock-account', import.meta.url));

export interface FixtureMeta {
  now: string;
  region: string;
  callerAccessKey: string;
}

export function loadFixtureMeta(dir: string): FixtureMeta {
  return JSON.parse(readFileSync(join(dir, 'meta.json'), 'utf8')) as FixtureMeta;
}

export interface FixtureTransportOptions {
  /**
   * Replace fixture responses, keyed by `<file>` or `<file>#<variant>`, e.g.
   * `vserver/getServerInstanceList` or `objectstorage/bucket-acl#bucket=private-logs`.
   * A value of `{ $error: { status, message } }` makes the call fail.
   */
  overrides?: Record<string, unknown>;
}

interface FixtureKey {
  file: string;
  variant?: string;
}

/** Serves recorded NCP responses from JSON files so the tool can run without an account. */
export class FixtureTransport implements Transport {
  private readonly cache = new Map<string, unknown>();

  constructor(
    private readonly dir: string,
    private readonly options: FixtureTransportOptions = {},
  ) {}

  async request<T = unknown>(req: NcpRequest): Promise<T> {
    assertReadOnly(req);
    return this.resolve(fixtureKeyFor(req)) as T;
  }

  async listBuckets(): Promise<BucketSummary[]> {
    return this.resolve({ file: 'objectstorage/buckets' }) as BucketSummary[];
  }

  async getBucketAcl(bucket: string): Promise<BucketAcl> {
    return this.resolve({ file: 'objectstorage/bucket-acl', variant: `bucket=${bucket}` }) as BucketAcl;
  }

  private resolve(key: FixtureKey): unknown {
    const overrides = this.options.overrides ?? {};
    const exactKey = key.variant ? `${key.file}#${key.variant}` : key.file;
    if (exactKey in overrides) return unwrap(overrides[exactKey]);
    if (key.file in overrides) return unwrap(pickVariant(overrides[key.file], key));
    return unwrap(pickVariant(this.load(key.file), key));
  }

  private load(file: string): unknown {
    if (!this.cache.has(file)) {
      try {
        this.cache.set(file, JSON.parse(readFileSync(join(this.dir, `${file}.json`), 'utf8')));
      } catch {
        throw new NcpApiError(404, `fixture 없음: ${file}.json`);
      }
    }
    return this.cache.get(file);
  }
}

function pickVariant(data: unknown, key: FixtureKey): unknown {
  if (!data || typeof data !== 'object' || !('$variants' in data)) return data;
  const variants = (data as { $variants: Record<string, unknown> }).$variants;
  if (key.variant && key.variant in variants) return variants[key.variant];
  if ('*' in variants) return variants['*'];
  throw new NcpApiError(404, `fixture variant 없음: ${key.file}#${key.variant ?? ''}`);
}

function unwrap(value: unknown): unknown {
  if (value && typeof value === 'object' && '$error' in value) {
    const err = (value as { $error: { status: number; message?: string } }).$error;
    throw apiErrorFromResponse(err.status, { message: err.message ?? 'fixture error' });
  }
  return structuredClone(value);
}

function fixtureKeyFor(req: NcpRequest): FixtureKey {
  const segments = req.path.split('/').filter(Boolean);
  const last = segments.at(-1) ?? '';
  switch (req.service) {
    case 'vserver':
    case 'billing': {
      const acg = req.query?.accessControlGroupNo;
      return { file: `${req.service}/${last}`, variant: acg !== undefined ? `accessControlGroupNo=${acg}` : undefined };
    }
    case 'cloudinsight': {
      if (req.path.endsWith('/schema/system/list')) return { file: 'cloudinsight/schema-system-list' };
      const instanceNo = (req.body as { dimensions?: { instanceNo?: string } } | undefined)?.dimensions?.instanceNo;
      return { file: 'cloudinsight/data-query', variant: instanceNo ? `instanceNo=${instanceNo}` : undefined };
    }
    case 'subaccount': {
      if (last === 'access-keys') return { file: 'subaccount/access-keys', variant: `subAccountId=${segments.at(-2)}` };
      return { file: 'subaccount/sub-accounts' };
    }
  }
}
