# 사례개념화 보드 (가칭)

상담자용 심리평가 통합 보드. 개발 원칙과 로드맵은 `CLAUDE.md` 참고.

## 시작
1. `npm install`
2. `npm run dev` → 데모 모드(샘플 사례)로 바로 실행
3. Supabase 연결: 만세력과 **다른** 새 프로젝트 생성 → `.env.example`을 `.env`로 복사해 값 입력
   → `supabase link` 후 `supabase db push` (supabase/migrations 전체 적용)
4. Supabase Authentication → URL Configuration 의 Site URL 을 배포 주소로 설정 (가입 확인 메일 링크용)
5. Cloudflare: Settings → Build → **Build variables** 에 `VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY` 추가 (빌드 시점에 들어가므로 런타임 변수가 아님)
6. 배포: GitHub `main` 푸시 → Cloudflare Workers 자동배포 (build `npm run build`, deploy `npx wrangler deploy`, 설정 `wrangler.jsonc`)

## Claude Code로 이어가기
프로젝트 폴더에서 `claude` 실행 후: "CLAUDE.md 로드맵 1단계 진행해줘"
