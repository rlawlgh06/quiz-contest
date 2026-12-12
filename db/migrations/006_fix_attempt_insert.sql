-- 응시 시작 정책을 고친다.
--
-- 003_rls.sql 의 qz_attempts_insert 는 정책 안에서 qz_contests 와 qz_questions 를
-- 직접 읽었다. 그런데 두 표의 SELECT 정책은 그 대회의 출제자만 통과시킨다.
-- 정책 안의 하위 질의에도 RLS 가 그대로 걸리므로, 응시자에게는
--   · qz_contests  의 그 대회 행이 안 보여 exists 가 거짓
--   · qz_questions 의 승인 문항이 0개로 세어져 between 5 and 20 이 거짓
-- 이 되어 어떤 응시자도 응시를 시작할 수 없었다. 즉 응시 기능 자체가 막혀 있었다.
--
-- 확인한 값(응시자 계정으로 실제 실행):
--   응시자가 qz_questions 에서 센 승인 문항: 0개
--   qz_startable_questions 가 돌려준 문항: 6개
--   응시 넣기 결과: 42501 new row violates row-level security policy for table "qz_attempts"
--
-- 고치는 방법: 조건을 security definer 함수 qz_startable_questions 로 옮긴다.
-- 그 함수가 이미 역할·진행 중·출제자 아님·승인을 모두 보므로, 정책은
-- 「나로서 응시하는가」와 「셀 수 있는 문항이 5~20개인가」만 보면 된다.
-- 조건이 느슨해진 것이 아니라, 같은 조건을 RLS 에 막히지 않는 자리로 옮긴 것이다.
drop policy if exists qz_attempts_insert on qz_attempts;
create policy qz_attempts_insert on qz_attempts for insert to authenticated
  with check (
    player_id = auth.uid()
    and (select count(*) from qz_startable_questions(contest_id)) between 5 and 20
    -- 문항 목록을 제 맘대로 줄여 넣지 못하게 길이도 맞춘다.
    and coalesce(array_length(question_order, 1), 0)
        = (select count(*) from qz_startable_questions(contest_id))
  );
