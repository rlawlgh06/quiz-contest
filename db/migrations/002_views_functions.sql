-- 뷰와 함수.
-- 표를 통째로 열면 정답과 대회 자료가 따라 나간다. 그래서 표는 닫고 필요한 열만 뷰로 연다.
-- 뷰는 소유자 권한으로 돌아가므로(security_invoker = false, 기본값) 아래 조건이 곧 접근 제한이다.

-- 1. 대회 목록·대회 화면용. source_text 가 없다.
--    자료를 공개하면 응시자가 미리 읽고 들어올 수 있어 공정하지 않다.
create or replace view qz_contests_public as
select c.id, c.setter_id, c.title, c.starts_at, c.ends_at, c.created_at
from qz_contests c;

-- 2. 응시 화면용 문항. correct_choice 가 없다.
--    그 대회에 응시를 시작한 사람에게만 보인다. 응시 전에 문항을 미리 볼 수 없다.
create or replace view qz_questions_public as
select q.id, q.contest_id, q.body, q.choices
from qz_questions q
join qz_attempts a on a.contest_id = q.contest_id and a.player_id = auth.uid()
where q.approved;

-- 3. 정답. 공고 2.3절 1번의 정답 공개 시각(종료 시각 + 제한 시간)이 지나야 행이 나온다.
--    그 대회에 응시한 사람에게만 보인다. 외부인은 볼 수 없다(공고 2.1절).
create or replace view qz_answers_public as
select q.id, q.contest_id, q.correct_choice
from qz_questions q
join qz_contests c on c.id = q.contest_id
where q.approved
  and now() >= c.ends_at + interval '5 minutes'
  and exists (
    select 1 from qz_attempts a
    where a.contest_id = c.id and a.player_id = auth.uid()
  );

-- 4. 순위표. 이메일 열이 아예 없다. 지각·미제출은 빠진다(공고 2.3절 4번).
create or replace view qz_leaderboard as
select a.contest_id,
       p.display_name,
       a.score,
       floor(extract(epoch from (a.submitted_at - a.started_at)))::int as elapsed
from qz_attempts a
join qz_profiles p on p.user_id = a.player_id
where a.submitted_at is not null
  and a.is_late = false;

grant select on qz_contests_public  to anon, authenticated;
grant select on qz_leaderboard      to anon, authenticated;
grant select on qz_questions_public to authenticated;
grant select on qz_answers_public   to authenticated;

-- 승인 4조건. 공고 2.5절 3번. 손으로 넣은 것이든 AI 가 만든 것이든 모두 지난다.
create or replace function qz_check_approval() returns trigger
language plpgsql as $$
declare src text;
begin
  if new.approved and not coalesce(old.approved, false) then
    select regexp_replace(coalesce(source_text, ''), '\s+', ' ', 'g')
      into src from qz_contests where id = new.contest_id;

    if btrim(coalesce(src, '')) = '' then
      raise exception '대회의 자료가 비어 있음';
    end if;

    if new.body ~ '(가장|최초|최고|제일|최대|최소)'
       and btrim(coalesce(new.criterion, '')) = '' then
      raise exception '최상급 표현이 있으면 판단 기준을 적어야 함';
    end if;

    if btrim(coalesce(new.evidence, '')) = '' then
      raise exception '근거 문장이 비어 있음';
    end if;

    if position(regexp_replace(new.evidence, '\s+', ' ', 'g') in src) = 0 then
      raise exception '근거 문장이 대회의 자료에 그대로 있어야 함';
    end if;

    if btrim(coalesce(new.evidence_source, '')) = '' then
      raise exception '근거의 출처를 채워야 함';
    end if;
  end if;
  return new;
end $$;

drop trigger if exists qz_questions_approval on qz_questions;
create trigger qz_questions_approval
  before update on qz_questions
  for each row execute function qz_check_approval();

-- 응시 행은 UPDATE 정책을 두지 않고 아래 두 함수로만 고친다.
-- 열 단위로 막을 수 없어서, 열어 주면 started_at 과 leave_count 를 조작할 수 있기 때문이다.

create or replace function qz_leave(p_attempt uuid) returns void
language plpgsql security definer set search_path = public as $$
begin
  update qz_attempts
     set leave_count = leave_count + 1
   where id = p_attempt
     and player_id = auth.uid()
     and submitted_at is null;
end $$;

create or replace function qz_submit(p_attempt uuid) returns qz_attempts
language plpgsql security definer set search_path = public as $$
declare
  a         qz_attempts;
  v_elapsed int;
  v_late    boolean;
  v_score   int;
begin
  select * into a from qz_attempts
   where id = p_attempt and player_id = auth.uid()
   for update;

  if not found then raise exception '내 응시가 아님'; end if;
  if a.submitted_at is not null then raise exception '이미 제출한 응시임'; end if;

  -- 점수와 시각은 전부 여기서 계산한다. 인자로 받지 않는다.
  v_elapsed := floor(extract(epoch from (now() - a.started_at)))::int;
  v_late    := v_elapsed > 300;

  select count(*)::int into v_score
    from qz_responses r
    join qz_questions q on q.id = r.question_id
   where r.attempt_id = a.id and q.approved and q.correct_choice = r.choice;

  if v_late then v_score := 0; end if;

  update qz_attempts
     set submitted_at = now(), is_late = v_late, score = v_score
   where id = a.id
  returning * into a;

  return a;
end $$;

revoke all on function qz_leave(uuid)  from public, anon;
revoke all on function qz_submit(uuid) from public, anon;
grant execute on function qz_leave(uuid)  to authenticated;
grant execute on function qz_submit(uuid) to authenticated;
