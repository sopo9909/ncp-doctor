import { computeCostSummary } from '../cost.js';
import type { Rule } from '../types.js';

const krw = (n: number) => `${n.toLocaleString('ko-KR')}원`;

export const costSpike: Rule = {
  id: 'cost-spike',
  category: 'cost',
  severity: 'high',
  title: '서비스별 전월 대비 비용 급증',
  description:
    '지난달(마감된 최근 월) 서비스 요금이 그 전달보다 크게 늘었습니다. 설정 실수, 트래픽 폭증, 잊힌 리소스, 키 유출로 인한 무단 사용의 신호일 수 있습니다.',
  remediation:
    '1) 콘솔 > Billing & Cost Management > 이용 내역에서 해당 서비스의 상세 사용량을 확인합니다.\n2) 새로 생긴 리소스와 트래픽(네트워크 아웃바운드)을 점검합니다.\n3) 의도한 증가가 아니면 원인 리소스를 정리하고, 예산 알림(Budget)을 설정합니다.\n4) 모르는 리소스가 있으면 API 키 유출을 의심하고 키를 교체합니다.',
  async check(ctx) {
    const summary = await computeCostSummary(ctx.collector, ctx.now);
    return summary.items
      .filter(
        (item) =>
          item.delta >= ctx.config.costSpikeMinDeltaKrw &&
          (item.changePercent === null || item.changePercent >= ctx.config.costSpikePercent),
      )
      .map((item) => ({
        resourceId: item.code,
        resourceName: item.name,
        message:
          item.changePercent === null
            ? `${summary.previousMonth}에는 없던 비용이 ${summary.currentMonth}에 ${krw(item.current)} 발생했습니다.`
            : `${krw(item.previous)} → ${krw(item.current)} (+${item.changePercent}%)`,
        details: {
          previousMonth: summary.previousMonth,
          currentMonth: summary.currentMonth,
          previous: item.previous,
          current: item.current,
          delta: item.delta,
          changePercent: item.changePercent,
        },
      }));
  },
};
