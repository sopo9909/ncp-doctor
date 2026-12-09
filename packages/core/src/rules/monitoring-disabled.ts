import type { Rule } from '../types.js';
import { ageInDays, parseNcpDate } from '../util.js';
import { isRunning, keepGoing } from './helpers.js';

export const monitoringDisabled: Rule = {
  id: 'monitoring-disabled',
  category: 'security',
  severity: 'low',
  title: '모니터링이 꺼진 서버',
  description:
    '실행 중인 서버인데 Cloud Insight에 CPU 지표가 전혀 수집되지 않았습니다. 장애·침해(예: 채굴 악성코드로 인한 CPU 급증)를 알아차릴 수 없습니다. (지표 유무로 판단하는 간접 판정입니다)',
  remediation:
    '1) 콘솔 > Cloud Insight에서 해당 서버가 모니터링 대상인지 확인합니다.\n2) 서버에 모니터링 에이전트가 정상 동작하는지 확인하고, 필요하면 상세 모니터링을 켭니다.\n3) CPU·디스크·프로세스 이벤트 규칙과 알림 수신자를 설정합니다.',
  async check(ctx) {
    const servers = (await ctx.collector.servers()).filter(isRunning);
    const lookback = ctx.config.metricLookbackDays;
    return keepGoing(servers, async (server) => {
      const created = parseNcpDate(server.createDate);
      if (created && ageInDays(created, ctx.now) < lookback) return [];
      const points = await ctx.collector.cpuSeries(server.serverInstanceNo, lookback);
      if (points.length > 0) return [];
      return [
        {
          resourceId: server.serverInstanceNo,
          resourceName: server.serverName,
          message: `최근 ${lookback}일 동안 Cloud Insight 지표가 없습니다.`,
          details: { lookbackDays: lookback },
        },
      ];
    });
  },
};
