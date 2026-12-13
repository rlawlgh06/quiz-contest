-- 응시 행을 직접 넣어 점수·제출 시각·시작 시각을 위조하던 것을 막는다.
--
-- 006 의 qz_attempts_insert 는 player_id 와 question_order 의 길이만 보았다.
-- 나머지 열은 보지 않았고, qz_attempts 에 열 단위 권한 제한이 없어
-- Supabase 가 authenticated 에게 기본으로 준 INSERT 권한이 모든 열에 미쳤다.
--
-- 확인한 값(응시자 계정으로 실제 실행, 커밋 b517d74 판):
--   넣기 결과: 들어감
--   DB 에 남은 값: {"score":999,"submitted_at":"...","is_late":false,"started_at":"..."}
--   순위표: [{"display_name":"시험응시자","score":999,"elapsed":10}]
--   started_at 을 하루 뒤로 넣으면: is_late=false, 순위표 elapsed=-86396
--
-- 두 겹으로 막는다.

-- 1) 열 단위 권한. 응시 시작 라우트가 넣는 네 열만 허용한다.
--    나머지 열은 아예 쓸 수 없으므로 DEFAULT 가 적용된다.
revoke insert on qz_attempts from authenticated;
grant  insert (contest_id, player_id, question_order, choice_order)
  on qz_attempts to authenticated;

-- 2) 정책에도 같은 뜻을 적어 둔다. 권한 설정이 되돌려져도 여기서 막힌다.
drop policy if exists qz_attempts_insert on qz_attempts;
create policy qz_attempts_insert on qz_attempts for insert to authenticated
  with check (
    player_id = auth.uid()
    and (select count(*) from qz_startable_questions(contest_id)) between 5 and 20
    and coalesce(array_length(question_order, 1), 0)
        = (select count(*) from qz_startable_questions(contest_id))
    -- 아래 다섯 줄이 이번에 더한 것이다.
    and submitted_at is null
    and score       is null
    and is_late     = false
    and leave_count = 0
    -- started_at 은 지금이어야 한다. 미래로 두면 경과 시간이 음수가 되어
    -- 제한 시간이 사라지고, 과거로 두면 시작부터 지각이 된다.
    and started_at between now() - interval '5 seconds' and now() + interval '5 seconds'
  );
