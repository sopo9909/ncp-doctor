# ncp-doctor

[English](./README.en.md)

Naver Cloud Platform(NCP) 계정을 **읽기 전용**으로 점검해서 비용 낭비와 보안 위험을 찾아내고, 점수와 고치는 방법을 보여 주는 도구입니다. CLI, MCP 서버(Claude Desktop·Cursor), GitHub Action으로 쓸 수 있습니다.

```text
$ npx ncp-doctor audit --mock

ncp-doctor 0.1.0 · 리전 KR · 2026-12-01T00:00:00.000Z  [목업 데이터 --mock]

(규칙별 요약 표 생략)

발견 사항 12건
┌──────────┬──────────────────────────┬──────────────────────────────┬────────────────────────────────────────────────────┐
│ 심각도   │ 규칙                     │ 리소스                       │ 내용                                               │
├──────────┼──────────────────────────┼──────────────────────────────┼────────────────────────────────────────────────────┤
│ CRITICAL │ acg-open-admin-port      │ ops-acg (102:22:22)          │ TCP 22 규칙이 SSH(22)를 0.0.0.0/0에 공개합니다.    │
├──────────┼──────────────────────────┼──────────────────────────────┼────────────────────────────────────────────────────┤
│ CRITICAL │ acg-open-admin-port      │ ops-acg (102:3000-4000:3389) │ TCP 3000-4000 규칙이 RDP(3389)를 0.0.0.0/0에       │
│          │                          │                              │ 공개합니다.                                        │
├──────────┼──────────────────────────┼──────────────────────────────┼────────────────────────────────────────────────────┤
│ CRITICAL │ public-bucket            │ public-assets                │ 버킷 ACL이 AllUsers:READ 권한을 공개하고 있습니다. │
├──────────┼──────────────────────────┼──────────────────────────────┼────────────────────────────────────────────────────┤
│ HIGH     │ cost-spike               │ Network -                    │ 20,000원 → 95,000원 (+375%)                        │
│          │                          │ Server&LoadBalancer          │                                                    │
│          │                          │ (NET_SVR)                    │                                                    │
├──────────┼──────────────────────────┼──────────────────────────────┼────────────────────────────────────────────────────┤
│ HIGH     │ root-key-usage           │ 현재 API 키 (caller)         │ 현재 키가 서브 계정 2개의 키 목록에 없습니다. 메인 │
│          │                          │                              │ 계정 키로 보입니다.                                │
├──────────┼──────────────────────────┼──────────────────────────────┼────────────────────────────────────────────────────┤
│ MEDIUM   │ idle-server              │ batch-old (1000002)          │ 최근 7일 평균 CPU 1.2% (기준 5% 미만)              │
├──────────┼──────────────────────────┼──────────────────────────────┼────────────────────────────────────────────────────┤
│ MEDIUM   │ unattached-block-storage │ old-data-500g (3000002)      │ 500GB HDD 볼륨이 서버에 연결되지 않은 상태입니다.  │
├──────────┼──────────────────────────┼──────────────────────────────┼────────────────────────────────────────────────────┤
│ LOW      │ monitoring-disabled      │ legacy-db (1000003)          │ 최근 7일 동안 Cloud Insight 지표가 없습니다.       │
└──────────┴──────────────────────────┴──────────────────────────────┴────────────────────────────────────────────────────┘
(일부 행 생략)

종합 점수 37/100 (F)  ·  비용 66  ·  보안 8  ·  평가 규칙 10/10
고치는 방법 보기: ncp-doctor explain <규칙 id> --mock   ·   리포트 저장: --markdown, --json
```

**설치 한 줄** (Node 20+):

```bash
npx ncp-doctor init && npx ncp-doctor audit --mock
```

`init`이 `~/.ncp-doctor/.env`를 만듭니다. 읽기 전용 서브 계정 키를 넣고 `npx ncp-doctor audit`를 실행하세요. 키는 [서브 계정 가이드](https://guide.ncloud-docs.com/docs/identity-access-login-subaccount)에서 발급합니다. **채팅·git·mcp.json에 키를 넣지 마세요.**

npm에 아직 배포하기 전이면 이 저장소를 클론한 뒤:

```bash
npm install && npm run build
node packages/cli/dist/index.js init
node packages/cli/dist/index.js audit --mock
```

**Cursor** (`~/.cursor/mcp.json` 또는 `.cursor/mcp.json`) — `envFile`로 키를 읽습니다. GUI Cursor는 셸 환경 변수를 거의 물려주지 않습니다.

```json
{
  "mcpServers": {
    "ncp-doctor": {
      "command": "npx",
      "args": ["-y", "ncp-doctor-mcp"],
      "envFile": "/Users/YOU/.ncp-doctor/.env"
    }
  }
}
```

이 저장소에는 목업용 [`.cursor/mcp.json`](.cursor/mcp.json)이 들어 있습니다. `npm run build` 뒤 Cursor MCP 패널에서 ncp-doctor를 켜면 됩니다. 실계정은 `NCP_DOCTOR_MOCK`을 빼고 `envFile`로 `~/.ncp-doctor/.env`를 가리키세요.

**Claude Desktop** (`~/Library/Application Support/Claude/claude_desktop_config.json`)

```json
{
  "mcpServers": {
    "ncp-doctor": {
      "command": "npx",
      "args": ["-y", "ncp-doctor-mcp"],
      "env": {
        "NCP_ACCESS_KEY": "",
        "NCP_SECRET_KEY": "",
        "NCP_REGION": "KR"
      }
    }
  }
}
```

키를 JSON에 넣어야 한다면 그 파일을 백업·git에 올리지 마세요. MCPB(`mcpb/manifest.json`)는 키를 OS 키체인에 넣습니다.

> 계정 없이 MCP를 시험하려면 `env`에 `"NCP_DOCTOR_MOCK": "1"`을 넣으세요.

---

## 점검 규칙

| id | 분류 | 심각도 | 내용 |
| --- | --- | --- | --- |
| `idle-server` | 비용 | MEDIUM | 실행 중인데 최근 7일 평균 CPU가 5% 미만인 서버 |
| `unattached-public-ip` | 비용 | LOW | 어떤 서버에도 연결되지 않은 공인 IP |
| `unattached-block-storage` | 비용 | MEDIUM | 서버에서 분리된(detached) 블록 스토리지 |
| `old-snapshot` | 비용 | LOW | 생성한 지 90일이 넘은 스냅샷 |
| `cost-spike` | 비용 | HIGH | 서비스별 전월 대비 50% 이상, 1만 원 이상 늘어난 비용 (마감된 최근 두 달 비교) |
| `acg-open-admin-port` | 보안 | CRITICAL | 22(SSH)·3389(RDP)를 `0.0.0.0/0`·`::/0`에 연 ACG 인바운드 규칙 (포트 범위 포함) |
| `public-bucket` | 보안 | CRITICAL | `AllUsers`·`AuthenticatedUsers`에 권한을 준 Object Storage 버킷 |
| `root-key-usage` | 보안 | HIGH | 점검에 쓴 키가 어떤 서브 계정에도 속하지 않음 → 메인 계정 키로 판단 |
| `stale-api-key` | 보안 | MEDIUM | 90일 넘게 교체하지 않은 서브 계정의 활성 API 키 |
| `monitoring-disabled` | 보안 | LOW | 실행 중인데 최근 7일 동안 Cloud Insight 지표가 없는 서버 |

`ncp-doctor rules`로 목록을, `ncp-doctor explain <id>`로 위험과 고치는 방법을 볼 수 있습니다.

**간접 판정인 규칙.** NCP API에는 "이 키가 메인 계정 키인가", "모니터링이 켜져 있는가"를 직접 알려 주는 항목이 없어서 다음과 같이 판단합니다.

- `root-key-usage`: 서브 계정 키 목록과 대조합니다. 서브 계정 목록 조회 권한이 없으면 건너뜁니다.
- `stale-api-key`: 메인 계정 키는 생성일을 API로 조회할 수 없어 서브 계정 키만 점검합니다.
- `monitoring-disabled`: Cloud Insight에 CPU 지표가 하나도 없으면 꺼진 것으로 봅니다.

**점수.** 비용·보안 각각 100점에서 발견 사항마다 심각도별로 감점합니다(CRITICAL 25, HIGH 10, MEDIUM 5, LOW 2, 최저 0점). 종합 점수는 두 점수의 평균이고 등급은 A(90+)·B(75+)·C(60+)·D(40+)·F입니다. 권한 부족으로 건너뛴 규칙은 점수에서 빠지고 리포트에 따로 표시됩니다.

## CLI

```bash
npx ncp-doctor                        # 처음 안내
npx ncp-doctor init                   # ~/.ncp-doctor/.env + Cursor 설정 예시
npx ncp-doctor audit                  # 터미널 표 + 점수
npx ncp-doctor audit --json           # JSON (다른 도구로 넘길 때)
npx ncp-doctor audit --markdown > report.md
npx ncp-doctor audit --category security
npx ncp-doctor audit --rule public-bucket acg-open-admin-port
npx ncp-doctor audit --fail-under 70  # 종합 점수가 70 미만이면 종료 코드 1 (CI용)
npx ncp-doctor explain acg-open-admin-port
npx ncp-doctor rules
npx ncp-doctor mcp                    # stdio MCP 서버 (Cursor·Claude가 붙음)
```

| 환경 변수 | 설명 |
| --- | --- |
| `NCP_ACCESS_KEY`, `NCP_SECRET_KEY` | API 키. 명령행 인자로는 받지 않습니다. 셸 환경 변수, `~/.ncp-doctor/.env`, 프로젝트 `.env` 순으로 읽습니다. |
| `NCP_REGION` | 리전 코드, 기본 `KR` (`--region`으로도 지정 가능) |
| `NCP_DOCTOR_MOCK=1` | 내장 목업 데이터로 실행 (`--mock`과 같음) |

종료 코드: `0` 정상, `1` `--fail-under` 미달, `2` 설정·권한·네트워크 오류.

## MCP 서버

`ncp-doctor-mcp`는 MCP 2025-11-25 스타일의 stdio 서버입니다. 도구·리소스·프롬프트가 있고, 도구는 `outputSchema` + `structuredContent`를 돌려줍니다. 모든 도구에 `readOnlyHint: true`가 붙어 있습니다.

| 종류 | 이름 |
| --- | --- |
| 도구 | `ncp_cost_summary`, `ncp_audit`, `ncp_explain_finding` |
| 리소스 | `ncp-doctor://setup`, `ncp-doctor://rules`, `ncp-doctor://report/latest`, `ncp-doctor://finding/{id}` |
| 프롬프트 | `audit-ncp-account`, `fix-critical-findings`, `explain-ncp-finding` |

공식 레지스트리용 메타데이터는 [`server.json`](server.json)입니다. 아직 npm 배포 전이라 `npx -y ncp-doctor-mcp`는 클론 빌드 경로를 쓰세요.

## GitHub Action (주간 점검 → Slack)

[`.github/workflows/weekly-audit.yml`](.github/workflows/weekly-audit.yml)이 매주 월요일 09:00(KST)에 점검하고, 마크다운 리포트를 Slack Incoming Webhook으로 보내며, 리포트를 Actions 요약과 아티팩트로 남깁니다. 저장소 Secrets에 다음을 등록하세요.

- `NCP_ACCESS_KEY`, `NCP_SECRET_KEY`: 읽기 전용 서브 계정 키
- `SLACK_WEBHOOK_URL`: `https://hooks.slack.com/services/...`

다른 저장소에서는 composite action으로 쓸 수 있습니다.

```yaml
- uses: sopo9909/ncp-doctor@v0
  with:
    ncp-access-key: ${{ secrets.NCP_ACCESS_KEY }}
    ncp-secret-key: ${{ secrets.NCP_SECRET_KEY }}
    slack-webhook-url: ${{ secrets.SLACK_WEBHOOK_URL }}
    fail-under: 60
```

Slack 전송만 따로 하려면 `SLACK_WEBHOOK_URL=... npx ncp-doctor slack report.md`를 실행하세요. Slack `markdown` 블록 한도(12,000자)를 넘으면 앞부분만 보내고 전체 리포트 링크를 붙입니다.

## 안전 장치

- **읽기 전용 강제.** 모든 요청은 허용 목록을 통과해야 나갑니다. NCP의 액션형 API는 `GET`으로도 생성·삭제가 되기 때문에 메서드가 아니라 **액션 이름이 `get`으로 시작하는지**를 검사합니다. 예외는 조회용 POST인 Cloud Insight `data/query` 하나입니다. Object Storage는 `ListBuckets`, `GetBucketAcl` 명령만 import합니다. 테스트가 이 두 가지를 모두 확인합니다.
- **키 비노출.** 키는 `NCP_ACCESS_KEY`, `NCP_SECRET_KEY`에서만 읽습니다. 키 객체는 `JSON.stringify`, `console.log`, 문자열 변환에서 `***`로 보이고, 모든 오류 메시지는 키 값과 서명 헤더를 `***`로 가린 뒤 출력합니다. 서브 계정 키는 `ncp_****0001`처럼 가려서 표시합니다. 서버 오류 응답에 키가 그대로 담겨 와도 출력에 나오지 않는지 테스트로 확인합니다.
- **최소 권한.** 메인 계정 키 대신 점검 전용 서브 계정을 만들고 조회 권한만 주세요. 필요한 조회 범위는 Server(VPC), Billing(비용), Cloud Insight, Sub Account, Object Storage입니다. 일부 권한이 없으면 해당 규칙만 "건너뜀"으로 표시됩니다.

## 개발

NCP 계정 없이 개발할 수 있도록 실제 API 응답 형식을 따른 목업 fixture를 [`packages/core/fixtures/mock-account`](packages/core/fixtures/mock-account)에 두었습니다.

```bash
npm install
npm test            # vitest 단위·통합 테스트
npm run build
npm run typecheck
npm run audit:mock  # 빌드된 CLI로 목업 점검
```

```text
packages/core   @ncp-doctor/core  서명 클라이언트(HMAC-SHA256, x-ncp-apigw-signature-v2), 수집기, 규칙, 점수, 리포트
packages/cli    ncp-doctor        CLI
packages/mcp    ncp-doctor-mcp    MCP 서버 (@modelcontextprotocol/sdk)
```

새 규칙은 `packages/core/src/rules/<id>.ts`에 `Rule`(id·분류·심각도·설명·고치는 방법·`check`)을 하나 만들고 `rules/index.ts`에 등록한 뒤, `packages/core/test/rules/<id>.test.ts`와 fixture를 추가하면 됩니다.

## 라이선스

MIT
