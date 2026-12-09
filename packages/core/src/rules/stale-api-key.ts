import type { FindingInput, Rule } from '../types.js';
import { ageInDays, maskAccessKey, parseNcpDate } from '../util.js';
import { keepGoing } from './helpers.js';

export const staleApiKey: Rule = {
  id: 'stale-api-key',
  category: 'security',
  severity: 'medium',
  title: '90일 넘게 교체하지 않은 API 키',
  description:
    '서브 계정의 활성 API 키가 오래도록 교체되지 않았습니다. 오래된 키일수록 코드·CI·노트북 등에 흩어져 유출됐을 가능성이 큽니다. (메인 계정 키는 API로 생성일을 조회할 수 없어 점검 대상에서 제외됩니다)',
  remediation:
    '1) Sub Account > 해당 사용자 > Access Key에서 새 키를 발급합니다(서브 계정당 키 2개까지 보유 가능).\n2) 키를 쓰는 애플리케이션·CI 시크릿을 새 키로 바꿉니다.\n3) 기존 키를 비활성화하고 문제없으면 삭제합니다.',
  async check(ctx) {
    return keepGoing(await ctx.collector.subAccounts(), async (account) => {
      const out: FindingInput[] = [];
      for (const key of await ctx.collector.accessKeys(account.subAccountId)) {
        if (key.active === false) continue;
        const created = parseNcpDate(key.createTime);
        if (!created) continue;
        const ageDays = ageInDays(created, ctx.now);
        if (ageDays <= ctx.config.apiKeyMaxAgeDays) continue;
        const masked = maskAccessKey(key.accessKey);
        out.push({
          resourceId: `${account.loginId ?? account.subAccountId}:${masked}`,
          message: `키 ${masked}가 ${ageDays}일 동안 교체되지 않았습니다 (기준 ${ctx.config.apiKeyMaxAgeDays}일).`,
          details: { subAccountId: account.subAccountId, accessKey: masked, ageDays, createTime: key.createTime },
        });
      }
      return out;
    });
  },
};
