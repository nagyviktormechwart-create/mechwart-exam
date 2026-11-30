-- Exam Studio – alapséma. A diákok NEM férnek közvetlenül az adatbázishoz:
-- minden diák-művelet szerveroldali route-on megy át (service role), ezért a
-- táblákon csak tanári (authenticated) RLS-szabályok vannak.
create extension if not exists pgcrypto;

create type exam_status as enum ('draft','published','active','closed','archived');
create type question_type as enum ('single','multiple','truefalse','short','numeric','matching','ordering','essay','code');
create type attempt_status as enum ('waiting','working','submitted','expired','disconnected','closed_manually');

create or replace function set_updated_at() returns trigger language plpgsql as $$
begin new.updated_at = now(); return new; end $$;

create table profiles (
  id uuid primary key references auth.users on delete cascade,
  display_name text,
  created_at timestamptz not null default now()
);

create table exams (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users on delete cascade,
  title text not null check (char_length(title) between 1 and 200),
  subject text, topic text, instructions text,
  status exam_status not null default 'draft',
  join_code text unique check (join_code ~ '^[A-Z2-9]{6}$'),
  time_limit_minutes int check (time_limit_minutes > 0),
  opens_at timestamptz, closes_at timestamptz,
  shuffle_questions boolean not null default false,
  shuffle_options boolean not null default false,
  allow_back boolean not null default true,
  allow_restart boolean not null default false,
  allow_duplicate_names boolean not null default false,
  auto_submit boolean not null default true,
  require_fullscreen boolean not null default false,
  results_visibility text not null default 'hidden' check (results_visibility in ('hidden','score','score_and_answers')),
  grade_thresholds jsonb not null default '[{"min":0,"grade":1},{"min":40,"grade":2},{"min":55,"grade":3},{"min":70,"grade":4},{"min":85,"grade":5}]',
  retention_days int check (retention_days > 0),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create trigger exams_updated before update on exams for each row execute function set_updated_at();

create table questions (
  id uuid primary key default gen_random_uuid(),
  exam_id uuid not null references exams on delete cascade,
  position int not null,
  type question_type not null,
  body text not null,
  points numeric(6,2) not null default 1 check (points >= 0),
  explanation text, difficulty smallint check (difficulty between 1 and 5),
  tags text[] not null default '{}', image_path text, image_alt text, note text,
  -- a megoldókulcs és pontozási beállítások csak szerveren olvashatók ki diák számára
  answer_key jsonb not null default '{}',
  scoring jsonb not null default '{}',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index on questions (exam_id, position);
create trigger questions_updated before update on questions for each row execute function set_updated_at();

create table question_options (
  id uuid primary key default gen_random_uuid(),
  question_id uuid not null references questions on delete cascade,
  position int not null,
  label text not null,
  side text not null default 'left' check (side in ('left','right')),
  unique (question_id, position, side)
);

create table question_bank (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users on delete cascade,
  type question_type not null, body text not null,
  options jsonb not null default '[]', answer_key jsonb not null default '{}', scoring jsonb not null default '{}',
  points numeric(6,2) not null default 1, subject text, topic text,
  difficulty smallint check (difficulty between 1 and 5), tags text[] not null default '{}',
  created_at timestamptz not null default now(), updated_at timestamptz not null default now()
);
create trigger qbank_updated before update on question_bank for each row execute function set_updated_at();

create table student_attempts (
  id uuid primary key default gen_random_uuid(),
  exam_id uuid not null references exams on delete cascade,
  student_name text not null,
  session_token_hash text not null,        -- csak hash; a token a diák sütijében él
  shuffle_seed text not null default encode(gen_random_bytes(8),'hex'),
  status attempt_status not null default 'waiting',
  started_at timestamptz, deadline_at timestamptz, submitted_at timestamptz,
  last_saved_at timestamptz, last_seen_at timestamptz,
  focus_losses int not null default 0, fullscreen_exits int not null default 0,
  auto_points numeric(7,2) not null default 0, manual_points numeric(7,2) not null default 0,
  grading_complete boolean not null default false,
  created_at timestamptz not null default now()
);
create index on student_attempts (exam_id);

create table student_answers (
  attempt_id uuid not null references student_attempts on delete cascade,
  question_id uuid not null references questions on delete cascade,
  answer jsonb, saved_at timestamptz not null default now(),
  primary key (attempt_id, question_id)
);

create table grading_records (
  attempt_id uuid not null references student_attempts on delete cascade,
  question_id uuid not null references questions on delete cascade,
  points numeric(6,2) not null check (points >= 0),
  is_manual boolean not null default false, teacher_comment text,
  graded_at timestamptz not null default now(),
  primary key (attempt_id, question_id)
);

create table exam_events (
  id bigint generated always as identity primary key,
  attempt_id uuid not null references student_attempts on delete cascade,
  kind text not null check (kind in ('blur','focus','hidden','visible','fullscreen_exit','fullscreen_enter','reconnect','save_error')),
  at timestamptz not null default now()
);
create index on exam_events (attempt_id);

create table import_jobs (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users on delete cascade,
  source text not null check (source in ('xlsx','csv','docx','ai')),
  file_name text, status text not null default 'preview', payload jsonb, warnings jsonb not null default '[]',
  created_at timestamptz not null default now()
);

create table rate_limits (
  key text primary key, hits int not null default 0, window_start timestamptz not null default now()
);

-- RLS: minden tábla zárt; csak a tulajdonos tanár fér hozzá.
alter table profiles enable row level security;
alter table exams enable row level security;
alter table questions enable row level security;
alter table question_options enable row level security;
alter table question_bank enable row level security;
alter table student_attempts enable row level security;
alter table student_answers enable row level security;
alter table grading_records enable row level security;
alter table exam_events enable row level security;
alter table import_jobs enable row level security;
alter table rate_limits enable row level security; -- szabály nélkül: csak service role

create policy own_profile on profiles for all to authenticated using (id = auth.uid()) with check (id = auth.uid());
create policy own_exams on exams for all to authenticated using (owner_id = auth.uid()) with check (owner_id = auth.uid());
create policy own_bank on question_bank for all to authenticated using (owner_id = auth.uid()) with check (owner_id = auth.uid());
create policy own_imports on import_jobs for all to authenticated using (owner_id = auth.uid()) with check (owner_id = auth.uid());
create policy own_questions on questions for all to authenticated
  using (exists (select 1 from exams e where e.id = exam_id and e.owner_id = auth.uid()))
  with check (exists (select 1 from exams e where e.id = exam_id and e.owner_id = auth.uid()));
create policy own_options on question_options for all to authenticated
  using (exists (select 1 from questions q join exams e on e.id = q.exam_id where q.id = question_id and e.owner_id = auth.uid()))
  with check (exists (select 1 from questions q join exams e on e.id = q.exam_id where q.id = question_id and e.owner_id = auth.uid()));
create policy own_attempts on student_attempts for all to authenticated
  using (exists (select 1 from exams e where e.id = exam_id and e.owner_id = auth.uid()))
  with check (exists (select 1 from exams e where e.id = exam_id and e.owner_id = auth.uid()));
create policy own_answers on student_answers for select to authenticated
  using (exists (select 1 from student_attempts a join exams e on e.id = a.exam_id where a.id = attempt_id and e.owner_id = auth.uid()));
create policy own_grading on grading_records for all to authenticated
  using (exists (select 1 from student_attempts a join exams e on e.id = a.exam_id where a.id = attempt_id and e.owner_id = auth.uid()))
  with check (exists (select 1 from student_attempts a join exams e on e.id = a.exam_id where a.id = attempt_id and e.owner_id = auth.uid()));
create policy own_events on exam_events for select to authenticated
  using (exists (select 1 from student_attempts a join exams e on e.id = a.exam_id where a.id = attempt_id and e.owner_id = auth.uid()));

-- Az anon szerepkörnek semmilyen jog nem marad.
revoke all on all tables in schema public from anon;
