-- 응시를 시작할 때 쓸 문항 id 목록.
--
-- qz_questions 는 그 대회의 출제자만 읽는다(003_rls.sql). qz_questions_public 은
-- 「이미 응시를 시작한 사람」에게만 보인다. 그래서 응시를 시작하려는 순간에는
-- 응시자가 문항 id 를 알 방법이 없고, 섞을 목록을 만들 수 없다.
--
-- 이 함수는 그 틈만 연다. id 만 돌려주고 본문·선택지·정답은 돌려주지 않는다.
-- 그리고 응시를 시작할 수 있는 사람에게만 돌려준다.
--   · 역할이 player 인 사람 (공고 2.1절)
--   · 대회가 진행 중일 때 (공고 2.2절 3번)
--   · 그 대회의 출제자가 아닌 사람 (공고 2.1절)
-- 조건에 안 맞으면 빈 결과가 나온다. 진짜 막는 일은 qz_attempts 의 INSERT 정책이 한다.
create or replace function qz_startable_questions(p_contest uuid)
returns setof uuid
language sql
security definer
set search_path = public
as $$
  select q.id
    from qz_questions q
    join qz_contests c on c.id = q.contest_id
   where q.contest_id = p_contest
     and q.approved
     and now() >= c.starts_at
     and now() <= c.ends_at
     and c.setter_id <> auth.uid()
     and exists (
       select 1 from qz_profiles p where p.user_id = auth.uid() and p.role = 'player'
     )
   order by q.created_at
$$;

revoke all on function qz_startable_questions(uuid) from public, anon;
grant execute on function qz_startable_questions(uuid) to authenticated;
