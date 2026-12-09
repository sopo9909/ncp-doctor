# MCPB (미공개)

이 폴더는 **아직 배포되는 MCPB 번들이 아닙니다.** `server/index.js`도 없고, `npx ncp-doctor-mcp` npm 패키지도 게시되지 않았습니다. `manifest.json`은 불완전한 스텁입니다. 설치 경로로 쓰지 마세요.

설치는 저장소를 클론하고 빌드한 뒤, `ncp-doctor init`이 출력하는 Cursor `node` 경로를 쓰세요.

```bash
git clone https://github.com/sopo9909/ncp-doctor
cd ncp-doctor
npm ci && npm run build
node packages/cli/dist/index.js init
```

MCP stdio는 `~/.ncp-doctor/.env`를 스스로 읽습니다. `envFile`은 필요 없습니다.

---

This directory is **not a published MCPB bundle**. Clone, build, then use the Cursor `node` path from `ncp-doctor init`. Do not install via `npx ncp-doctor-mcp`.
