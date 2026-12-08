import type { FindingInput, Rule } from '../types.js';
import { ageInDays, parseNcpDate } from '../util.js';
import { GIB } from './helpers.js';

export const oldSnapshot: Rule = {
  id: 'old-snapshot',
  category: 'cost',
  severity: 'low',
  title: '오래된 스냅샷',
  description: '생성된 지 오래된 블록 스토리지 스냅샷입니다. 잊힌 스냅샷은 용량만큼 계속 과금됩니다.',
  remediation:
    '1) 스냅샷 이름·설명으로 용도를 확인합니다.\n2) 복구 시점으로 더 이상 필요 없으면 콘솔 > Server > Snapshot에서 삭제합니다.\n3) 정기 백업이라면 보존 기간을 정해 오래된 것부터 정리하는 운영 규칙을 둡니다.',
  async check(ctx) {
    const snapshots = await ctx.collector.snapshots();
    const out: FindingInput[] = [];
    for (const s of snapshots) {
      const created = parseNcpDate(s.createDate);
      if (!created) continue;
      const ageDays = ageInDays(created, ctx.now);
      if (ageDays <= ctx.config.snapshotMaxAgeDays) continue;
      const sizeGiB = Math.round((s.blockStorageSnapshotVolumeSize ?? 0) / GIB);
      out.push({
        resourceId: s.blockStorageSnapshotInstanceNo,
        resourceName: s.blockStorageSnapshotName,
        message: `${ageDays}일 전에 만든 ${sizeGiB}GB 스냅샷입니다 (기준 ${ctx.config.snapshotMaxAgeDays}일).`,
        details: { ageDays, sizeGiB, createDate: s.createDate, originalBlockStorageInstanceNo: s.originalBlockStorageInstanceNo },
      });
    }
    return out;
  },
};
