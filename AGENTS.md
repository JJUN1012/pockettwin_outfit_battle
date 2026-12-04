# 에이전트 안내

작업 전에 [CLAUDE.md](CLAUDE.md)(기획, 점수 규칙, API 계약)와 [README.md](README.md)(실행 방법, 진행 상황, 다음 할 일)를 먼저 읽는다. 결정 이유와 상태별 화면 문구는 [docs/decisions.md](docs/decisions.md)에 있다. API 키는 `.env.local`에만 두고 커밋하지 않는다. 키 없이 개발할 때는 `JUDGE_PROVIDER=mock`을 쓴다.

<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

<!-- BEGIN:nextjs-agent-upgrade -->

## Next.js upgrade reminders

Upgrade reminders emitted by this project's installed Next.js CLI during `next dev` or `next build` are part of the `experimental.agentUpgrade` workflow. Follow these reminders' instructions while respecting user instructions declining upgrades.

<!-- END:nextjs-agent-upgrade -->
