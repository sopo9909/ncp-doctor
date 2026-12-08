# ncp-doctor

[한국어](./README.md)

A **read-only** cost and security doctor for Naver Cloud Platform (NCP). It finds wasted spend and security risks, scores the account, and tells you how to fix each finding. Use it as a CLI, as an MCP server (Claude Desktop, Cursor), or as a GitHub Action.

> Report text is in Korean (the primary audience); rule ids, JSON fields and this README are in English.

```text
$ npx ncp-doctor audit --mock

ncp-doctor 0.1.0 · 리전 KR · 2026-12-01T00:00:00.000Z  [목업 데이터 --mock]

(per-rule summary table omitted)

발견 사항 12건
┌──────────┬──────────────────────────┬──────────────────────────────┬────────────────────────────────────────────────────┐
│ 심각도   │ 규칙                     │ 리소스                       │ 내용                                               │
├──────────┼──────────────────────────┼──────────────────────────────┼────────────────────────────────────────────────────┤
│ CRITICAL │ acg-open-admin-port      │ ops-acg (102:22:22)          │ TCP 22 규칙이 SSH(22)를 0.0.0.0/0에 공개합니다.    │
├──────────┼──────────────────────────┼──────────────────────────────┼────────────────────────────────────────────────────┤
│ CRITICAL │ public-bucket            │ public-assets                │ 버킷 ACL이 AllUsers:READ 권한을 공개하고 있습니다. │
├──────────┼──────────────────────────┼──────────────────────────────┼────────────────────────────────────────────────────┤
│ HIGH     │ cost-spike               │ Network -                    │ 20,000원 → 95,000원 (+375%)                        │
│          │                          │ Server&LoadBalancer          │                                                    │
│          │                          │ (NET_SVR)                    │                                                    │
├──────────┼──────────────────────────┼──────────────────────────────┼────────────────────────────────────────────────────┤
│ MEDIUM   │ idle-server              │ batch-old (1000002)          │ 최근 7일 평균 CPU 1.2% (기준 5% 미만)              │
├──────────┼──────────────────────────┼──────────────────────────────┼────────────────────────────────────────────────────┤
│ LOW      │ monitoring-disabled      │ legacy-db (1000003)          │ 최근 7일 동안 Cloud Insight 지표가 없습니다.       │
└──────────┴──────────────────────────┴──────────────────────────────┴────────────────────────────────────────────────────┘
(some rows omitted)

종합 점수 37/100 (F)  ·  비용 66  ·  보안 8  ·  평가 규칙 10/10
```

**Run without installing:**

```bash
NCP_ACCESS_KEY=... NCP_SECRET_KEY=... npx ncp-doctor audit
```

No account yet? Try `npx ncp-doctor audit --mock`.

**Claude Desktop** (`claude_desktop_config.json`)

```json
{
  "mcpServers": {
    "ncp-doctor": {
      "command": "npx",
      "args": ["-y", "ncp-doctor-mcp"],
      "env": {
        "NCP_ACCESS_KEY": "access key of a read-only sub account",
        "NCP_SECRET_KEY": "secret key of a read-only sub account",
        "NCP_REGION": "KR"
      }
    }
  }
}
```

**Cursor** (`~/.cursor/mcp.json` or a project's `.cursor/mcp.json`) — reads the keys from your shell environment instead of storing them in the file.

```json
{
  "mcpServers": {
    "ncp-doctor": {
      "command": "npx",
      "args": ["-y", "ncp-doctor-mcp"],
      "env": {
        "NCP_ACCESS_KEY": "${env:NCP_ACCESS_KEY}",
        "NCP_SECRET_KEY": "${env:NCP_SECRET_KEY}",
        "NCP_REGION": "KR"
      }
    }
  }
}
```

> To try the MCP tools without an account, add `"NCP_DOCTOR_MOCK": "1"` to `env`.

---

## Rules

| id | category | severity | what it checks |
| --- | --- | --- | --- |
| `idle-server` | cost | MEDIUM | Running server with average CPU below 5% over the last 7 days |
| `unattached-public-ip` | cost | LOW | Public IP not assigned to any server |
| `unattached-block-storage` | cost | MEDIUM | Detached block storage volume |
| `old-snapshot` | cost | LOW | Snapshot older than 90 days |
| `cost-spike` | cost | HIGH | Per-service month-over-month increase of 50%+ and at least KRW 10,000 (last two closed months) |
| `acg-open-admin-port` | security | CRITICAL | ACG inbound rule exposing 22 (SSH) or 3389 (RDP), including port ranges, to `0.0.0.0/0` or `::/0` |
| `public-bucket` | security | CRITICAL | Object Storage bucket ACL granting `AllUsers` or `AuthenticatedUsers` |
| `root-key-usage` | security | HIGH | The audit key belongs to no sub account, so it is treated as a main-account key |
| `stale-api-key` | security | MEDIUM | Active sub-account API key not rotated for 90+ days |
| `monitoring-disabled` | security | LOW | Running server with no Cloud Insight datapoints in the last 7 days |

`ncp-doctor rules` lists them; `ncp-doctor explain <id>` explains the risk and the fix.

**Heuristic rules.** NCP has no API field that says "this is the main-account key" or "monitoring is on", so:

- `root-key-usage` compares the caller key with every sub-account key; it is skipped without Sub Account read permission.
- `stale-api-key` only covers sub-account keys, because main-account key creation dates aren't exposed by the API.
- `monitoring-disabled` treats "no CPU datapoints in Cloud Insight" as monitoring being off.

**Scoring.** Cost and security each start at 100 and lose points per finding by severity (CRITICAL 25, HIGH 10, MEDIUM 5, LOW 2; floor 0). The overall score is their average; grades are A (90+), B (75+), C (60+), D (40+), F. Rules skipped for missing permissions are excluded from the score and listed separately.

## CLI

```bash
npx ncp-doctor audit                  # table + score
npx ncp-doctor audit --json
npx ncp-doctor audit --markdown > report.md
npx ncp-doctor audit --category security
npx ncp-doctor audit --rule public-bucket acg-open-admin-port
npx ncp-doctor audit --fail-under 70  # exit 1 if the overall score is below 70
npx ncp-doctor explain acg-open-admin-port
npx ncp-doctor rules
```

| Variable | Meaning |
| --- | --- |
| `NCP_ACCESS_KEY`, `NCP_SECRET_KEY` | API keys. Read **only** from these variables, never from CLI flags. |
| `NCP_REGION` | Region code, default `KR` (or `--region`) |
| `NCP_DOCTOR_MOCK=1` | Use the bundled mock account (same as `--mock`) |

Exit codes: `0` ok, `1` below `--fail-under`, `2` configuration, permission or network error.

## MCP server

`ncp-doctor-mcp` is a stdio MCP server with three tools, all annotated `readOnlyHint: true`.

| Tool | Description |
| --- | --- |
| `ncp_cost_summary` | Per-service cost of the last two closed months and the change |
| `ncp_audit` | Full audit; optional `category`, `rules`, `format` (`json` or `markdown`) |
| `ncp_explain_finding` | Risk and fix for a rule id or a finding id such as `public-bucket/my-bucket` |

## GitHub Action (weekly audit to Slack)

[`.github/workflows/weekly-audit.yml`](.github/workflows/weekly-audit.yml) runs every Monday at 09:00 KST, posts the markdown report to a Slack Incoming Webhook, and keeps it in the job summary and as an artifact. Add these repository secrets:

- `NCP_ACCESS_KEY`, `NCP_SECRET_KEY`: read-only sub-account keys
- `SLACK_WEBHOOK_URL`: `https://hooks.slack.com/services/...`

From another repository, use the composite action:

```yaml
- uses: sopo9909/ncp-doctor@v0
  with:
    ncp-access-key: ${{ secrets.NCP_ACCESS_KEY }}
    ncp-secret-key: ${{ secrets.NCP_SECRET_KEY }}
    slack-webhook-url: ${{ secrets.SLACK_WEBHOOK_URL }}
    fail-under: 60
```

To send a report by hand: `SLACK_WEBHOOK_URL=... npx ncp-doctor slack report.md`. Reports longer than Slack's 12,000-character markdown-block limit are cut and end with a link to the full report.

## Safety

- **Read-only by construction.** Every request must match an allow list. NCP action-style APIs perform create/delete calls over `GET`, so the check is on the **action name starting with `get`**, not the HTTP method. The only POST allowed is the Cloud Insight `data/query` read. The Object Storage client imports only `ListBuckets` and `GetBucketAcl`. Tests enforce both.
- **Keys never printed.** Keys come only from `NCP_ACCESS_KEY` / `NCP_SECRET_KEY`. The credentials object shows `***` under `JSON.stringify`, `console.log` and string conversion, and every error message has key values and signature headers replaced with `***`. Sub-account keys are displayed masked (`ncp_****0001`). A test feeds error responses that echo the keys and checks they never reach stdout or stderr.
- **Least privilege.** Use a dedicated sub account with view-only permissions for Server (VPC), Billing, Cloud Insight, Sub Account and Object Storage instead of the main-account key. Missing permissions only skip the affected rules.

## Development

Mock fixtures that follow real NCP response shapes live in [`packages/core/fixtures/mock-account`](packages/core/fixtures/mock-account), so you can develop without an NCP account.

```bash
npm install
npm test
npm run build
npm run typecheck
npm run audit:mock
```

```text
packages/core   @ncp-doctor/core  signing client (HMAC-SHA256, x-ncp-apigw-signature-v2), collector, rules, scoring, reports
packages/cli    ncp-doctor        CLI
packages/mcp    ncp-doctor-mcp    MCP server (@modelcontextprotocol/sdk)
```

To add a rule, create one `Rule` (id, category, severity, description, remediation, `check`) in `packages/core/src/rules/<id>.ts`, register it in `rules/index.ts`, and add `packages/core/test/rules/<id>.test.ts` plus fixtures.

## License

MIT
