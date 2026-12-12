-- RLS. 정책이 없는 동작은 막힌 것이다.
-- 서버 라우트도 사용자 토큰으로 질의하므로 이 정책이 서버 코드에도 그대로 걸린다.

alter table qz_profiles  enable row level security;
alter table qz_contests  enable row level security;
alter table qz_questions enable row level security;
alter table qz_attempts  enable row level security;
alter table qz_responses enable row level security;

-- qz_profiles ------------------------------------------------------------
-- 본인 행만 보고, 한 번만 넣는다. UPDATE 정책이 없으므로 역할을 바꿀 수 없다(공고 2.1절).
drop policy if exists qz_profiles_select on qz_profiles;
create policy qz_profiles_select on qz_profiles for select to authenticated
  using (user_id = auth.uid());

drop policy if exists qz_profiles_insert on qz_profiles;
create policy qz_profiles_insert on qz_profiles for insert to authenticated
  with check (user_id = auth.uid());

-- qz_contests ------------------------------------------------------------
-- 표 자체는 출제자만 본다. 목록과 대회 화면은 qz_contests_public 뷰로 본다(자료 숨김).
drop policy if exists qz_contests_select on qz_contests;
create policy qz_contests_select on qz_contests for select to authenticated
  using (setter_id = auth.uid());

drop policy if exists qz_contests_insert on qz_contests;
create policy qz_contests_insert on qz_contests for insert to authenticated
  with check (
    setter_id = auth.uid()
    and exists (select 1 from qz_profiles p where p.user_id = auth.uid() and p.role = 'setter')
  );

-- 시작 시각이 지나면 고칠 수 없다(공고 2.2절 3번).
drop policy if exists qz_contests_update on qz_contests;
create policy qz_contests_update on qz_contests for update to authenticated
  using (setter_id = auth.uid() and now() < starts_at)
  with check (setter_id = auth.uid() and now() < starts_at);

-- qz_questions -----------------------------------------------------------
-- 정답이 들어 있는 표다. 그 대회의 출제자만 읽는다.
drop policy if exists qz_questions_select on qz_questions;
create policy qz_questions_select on qz_questions for select to authenticated
  using (exists (
    select 1 from qz_contests c where c.id = contest_id and c.setter_id = auth.uid()
  ));

-- 넣기·고치기·지우기·승인·승인 취소 모두 시작 시각 전에만.
drop policy if exists qz_questions_insert on qz_questions;
create policy qz_questions_insert on qz_questions for insert to authenticated
  with check (exists (
    select 1 from qz_contests c
     where c.id = contest_id and c.setter_id = auth.uid() and now() < c.starts_at
  ));

drop policy if exists qz_questions_update on qz_questions;
create policy qz_questions_update on qz_questions for update to authenticated
  using (exists (
    select 1 from qz_contests c
     where c.id = contest_id and c.setter_id = auth.uid() and now() < c.starts_at
  ))
  with check (exists (
    select 1 from qz_contests c
     where c.id = contest_id and c.setter_id = auth.uid() and now() < c.starts_at
  ));

drop policy if exists qz_questions_delete on qz_questions;
create policy qz_questions_delete on qz_questions for delete to authenticated
  using (exists (
    select 1 from qz_contests c
     where c.id = contest_id and c.setter_id = auth.uid() and now() < c.starts_at
  ));

-- qz_attempts ------------------------------------------------------------
-- 본인 응시와, 자기 대회의 응시 목록(출제자가 감독자로서 봄, 공고 2.2절 8번).
drop policy if exists qz_attempts_select on qz_attempts;
create policy qz_attempts_select on qz_attempts for select to authenticated
  using (
    player_id = auth.uid()
    or exists (select 1 from qz_contests c where c.id = contest_id and c.setter_id = auth.uid())
  );

-- 응시 시작 조건을 전부 여기서 건다.
drop policy if exists qz_attempts_insert on qz_attempts;
create policy qz_attempts_insert on qz_attempts for insert to authenticated
  with check (
    player_id = auth.uid()
    and exists (select 1 from qz_profiles p where p.user_id = auth.uid() and p.role = 'player')
    and exists (
      select 1 from qz_contests c
       where c.id = contest_id
         and now() >= c.starts_at and now() <= c.ends_at   -- 진행 중일 때만
         and c.setter_id <> auth.uid()                      -- 출제자는 자기 대회에 응시 못 함
         and (select count(*) from qz_questions q
               where q.contest_id = c.id and q.approved) between 5 and 20
    )
  );

-- UPDATE 정책은 일부러 만들지 않는다. qz_leave / qz_submit 함수로만 고친다.

-- qz_responses -----------------------------------------------------------
drop policy if exists qz_responses_select on qz_responses;
create policy qz_responses_select on qz_responses for select to authenticated
  using (exists (
    select 1 from qz_attempts a where a.id = attempt_id and a.player_id = auth.uid()
  ));

drop policy if exists qz_responses_insert on qz_responses;
create policy qz_responses_insert on qz_responses for insert to authenticated
  with check (exists (
    select 1 from qz_attempts a
     where a.id = attempt_id and a.player_id = auth.uid() and a.submitted_at is null
  ));

drop policy if exists qz_responses_update on qz_responses;
create policy qz_responses_update on qz_responses for update to authenticated
  using (exists (
    select 1 from qz_attempts a
     where a.id = attempt_id and a.player_id = auth.uid() and a.submitted_at is null
  ))
  with check (exists (
    select 1 from qz_attempts a
     where a.id = attempt_id and a.player_id = auth.uid() and a.submitted_at is null
  ));

-- 익명에게는 표 권한을 주지 않는다. 외부인은 뷰 2개(목록, 순위표)로만 본다.
revoke all on qz_profiles, qz_contests, qz_questions, qz_attempts, qz_responses from anon;
