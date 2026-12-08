import type { Rule } from '../types.js';
import { isBlank } from './helpers.js';

export const unattachedPublicIp: Rule = {
  id: 'unattached-public-ip',
  category: 'cost',
  severity: 'low',
  title: '연결되지 않은 공인 IP',
  description: '어떤 서버에도 할당되지 않은 공인 IP입니다. 공인 IP는 서버에 연결되지 않아도 보유 시간만큼 요금이 부과됩니다.',
  remediation:
    '1) 콘솔 > Server > Public IP에서 해당 IP의 용도를 확인합니다.\n2) 쓰지 않으면 [반납]합니다. 도메인·방화벽 화이트리스트에 등록된 IP라면 먼저 의존성을 정리합니다.\n3) 곧 다시 쓸 예정이면 필요한 서버에 바로 할당합니다.',
  async check(ctx) {
    const ips = await ctx.collector.publicIps();
    return ips
      .filter((ip) => isBlank(ip.serverInstanceNo))
      .map((ip) => ({
        resourceId: ip.publicIpInstanceNo,
        resourceName: ip.publicIp,
        message: `공인 IP ${ip.publicIp ?? ip.publicIpInstanceNo}가 어떤 서버에도 연결되어 있지 않습니다.`,
        details: { description: ip.publicIpDescription, createDate: ip.createDate },
      }));
  },
};
