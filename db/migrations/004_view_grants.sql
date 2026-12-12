-- 뷰에 남아 있던 쓰기 권한을 거둔다.
--
-- 왜: Supabase 는 public 스키마에 새로 만든 객체에 anon·authenticated 에게 ALL 을 기본으로 준다.
-- qz_contests_public 은 표 하나만 보는 뷰라 자동으로 갱신 가능한 뷰가 되고,
-- 뷰는 소유자 권한으로 돌아가므로(security_invoker = false) 뷰를 거치면 RLS 가 걸리지 않는다.
-- 그래서 익명 키로 보낸 DELETE 가 204 로 통과했다. 표에 직접 보내면 42501 로 막히는데도 그렇다.
-- 뷰는 읽기 전용이어야 한다.

revoke all on qz_contests_public  from anon, authenticated, public;
revoke all on qz_questions_public from anon, authenticated, public;
revoke all on qz_answers_public   from anon, authenticated, public;
revoke all on qz_leaderboard      from anon, authenticated, public;

grant select on qz_contests_public  to anon, authenticated;
grant select on qz_leaderboard      to anon, authenticated;
grant select on qz_questions_public to authenticated;
grant select on qz_answers_public   to authenticated;
