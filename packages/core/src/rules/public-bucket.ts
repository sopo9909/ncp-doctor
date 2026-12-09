import type { FindingInput, Rule } from '../types.js';
import { keepGoing } from './helpers.js';

const PUBLIC_GROUPS: Record<string, string> = {
  'http://acs.amazonaws.com/groups/global/AllUsers': 'AllUsers',
  'http://acs.amazonaws.com/groups/global/AuthenticatedUsers': 'AuthenticatedUsers',
};

export const publicBucket: Rule = {
  id: 'public-bucket',
  category: 'security',
  severity: 'critical',
  title: '공개된 Object Storage 버킷',
  description:
    '버킷 ACL이 모든 사용자(AllUsers) 또는 모든 인증 사용자(AuthenticatedUsers)에게 권한을 주고 있습니다. 누구나 파일 목록을 보거나 내려받을 수 있어 데이터 유출 위험이 큽니다.',
  remediation:
    '1) 콘솔 > Object Storage > 버킷 > [권한 관리]에서 공개 읽기/쓰기를 해제합니다.\n2) 정적 파일 배포가 목적이면 버킷은 비공개로 두고 Global Edge/CDN+ 또는 서명된 URL(Presigned URL)을 사용합니다.\n3) 이미 공개됐던 기간의 접근 로그를 확인합니다.',
  async check(ctx) {
    return keepGoing(await ctx.collector.buckets(), async (bucket) => {
      const acl = await ctx.collector.bucketAcl(bucket.name);
      const permissions = acl.grants
        .filter((g) => g.granteeUri && g.granteeUri in PUBLIC_GROUPS)
        .map((g) => `${PUBLIC_GROUPS[g.granteeUri!]}:${g.permission}`);
      if (permissions.length === 0) return [];
      return [
        {
          resourceId: bucket.name,
          resourceName: bucket.name,
          message: `버킷 ACL이 ${permissions.join(', ')} 권한을 공개하고 있습니다.`,
          details: { permissions },
        },
      ];
    });
  },
};
