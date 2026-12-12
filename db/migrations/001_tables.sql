-- 공고 2.7.3항의 테이블 5개.
-- 공고가 정한 테이블 이름과 열 이름은 그대로 두고, 필요한 열만 더했다(README.md 에 명시).

create table if not exists qz_profiles (
  user_id      uuid primary key references auth.users(id) on delete cascade,
  display_name text not null check (length(btrim(display_name)) > 0),
  role         text not null check (role in ('setter','player')),
  created_at   timestamptz not null default now()
);

create table if not exists qz_contests (
  id          uuid primary key default gen_random_uuid(),
  setter_id   uuid not null references auth.users(id) on delete cascade,
  title       text not null check (length(btrim(title)) > 0),
  starts_at   timestamptz not null,
  ends_at     timestamptz not null,
  source_text text not null default '',
  created_at  timestamptz not null default now(),
  -- 공고 2.2절 3번: 대회 길이는 6분 이상 24시간 이하
  constraint qz_contests_length_ck
    check (ends_at - starts_at between interval '6 minutes' and interval '24 hours')
);

create index if not exists qz_contests_starts_idx on qz_contests (starts_at desc);

create table if not exists qz_questions (
  id              uuid primary key default gen_random_uuid(),
  contest_id      uuid not null references qz_contests(id) on delete cascade,
  body            text not null check (length(btrim(body)) > 0),
  choices         text[] not null,
  correct_choice  int not null check (correct_choice between 1 and 4),
  approved        boolean not null default false,
  criterion       text not null default '',
  evidence        text not null default '',
  evidence_source text not null default '',
  created_at      timestamptz not null default now(),
  -- 공고 2.5절 3번: 선택지 4개는 서로 달라야 함
  constraint qz_questions_choices_ck check (
    cardinality(choices) = 4
    and btrim(choices[1]) <> '' and btrim(choices[2]) <> ''
    and btrim(choices[3]) <> '' and btrim(choices[4]) <> ''
    and choices[1] <> choices[2] and choices[1] <> choices[3] and choices[1] <> choices[4]
    and choices[2] <> choices[3] and choices[2] <> choices[4] and choices[3] <> choices[4]
  )
);

create index if not exists qz_questions_contest_idx on qz_questions (contest_id);

create table if not exists qz_attempts (
  id             uuid primary key default gen_random_uuid(),
  contest_id     uuid not null references qz_contests(id) on delete cascade,
  player_id      uuid not null references auth.users(id) on delete cascade,
  started_at     timestamptz not null default now(),
  submitted_at   timestamptz,
  score          int,
  leave_count    int not null default 0 check (leave_count >= 0),
  is_late        boolean not null default false,
  question_order uuid[] not null,
  choice_order   jsonb  not null,
  -- 공고 2.2절 4번: 한 대회에 한 번만 응시. 동시에 두 번 보내도 제약이 막는다.
  constraint qz_attempts_one_per_contest unique (contest_id, player_id)
);

create index if not exists qz_attempts_contest_idx on qz_attempts (contest_id);

create table if not exists qz_responses (
  attempt_id  uuid not null references qz_attempts(id) on delete cascade,
  question_id uuid not null references qz_questions(id) on delete cascade,
  choice      int not null check (choice between 1 and 4),
  primary key (attempt_id, question_id)
);
