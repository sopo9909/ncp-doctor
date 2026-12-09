import type { Rule } from '../types.js';
import { ageInDays, parseNcpDate, round } from '../util.js';
import { isRunning, keepGoing } from './helpers.js';

export const idleServer: Rule = {
  id: 'idle-server',
  category: 'cost',
  severity: 'medium',
  title: '놀고 있는 서버 (CPU 사용률 낮음)',
  description:
    '실행 중이지만 최근 며칠 동안 평균 CPU 사용률이 매우 낮은 서버입니다. 서버는 사용량과 관계없이 켜져 있는 시간만큼 과금되므로 비용 낭비일 가능성이 큽니다.',
  remediation:
    '1) 서버 용도를 확인하고 필요 없으면 반납합니다.\n2) 필요하다면 더 작은 서버 스펙으로 변경하거나, 쓰지 않는 시간에는 정지합니다(정지 중에는 일부 요금만 부과).\n3) 배치 작업용이라면 필요할 때만 생성하는 방식(Auto Scaling, Cloud Functions)을 검토합니다.',
  async check(ctx) {
    const servers = (await ctx.collector.servers()).filter(isRunning);
    const lookback = ctx.config.metricLookbackDays;
    return keepGoing(servers, async (server) => {
      const created = parseNcpDate(server.createDate);
      if (created && ageInDays(created, ctx.now) < lookback) return [];
      const points = await ctx.collector.cpuSeries(server.serverInstanceNo, lookback);
      if (points.length === 0) return [];
      const avg = points.reduce((sum, [, v]) => sum + v, 0) / points.length;
      if (avg >= ctx.config.idleCpuPercent) return [];
      return [
        {
          resourceId: server.serverInstanceNo,
          resourceName: server.serverName,
          message: `최근 ${lookback}일 평균 CPU ${round(avg)}% (기준 ${ctx.config.idleCpuPercent}% 미만)`,
          details: { avgCpuPercent: round(avg, 2), lookbackDays: lookback, serverSpecCode: server.serverSpecCode },
        },
      ];
    });
  },
};
