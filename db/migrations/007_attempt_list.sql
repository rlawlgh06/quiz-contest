-- 출제자가 보는 응시 목록(공고 2.2절 8번, 2.6.6항 leave-count).
--
-- qz_profiles 는 본인 행만 보이므로(003_rls.sql) 출제자가 응시자 이름을 읽을 수 없다.
-- 뷰는 만든 사람의 권한으로 도므로 여기서 이름을 붙여 준다. 대신 조건을 뷰 안에 적어
-- 자기가 연 대회의 응시만 나오게 한다. qz_leaderboard 와 같은 방식이다.
--
-- 004_view_grants.sql 에서 겪은 일: Supabase 는 새 뷰에 anon 까지 ALL 을 기본으로 준다.
-- 그대로 두면 뷰로 보낸 UPDATE·DELETE 가 통과한다. 그래서 거둔 뒤 select 만 준다.
create or replace view qz_attempt_list as
select a.id,
       a.contest_id,
       p.display_name,
       a.leave_count,
       a.started_at,
       a.submitted_at,
       a.is_late,
       a.score
  from qz_attempts a
  join qz_profiles p on p.user_id = a.player_id
  join qz_contests c on c.id = a.contest_id
 where c.setter_id = auth.uid();

revoke all on qz_attempt_list from public, anon, authenticated;
grant select on qz_attempt_list to authenticated;
