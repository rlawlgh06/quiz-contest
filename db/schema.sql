-- 공정한 온라인 퀴즈 대회 — DB 정의
--
-- 이 파일은 손으로 쓴 것이 아니라 2026-12-13 에 Supabase MCP (execute_sql) 로
-- 운영 중인 DB 의 pg_catalog 를 읽어 내보낸 것이다. 즉 배포된 앱이 실제로 쓰는 상태다.
-- 만드는 차례는 db/migrations/001~007 에 있고, 이 파일은 그 결과를 한자리에 모은 것이다.
--
-- 읽은 곳: pg_class, pg_attribute, pg_constraint, pg_policy, pg_proc, aclexplode

-- =====================================================================
-- 1. 표 5개
-- =====================================================================

create table qz_profiles (
  user_id      uuid primary key references auth.users(id) on delete cascade,
  display_name text not null,
  role         text not null,
  created_at   timestamptz not null default now(),
  constraint qz_profiles_display_name_check check (length(btrim(display_name)) > 0),
  constraint qz_profiles_role_check         check (role = any (array['setter','player']))
);

create table qz_contests (
  id          uuid primary key default gen_random_uuid(),
  setter_id   uuid not null references auth.users(id) on delete cascade,
  title       text not null,
  starts_at   timestamptz not null,
  ends_at     timestamptz not null,
  source_text text not null default '',
  created_at  timestamptz not null default now(),
  constraint qz_contests_title_check check (length(btrim(title)) > 0),
  -- 공고 2.2절: 대회 길이는 6분 이상 24시간 이하
  constraint qz_contests_length_ck check (
    (ends_at - starts_at) >= interval '00:06:00'
    and (ends_at - starts_at) <= interval '24:00:00'
  )
);

create table qz_questions (
  id              uuid primary key default gen_random_uuid(),
  contest_id      uuid not null references qz_contests(id) on delete cascade,
  body            text not null,
  choices         text[] not null,
  correct_choice  integer not null,
  approved        boolean not null default false,
  criterion       text not null default '',   -- 최상급 표현의 판단 기준 (공고 2.5절)
  evidence        text not null default '',   -- 자료에서 그대로 따온 근거 문장
  evidence_source text not null default '',   -- 근거의 출처
  created_at      timestamptz not null default now(),
  constraint qz_questions_body_check           check (length(btrim(body)) > 0),
  constraint qz_questions_correct_choice_check check (correct_choice >= 1 and correct_choice <= 4),
  -- 선택지는 4개이고, 비어 있지 않고, 서로 달라야 한다 (공고 2.5절 3번)
  constraint qz_questions_choices_ck check (
    cardinality(choices) = 4
    and btrim(choices[1]) <> '' and btrim(choices[2]) <> ''
    and btrim(choices[3]) <> '' and btrim(choices[4]) <> ''
    and choices[1] <> choices[2] and choices[1] <> choices[3] and choices[1] <> choices[4]
    and choices[2] <> choices[3] and choices[2] <> choices[4] and choices[3] <> choices[4]
  )
);

create table qz_attempts (
  id             uuid primary key default gen_random_uuid(),
  contest_id     uuid not null references qz_contests(id) on delete cascade,
  player_id      uuid not null references auth.users(id) on delete cascade,
  started_at     timestamptz not null default now(),
  submitted_at   timestamptz,
  score          integer,
  leave_count    integer not null default 0,     -- 응시 화면을 벗어난 횟수
  is_late        boolean not null default false, -- 제한 시간을 넘겨 낸 답안
  question_order uuid[] not null,                -- 이 응시자에게 보일 문항 차례
  choice_order   jsonb  not null,                -- 문항마다 선택지 차례
  constraint qz_attempts_leave_count_check check (leave_count >= 0),
  -- 한 대회에 한 번만 응시한다 (공고 2.3절)
  constraint qz_attempts_one_per_contest unique (contest_id, player_id)
);

create table qz_responses (
  attempt_id  uuid not null references qz_attempts(id) on delete cascade,
  question_id uuid not null references qz_questions(id) on delete cascade,
  choice      integer not null,
  primary key (attempt_id, question_id),
  constraint qz_responses_choice_check check (choice >= 1 and choice <= 4)
);

-- =====================================================================
-- 2. 함수 4개
--
-- 뒤 3개는 security definer 다. RLS 를 넓게 푸는 대신, 꼭 필요한 판단만
-- 함수 안에서 하고 결과만 돌려주는 좁은 구멍으로 쓴다.
-- =====================================================================

-- 승인 조건 4가지를 보는 트리거 (qz_questions 의 approved 가 true 가 될 때)
-- security definer 아님
--   · 최상급 표현이 있으면 criterion 을 적어야 함
--   · evidence 가 그 대회의 source_text 에 그대로 있어야 함
--   · evidence_source 를 채워야 함
--   · 선택지 중복은 위 check 제약이 봄
-- qz_check_approval() returns trigger
--   트리거: create trigger qz_questions_approval
--             before insert or update on qz_questions
--             for each row execute function qz_check_approval();
--   INSERT 에도 걸려 있고, 승인 상태인 동안의 모든 변경을 다시 검사한다(009).
--   UPDATE 에만 걸려 있었을 때는 approved=true 로 바로 INSERT 하거나
--   승인된 뒤 근거를 고치는 두 길로 4조건을 피할 수 있었다.

-- 응시 화면을 벗어난 횟수를 1 올린다. 본인 응시이고 아직 제출 전일 때만.
-- qz_leave(p_attempt uuid) returns void            security definer

-- 그 대회에서 이 사람이 풀 수 있는 문항 id 를 돌려준다.
-- 역할이 player 이고, 진행 중이고, 출제자 본인이 아니고, 승인된 문항일 때만.
-- 정책 안에서 qz_questions 를 직접 세면 RLS 에 막히므로 이 함수로 센다.
-- qz_startable_questions(p_contest uuid) returns setof uuid   security definer

-- 답안을 제출한다. 걸린 시간과 지각 여부, 점수를 모두 서버 시각으로 정한다.
-- 제한 시간(300초)을 넘겼으면 is_late = true 이고 점수는 0 이다.
-- qz_submit(p_attempt uuid) returns qz_attempts    security definer

-- 함수 실행 권한 (내보낸 값 그대로)
--   qz_check_approval       anon, authenticated, service_role
--   qz_leave                authenticated, service_role
--   qz_startable_questions  authenticated, service_role
--   qz_submit               authenticated, service_role
-- 만드는 본문은 db/migrations/002_views_functions.sql 과 005_start_attempt.sql 에 있다.

-- =====================================================================
-- 3. 뷰 5개
--
-- 뷰는 security_invoker = false 라 소유자 권한으로 돈다. 그래서 RLS 가 걸리지
-- 않으므로, 누가 무엇을 보는지를 뷰의 where 절 안에 직접 적었다.
-- =====================================================================

-- 외부인도 보는 대회 목록. 자료(source_text)는 일부러 뺐다.
create view qz_contests_public as
  select id, setter_id, title, starts_at, ends_at, created_at
  from qz_contests c;

-- 응시 중인 본인에게만 보이는 문항. 정답(correct_choice)은 없다.
create view qz_questions_public as
  select q.id, q.contest_id, q.body, q.choices
  from qz_questions q
  join qz_attempts a on a.contest_id = q.contest_id and a.player_id = auth.uid()
  where q.approved;

-- 정답. 대회가 끝나고 5분이 지난 뒤, 그 대회에 응시한 사람에게만 보인다.
create view qz_answers_public as
  select q.id, q.contest_id, q.correct_choice
  from qz_questions q
  join qz_contests c on c.id = q.contest_id
  where q.approved
    and now() >= (c.ends_at + interval '00:05:00')
    and exists (select 1 from qz_attempts a where a.contest_id = c.id and a.player_id = auth.uid());

-- 순위표. 제출했고 지각하지 않은 응시만. 이메일은 나가지 않고 display_name 만 나간다.
create view qz_leaderboard as
  select a.contest_id, p.display_name, a.score,
         floor(extract(epoch from a.submitted_at - a.started_at))::integer as elapsed
  from qz_attempts a
  join qz_profiles p on p.user_id = a.player_id
  where a.submitted_at is not null and a.is_late = false;

-- 출제자가 보는 자기 대회의 응시 목록. 화면 이탈 횟수가 여기 있다.
create view qz_attempt_list as
  select a.id, a.contest_id, p.display_name, a.leave_count,
         a.started_at, a.submitted_at, a.is_late, a.score
  from qz_attempts a
  join qz_profiles p on p.user_id = a.player_id
  join qz_contests c on c.id = a.contest_id
  where c.setter_id = auth.uid();

-- =====================================================================
-- 4. 권한
--
-- Supabase 는 public 스키마에 새로 만든 객체에 anon·authenticated 에게 ALL 을
-- 기본으로 준다. 뷰는 RLS 를 거치지 않으므로 그대로 두면 익명 키로 보낸 DELETE 가
-- 통과한다. 그래서 뷰는 전부 권한을 거두고 select 만 다시 주었다.
-- (실제로 겪은 일: report/증거/사례-01-공개뷰-쓰기권한.md)
-- =====================================================================

revoke all on qz_contests_public, qz_questions_public, qz_answers_public,
              qz_leaderboard, qz_attempt_list
  from anon, authenticated, public;

grant select on qz_contests_public  to anon, authenticated;
grant select on qz_leaderboard      to anon, authenticated;
grant select on qz_questions_public to authenticated;
grant select on qz_answers_public   to authenticated;
grant select on qz_attempt_list     to authenticated;

-- qz_attempts 의 INSERT 는 열 단위로만 열어 둔다(008).
-- 표 단위로 열면 score·submitted_at·is_late·leave_count·started_at 을 직접 넣어
-- 풀지 않고 만점을 기록하거나 제한 시간을 피할 수 있다.
-- 운영 DB 에서 확인한 값:
--   pg_class.relacl  authenticated=rwdDxtm/postgres   (a = INSERT 없음)
--   열 권한(INSERT)  contest_id, player_id, question_order, choice_order 넷뿐
revoke insert on qz_attempts from authenticated;
grant  insert (contest_id, player_id, question_order, choice_order)
  on qz_attempts to authenticated;

-- 내보낸 권한 (aclexplode 로 읽은 현재 값)
--   표 5개      authenticated 만 (anon 은 표에 아무 권한도 없음) — 그 위에 RLS 가 걸린다
--   qz_contests_public   anon:SELECT, authenticated:SELECT
--   qz_leaderboard       anon:SELECT, authenticated:SELECT
--   qz_questions_public  authenticated:SELECT
--   qz_answers_public    authenticated:SELECT
--   qz_attempt_list      authenticated:SELECT

-- =====================================================================
-- 5. RLS 정책 14개
--
-- 표 5개 모두 relrowsecurity = true 다.
-- 서버 라우트도 secret 키가 아니라 사용자 토큰으로 붙으므로, 서버 코드에도 이 정책이 걸린다.
-- =====================================================================

alter table qz_profiles  enable row level security;
alter table qz_contests  enable row level security;
alter table qz_questions enable row level security;
alter table qz_attempts  enable row level security;
alter table qz_responses enable row level security;

-- qz_profiles — 자기 것만 읽고 만든다. UPDATE·DELETE 정책이 없으므로 역할을 바꿀 수 없다.
create policy qz_profiles_select on qz_profiles for select to authenticated
  using (user_id = auth.uid());
create policy qz_profiles_insert on qz_profiles for insert to authenticated
  with check (user_id = auth.uid());

-- qz_contests — 출제자만 만들고, 자기 것만 보고, 시작 전에만 고친다.
create policy qz_contests_select on qz_contests for select to authenticated
  using (setter_id = auth.uid());
create policy qz_contests_insert on qz_contests for insert to authenticated
  with check (
    setter_id = auth.uid()
    and exists (select 1 from qz_profiles p where p.user_id = auth.uid() and p.role = 'setter')
  );
create policy qz_contests_update on qz_contests for update to authenticated
  using      (setter_id = auth.uid() and now() < starts_at)
  with check (setter_id = auth.uid() and now() < starts_at);

-- qz_questions — 그 대회의 출제자만. 넣기·고치기·지우기는 시작 전에만.
create policy qz_questions_select on qz_questions for select to authenticated
  using (exists (select 1 from qz_contests c where c.id = contest_id and c.setter_id = auth.uid()));
create policy qz_questions_insert on qz_questions for insert to authenticated
  with check (exists (select 1 from qz_contests c
                      where c.id = contest_id and c.setter_id = auth.uid() and now() < c.starts_at));
create policy qz_questions_update on qz_questions for update to authenticated
  using      (exists (select 1 from qz_contests c
                      where c.id = contest_id and c.setter_id = auth.uid() and now() < c.starts_at))
  with check (exists (select 1 from qz_contests c
                      where c.id = contest_id and c.setter_id = auth.uid() and now() < c.starts_at));
create policy qz_questions_delete on qz_questions for delete to authenticated
  using (exists (select 1 from qz_contests c
                 where c.id = contest_id and c.setter_id = auth.uid() and now() < c.starts_at));

-- qz_attempts — 본인 응시와, 출제자가 보는 자기 대회의 응시.
-- UPDATE·DELETE 정책이 없다. 점수·이탈 횟수·제출 시각은 qz_submit, qz_leave 로만 바뀐다.
-- INSERT 는 열 단위 권한으로 네 열만 열려 있다(아래 「5. 권한」 참고).
create policy qz_attempts_select on qz_attempts for select to authenticated
  using (
    player_id = auth.uid()
    or exists (select 1 from qz_contests c where c.id = contest_id and c.setter_id = auth.uid())
  );
create policy qz_attempts_insert on qz_attempts for insert to authenticated
  with check (
    player_id = auth.uid()
    and (select count(*) from qz_startable_questions(contest_id)) between 5 and 20
    and coalesce(array_length(question_order, 1), 0)
        = (select count(*) from qz_startable_questions(contest_id))
    -- 점수·시각 위조를 막는다(008). 열 권한과 두 겹이다.
    and submitted_at is null
    and score       is null
    and is_late     = false
    and leave_count = 0
    and started_at between now() - interval '5 seconds' and now() + interval '5 seconds'
  );

-- qz_responses — 본인 응시의 답안만. 넣기·고치기는 제출 전에만.
-- DELETE 정책이 없다.
create policy qz_responses_select on qz_responses for select to authenticated
  using (exists (select 1 from qz_attempts a where a.id = attempt_id and a.player_id = auth.uid()));
-- question_id 가 그 응시의 question_order 에 든 문항이어야 한다(010).
-- 없으면 다른 대회 문항의 답이 점수에 들어간다.
create policy qz_responses_insert on qz_responses for insert to authenticated
  with check (exists (select 1 from qz_attempts a
                      where a.id = attempt_id and a.player_id = auth.uid()
                        and a.submitted_at is null
                        and question_id = any(a.question_order)));
create policy qz_responses_update on qz_responses for update to authenticated
  using      (exists (select 1 from qz_attempts a
                      where a.id = attempt_id and a.player_id = auth.uid()
                        and a.submitted_at is null
                        and question_id = any(a.question_order)))
  with check (exists (select 1 from qz_attempts a
                      where a.id = attempt_id and a.player_id = auth.uid()
                        and a.submitted_at is null
                        and question_id = any(a.question_order)));
