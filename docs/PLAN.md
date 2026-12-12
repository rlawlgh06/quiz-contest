# 구현 계획 — 공정한 온라인 퀴즈 대회 웹 앱

- 작성: 2026-12-12
- 설계: `docs/DESIGN.md` · 요구: `docs/PRD.md` · 규칙 원문: `docs/기말 과제 공고 261126.md`, `docs/공고-261204-보완.md`
- 마감: 2026-12-14 23:59 (남은 시간 약 2일)

**목표:** 채점 프로그램이 표지만으로 조작할 수 있고, 규칙을 어기는 요청이 서버와 DB 양쪽에서 막히는 퀴즈 대회 앱을 배포한다.

**방식:** Next.js(App Router) 서버 라우트가 사용자 토큰으로 Supabase 에 질의한다. 서버가 1차, RLS 가 2차로 막는다.

**기술:** Next.js 15 · TypeScript · Supabase(Auth + Postgres + RLS) · Vercel · 오픈라우터

## 전체 제약 (모든 작업에 적용)

- `data-testid` 이름은 공고 2.6절 44개를 **한 글자도 바꾸지 않는다.**
- 테이블은 모두 `qz_` 접두사. 공고 2.7.3항의 테이블·열 이름은 그대로.
- 제한 시간 **300초**, 대회 길이 **6분~24시간**, 승인 문항 **5~20개**, 정답 공개 **종료 시각 + 5분**.
- 시각 판정은 서버 시각. 입력 칸의 값은 **한국 시각(KST)** 으로 읽는다.
- `result` 첫 낱말: 제출 / 지각 / 막힘 / 실패.
- 키(`SUPABASE_SECRET_KEY`, `OPENROUTER_API_KEY`)는 서버 전용. `NEXT_PUBLIC_` 금지.
- 화면 아래 `build-sha` 와 `submitter`(**1936 김지호**)는 로그인 전에도 보인다.
- 작업마다 끝내고 커밋한다. **틀린 것을 찾으면 고치기 전에 먼저 커밋한다.**

## 시험 방침 (2일 안에 지킬 수 있는 선)

전면 TDD 는 시간상 불가능하다. 대신 다음으로 나눈다.

- **단위 시험(Vitest)**: 입출력이 분명한 순수 함수만 — 점수·경과 시간·지각 판정, 섞기와 되돌리기, KST 파싱, 승인 4조건 검사, 동순위 계산. 이 다섯이 틀리면 규칙 준수 20건이 통째로 무너진다.
- **실제 조작 확인(Playwright MCP + 직접 요청)**: 화면 흐름과 RLS. 공고가 요구하는 증거도 여기서 나온다.
- 단위 시험은 **시험을 먼저 쓰고 실패를 확인한 뒤** 구현한다.

## 눈여겨볼 입력 (어느 작업도 그냥은 시험하지 않는 것)

1. **제한 시간이 지나고 15초 뒤의 제출** — 채점 프로그램이 실제로 하는 동작. 화면이 살아 있고, 접수되고, 「지각」이 나와야 한다. → Task 8
2. **채점 프로그램이 넣는 `2026-12-15T09:00`** — 브라우저 시간대와 무관하게 KST 로 읽혀야 한다. → Task 4
3. **대회 50개** — 목록이 한 화면에 전부 나와야 한다. 기본 `limit` 에 걸리면 안 된다. → Task 3
4. **같은 응시 시작 요청 2개 동시** — `unique` 제약이 막아야 한다. → Task 7
5. **로그인하지 않은 채 정답·남의 답안을 직접 요청** — 빈 결과여야 한다. → Task 10

---

## 파일 구조

```
app/
  layout.tsx                 공통 틀, 화면 아래 build-sha · submitter
  page.tsx                   첫 화면: 로그인 칸 · 대회 목록 전체
  login/page.tsx             /login (로그인 칸을 첫 화면과 공유)
  role/page.tsx              첫 로그인 뒤 역할 선택
  contests/new/page.tsx      대회 개최
  contests/[id]/page.tsx     대회 화면 (역할에 따라 다름)
  contests/[id]/attempt/page.tsx  응시 화면
  api/...                    쓰기 라우트 9개 (DESIGN 4장)
lib/
  supabase/server.ts         사용자 토큰으로 만드는 서버 클라이언트
  supabase/admin.ts          secret 키 (채점 계정 스크립트 전용)
  scoring.ts                 점수 · 경과 시간 · 지각 · 동순위
  shuffle.ts                 섞기와 되돌리기
  kst.ts                     한국 시각 파싱
  approval.ts                승인 4조건 검사
db/
  schema.sql                 마감 판 DB 정의 (마지막에 내보냄)
  migrations/*.sql           적용한 SQL 조각
scripts/
  seed-graders.ts            채점용 계정 5개 생성 (1회성)
tests/
  *.test.ts                  단위 시험
```

---

## Task 1 — 프로젝트와 배포 경로 확보

가장 먼저 **배포가 되는 상태**를 만든다. 마지막 날에 배포가 안 되는 것이 제일 위험하다.

**파일:** `package.json`, `app/layout.tsx`, `app/page.tsx`, `lib/supabase/server.ts`

- [ ] `npx create-next-app@latest . --typescript --app --no-src-dir`
- [ ] `@supabase/supabase-js`, `@supabase/ssr` 설치
- [ ] `app/layout.tsx` 아래쪽에 `build-sha`(`NEXT_PUBLIC_VERCEL_GIT_COMMIT_SHA` 앞 7자리)와 `submitter`(`1936 김지호`) 고정 표시
- [ ] 로컬에서 `npm run dev` 로 뜨는지 확인
- [ ] 커밋 → GitHub push → Vercel 에 저장소 연결 → 환경 변수 4개 등록 → Production 배포
- [ ] **배포 주소를 열어 화면 아래 두 표지가 보이는지 눈으로 확인하고 캡처**

**끝난 상태:** 배포 주소가 생기고, 로그인 전 첫 화면에 `build-sha` 와 `submitter` 가 보인다.

## Task 2 — 순수 함수 5개 (시험 먼저)

화면 없이 혼자 돌아가는 부분을 먼저 못박는다. 규칙 준수 20건이 여기에 달려 있다.

**파일:** `lib/scoring.ts`, `lib/shuffle.ts`, `lib/kst.ts`, `lib/approval.ts`, `tests/*.test.ts`

**내보내는 것 (뒤 작업이 그대로 쓴다):**

```ts
elapsedSeconds(startedAt: Date, submittedAt: Date): number   // 초, 버림
isLate(elapsed: number): boolean                              // elapsed > 300
scoreOf(responses, correct, late: boolean): number            // late 면 0
rankRows(rows: {score, elapsed}[]): number[]                  // 동순위, 다음은 건너뜀
shuffleAttempt(questionIds, seed): {questionOrder, choiceOrder}
toOriginalChoice(choiceOrder, questionId, shownPosition): number
parseKst(value: string): Date        // '2026-12-15T09:00' 과 '...+09:00' 둘 다
checkApproval(q, sourceText): {ok: boolean, reason?: string}
```

- [ ] **시험 먼저.** 아래 값을 그대로 쓴다.
  - `elapsedSeconds`: 300.9초 차이 → `300`
  - `isLate(300)` → `false`, `isLate(301)` → `true`
  - `scoreOf(..., late=true)` → `0`
  - `rankRows([{5,10},{5,10},{4,20}])` → `[1,1,3]`
  - `parseKst('2026-12-15T09:00')` → UTC 로 `2026-12-15T00:00Z`
  - `checkApproval`: 본문에 「가장」이 있고 기준이 비면 실패 / 근거 문장이 자료에 없으면 실패 / 출처가 비면 실패 / 선택지 중복이면 실패
  - `toOriginalChoice`: 섞은 뒤 고른 자리가 원래 번호로 돌아오는지
- [ ] `npx vitest run` 으로 **실패를 먼저 확인**
- [ ] 구현
- [ ] `npx vitest run` 통과 확인 → 출력 그대로 보관 (보고서 증거)
- [ ] 커밋

## Task 3 — DB 스키마와 RLS

**파일:** `db/migrations/001_tables.sql`, `002_rls.sql`, `003_functions.sql`

- [ ] 테이블 5개 생성 (DESIGN 2장 그대로: CHECK 제약, `unique (contest_id, player_id)` 포함)
- [ ] 뷰 3개: `qz_questions_public`, `qz_answers_public`, `qz_leaderboard`
- [ ] 모든 표에 RLS 켜고 DESIGN 3장의 정책 적용. **`qz_attempts` 에 UPDATE 정책을 만들지 않는다.**
- [ ] 승인 트리거 `qz_check_approval`, 함수 `qz_leave`, `qz_submit`
- [ ] `anon` 에게 `qz_contests`, `qz_leaderboard`, `qz_questions_public` SELECT 만 부여
- [ ] **Supabase MCP 로 테이블과 정책을 읽어 확인하고 그 대화 화면을 캡처** (공고 3.3절 4번 필수 증거)
- [ ] 커밋

## Task 4 — 로그인과 역할

**파일:** `app/login/page.tsx`, `app/role/page.tsx`, `app/api/profile/role/route.ts`, `scripts/seed-graders.ts`

- [ ] 이메일·비밀번호 로그인: `login-email`, `login-password`, `login-submit`
- [ ] 깃허브 로그인: `login-github` → 깃허브 인증 → **배포 주소로 복귀**
- [ ] `logout`
- [ ] 프로필이 없는 사용자는 `/role` 로 보내 역할을 한 번 고르게 하고 `qz_profiles` 에 INSERT
- [ ] `scripts/seed-graders.ts`: secret 키로 채점용 계정 5개 생성 (이메일 확인 없이 바로 로그인, `display_name` 과 `role` 지정) — 값은 `secrets/채점계정.md`
- [ ] **눈여겨볼 입력 2**: `parseKst` 가 쓰이는 대회 저장을 Task 5 에서 시험하되, 여기서 서버 시간대 설정(`TZ`)이 KST 판정을 흔들지 않는지 확인
- [ ] 채점용 계정 5개로 실제 로그인해 보고 결과 캡처
- [ ] 커밋

## Task 5 — 첫 화면과 대회 개최

**파일:** `app/page.tsx`, `app/contests/new/page.tsx`, `app/api/contests/route.ts`

- [ ] 첫 화면 대회 목록: 시작 전·진행 중·끝난 대회를 **전부**, `limit` 없음, 쪽 나누기 없음. 대회마다 `contest-link`
- [ ] `contest-new` 링크
- [ ] 개최 화면: `contest-title`, `contest-starts`, `contest-ends`, `contest-save`
- [ ] 저장 라우트: 역할 확인 → `parseKst` → 길이 6분~24시간 검사 → INSERT
- [ ] **눈여겨볼 입력 2**: `2026-12-15T09:00` 을 넣고 DB 에 `2026-12-15T00:00Z` 로 들어가는지 직접 확인
- [ ] **눈여겨볼 입력 3**: 대회 50개를 넣고 첫 화면에 50개가 다 보이는지 확인
- [ ] 커밋

## Task 6 — 자료·문항·승인

**파일:** `app/contests/[id]/page.tsx`, `app/api/contests/[id]/source/route.ts`, `questions/route.ts`, `app/api/questions/[id]/approve/route.ts`

- [ ] 자료 칸 `source-text` 와 `source-save`
- [ ] 문항 양식: `question-body`, `question-choice-1`~`4`, `question-correct`, `question-criterion`, `question-evidence`, `question-evidence-source`, `question-save`
- [ ] 초안 카드: **본문이 글자로 보이고** 그 카드 안에 `question-approve` 1개. 승인된 문항에는 붙이지 않는다
- [ ] 승인 라우트: `checkApproval` → 실패면 `result` 에 「막힘: 사유」
- [ ] 시작 시각이 지난 대회는 저장·승인·승인 취소가 모두 막히는지 확인
- [ ] 커밋

## Task 7 — AI 초안

**파일:** `app/api/contests/[id]/ai-draft/route.ts`

- [ ] `ai-draft` 단추 → `source-text` 의 자료로 오픈라우터 호출 → 초안 저장(`approved = false`)
- [ ] 실패 시 `result` 에 「실패」 + 손으로 넣는 칸 안내. 앱이 멈추지 않는다
- [ ] **키를 일부러 틀리게 해서 실패 경로를 실제로 확인**하고 캡처
- [ ] 커밋

## Task 8 — 응시

**파일:** `app/contests/[id]/attempt/page.tsx`, `app/api/contests/[id]/attempt/route.ts`, `app/api/attempts/[id]/leave/route.ts`

- [ ] `start-attempt`: 진행 중 · 출제자 아님 · 승인 문항 5~20 · 기존 응시 없음 확인 후 `shuffleAttempt` 결과와 함께 INSERT
- [ ] 이미 응시가 있으면 이어 푸는 단추(표지 없음)
- [ ] 응시 화면: `attempt-question` **전체를 한 화면에**, `answer-choice` 는 각 문항 요소 **안에**
- [ ] 이탈: `visibilitychange` → `qz_leave` 호출. **숫자를 보내지 않는다.** 화면에 자기 횟수 표시
- [ ] **눈여겨볼 입력 4**: 응시 시작 요청을 동시에 2개 보내 하나만 성공하는지 확인
- [ ] 커밋

## Task 9 — 제출·내 답안·순위표

**파일:** `app/api/attempts/[id]/submit/route.ts`, 대회 화면의 내 답안·순위표 영역

- [ ] `submit-answers` → `qz_submit` → `result` 에 「제출」 또는 「지각」
- [ ] `my-answers`, `my-score`, `my-answer-row`, `my-choice`, `correct-choice`
      — 공개 시각 전에는 정답·맞고 틀림이 **DOM 에도** 없어야 한다
- [ ] `leaderboard-row` 와 `rank`·`name`·`score`·`elapsed` (**숫자만**, 「3점」 금지)
- [ ] `leave-count` 가 보이는 출제자 응시 목록
- [ ] **눈여겨볼 입력 1**: 응시 시작 → 315초 기다림 → 응시 화면에서 답을 고르고 제출 → 접수되고 「지각」이 나오고 순위표에 없는지 확인
- [ ] 로그아웃 상태로 순위표가 보이는지 확인
- [ ] 커밋

## Task 10 — 허점 시험

**파일:** 시험 기록은 `report/증거/` 에

- [ ] `표지점검` 명령어를 화면마다 실행하고 출력 보관
- [ ] `규칙점검` 명령어로 규칙 22항목을 실제 요청으로 시험
- [ ] `허점검토` 서브에이전트 실행 → 지적마다 **직접 요청을 보내 확인**
- [ ] **눈여겨볼 입력 5**: 로그인 없이 정답·남의 답안을 직접 요청해 빈 결과인지 확인
- [ ] 런타임 코드에서 secret 키를 읽는 곳이 없는지 `git grep` 으로 확인
- [ ] **클로드에게 시켜 Supabase MCP 로 접근 설정을 바꾼 대화 화면 캡처** (공고 3.3절 4번 필수 증거)
- [ ] 찾은 것마다 `증거수집` 스킬 순서대로: 고치기 전 커밋 → 증거 → 고친 커밋

## Task 11 — 마감 작업

- [ ] `db/schema.sql` 내보내기 (테이블·제약·정책)
- [ ] `README.md`: 앱 주소, 역할별 쓰는 법, 접근 제한 방식(7장+8장 병행), 더한 열
- [ ] `docs/TEST-PLAN.md` 커밋 (없으면 보고서 3점 감점)
- [ ] 보고서 PDF 를 `report/` 에 두고 커밋
- [ ] `git tag final` → `git push origin main --tags`
- [ ] `git clone . ../제출용` → `tar -a -c -f ..\2601936_저장소.zip -C ..\제출용 .`
- [ ] `tar -tf ..\2601936_저장소.zip | Select-String '.git/HEAD'` 로 `.git` 확인
- [ ] 세션 대화 기록 내보내 `2601936_대화기록.zip` 으로 묶기 (**모든 작업을 마친 뒤**)
- [ ] e-class 제출: 직접 작성 3줄 순서대로 + 첨부 3개
- [ ] 마감 뒤 12/15 08:00 까지 저장소 공개 전환, 12/15~16 DB 깨어 있는지 확인

---

## 순서를 바꾸면 안 되는 것

- **Task 1 을 먼저** 한다. 배포 경로가 마지막 날에 막히면 손쓸 수 없다.
- **Task 3 의 RLS 를 Task 5~9 보다 먼저** 적용한다. 나중에 켜면 그동안 만든 화면이 전부 안 돌아간다.
- **Task 10 은 Task 9 다음**이다. 공고 3.1.1항: 관련 기본 기능이 동작할 때만 막은 것으로 인정한다.
- **대화 기록 내보내기는 맨 마지막**이다. 내보낸 뒤 한 작업은 zip 에 안 들어간다.

## 시간이 모자라면 버릴 순서

1. AI 초안의 품질 (공고가 채점하지 않음)
2. 화면 꾸미기
3. 단위 시험 중 `rankRows` 외의 것 — 단, 점수·지각 판정은 버리지 않는다
4. **버리면 안 되는 것:** 표지 44개, 채점용 계정 5개, `submitter`, RLS, `db/schema.sql`, `README.md`, 보고서
