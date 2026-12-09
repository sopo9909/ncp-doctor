import type { Rule } from '../types.js';

export const rootKeyUsage: Rule = {
  id: 'root-key-usage',
  category: 'security',
  severity: 'high',
  title: '메인(루트) 계정 API 키 사용',
  description:
    '지금 점검에 사용한 API 키가 어떤 서브 계정에도 속하지 않습니다. 메인 계정 키는 모든 권한을 가지므로 유출되면 계정 전체가 위험합니다. (서브 계정 키 목록과 대조한 간접 판정입니다)',
  remediation:
    '1) Sub Account에서 점검 전용 서브 계정을 만들고 읽기 전용 정책(예: NCP_VIEWER, NCP_FINANCE_VIEWER 등)만 부여합니다.\n2) 그 서브 계정의 API 키로 NCP_ACCESS_KEY/NCP_SECRET_KEY를 교체합니다.\n3) 메인 계정 키는 포털 > 마이페이지 > 인증키 관리에서 사용 중지하거나 삭제합니다.',
  async check(ctx) {
    const subAccounts = await ctx.collector.subAccounts();
    let checked = 0;
    let firstError: unknown;
    for (const account of subAccounts) {
      try {
        const keys = await ctx.collector.accessKeys(account.subAccountId);
        checked += 1;
        if (keys.some((k) => ctx.matchesCallerAccessKey(k.accessKey))) return [];
      } catch (error) {
        firstError ??= error;
      }
    }
    if (firstError !== undefined) throw firstError;
    return [
      {
        resourceId: 'caller',
        resourceName: '현재 API 키',
        message: `현재 키가 서브 계정 ${checked}개의 키 목록에 없습니다. 메인 계정 키로 보입니다.`,
        details: { subAccountsChecked: checked },
      },
    ];
  },
};
