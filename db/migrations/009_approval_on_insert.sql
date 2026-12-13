-- 승인 4조건 검사를 건너뛰는 두 갈래를 막는다. 공고 2.5절 3번.
--
-- 002 의 트리거는 before update 만 걸려 있었고, 함수의 조건이
--   new.approved and not coalesce(old.approved, false)
-- 이어서 두 갈래로 빠져나갔다.
--   ① 처음부터 approved=true 로 INSERT 하면 트리거가 아예 돌지 않는다.
--   ② 이미 승인된 문항(old.approved=true)의 근거·기준·본문을 고치면 조건이 거짓이 된다.
--
-- 확인한 값(출제자 계정으로 실제 실행, 커밋 b517d74 판):
--   ① 넣기 결과: 들어감
--      DB 에 남은 값: {"approved":true,"criterion":"","evidence":"","evidence_source":""}
--      (본문이 「세계에서 가장 큰 동물은?」인데 판단 기준이 비었다)
--   ② 고치기 결과: 오류 없음
--      다시 읽은 값: {"evidence":"자료에 없는 말이다","approved":true}
--
-- 고치는 방법: 조건을 「승인 상태인가」만 보게 하고, 트리거를 INSERT 에도 건다.
-- 그러면 승인된 채로 남아 있는 동안에는 어떤 변경이든 4조건을 다시 지난다.
-- old 를 참조하지 않으므로 INSERT 트리거에서도 안전하다.
create or replace function qz_check_approval() returns trigger
language plpgsql as $$
declare src text;
begin
  if new.approved then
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
  before insert or update on qz_questions
  for each row execute function qz_check_approval();
