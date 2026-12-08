import type { BlockStorageInstance } from '../collector.js';
import type { Rule } from '../types.js';
import { GIB, isBlank } from './helpers.js';

function isDetached(volume: BlockStorageInstance): boolean {
  const code = volume.blockStorageInstanceStatus?.code;
  if (code === 'CREAT') return true;
  if (code === 'ATTAC' || code === 'INIT') return false;
  return volume.blockStorageInstanceStatusName === 'detached' || isBlank(volume.serverInstanceNo);
}

export const unattachedBlockStorage: Rule = {
  id: 'unattached-block-storage',
  category: 'cost',
  severity: 'medium',
  title: '서버에 붙어 있지 않은 블록 스토리지',
  description: '서버에서 분리(detached)된 채 남아 있는 블록 스토리지입니다. 붙어 있지 않아도 용량만큼 매달 과금됩니다.',
  remediation:
    '1) 데이터가 필요한지 확인합니다.\n2) 보관이 필요하면 스냅샷을 만든 뒤 블록 스토리지를 반납합니다(스냅샷이 더 저렴).\n3) 필요 없으면 콘솔 > Server > Storage에서 [반납]합니다.',
  async check(ctx) {
    const volumes = await ctx.collector.blockStorages();
    return volumes.filter(isDetached).map((v) => {
      const sizeGiB = Math.round((v.blockStorageSize ?? 0) / GIB);
      const label = [`${sizeGiB}GB`, v.blockStorageDiskDetailType?.code].filter(Boolean).join(' ');
      return {
        resourceId: v.blockStorageInstanceNo,
        resourceName: v.blockStorageName,
        message: `${label} 볼륨이 서버에 연결되지 않은 상태입니다.`,
        details: { sizeGiB, diskType: v.blockStorageDiskDetailType?.code, createDate: v.createDate },
      };
    });
  },
};
