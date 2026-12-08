import type { Rule } from '../types.js';
import { acgOpenAdminPort } from './acg-open-admin-port.js';
import { costSpike } from './cost-spike.js';
import { idleServer } from './idle-server.js';
import { monitoringDisabled } from './monitoring-disabled.js';
import { oldSnapshot } from './old-snapshot.js';
import { publicBucket } from './public-bucket.js';
import { rootKeyUsage } from './root-key-usage.js';
import { staleApiKey } from './stale-api-key.js';
import { unattachedBlockStorage } from './unattached-block-storage.js';
import { unattachedPublicIp } from './unattached-public-ip.js';

export const ALL_RULES: readonly Rule[] = [
  idleServer,
  unattachedPublicIp,
  unattachedBlockStorage,
  oldSnapshot,
  costSpike,
  acgOpenAdminPort,
  publicBucket,
  rootKeyUsage,
  staleApiKey,
  monitoringDisabled,
];

export {
  acgOpenAdminPort,
  costSpike,
  idleServer,
  monitoringDisabled,
  oldSnapshot,
  publicBucket,
  rootKeyUsage,
  staleApiKey,
  unattachedBlockStorage,
  unattachedPublicIp,
};

export function findRule(id: string): Rule | undefined {
  return ALL_RULES.find((r) => r.id === id);
}
