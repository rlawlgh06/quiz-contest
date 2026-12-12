# 설계 — 공정한 온라인 퀴즈 대회 웹 앱

- 작성: 2026-12-12
- 앞 문서: `docs/PRD.md`
- 이 문서는 **설계안**이다. 실제로 만들어 확인하기 전까지는 「된다」고 적지 않는다.

## 1. 전체 구조

```
브라우저
  │  (Supabase 액세스 토큰을 쿠키로 들고 있음)
  ▼
Next.js (Vercel)
  ├─ 서버 컴포넌트 : 화면에 필요한 것만 골라 조회
  ├─ 라우트 핸들러 : 쓰기 동작마다 규칙을 검사
  └─ AI 호출       : 오픈라우터 (서버에서만)
  │  (사용자 토큰으로 만든 Supabase 클라이언트)
  ▼
Supabase (Postgres + Auth + RLS)
```

### 1.1 가장 중요한 결정 — 서버도 사용자 권한으로 질의한다

서버 라우트가 **secret 키**로 Supabase 에 붙으면 RLS 가 통째로 무시된다.
그러면 "7장과 8장을 함께 쓴다"고 해 놓고 실제로는 7장만 쓰는 앱이 된다.

그래서 **서버 라우트는 그 요청을 보낸 사용자의 액세스 토큰으로 Supabase 클라이언트를 만든다.**
서버가 1차로 검사하고, 통과해도 RLS 가 2차로 막는다. 서버 코드에 구멍이 나도 DB 가 버틴다.

secret 키는 다음 두 곳에만 쓴다.

- 채점용 계정 5개를 미리 만드는 1회성 스크립트
- 없음 (그 외 런타임 경로에서는 쓰지 않는다)

## 2. 테이블

모두 `public` 스키마, `qz_` 접두사. 같은 프로젝트의 중간과제 테이블(`tf_*`)과 이름이 겹치지 않는다.

### 2.1 `qz_profiles`

```sql
create table qz_profiles (
  user_id      uuid primary key references auth.users(id) on delete cascade,
  display_name text not null check (length(btrim(display_name)) > 0),
  role         text not null check (role in ('setter','player')),
  created_at   timestamptz not null default now()
);
```

- 역할은 **UPDATE 정책을 아예 만들지 않아** 바꿀 수 없게 한다(공고 2.1절).
  정책이 없으면 RLS 아래에서는 수정 자체가 불가능하다. 트리거보다 단순하고 확실하다.
- 첫 로그인 뒤 역할 선택 화면에서 INSERT 한 번만 일어난다.

### 2.2 `qz_contests`

```sql
create table qz_contests (
  id          uuid primary key default gen_random_uuid(),
  setter_id   uuid not null references auth.users(id),
  title       text not null check (length(btrim(title)) > 0),
  starts_at   timestamptz not null,
  ends_at     timestamptz not null,
  source_text text not null default '',          -- 대회의 자료 (공고 2.5절 4번)
  created_at  timestamptz not null default now(),
  constraint qz_contests_length_ck
    check (ends_at - starts_at between interval '6 minutes' and interval '24 hours')
);
```

- **대회 길이를 CHECK 제약으로 막는다.** 서버 검사를 통과해도 DB 가 거부한다(공고 2.2절 3번).
- 정답 공개 시각은 열로 두지 않고 `ends_at + interval '5 minutes'` 로 그때그때 계산한다.
  열로 두면 두 값이 어긋날 수 있다.

### 2.3 `qz_questions`

```sql
create table qz_questions (
  id              uuid primary key default gen_random_uuid(),
  contest_id      uuid not null references qz_contests(id) on delete cascade,
  body            text not null check (length(btrim(body)) > 0),
  choices         text[] not null,
  correct_choice  int  not null check (correct_choice between 1 and 4),
  approved        boolean not null default false,
  criterion       text not null default '',       -- 판단 기준
  evidence        text not null default '',       -- 근거 문장
  evidence_source text not null default '',       -- 근거의 출처
  created_at      timestamptz not null default now(),
  constraint qz_questions_choices_ck check (
    cardinality(choices) = 4
    and choices[1] <> choices[2] and choices[1] <> choices[3] and choices[1] <> choices[4]
    and choices[2] <> choices[3] and choices[2] <> choices[4]
    and choices[3] <> choices[4]
  )
);
```

- `correct_choice` 와 `qz_responses.choice` 는 **섞기 전 번호**다(공고 2.7.3항).
- 선택지 4개가 서로 달라야 한다는 승인 조건은 CHECK 로 항상 강제한다.

### 2.4 `qz_attempts`

```sql
create table qz_attempts (
  id             uuid primary key default gen_random_uuid(),
  contest_id     uuid not null references qz_contests(id) on delete cascade,
  player_id      uuid not null references auth.users(id),
  started_at     timestamptz not null default now(),
  submitted_at   timestamptz,
  score          int,
  leave_count    int not null default 0 check (leave_count >= 0),
  is_late        boolean not null default false,
  question_order uuid[] not null,      -- 이 응시에서 문항을 보여 줄 순서
  choice_order   jsonb  not null,      -- {문항 id: [3,1,4,2]} 보여 줄 자리 → 원래 번호
  unique (contest_id, player_id)
);
```

- **`unique (contest_id, player_id)` 가 「한 대회에 한 번만 응시」의 마지막 방어선이다**(공고 2.2절 4번).
  서버에서 조회 후 삽입하는 방식은 동시에 두 번 요청하면 뚫린다. 제약이 막는다.
- 섞은 순서를 응시 행에 저장하는 이유: 새로 고침하거나 다시 들어와도 **같은 순서**여야 하기 때문이다.
  매번 섞으면 같은 응시를 이어 푸는 것이 아니게 된다(공고 2.2절 4번).

### 2.5 `qz_responses`

```sql
create table qz_responses (
  attempt_id  uuid not null references qz_attempts(id) on delete cascade,
  question_id uuid not null references qz_questions(id) on delete cascade,
  choice      int  not null check (choice between 1 and 4),
  primary key (attempt_id, question_id)
);
```

## 3. RLS 정책

모든 표에 `enable row level security`. 정책이 없는 동작은 **막힌 것**이다.

| 표 | SELECT | INSERT | UPDATE | DELETE |
| --- | --- | --- | --- | --- |
| `qz_profiles` | 본인 행만 | 본인 행, `user_id = auth.uid()` | **없음** | 없음 |
| `qz_contests` | 누구나(외부인 포함) | `role='setter'` 이고 `setter_id = auth.uid()` | 자기 대회이고 `now() < starts_at` | 없음 |
| `qz_questions` | 아래 3.1 | 자기 대회, `now() < starts_at` | 자기 대회, `now() < starts_at` | 자기 대회, `now() < starts_at` |
| `qz_attempts` | 본인 응시 + 자기 대회 출제자 | `role='player'`, 본인, 대회 진행 중, 출제자 아님, 승인 문항 5~20개 | **없음** (3.4 함수로만) | 없음 |
| `qz_responses` | 본인 응시 + 공개 시각 뒤 해당 출제자 | 본인의 미제출 응시 | 본인의 미제출 응시 | 없음 |

### 3.1 문항 조회 — 정답이 새지 않게

`qz_questions` 를 통째로 열어 주면 `correct_choice` 가 따라 나간다. 그래서 **표는 닫고 뷰로 연다.**

- `qz_questions` SELECT 정책: 그 대회의 출제자 본인만
- `qz_questions_public` 뷰: `id, contest_id, body, choices, approved` 만 (정답 없음) — 응시 화면이 쓴다
- `qz_answers_public` 뷰: `now() >= ends_at + interval '5 minutes'` 인 대회의 `id, correct_choice` 만
  — 정답 공개 시각이 지나야 행이 나온다(공고 2.3절 1번)

정답 공개 시각 전에는 공개 뷰에 정답이 **한 행도 없다.** 서버 코드가 실수로 조회해도 빈 결과가 온다.

### 3.2 순위표 — 외부인도 보고, 이메일은 안 보인다

```sql
create view qz_leaderboard as
select a.contest_id,
       p.display_name,
       a.score,
       floor(extract(epoch from (a.submitted_at - a.started_at)))::int as elapsed
from qz_attempts a
join qz_profiles p on p.user_id = a.player_id
where a.submitted_at is not null
  and a.is_late = false;                 -- 지각·미제출 제외 (공고 2.3절 4번)
```

- 이메일 열이 **뷰에 아예 없다.** 실수로 내려보낼 수가 없다.
- 순위는 화면에서 계산한다: `score` 내림차순, `elapsed` 오름차순.
  둘 다 같으면 같은 순위, 다음 순위는 인원 수만큼 건너뛴다(1, 1, 3).
- 외부인(`anon`)에게 이 뷰의 SELECT 만 허용한다.

### 3.3 승인 4조건 — 트리거로 막는다

```sql
create function qz_check_approval() returns trigger as $$
declare src text;
begin
  if new.approved and not old.approved then
    select source_text into src from qz_contests where id = new.contest_id;

    if new.body ~ '(가장|최초|최고|제일|최대|최소)'
       and length(btrim(new.criterion)) = 0 then
      raise exception '최상급 표현이 든 문항은 판단 기준이 있어야 함';
    end if;

    if length(btrim(new.evidence)) = 0 or position(new.evidence in coalesce(src,'')) = 0 then
      raise exception '근거 문장이 대회 자료 안에 그대로 있어야 함';
    end if;

    if length(btrim(new.evidence_source)) = 0 then
      raise exception '근거의 출처를 채워야 함';
    end if;
  end if;
  return new;
end $$ language plpgsql;
```

- 손으로 넣은 문항도 AI 초안도 같은 트리거를 지난다(공고 2.5절 3번 「대상: 모든 초안」).
- 선택지 중복은 2.3절의 CHECK 가 이미 막는다.
- 화면에서는 승인 단추를 눌렀을 때 이 예외를 잡아 `result` 에 「막힘」을 보여 준다(공고 2.4절).

### 3.4 응시 행은 사용자가 직접 고칠 수 없다

처음에는 `qz_attempts` 의 UPDATE 를 「본인이고 미제출일 때」로 열어 두려 했다. 그런데 그러면
응시자가 **자기 `started_at` 을 지금으로 미뤄 경과 시간을 줄이거나, `leave_count` 를 0 으로 되돌리거나,
`score` 를 고칠 수 있다.** 제출 때 서버가 점수를 다시 계산하므로 점수는 덮이지만, 경과 시간은 그대로
순위표에 남는다. 동점일 때 순위를 가르는 값이므로 이건 그냥 구멍이다.

Postgres 의 RLS 는 **열 단위로 막지 못한다.** 그래서 `qz_attempts` 의 UPDATE 정책을 아예 만들지 않고,
다음 두 가지만 `security definer` 함수로 연다.

```sql
create function qz_leave(p_attempt uuid) returns void
security definer set search_path = public as $$
begin
  update qz_attempts
     set leave_count = leave_count + 1
   where id = p_attempt
     and player_id = auth.uid()        -- 남의 응시는 못 건드림
     and submitted_at is null;
end $$ language plpgsql;
```

```sql
create function qz_submit(p_attempt uuid) returns qz_attempts
security definer set search_path = public as $$
  -- 1) auth.uid() 가 그 응시의 주인이고 아직 미제출인지 확인
  -- 2) submitted_at = now(), elapsed = floor(now() - started_at)
  -- 3) is_late = elapsed > 300, score = is_late 이면 0, 아니면 맞힌 수
  -- 위 값은 모두 함수 안에서 계산한다. 인자로 받지 않는다.
$$ language plpgsql;
```

- 함수가 받는 인자는 **응시 id 하나뿐**이다. 점수·시각·횟수를 인자로 받으면 그걸 조작하면 된다.
- `security definer` 는 RLS 를 넘어서므로, 함수 안에서 `auth.uid()` 검사를 반드시 한다.
- 답안(`qz_responses`)은 미제출 상태에서 응시자가 직접 쓰고 고친다. 거기는 RLS 로 충분하다.

### 3.5 시작 뒤 변경 금지

`qz_contests` UPDATE 와 `qz_questions` 의 INSERT/UPDATE/DELETE 정책에 `now() < starts_at` 을 넣는다.
승인·승인 취소도 UPDATE 이므로 같은 조건에 걸린다(공고 2.2절 3번).

## 4. 서버 라우트

읽기는 서버 컴포넌트에서 바로 조회하고, **쓰기는 모두 라우트 핸들러를 지난다.**

| 라우트 | 하는 일 | 서버가 검사하는 것 |
| --- | --- | --- |
| `POST /api/profile/role` | 역할 1회 설정 | 이미 행이 있으면 거부 |
| `POST /api/contests` | 대회 개최 | 역할, 길이 6분~24시간, 시작 시각이 지금 이후 |
| `POST /api/contests/[id]/source` | 자료 저장 | 소유자, 시작 전 |
| `POST /api/contests/[id]/questions` | 문항 초안 저장 | 소유자, 시작 전, 선택지 4개 |
| `POST /api/questions/[id]/approve` | 승인 | 소유자, 시작 전, 승인 4조건 |
| `POST /api/contests/[id]/ai-draft` | AI 초안 | 소유자, 자료 있음, 실패 시 「실패」 |
| `POST /api/contests/[id]/attempt` | 응시 시작 | 역할, 진행 중, 출제자 아님, 승인 문항 5~20개, 기존 응시 없음 |
| `POST /api/attempts/[id]/leave` | 이탈 1 증가 | 본인, 미제출 |
| `POST /api/attempts/[id]/submit` | 제출 | 본인, 미제출 |

### 4.1 제출에서 서버가 계산하는 것

클라이언트가 보내는 것은 **고른 선택지뿐**이다. 점수·시각·지각 여부는 받지 않는다.

```
submitted_at = now()                               ← 서버 시각
elapsed      = floor(submitted_at - started_at)    ← 초, 소수점 버림
is_late      = elapsed > 300
score        = is_late ? 0 : 맞힌 문항 수
```

- `is_late` 여도 **접수한다.** `result` 에 「지각」을 보여 주고 순위표에서만 뺀다(공고 2.2절 5번).
- 종료 시각이 지났어도 제한 시간 안이면 정상 제출이다. 즉 제출 가능 여부는 `ends_at` 이 아니라
  `started_at` 으로 판단한다.

### 4.2 섞기

응시를 시작할 때 서버가 한 번 정해 `qz_attempts` 에 저장한다.

```
question_order = 승인 문항 id 를 섞은 배열
choice_order   = {문항 id: [원래번호 4개를 섞은 배열]}
```

화면은 저장된 순서대로 그린다. 답을 받을 때 `choice_order` 로 **원래 번호로 되돌려** 저장한다.
그래서 `qz_responses.choice` 와 `correct_choice` 는 같은 기준의 번호가 된다.

### 4.3 이탈 횟수

- 브라우저에서 `visibilitychange` 가 `hidden` 이 될 때 `POST /api/attempts/[id]/leave` 를 부른다.
- **숫자를 보내지 않는다.** 서버가 `leave_count = leave_count + 1` 로 올린다.
  클라이언트가 보낸 값을 쓰면 조작할 수 있다.
- 응시자 화면에는 자기 횟수를 보여 주고, 출제자 화면의 응시 목록에는 응시마다 보여 준다.

### 4.4 AI 초안

- 오픈라우터에 서버에서만 호출한다. 키는 `OPENROUTER_API_KEY`(서버 전용).
- 자료(`source_text`)를 주고 4지선다 초안을 JSON 으로 받는다.
- 실패(네트워크·형식·빈 응답) 시 예외를 삼키지 않고 `result` 에 「실패」를 보여 주며
  손으로 넣는 칸을 안내한다(공고 2.5절 2번).
- 만들어진 초안도 `approved = false` 로 저장된다. 승인 트리거를 똑같이 지난다.

## 5. 화면 아래 공통

- `build-sha`: `NEXT_PUBLIC_VERCEL_GIT_COMMIT_SHA` 앞 7자리
- `submitter`: 학번 끝 4자리 + 이름 (**아직 학번을 받지 못함 — 배포 전에 넣어야 함**)
- 둘 다 **로그인하지 않은 첫 화면에도** 보여야 한다(공고 2.6.9항)

### 5.1 내 답안 화면

- 공개 시각 **전**: 행마다 내가 고른 선택지만. 정답·「정답」·「오답」·「맞음」·「틀림」·✓ 가
  **글자로도 DOM 에도** 없어야 한다(공고 2.6.7항). 숨김 요소로 두면 안 된다.
- 공개 시각 **뒤**: 같은 행에 정답 선택지를 함께 보여 준다.
- 점수는 제출 직후부터 보인다(공고 2.3절 2번).

## 6. 남은 위험

| 위험 | 어떻게 할 것인가 |
| --- | --- |
| 승인 트리거의 `position(evidence in source_text)` 가 공백·줄바꿈 때문에 어긋남 | 저장 전 양쪽 공백을 정리하고, 실제 자료로 시험해 확인 |
| 서버 라우트가 실수로 secret 키를 쓰면 RLS 가 통째로 무시됨 | 런타임 코드에서 secret 키를 읽는 곳이 없는지 `허점검토` 에이전트와 `git grep` 으로 확인 |
| 채점 프로그램이 넣는 시각을 한국 시각으로 못 읽음 | `datetime-local` 값을 KST 로 해석해 저장하고, 실제로 넣어 확인(공고 2.6.10항) |
| RLS 정책을 썼는데 실제로는 안 걸림 | Supabase MCP 로 정책을 읽고, 응시자 토큰으로 금지된 요청을 직접 보내 확인 |
