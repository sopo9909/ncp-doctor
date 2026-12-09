import { describe, expect, it } from 'vitest';
import { acgOpenAdminPort, portRangeIncludes } from '../../src/rules/acg-open-admin-port.js';
import { ruleContext } from '../helpers.js';

describe('portRangeIncludes', () => {
  it.each([
    ['22', 22, true],
    ['3389', 3389, true],
    ['1-65535', 22, true],
    ['3000-4000', 3389, true],
    ['23-3388', 22, false],
    ['8080', 22, false],
    ['', 22, false],
  ])('%s includes %d -> %s', (range, port, expected) => {
    expect(portRangeIncludes(range, port)).toBe(expected);
  });
});

describe('acg-open-admin-port', () => {
  it('flags inbound TCP rules that expose 22 or 3389 to 0.0.0.0/0', async () => {
    const findings = await acgOpenAdminPort.check(ruleContext());
    expect(findings.map((f) => f.resourceId).sort()).toEqual(['102:22:22', '102:3000-4000:3389']);
    expect(findings.every((f) => f.resourceName === 'ops-acg')).toBe(true);
  });

  it('ignores private CIDRs, outbound rules, ICMP and unrelated ports', async () => {
    const findings = await acgOpenAdminPort.check(ruleContext());
    expect(findings.some((f) => f.resourceId.startsWith('101:'))).toBe(false);
  });

  it('ignores inbound UDP 22 even when open to 0.0.0.0/0', async () => {
    const findings = await acgOpenAdminPort.check(
      ruleContext({
        overrides: {
          'vserver/getAccessControlGroupRuleList#accessControlGroupNo=101': {
            getAccessControlGroupRuleListResponse: {
              totalRows: 1,
              accessControlGroupRuleList: [
                {
                  accessControlGroupNo: '101',
                  protocolType: { code: 'UDP' },
                  ipBlock: '0.0.0.0/0',
                  portRange: '22',
                  accessControlGroupRuleType: { code: 'INBND' },
                },
              ],
            },
          },
        },
      }),
    );
    expect(findings.map((f) => f.resourceId).sort()).toEqual(['102:22:22', '102:3000-4000:3389']);
    expect(findings.every((f) => f.details?.protocol === 'TCP')).toBe(true);
  });

  it('treats ::/0 as open to the world', async () => {
    const findings = await acgOpenAdminPort.check(
      ruleContext({
        overrides: {
          'vserver/getAccessControlGroupRuleList#accessControlGroupNo=101': {
            getAccessControlGroupRuleListResponse: {
              totalRows: 1,
              accessControlGroupRuleList: [
                {
                  accessControlGroupNo: '101',
                  protocolType: { code: 'TCP' },
                  ipBlock: '::/0',
                  portRange: '3389',
                  accessControlGroupRuleType: { code: 'INBND' },
                },
              ],
            },
          },
        },
      }),
    );
    expect(findings.map((f) => f.resourceId)).toContain('101:3389:3389');
  });

  it('keeps open-port findings when another ACG rule list fails', async () => {
    const findings = await acgOpenAdminPort.check(
      ruleContext({
        overrides: {
          'vserver/getAccessControlGroupRuleList#accessControlGroupNo=101': {
            $error: { status: 500, message: 'acg timeout' },
          },
        },
      }),
    );
    expect(findings.map((f) => f.resourceId).sort()).toEqual(['102:22:22', '102:3000-4000:3389']);
  });

  it('rethrows the first ACG error when nothing was found', async () => {
    await expect(
      acgOpenAdminPort.check(
        ruleContext({
          overrides: {
            'vserver/getAccessControlGroupRuleList#accessControlGroupNo=101': {
              $error: { status: 500, message: 'acg timeout' },
            },
            'vserver/getAccessControlGroupRuleList#accessControlGroupNo=102': {
              $error: { status: 500, message: 'acg timeout' },
            },
          },
        }),
      ),
    ).rejects.toThrow(/acg timeout/);
  });
});
