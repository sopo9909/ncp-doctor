<p align="center">
  <img src="docs/assets/ncp-doctor-logo.jpg" width="120" height="120" alt="ncp-doctor">
</p>

<h1 align="center">ncp-doctor</h1>

<p align="center">
  <b>NCP 계정에 청진기만 댑니다.</b><br>
  읽기 전용으로 비용 낭비와 보안 구멍을 찾고,<br>
  점수와 고치는 방법을 보여 줍니다.
</p>

<p align="center">
  <a href="README.en.md">English</a>
  ·
  <a href="#30초">설치</a>
  ·
  <a href="#어디에-붙이나요">CLI · MCP · Action</a>
</p>

<p align="center">
  <a href="https://github.com/sopo9909/ncp-doctor/actions/workflows/ci.yml"><img alt="CI" src="https://github.com/sopo9909/ncp-doctor/actions/workflows/ci.yml/badge.svg"></a>
  <img alt="license" src="https://img.shields.io/badge/license-MIT-1D4ED8">
  <img alt="node" src="https://img.shields.io/badge/node-%3E%3D20-339933">
  <img alt="readonly" src="https://img.shields.io/badge/NCP-read--only-3DD68C">
  <img alt="MCP" src="https://img.shields.io/badge/MCP-2025--11-6CB6FF">
</p>

<p align="center">
  <img src="docs/assets/ncp-doctor-social.jpg" alt="서버·스토리지·ACG를 읽은 뒤 점수 37/100 F" width="888">
</p>

<p align="center">
  <img src="docs/assets/terminal.png" alt="npx ncp-doctor audit --mock 결과. 종합 37점 F, 비용 66, 보안 8" width="888">
</p>

## 이렇게 돌아갑니다

계정은 건드리지 않습니다. 읽기만 하고, 10개 규칙으로 찾고, 점수와 고칠 점을 돌려 줍니다.

<p align="center">
  <img src="docs/assets/how.png" alt="1 읽기만 합니다 → 2 규칙으로 찾습니다 → 3 점수와 고칠 점" width="888">
</p>

## 무엇을 찾나요

목업 계정 기준으로 CRITICAL 3 · HIGH 3 · MEDIUM 3 · LOW 3이 나옵니다. 점 색깔은 심각도입니다.

<p align="center">
  <img src="docs/assets/finds.png" alt="비용 5개와 보안 5개 점검 항목" width="888">
</p>

| id | 분류 | 심각도 | 한 줄 |
| --- | --- | --- | --- |
| `idle-server` | 비용 | MEDIUM | 실행 중인데 7일 평균 CPU 5% 미만 |
| `unattached-public-ip` | 비용 | LOW | 서버에 안 붙은 공인 IP |
| `unattached-block-storage` | 비용 | MEDIUM | 서버에서 떨어진 블록 스토리지 |
| `old-snapshot` | 비용 | LOW | 90일 넘은 스냅샷 |
| `cost-spike` | 비용 | HIGH | 서비스별 전월 대비 50%↑ · 1만 원↑ |
| `acg-open-admin-port` | 보안 | CRITICAL | SSH 22 · RDP 3389를 `0.0.0.0/0`에 개방 |
| `public-bucket` | 보안 | CRITICAL | Object Storage ACL이 공개 |
| `root-key-usage` | 보안 | HIGH | 지금 키가 메인 계정 키로 보임 |
| `stale-api-key` | 보안 | MEDIUM | 서브 계정 키를 90일 넘게 안 바꿈 |
| `monitoring-disabled` | 보안 | LOW | 실행 중인데 Cloud Insight 지표가 없음 |

`ncp-doctor explain acg-open-admin-port`가 위험과 고치는 방법을 풀어 줍니다.

<details>
<summary>직접 알려 주지 않는 NCP 항목은 이렇게 추정합니다</summary>

- `root-key-usage`: 서브 계정 키 목록과 대조합니다. 목록을 끝까지 확인하지 못하면 메인 계정으로 단정하지 않습니다.
- `stale-api-key`: 메인 계정 키 생성일은 API에 없어서 서브 계정 키만 봅니다.
- `monitoring-disabled` · `idle-server`: lookback보다 어린 서버는 건너뜁니다. 모니터링은 Cloud Insight에 CPU 지표가 하나도 없으면 꺼진 것으로 봅니다.

</details>

## 점수는

비용·보안 각각 100점에서 깎고, 종합은 평균입니다. 권한 부족으로 건너뛴 규칙은 점수에서 빠집니다.

<p align="center">
  <img src="docs/assets/score.png" alt="비용 66, 보안 8, 종합 37/F. CRITICAL -25 HIGH -10 MEDIUM -5 LOW -2" width="888">
</p>

## 30초

Node 20+. npm에 올리기 전이니 이 저장소를 클론합니다.

```bash
git clone https://github.com/sopo9909/ncp-doctor.git
cd ncp-doctor
npm install && npm run build
npx ncp-doctor audit --mock
```

실계정은 읽기 전용 **서브 계정** 키를 씁니다. 채팅·git·mcp.json에 키를 넣지 마세요.

```bash
npx ncp-doctor init          # ~/.ncp-doctor/.env 생성
npx ncp-doctor audit         # 키를 .env에 넣은 뒤
```

키는 [서브 계정 가이드](https://guide.ncloud-docs.com/docs/identity-access-login-subaccount)에서 발급합니다. 셸 환경 변수, `~/.ncp-doctor/.env`, 프로젝트 `.env` 순으로 읽습니다. 명령행 인자로는 받지 않습니다.

## 어디에 붙이나요

같은 엔진을 터미널, Cursor·Claude, GitHub Actions에서 씁니다.

<p align="center">
  <img src="docs/assets/surfaces.png" alt="CLI, MCP, GitHub Action" width="888">
</p>

```bash
npx ncp-doctor                        # 처음 안내
npx ncp-doctor init
npx ncp-doctor audit                  # 표 + 점수
npx ncp-doctor audit --json
npx ncp-doctor audit --markdown > report.md
npx ncp-doctor audit --category security
npx ncp-doctor audit --rule public-bucket acg-open-admin-port
npx ncp-doctor audit --fail-under 70  # 종합 70 미만이면 종료 코드 1
npx ncp-doctor explain acg-open-admin-port
npx ncp-doctor rules
npx ncp-doctor mcp                    # stdio MCP
```

종료 코드: `0` 정상 · `1` `--fail-under` 미달 · `2` 설정·권한 오류, 또는 네트워크/API 실패로 통과·실패를 판정한 규칙이 없음.

| 변수 | 의미 |
| --- | --- |
| `NCP_ACCESS_KEY`, `NCP_SECRET_KEY` | API 키. 인자로는 받지 않습니다. |
| `NCP_REGION` | 기본 `KR` (`--region`으로도 가능) |
| `NCP_DOCTOR_MOCK=1` | 내장 목업 (`--mock`과 같음) |

### Cursor

`ncp-doctor init`이 `~/.cursor/mcp.json`에 `ncp-doctor`를 넣습니다. 이미 있는 다른 MCP 서버는 유지합니다. 서버가 `~/.ncp-doctor/.env`를 스스로 읽습니다. `envFile`은 쓰지 않습니다.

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

이 저장소의 [`.cursor/mcp.json`](.cursor/mcp.json)은 목업용입니다. `npm run build` 뒤 MCP 패널에서 켜면 됩니다. 실계정은 `NCP_DOCTOR_MOCK`을 빼세요.

계정 없이 시험: `"env": { "NCP_DOCTOR_MOCK": "1" }`.

<details>
<summary>Claude Desktop JSON</summary>

`~/Library/Application Support/Claude/claude_desktop_config.json`

Cursor와 같은 JSON입니다. `node`로 띄운 MCP 프로세스가 `~/.ncp-doctor/.env`를 읽습니다. 키를 JSON에 넣지 마세요.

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

도구 `ncp_cost_summary` · `ncp_audit` · `ncp_explain_finding`, 리소스 `ncp-doctor://setup` · `rules` · `report/latest` · `finding/{id}`, 프롬프트 `audit-ncp-account` · `fix-critical-findings` · `explain-ncp-finding`. 도구는 `outputSchema` + `structuredContent`를 주고 `readOnlyHint: true`입니다. [`server.json`](server.json)은 git clone 설치용입니다. npm·MCPB 번들은 아직 없습니다.

### GitHub Action → Slack

[`.github/workflows/weekly-audit.yml`](.github/workflows/weekly-audit.yml)이 매주 월요일 09:00 KST에 점검하고, 마크다운을 Slack Incoming Webhook으로 보내며, Actions 요약·아티팩트로 남깁니다. composite action이 저장소를 직접 빌드합니다.

Secrets: `NCP_ACCESS_KEY`, `NCP_SECRET_KEY`, `SLACK_WEBHOOK_URL`.

```yaml
- uses: sopo9909/ncp-doctor@v0.1.1
  with:
    ncp-access-key: ${{ secrets.NCP_ACCESS_KEY }}
    ncp-secret-key: ${{ secrets.NCP_SECRET_KEY }}
    slack-webhook-url: ${{ secrets.SLACK_WEBHOOK_URL }}
    fail-under: 60
```

직접 보내기: `SLACK_WEBHOOK_URL=… node packages/cli/dist/index.js slack report.md`. Incoming Webhook은 `text`만 보냅니다(`markdown` 블록은 웹훅에서 실패합니다). 40,000자를 넘으면 앞부분만 남기고 전체 리포트 링크를 붙입니다.

## 칼은 들지 않습니다

NCP 액션형 API는 `GET`으로도 생성·삭제가 됩니다. HTTP 메서드가 아니라 **액션 이름이 `get`으로 시작하는지**를 네트워크 전에 검사합니다.

<p align="center">
  <img src="docs/assets/readonly.png" alt="허용 get·list·Cloud Insight 조회 POST. 차단 create·delete·terminate·put" width="888">
</p>

- **읽기 전용.** 예외는 Cloud Insight `data/query` POST 하나. Object Storage는 `ListBuckets`, `GetBucketAcl`만 import합니다. 테스트가 둘 다 확인합니다.
- **키 비노출.** `JSON.stringify` · `console.log` · 오류 메시지에서 키와 서명 헤더는 `***`. 서브 계정 키는 `ncp_****0001`처럼 가립니다. 서버가 키를 그대로 메아리쳐도 출력에 안 나오는지 테스트합니다.
- **최소 권한.** 점검 전용 서브 계정에 Server(VPC)·Billing·Cloud Insight·Sub Account·Object Storage **조회**만. 빠진 권한은 그 규칙만 건너뜁니다.

## 개발

실제 API 응답 모양을 따른 목업은 [`packages/core/fixtures/mock-account`](packages/core/fixtures/mock-account)에 있습니다. NCP 계정 없이 개발합니다.

```bash
npm test            # vitest
npm run typecheck
npm run audit:mock
```

```text
packages/core   @ncp-doctor/core   HMAC-SHA256 (x-ncp-apigw-signature-v2), 수집, 규칙, 점수, 리포트
packages/cli    ncp-doctor         CLI
packages/mcp    ncp-doctor-mcp     MCP 서버
```

새 규칙: `packages/core/src/rules/<id>.ts`에 `Rule` 하나 → `rules/index.ts` 등록 → `packages/core/test/rules/<id>.test.ts`와 fixture.

## 라이선스

[MIT](LICENSE)
