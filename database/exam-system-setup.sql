-- ONE-TIME DATABASE SETUP for the Exam System
-- (paper schedule, student QR codes, exam slips, exam fees with receipts, result publishing,
--  exam-hall attendance, seating, invigilation duty, re-check requests)
-- In Supabase: SQL Editor -> New query -> paste ALL of this -> press Run.
-- Safe to run more than once. Run it BEFORE using the new pages.

-- 1. Student QR code: every student (old and new) gets a random secret code automatically
alter table public.students add column if not exists qr_token text default replace(gen_random_uuid()::text, '-', '');
update public.students set qr_token = replace(gen_random_uuid()::text, '-', '') where qr_token is null;
create unique index if not exists students_qr_token_key on public.students (qr_token);

-- 2. Paper date, time and room for each subject of an exam
alter table public.exam_subjects add column if not exists exam_date date;
alter table public.exam_subjects add column if not exists start_time time;
alter table public.exam_subjects add column if not exists end_time time;
alter table public.exam_subjects add column if not exists room text;

-- 3. Exam settings: exam fee, slip rule and result status
--    results_status: open (teachers enter marks) -> locked (admin verifying) -> published (students can see)
--    Old exams and teacher class tests stay "published" so nothing disappears for students.
alter table public.exams add column if not exists fee_amount numeric;
alter table public.exams add column if not exists fee_due_date date;
alter table public.exams add column if not exists block_slip_unpaid boolean not null default false;
alter table public.exams add column if not exists is_formal boolean not null default false;
alter table public.exams add column if not exists results_status text not null default 'published';

-- 4. Absent / medical leave / withdrawn flag on every mark
alter table public.exam_results add column if not exists result_status text not null default 'present';

-- 5. Fees: link to an exam, discounts and waivers
alter table public.fees add column if not exists exam_id text;
alter table public.fees add column if not exists discount numeric not null default 0;
alter table public.fees add column if not exists discount_reason text;
alter table public.fees add column if not exists due_date date;
alter table public.fees add column if not exists kind text not null default 'general';

-- 6. Payments (part payments + receipts)
create sequence if not exists public.fee_receipt_seq;
create table if not exists public.fee_payments (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  fee_id text not null,
  student_id text not null,
  amount numeric not null check (amount > 0),
  paid_on date not null default current_date,
  method text,
  note text,
  receipt_no text not null unique default ('R' || to_char(now(), 'YYMM') || '-' || lpad(nextval('public.fee_receipt_seq')::text, 5, '0')),
  received_by text
);
create index if not exists fee_payments_fee_idx on public.fee_payments (fee_id);
create index if not exists fee_payments_student_idx on public.fee_payments (student_id);

-- 7. Exam hall attendance (scan the student's QR at the door)
create table if not exists public.exam_attendance (
  id uuid primary key default gen_random_uuid(),
  exam_subject_id text not null,
  exam_id text not null,
  student_id text not null,
  status text not null default 'present',
  marked_by text,
  marked_at timestamptz not null default now(),
  unique (exam_subject_id, student_id)
);

-- 8. Seating plan (room and seat number for each student)
create table if not exists public.exam_seating (
  id uuid primary key default gen_random_uuid(),
  exam_id text not null,
  student_id text not null,
  class_id text,
  room text not null,
  seat_no integer not null,
  unique (exam_id, student_id)
);

-- 9. Invigilation duty roster
create table if not exists public.exam_duties (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  exam_id text not null,
  teacher_id text not null,
  duty_date date not null,
  start_time time,
  end_time time,
  room text,
  note text
);
create index if not exists exam_duties_exam_idx on public.exam_duties (exam_id);

-- 10. Marks re-check requests
create table if not exists public.recheck_requests (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  exam_id text,
  exam_result_id text not null,
  student_id text not null,
  subject text,
  old_marks numeric,
  total_marks numeric,
  reason text not null,
  requested_by text,
  status text not null default 'pending',
  new_marks numeric,
  admin_note text,
  resolved_by text,
  resolved_at timestamptz
);
create index if not exists recheck_student_idx on public.recheck_requests (student_id);

-- Only the portal's server reads or changes these tables.
alter table public.fee_payments enable row level security;
alter table public.exam_attendance enable row level security;
alter table public.exam_seating enable row level security;
alter table public.exam_duties enable row level security;
alter table public.recheck_requests enable row level security;

-- 11. Students and parents can only read marks of PUBLISHED exams (staff see everything).
create or replace function public.is_staff() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.profiles where id = auth.uid() and role in ('admin', 'teacher'))
$$;

create or replace function public.exam_visible_to_students(eid text) returns boolean
language sql stable security definer set search_path = public as $$
  select coalesce((select e.results_status = 'published' from public.exams e where e.id::text = eid), true)
$$;

drop policy if exists "students see published results only" on public.exam_results;
create policy "students see published results only" on public.exam_results
  as restrictive for select to authenticated
  using (public.is_staff() or exam_id is null or public.exam_visible_to_students(exam_id::text));

-- Pass mark used for pass/fail and the weak-student list (change it any time in the portal)
do $$
begin
  if to_regclass('public.portal_settings') is not null then
    insert into public.portal_settings (key, value) values ('pass_percentage', '33') on conflict (key) do nothing;
  end if;
end $$;

-- 12. Parent's WhatsApp number (used for fee reminders)
alter table public.students add column if not exists parent_phone text;

-- 13. One-time password change requests (student/parent asks, teacher/admin approves)
create table if not exists public.password_requests (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  profile_id text not null,
  student_id text,
  kind text not null default 'student',
  status text not null default 'pending',   -- pending, approved, used, rejected, reset
  approved_by text,
  approved_at timestamptz,
  used_at timestamptz
);
create index if not exists password_requests_profile_idx on public.password_requests (profile_id);
alter table public.password_requests enable row level security;

-- 14. Auto-generated passwords, kept ENCRYPTED so the admin can look them up until the student sets their own.
create table if not exists public.login_vault (
  profile_id text primary key,
  secret text not null,
  source text,
  created_at timestamptz not null default now()
);
alter table public.login_vault enable row level security;

-- 15. Class teacher: a teacher can be made the class teacher of a class (gives access without a timetable)
alter table public.classes add column if not exists class_teacher_id text;

-- 16. Extra books added by the school (the STBB textbook list is built into the portal)
create table if not exists public.books (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  title text not null,
  grade integer,                 -- class number 1 to 12; empty = every class
  subject text,
  medium text,
  url text not null,
  note text,
  added_by text
);
alter table public.books enable row level security;
