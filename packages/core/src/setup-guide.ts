export const KEY_GUIDE_URL = 'https://guide.ncloud-docs.com/docs/identity-access-login-subaccount';
export const AUTHKEY_CONSOLE_URL = 'https://www.ncloud.com/mypage/manage/authkey';

export const SETUP_MARKDOWN = `# ncp-doctor 시작하기

읽기 전용입니다. 서버를 끄거나 리소스를 지우지 않습니다.

## 1. 키 만들기 (5분)

1. [서브 계정 가이드](${KEY_GUIDE_URL})를 보고 **점검 전용 서브 계정**을 만듭니다. 메인 계정 키는 쓰지 마세요.
2. 그 계정에 조회 권한만 줍니다.
   - Server (VPC): 서버·공인 IP·스토리지·스냅샷·ACG 조회
   - Billing: 이용 금액 조회
   - Cloud Insight: 메트릭 조회
   - Sub Account: 서브 계정·Access Key 조회
   - Object Storage: 버킷 목록·ACL 조회
3. **그 서브 계정**에서 Access Key를 발급합니다. 메인 계정 [인증키 관리](${AUTHKEY_CONSOLE_URL})는 쓰지 마세요.

## 2. 키 넣기

저장소를 클론해 \`npm install && npm run build\` 한 뒤:

\`\`\`bash
npx ncp-doctor init
\`\`\`

\`~/.ncp-doctor/.env\`와 \`~/.cursor/mcp.json\`이 만들어집니다. 키를 넣고 저장하세요. **채팅·mcp.json·git에 키를 붙이지 마세요.**

## 3. 확인

\`\`\`bash
npx ncp-doctor audit --mock    # 계정 없이 예시
npx ncp-doctor audit           # 실계정
\`\`\`

키가 없거나 전부 거부되면 점수를 만들지 않고 종료합니다. 일부 권한만 없으면 해당 규칙만 "건너뜀"입니다.
`;
