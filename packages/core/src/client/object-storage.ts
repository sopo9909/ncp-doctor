import { GetBucketAclCommand, ListBucketsCommand, S3Client } from '@aws-sdk/client-s3';
import type { Credentials } from '../credentials.js';
import { registerSecret, safeErrorMessage } from '../redact.js';
import { NcpApiError, NcpPermissionError } from './errors.js';
import type { BucketAcl, BucketSummary, ObjectStorageReader } from './transport.js';

/** NCP Object Storage is S3 compatible; only read commands are imported on purpose. */
const ENDPOINTS: Record<string, { endpoint: string; region: string }> = {
  KR: { endpoint: 'https://kr.object.ncloudstorage.com', region: 'kr-standard' },
  SGN: { endpoint: 'https://sg.object.ncloudstorage.com', region: 'sg-standard' },
  JPN: { endpoint: 'https://jp.object.ncloudstorage.com', region: 'jp-standard' },
  USWN: { endpoint: 'https://us.object.ncloudstorage.com', region: 'us-standard' },
  DEN: { endpoint: 'https://de.object.ncloudstorage.com', region: 'de-standard' },
};

export function objectStorageEndpoint(region: string) {
  const mapped = ENDPOINTS[region.toUpperCase()];
  if (!mapped) throw new Error(`알 수 없는 Object Storage 리전: ${region}`);
  return mapped;
}

export class S3ObjectStorageReader implements ObjectStorageReader {
  private readonly client: S3Client;
  private readonly credentials: Credentials;

  constructor(credentials: Credentials, region: string) {
    this.credentials = credentials;
    const target = objectStorageEndpoint(region);
    this.client = new S3Client({
      endpoint: target.endpoint,
      region: target.region,
      forcePathStyle: true,
      credentials: { accessKeyId: credentials.accessKey, secretAccessKey: credentials.secretKey },
    });
  }

  async listBuckets(): Promise<BucketSummary[]> {
    const out = await this.send(() => this.client.send(new ListBucketsCommand({})));
    return (out.Buckets ?? []).map((b) => ({ name: b.Name ?? '', creationDate: b.CreationDate?.toISOString() }));
  }

  async getBucketAcl(bucket: string): Promise<BucketAcl> {
    const out = await this.send(() => this.client.send(new GetBucketAclCommand({ Bucket: bucket })));
    return {
      grants: (out.Grants ?? []).map((g) => ({
        granteeType: g.Grantee?.Type ?? 'Unknown',
        granteeUri: g.Grantee?.URI,
        granteeId: g.Grantee?.ID,
        permission: g.Permission ?? 'UNKNOWN',
      })),
    };
  }

  close(): void {
    this.client.destroy();
  }

  private async send<T>(fn: () => Promise<T>): Promise<T> {
    try {
      return await fn();
    } catch (error) {
      registerSecret(this.credentials.accessKey);
      registerSecret(this.credentials.secretKey);
      const meta = (error as { $metadata?: { httpStatusCode?: number }; name?: string }) ?? {};
      const status = meta.$metadata?.httpStatusCode ?? 0;
      const message = `Object Storage: ${safeErrorMessage(error)}`;
      if (status === 401 || status === 403 || meta.name === 'AccessDenied') throw new NcpPermissionError(status || 403, message);
      throw new NcpApiError(status, message);
    }
  }
}
