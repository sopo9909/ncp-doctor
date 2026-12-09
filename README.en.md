<p align="center">
  <img src="docs/assets/ncp-doctor-logo.jpg" width="120" height="120" alt="ncp-doctor">
</p>

<h1 align="center">ncp-doctor</h1>

<p align="center">
  <b>A stethoscope for your NCP account. Not a scalpel.</b><br>
  Read-only cost and security checks, a score, and a fix for each finding.
</p>

<p align="center">
  <a href="README.md">한국어</a>
  ·
  <a href="#30-seconds">Install</a>
  ·
  <a href="#where-it-runs">CLI · MCP · Action</a>
</p>

<p align="center">
  <a href="https://github.com/sopo9909/ncp-doctor/actions/workflows/ci.yml"><img alt="CI" src="https://github.com/sopo9909/ncp-doctor/actions/workflows/ci.yml/badge.svg"></a>
  <img alt="license" src="https://img.shields.io/badge/license-MIT-1D4ED8">
  <img alt="node" src="https://img.shields.io/badge/node-%3E%3D20-339933">
  <img alt="readonly" src="https://img.shields.io/badge/NCP-read--only-3DD68C">
  <img alt="MCP" src="https://img.shields.io/badge/MCP-2025--11-6CB6FF">
</p>

<p align="center">
  <img src="docs/assets/ncp-doctor-social.jpg" alt="Read Server, Storage, ACG — score 37/100 F" width="888">
</p>

<p align="center">
  <img src="docs/assets/terminal-en.png" alt="npx ncp-doctor audit --mock — overall 37 F, cost 66, security 8" width="888">
</p>

> Report text is Korean (primary audience). Rule ids, JSON fields, and this README are English.

## How it works

Nothing is mutated. It reads, runs ten rules, then returns a score and a fix.

<p align="center">
  <img src="docs/assets/how-en.png" alt="1 Read only → 2 Ten rules → 3 Score and fixes" width="888">
</p>

## What it finds

The bundled mock account yields 3 CRITICAL · 3 HIGH · 3 MEDIUM · 3 LOW. Dot color is severity.

<p align="center">
  <img src="docs/assets/finds-en.png" alt="Five cost checks and five security checks" width="888">
</p>

| id | category | severity | one line |
| --- | --- | --- | --- |
| `idle-server` | cost | MEDIUM | Running server, 7-day avg CPU under 5% |
| `unattached-public-ip` | cost | LOW | Public IP attached to nothing |
| `unattached-block-storage` | cost | MEDIUM | Detached block storage |
| `old-snapshot` | cost | LOW | Snapshot older than 90 days |
| `cost-spike` | cost | HIGH | Per-service +50% and ≥ KRW 10,000 vs last month |
| `acg-open-admin-port` | security | CRITICAL | SSH 22 / RDP 3389 open to `0.0.0.0/0` |
| `public-bucket` | security | CRITICAL | Object Storage ACL is public |
| `root-key-usage` | security | HIGH | Caller key looks like the main-account key |
| `stale-api-key` | security | MEDIUM | Sub-account key not rotated in 90+ days |
| `monitoring-disabled` | security | LOW | Running server with no Cloud Insight datapoints |

`ncp-doctor explain acg-open-admin-port` prints the risk and the fix.

<details>
<summary>Heuristic rules — NCP has no field for these</summary>

- `root-key-usage` compares the caller with every sub-account key. An incomplete key list is an error, not “main account”.
- `stale-api-key` covers sub-account keys only (main-account key dates are not in the API).
- `monitoring-disabled` and `idle-server` skip servers younger than the lookback window. Monitoring treats “no CPU datapoints” as off.

</details>

## Scoring

Cost and security each start at 100. Overall is the average. Rules skipped for missing permissions are excluded.

<p align="center">
  <img src="docs/assets/score-en.png" alt="cost 66, security 8, overall 37/F. CRITICAL -25 HIGH -10 MEDIUM -5 LOW -2" width="888">
</p>

## 30 seconds

Node 20+. Not on npm yet — clone this repo.

```bash
git clone https://github.com/sopo9909/ncp-doctor.git
cd ncp-doctor
npm install && npm run build
npx ncp-doctor audit --mock
```

For a live account, use a **read-only sub-account** key. Never paste keys into chat, git, or mcp.json.

```bash
npx ncp-doctor init          # writes ~/.ncp-doctor/.env
npx ncp-doctor audit
```

Keys are read from the environment, then `~/.ncp-doctor/.env`, then a project `.env`. Never from CLI flags.

## Where it runs

Same engine in the terminal, Cursor/Claude, and GitHub Actions.

<p align="center">
  <img src="docs/assets/surfaces-en.png" alt="CLI, MCP, GitHub Action" width="888">
</p>

```bash
npx ncp-doctor audit
npx ncp-doctor audit --json
npx ncp-doctor audit --markdown > report.md
npx ncp-doctor audit --category security
npx ncp-doctor audit --rule public-bucket acg-open-admin-port
npx ncp-doctor audit --fail-under 70
npx ncp-doctor explain acg-open-admin-port
npx ncp-doctor rules
npx ncp-doctor mcp
```

Exit codes: `0` ok · `1` below `--fail-under` · `2` config/permission error, or no pass/fail rules because of network/API failures.

| Variable | Meaning |
| --- | --- |
| `NCP_ACCESS_KEY`, `NCP_SECRET_KEY` | API keys. Never CLI flags. |
| `NCP_REGION` | Default `KR` (or `--region`) |
| `NCP_DOCTOR_MOCK=1` | Bundled mock account (same as `--mock`) |

### Cursor

`ncp-doctor init` writes `ncp-doctor` into `~/.cursor/mcp.json` and keeps any other MCP servers. The server loads `~/.ncp-doctor/.env` itself. Do not use `envFile`.

```json
{
  "mcpServers": {
    "ncp-doctor": {
      "command": "node",
      "args": ["/ABS/PATH/ncp-doctor/packages/mcp/dist/index.js"]
    }
  }
}
```

This repo’s [`.cursor/mcp.json`](.cursor/mcp.json) is mock-mode. After `npm run build`, enable it in the MCP panel. Drop `NCP_DOCTOR_MOCK` for a live account.

Try without an account: `"env": { "NCP_DOCTOR_MOCK": "1" }`.

<details>
<summary>Claude Desktop JSON</summary>

`~/Library/Application Support/Claude/claude_desktop_config.json`

Same JSON as Cursor. The `node` MCP process loads `~/.ncp-doctor/.env`. Do not put keys in JSON.

```json
{
  "mcpServers": {
    "ncp-doctor": {
      "command": "node",
      "args": ["/ABS/PATH/ncp-doctor/packages/mcp/dist/index.js"]
    }
  }
}
```

</details>

Tools: `ncp_cost_summary`, `ncp_audit`, `ncp_explain_finding`. Resources: `ncp-doctor://setup`, `rules`, `report/latest`, `finding/{id}`. Prompts: `audit-ncp-account`, `fix-critical-findings`, `explain-ncp-finding`. Tools return `outputSchema` + `structuredContent` and are annotated `readOnlyHint: true`. [`server.json`](server.json) describes git-clone install; there is no npm package or MCPB bundle yet.

### GitHub Action → Slack

[`.github/workflows/weekly-audit.yml`](.github/workflows/weekly-audit.yml) runs every Monday 09:00 KST, posts markdown to a Slack Incoming Webhook, and keeps the report in the job summary and as an artifact. The composite action builds this repository itself.

Secrets: `NCP_ACCESS_KEY`, `NCP_SECRET_KEY`, `SLACK_WEBHOOK_URL`.

```yaml
- uses: sopo9909/ncp-doctor@v0.1.1
  with:
    ncp-access-key: ${{ secrets.NCP_ACCESS_KEY }}
    ncp-secret-key: ${{ secrets.NCP_SECRET_KEY }}
    slack-webhook-url: ${{ secrets.SLACK_WEBHOOK_URL }}
    fail-under: 60
```

By hand: `SLACK_WEBHOOK_URL=… node packages/cli/dist/index.js slack report.md`. Incoming Webhooks get `text` only (`markdown` blocks fail on webhooks). Messages over 40,000 characters are truncated, with a link to the full file.

## Read-only by construction

NCP action APIs can create and delete over `GET`. We check the **action name**, not the HTTP method, before anything hits the network.

<p align="center">
  <img src="docs/assets/readonly-en.png" alt="Allowed get, list, Cloud Insight query POST. Blocked create, delete, terminate, put" width="888">
</p>

- **Allow list.** The only POST is Cloud Insight `data/query`. Object Storage imports `ListBuckets` and `GetBucketAcl` only. Tests cover both.
- **Keys never printed.** `JSON.stringify`, `console.log`, and errors show `***` for keys and signature headers. Sub-account keys display as `ncp_****0001`. A test feeds error bodies that echo the keys and asserts they never reach stdout or stderr.
- **Least privilege.** Dedicated sub account, view-only: Server (VPC), Billing, Cloud Insight, Sub Account, Object Storage. Missing permissions skip only the affected rules.

## Development

Fixtures in [`packages/core/fixtures/mock-account`](packages/core/fixtures/mock-account) follow real NCP response shapes. No live account required.

```bash
npm test
npm run typecheck
npm run audit:mock
```

```text
packages/core   @ncp-doctor/core   HMAC-SHA256 (x-ncp-apigw-signature-v2), collector, rules, scoring, reports
packages/cli    ncp-doctor         CLI
packages/mcp    ncp-doctor-mcp     MCP server
```

New rule: one `Rule` in `packages/core/src/rules/<id>.ts`, register in `rules/index.ts`, add `packages/core/test/rules/<id>.test.ts` plus fixtures.

## License

[MIT](LICENSE)
