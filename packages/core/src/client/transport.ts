import type { NcpRequest } from './request.js';

export interface BucketSummary {
  name: string;
  creationDate?: string;
}

export interface BucketGrant {
  granteeType: string;
  granteeUri?: string;
  granteeId?: string;
  permission: string;
}

export interface BucketAcl {
  grants: BucketGrant[];
}

export interface ObjectStorageReader {
  listBuckets(): Promise<BucketSummary[]>;
  getBucketAcl(bucket: string): Promise<BucketAcl>;
  /** Release sockets so the CLI/Action process can exit after a live audit. */
  close?(): void | Promise<void>;
}

export interface Transport extends ObjectStorageReader {
  request<T = unknown>(req: NcpRequest): Promise<T>;
}
