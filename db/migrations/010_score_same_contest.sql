-- 다른 대회 문항의 답이 점수에 들어가던 것을 막는다. 공고 2.3절 1번.
--
-- 002 의 qz_submit 은 점수를 셀 때 그 응시의 대회 문항인지 보지 않았다.
--   where r.attempt_id = a.id and q.approved and q.correct_choice = r.choice
-- qz_responses_insert 정책도 question_id 가 그 응시의 문항인지 보지 않았다.
--
-- 확인한 값(응시자 계정으로 실제 실행, 커밋 b517d74 판):
--   승인된 다른 대회 문항의 정답 6개를 내 응시에 넣음
--   제출 결과: score=6 is_late=false
--   (응시 중인 대회의 6문항에는 하나도 답하지 않았다)
--
-- 두 겹으로 막는다. 답안을 넣는 자리에서 막고, 점수를 세는 자리에서도 막는다.

-- 1) 그 응시의 question_order 에 든 문항에만 답할 수 있다.
drop policy if exists qz_responses_insert on qz_responses;
create policy qz_responses_insert on qz_responses for insert to authenticated
  with check (exists (select 1 from qz_attempts a
                      where a.id = attempt_id
                        and a.player_id = auth.uid()
                        and a.submitted_at is null
                        and question_id = any(a.question_order)));

drop policy if exists qz_responses_update on qz_responses;
create policy qz_responses_update on qz_responses for update to authenticated
  using      (exists (select 1 from qz_attempts a
                      where a.id = attempt_id
                        and a.player_id = auth.uid()
                        and a.submitted_at is null
                        and question_id = any(a.question_order)))
  with check (exists (select 1 from qz_attempts a
                      where a.id = attempt_id
                        and a.player_id = auth.uid()
                        and a.submitted_at is null
                        and question_id = any(a.question_order)));

-- 2) 점수도 그 대회의, 그 응시에 낸 문항만 센다.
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

  v_elapsed := floor(extract(epoch from (now() - a.started_at)))::int;
  v_late    := v_elapsed > 300;

  select count(*)::int into v_score
    from qz_responses r
    join qz_questions q on q.id = r.question_id
   where r.attempt_id = a.id
     and q.contest_id = a.contest_id      -- 이번에 더한 줄
     and q.id = any(a.question_order)      -- 이번에 더한 줄
     and q.approved and q.correct_choice = r.choice;

  if v_late then v_score := 0; end if;

  update qz_attempts
     set submitted_at = now(), is_late = v_late, score = v_score
   where id = a.id
  returning * into a;

  return a;
end $$;
