import { afterEach, describe, expect, it } from 'vitest';
import {
  clearRegisteredSecrets,
  Credentials,
  objectStorageEndpoint,
  S3ObjectStorageReader,
} from '../src/index.js';

afterEach(() => clearRegisteredSecrets());

const creds = () => new Credentials('LIVEACCESSKEY0001', 'LIVESECRETKEY0001');

describe('objectStorageEndpoint', () => {
  it.each([
    ['KR', 'https://kr.object.ncloudstorage.com', 'kr-standard'],
    ['SGN', 'https://sg.object.ncloudstorage.com', 'sg-standard'],
    ['JPN', 'https://jp.object.ncloudstorage.com', 'jp-standard'],
    ['USWN', 'https://us.object.ncloudstorage.com', 'us-standard'],
    ['DEN', 'https://de.object.ncloudstorage.com', 'de-standard'],
  ] as const)('maps %s to the regional Object Storage endpoint', (region, endpoint, s3Region) => {
    expect(objectStorageEndpoint(region)).toEqual({ endpoint, region: s3Region });
  });

  it('throws for an unknown region instead of falling back to KR', () => {
    expect(() => objectStorageEndpoint('KRR')).toThrow(/알 수 없는 Object Storage 리전: KRR/);
  });
});

describe('S3ObjectStorageReader', () => {
  it('fails at construct time for an unknown region', () => {
    expect(() => new S3ObjectStorageReader(creds(), 'KRR')).toThrow(/알 수 없는 Object Storage 리전: KRR/);
  });

  it('exposes close() so keep-alive sockets can be released', () => {
    const reader = new S3ObjectStorageReader(creds(), 'KR');
    expect(() => reader.close()).not.toThrow();
  });
});
