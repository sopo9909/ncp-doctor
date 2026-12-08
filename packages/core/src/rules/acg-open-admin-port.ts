import type { FindingInput, Rule } from '../types.js';

const ADMIN_PORTS = [22, 3389] as const;
const WORLD_CIDRS = new Set(['0.0.0.0/0', '::/0']);
const PORTED_PROTOCOLS = new Set(['TCP', 'UDP']);

/** `portRange` is either a single port (`22`) or an inclusive range (`1-65535`). */
export function portRangeIncludes(portRange: string | undefined, port: number): boolean {
  if (!portRange) return false;
  const [startText, endText] = portRange.split('-').map((s) => s.trim());
  const start = Number(startText);
  const end = endText === undefined ? start : Number(endText);
  if (!Number.isInteger(start) || !Number.isInteger(end)) return false;
  return port >= start && port <= end;
}

export const acgOpenAdminPort: Rule = {
  id: 'acg-open-admin-port',
  category: 'security',
  severity: 'critical',
  title: 'SSH(22)·RDP(3389)를 인터넷 전체에 연 ACG',
  description:
    'ACG 인바운드 규칙이 관리용 포트(22, 3389)를 0.0.0.0/0에 열어 두었습니다. 전 세계에서 무차별 대입 공격을 받을 수 있는 가장 흔한 침해 경로입니다.',
  remediation:
    '1) 콘솔 > Server > ACG에서 해당 규칙의 접근 소스를 회사·VPN 공인 IP(/32)로 좁힙니다.\n2) 가능하면 22/3389 규칙을 지우고 SSL VPN 또는 Bastion 서버를 통해서만 접속합니다.\n3) 비밀번호 로그인 대신 키 기반 인증을 사용합니다.',
  async check(ctx) {
    const groups = await ctx.collector.accessControlGroups();
    const out: FindingInput[] = [];
    for (const group of groups) {
      const rules = await ctx.collector.acgRules(group.accessControlGroupNo);
      for (const rule of rules) {
        if (rule.accessControlGroupRuleType?.code !== 'INBND') continue;
        if (!WORLD_CIDRS.has((rule.ipBlock ?? '').trim())) continue;
        if (!PORTED_PROTOCOLS.has(rule.protocolType?.code ?? '')) continue;
        for (const port of ADMIN_PORTS) {
          if (!portRangeIncludes(rule.portRange, port)) continue;
          out.push({
            resourceId: `${group.accessControlGroupNo}:${rule.portRange}:${port}`,
            resourceName: group.accessControlGroupName,
            message: `${rule.protocolType?.code} ${rule.portRange} 규칙이 ${port === 22 ? 'SSH(22)' : 'RDP(3389)'}를 ${rule.ipBlock}에 공개합니다.`,
            details: {
              accessControlGroupNo: group.accessControlGroupNo,
              protocol: rule.protocolType?.code,
              portRange: rule.portRange,
              ipBlock: rule.ipBlock,
              port,
              ruleDescription: rule.accessControlGroupRuleDescription,
            },
          });
        }
      }
    }
    return out;
  },
};
