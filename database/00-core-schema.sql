create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  created_at timestamptz not null default now(),
  full_name text,
  role text not null default 'student'
);
alter table public.profiles add column if not exists created_at timestamptz not null default now();
alter table public.profiles add column if not exists full_name text;
alter table public.profiles add column if not exists role text not null default 'student';
do $$ begin
  alter table public.profiles add constraint profiles_role_check check (role in ('admin','teacher','student','parent'));
exception when duplicate_object then null; when others then null; end $$;

create table if not exists public.academic_years (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  label text not null,
  is_current boolean not null default false
);
alter table public.academic_years add column if not exists created_at timestamptz not null default now();
alter table public.academic_years add column if not exists label text;
alter table public.academic_years add column if not exists is_current boolean not null default false;
do $$ begin
  create unique index if not exists academic_years_label_key on public.academic_years (label);
exception when others then
  raise notice 'Skipped unique index academic_years_label_key (existing data has duplicates): %', sqlerrm;
end $$;

do $$ begin
  create unique index if not exists academic_years_one_current on public.academic_years (is_current) where is_current;
exception when others then
  raise notice 'Skipped unique index academic_years_one_current (existing data has duplicates): %', sqlerrm;
end $$;

create table if not exists public.classes (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  grade text not null,
  section text not null,
  name text generated always as (grade || '-' || section) stored
);
alter table public.classes add column if not exists created_at timestamptz not null default now();
alter table public.classes add column if not exists grade text;
alter table public.classes add column if not exists section text;
alter table public.classes add column if not exists name text generated always as (grade || '-' || section) stored;
do $$ begin
  create unique index if not exists classes_grade_section_key on public.classes (grade, section);
exception when others then
  raise notice 'Skipped unique index classes_grade_section_key (existing data has duplicates): %', sqlerrm;
end $$;

create table if not exists public.teachers (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  profile_id uuid references public.profiles(id) on delete set null,
  full_name text,
  subject text
);
alter table public.teachers add column if not exists created_at timestamptz not null default now();
alter table public.teachers add column if not exists profile_id uuid references public.profiles(id) on delete set null;
alter table public.teachers add column if not exists full_name text;
alter table public.teachers add column if not exists subject text;
alter table public.teachers add column if not exists employee_number text;
alter table public.teachers add column if not exists father_husband_name text;
alter table public.teachers add column if not exists gender text;
alter table public.teachers add column if not exists date_of_birth date;
alter table public.teachers add column if not exists cnic text;
alter table public.teachers add column if not exists marital_status text;
alter table public.teachers add column if not exists religion text;
alter table public.teachers add column if not exists domicile text;
alter table public.teachers add column if not exists blood_group text;
alter table public.teachers add column if not exists photo_path text;
alter table public.teachers add column if not exists mobile_number text;
alter table public.teachers add column if not exists emergency_contact text;
alter table public.teachers add column if not exists email text;
alter table public.teachers add column if not exists current_address text;
alter table public.teachers add column if not exists permanent_address text;
alter table public.teachers add column if not exists designation text;
alter table public.teachers add column if not exists bps_grade text;
alter table public.teachers add column if not exists employment_type text;
alter table public.teachers add column if not exists date_of_first_appointment date;
alter table public.teachers add column if not exists date_of_joining_school date;
alter table public.teachers add column if not exists previous_school text;
alter table public.teachers add column if not exists status text not null default 'Active';
alter table public.teachers add column if not exists is_active boolean not null default true;
alter table public.teachers add column if not exists academic_qualification text;
alter table public.teachers add column if not exists qualification_subject text;
alter table public.teachers add column if not exists professional_qualification text;
alter table public.teachers add column if not exists university_board text;
alter table public.teachers add column if not exists passing_year text;
alter table public.teachers add column if not exists cnic_copy_path text;
alter table public.teachers add column if not exists appointment_order_path text;
alter table public.teachers add column if not exists degree_certificate_path text;
alter table public.teachers add column if not exists joining_report_path text;
alter table public.teachers add column if not exists parent_profile_id uuid;
do $$ begin
  create index if not exists teachers_profile_idx on public.teachers (profile_id);
exception when others then
  raise notice 'Skipped index teachers_profile_idx: %', sqlerrm;
end $$;

alter table public.classes add column if not exists class_teacher_id uuid references public.teachers(id) on delete set null;

create table if not exists public.subjects (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  name text not null
);
alter table public.subjects add column if not exists created_at timestamptz not null default now();
alter table public.subjects add column if not exists name text;
do $$ begin
  create unique index if not exists subjects_name_key on public.subjects (name);
exception when others then
  raise notice 'Skipped unique index subjects_name_key (existing data has duplicates): %', sqlerrm;
end $$;

create table if not exists public.students (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  full_name text not null,
  roll_no text,
  class_id uuid references public.classes(id) on delete set null,
  profile_id uuid references public.profiles(id) on delete set null,
  parent_profile_id uuid references public.profiles(id) on delete set null
);
alter table public.students add column if not exists created_at timestamptz not null default now();
alter table public.students add column if not exists full_name text;
alter table public.students add column if not exists roll_no text;
alter table public.students add column if not exists class_id uuid references public.classes(id) on delete set null;
alter table public.students add column if not exists profile_id uuid references public.profiles(id) on delete set null;
alter table public.students add column if not exists parent_profile_id uuid references public.profiles(id) on delete set null;
alter table public.students add column if not exists academic_year_id uuid references public.academic_years(id) on delete set null;
alter table public.students add column if not exists gr_number text;
alter table public.students add column if not exists date_of_birth date;
alter table public.students add column if not exists house text;
alter table public.students add column if not exists photo_path text;
alter table public.students add column if not exists bform_image_path text;
alter table public.students add column if not exists father_cnic_front_path text;
alter table public.students add column if not exists father_cnic_back_path text;
alter table public.students add column if not exists last_school_certificate_path text;
alter table public.students add column if not exists is_active boolean not null default true;
alter table public.students add column if not exists parent_phone text;
alter table public.students add column if not exists qr_token text default replace(gen_random_uuid()::text, '-', '');
update public.students set qr_token = replace(gen_random_uuid()::text, '-', '') where qr_token is null;
do $$ begin
  create unique index if not exists students_qr_token_key on public.students (qr_token);
exception when others then
  raise notice 'Skipped unique index students_qr_token_key (existing data has duplicates): %', sqlerrm;
end $$;
do $$ begin
  create unique index if not exists students_class_roll_key on public.students (class_id, roll_no) where roll_no is not null;
exception when others then
  raise notice 'Skipped unique index students_class_roll_key (existing data has duplicates): %', sqlerrm;
end $$;
do $$ begin
  create unique index if not exists students_gr_number_key on public.students (gr_number) where gr_number is not null;
exception when others then
  raise notice 'Skipped unique index students_gr_number_key (existing data has duplicates): %', sqlerrm;
end $$;
do $$ begin
  create index if not exists students_class_idx on public.students (class_id);
exception when others then
  raise notice 'Skipped index students_class_idx: %', sqlerrm;
end $$;
do $$ begin
  create index if not exists students_profile_idx on public.students (profile_id);
exception when others then
  raise notice 'Skipped index students_profile_idx: %', sqlerrm;
end $$;
do $$ begin
  create index if not exists students_parent_idx on public.students (parent_profile_id);
exception when others then
  raise notice 'Skipped index students_parent_idx: %', sqlerrm;
end $$;

create table if not exists public.student_history (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  student_id uuid not null references public.students(id) on delete cascade,
  event_type text not null,
  details text
);
alter table public.student_history add column if not exists created_at timestamptz not null default now();
alter table public.student_history add column if not exists student_id uuid references public.students(id) on delete cascade;
alter table public.student_history add column if not exists event_type text;
alter table public.student_history add column if not exists details text;
do $$ begin
  create index if not exists student_history_student_idx on public.student_history (student_id, created_at desc);
exception when others then
  raise notice 'Skipped index student_history_student_idx: %', sqlerrm;
end $$;

create table if not exists public.attendance (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  student_id uuid not null references public.students(id) on delete cascade,
  date date not null,
  status text not null default 'present',
  marked_by uuid
);
alter table public.attendance add column if not exists created_at timestamptz not null default now();
alter table public.attendance add column if not exists student_id uuid references public.students(id) on delete cascade;
alter table public.attendance add column if not exists date date;
alter table public.attendance add column if not exists status text not null default 'present';
alter table public.attendance add column if not exists marked_by uuid;
do $$ begin
  create index if not exists attendance_date_idx on public.attendance (date);
exception when others then
  raise notice 'Skipped index attendance_date_idx: %', sqlerrm;
end $$;
do $$ begin
  create index if not exists attendance_student_date_idx on public.attendance (student_id, date);
exception when others then
  raise notice 'Skipped index attendance_student_date_idx: %', sqlerrm;
end $$;

create table if not exists public.staff_attendance (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  teacher_id uuid not null references public.teachers(id) on delete cascade,
  date date not null,
  status text not null default 'present',
  marked_by uuid
);
alter table public.staff_attendance add column if not exists created_at timestamptz not null default now();
alter table public.staff_attendance add column if not exists teacher_id uuid references public.teachers(id) on delete cascade;
alter table public.staff_attendance add column if not exists date date;
alter table public.staff_attendance add column if not exists status text not null default 'present';
alter table public.staff_attendance add column if not exists marked_by uuid;

do $$ begin
  create unique index if not exists staff_attendance_teacher_date_key on public.staff_attendance (teacher_id, date);
exception when others then
  raise notice 'Skipped unique index staff_attendance_teacher_date_key (existing data has duplicates): %', sqlerrm;
end $$;

create table if not exists public.leave_requests (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  teacher_id uuid not null references public.teachers(id) on delete cascade,
  start_date date not null,
  end_date date not null,
  reason text,
  status text not null default 'pending',
  reviewed_by uuid,
  reviewed_at timestamptz
);
alter table public.leave_requests add column if not exists created_at timestamptz not null default now();
alter table public.leave_requests add column if not exists teacher_id uuid references public.teachers(id) on delete cascade;
alter table public.leave_requests add column if not exists start_date date;
alter table public.leave_requests add column if not exists end_date date;
alter table public.leave_requests add column if not exists reason text;
alter table public.leave_requests add column if not exists status text not null default 'pending';
alter table public.leave_requests add column if not exists reviewed_by uuid;
alter table public.leave_requests add column if not exists reviewed_at timestamptz;
do $$ begin
  create index if not exists leave_requests_teacher_idx on public.leave_requests (teacher_id);
exception when others then
  raise notice 'Skipped index leave_requests_teacher_idx: %', sqlerrm;
end $$;

create table if not exists public.timetable_entries (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  class_id uuid not null references public.classes(id) on delete cascade,
  day_of_week text not null,
  period_number integer not null,
  subject text,
  teacher_id uuid references public.teachers(id) on delete set null
);
alter table public.timetable_entries add column if not exists created_at timestamptz not null default now();
alter table public.timetable_entries add column if not exists class_id uuid references public.classes(id) on delete cascade;
alter table public.timetable_entries add column if not exists day_of_week text;
alter table public.timetable_entries add column if not exists period_number integer;
alter table public.timetable_entries add column if not exists subject text;
alter table public.timetable_entries add column if not exists teacher_id uuid references public.teachers(id) on delete set null;
do $$ begin
  create index if not exists timetable_class_idx on public.timetable_entries (class_id);
exception when others then
  raise notice 'Skipped index timetable_class_idx: %', sqlerrm;
end $$;
do $$ begin
  create index if not exists timetable_teacher_idx on public.timetable_entries (teacher_id);
exception when others then
  raise notice 'Skipped index timetable_teacher_idx: %', sqlerrm;
end $$;

create table if not exists public.assignments (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  class_id uuid references public.classes(id) on delete cascade,
  subject text,
  title text not null,
  due_date date,
  created_by uuid
);
alter table public.assignments add column if not exists created_at timestamptz not null default now();
alter table public.assignments add column if not exists class_id uuid references public.classes(id) on delete cascade;
alter table public.assignments add column if not exists subject text;
alter table public.assignments add column if not exists title text;
alter table public.assignments add column if not exists due_date date;
alter table public.assignments add column if not exists created_by uuid;
do $$ begin
  create index if not exists assignments_class_idx on public.assignments (class_id);
exception when others then
  raise notice 'Skipped index assignments_class_idx: %', sqlerrm;
end $$;

create table if not exists public.notices (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  title text not null,
  body text,
  audience text not null default 'all',
  created_by uuid
);
alter table public.notices add column if not exists created_at timestamptz not null default now();
alter table public.notices add column if not exists title text;
alter table public.notices add column if not exists body text;
alter table public.notices add column if not exists audience text not null default 'all';
alter table public.notices add column if not exists created_by uuid;

create table if not exists public.exams (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  name text not null,
  term text,
  academic_year_id uuid references public.academic_years(id) on delete set null,
  start_date date,
  end_date date
);
alter table public.exams add column if not exists created_at timestamptz not null default now();
alter table public.exams add column if not exists name text;
alter table public.exams add column if not exists term text;
alter table public.exams add column if not exists academic_year_id uuid references public.academic_years(id) on delete set null;
alter table public.exams add column if not exists start_date date;
alter table public.exams add column if not exists end_date date;
alter table public.exams add column if not exists fee_amount numeric;
alter table public.exams add column if not exists fee_due_date date;
alter table public.exams add column if not exists block_slip_unpaid boolean not null default false;
alter table public.exams add column if not exists is_formal boolean not null default false;
alter table public.exams add column if not exists results_status text not null default 'published';

create table if not exists public.exam_subjects (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  exam_id uuid not null references public.exams(id) on delete cascade,
  class_id uuid not null references public.classes(id) on delete cascade,
  subject_id uuid not null references public.subjects(id) on delete cascade,
  max_marks numeric not null default 100
);
alter table public.exam_subjects add column if not exists created_at timestamptz not null default now();
alter table public.exam_subjects add column if not exists exam_id uuid references public.exams(id) on delete cascade;
alter table public.exam_subjects add column if not exists class_id uuid references public.classes(id) on delete cascade;
alter table public.exam_subjects add column if not exists subject_id uuid references public.subjects(id) on delete cascade;
alter table public.exam_subjects add column if not exists max_marks numeric not null default 100;
alter table public.exam_subjects add column if not exists exam_date date;
alter table public.exam_subjects add column if not exists start_time time;
alter table public.exam_subjects add column if not exists end_time time;
alter table public.exam_subjects add column if not exists room text;
do $$ begin
  create index if not exists exam_subjects_exam_idx on public.exam_subjects (exam_id);
exception when others then
  raise notice 'Skipped index exam_subjects_exam_idx: %', sqlerrm;
end $$;

create table if not exists public.exam_results (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  student_id uuid not null references public.students(id) on delete cascade,
  exam_id uuid references public.exams(id) on delete cascade,
  subject_id uuid references public.subjects(id) on delete set null,
  subject text,
  exam_name text,
  term text,
  marks_obtained numeric,
  total_marks numeric
);
alter table public.exam_results add column if not exists created_at timestamptz not null default now();
alter table public.exam_results add column if not exists student_id uuid references public.students(id) on delete cascade;
alter table public.exam_results add column if not exists exam_id uuid references public.exams(id) on delete cascade;
alter table public.exam_results add column if not exists subject_id uuid references public.subjects(id) on delete set null;
alter table public.exam_results add column if not exists subject text;
alter table public.exam_results add column if not exists exam_name text;
alter table public.exam_results add column if not exists term text;
alter table public.exam_results add column if not exists marks_obtained numeric;
alter table public.exam_results add column if not exists total_marks numeric;
alter table public.exam_results add column if not exists result_status text not null default 'present';
do $$ begin
  create index if not exists exam_results_student_idx on public.exam_results (student_id);
exception when others then
  raise notice 'Skipped index exam_results_student_idx: %', sqlerrm;
end $$;
do $$ begin
  create index if not exists exam_results_exam_idx on public.exam_results (exam_id);
exception when others then
  raise notice 'Skipped index exam_results_exam_idx: %', sqlerrm;
end $$;

create table if not exists public.fees (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  student_id uuid not null references public.students(id) on delete cascade,
  charge_name text not null,
  amount numeric not null check (amount >= 0),
  status text not null default 'unpaid'
);
alter table public.fees add column if not exists created_at timestamptz not null default now();
alter table public.fees add column if not exists student_id uuid references public.students(id) on delete cascade;
alter table public.fees add column if not exists charge_name text;
alter table public.fees add column if not exists amount numeric;
alter table public.fees add column if not exists status text not null default 'unpaid';
alter table public.fees add column if not exists due_date date;
alter table public.fees add column if not exists exam_id text;
alter table public.fees add column if not exists discount numeric not null default 0;
alter table public.fees add column if not exists discount_reason text;
alter table public.fees add column if not exists kind text not null default 'general';
do $$ begin
  create index if not exists fees_student_idx on public.fees (student_id);
exception when others then
  raise notice 'Skipped index fees_student_idx: %', sqlerrm;
end $$;

create table if not exists public.grading_scales (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  name text not null,
  is_active boolean not null default false
);
alter table public.grading_scales add column if not exists created_at timestamptz not null default now();
alter table public.grading_scales add column if not exists name text;
alter table public.grading_scales add column if not exists is_active boolean not null default false;
create table if not exists public.grade_bands (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  grading_scale_id uuid not null references public.grading_scales(id) on delete cascade,
  grade_label text not null,
  min_percentage numeric not null,
  max_percentage numeric not null,
  remarks text
);
alter table public.grade_bands add column if not exists created_at timestamptz not null default now();
alter table public.grade_bands add column if not exists grading_scale_id uuid references public.grading_scales(id) on delete cascade;
alter table public.grade_bands add column if not exists grade_label text;
alter table public.grade_bands add column if not exists min_percentage numeric;
alter table public.grade_bands add column if not exists max_percentage numeric;
alter table public.grade_bands add column if not exists remarks text;
do $$ begin
  create index if not exists grade_bands_scale_idx on public.grade_bands (grading_scale_id);
exception when others then
  raise notice 'Skipped index grade_bands_scale_idx: %', sqlerrm;
end $$;

do $$ begin
  insert into public.grading_scales (name, is_active) select 'Default scale', true where not exists (select 1 from public.grading_scales);
exception when others then
  raise notice 'Skipped default grading scale: %', sqlerrm;
end $$;

create table if not exists public.house_points (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  house text not null,
  points integer not null,
  reason text
);
alter table public.house_points add column if not exists created_at timestamptz not null default now();
alter table public.house_points add column if not exists house text;
alter table public.house_points add column if not exists points integer;
alter table public.house_points add column if not exists reason text;

create table if not exists public.custom_field_definitions (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  form_type text not null,
  section text not null,
  label text not null,
  field_type text not null,
  options jsonb,
  is_required boolean not null default false,
  is_active boolean not null default true,
  display_order integer not null default 0,
  created_by uuid
);
alter table public.custom_field_definitions add column if not exists created_at timestamptz not null default now();
alter table public.custom_field_definitions add column if not exists form_type text;
alter table public.custom_field_definitions add column if not exists section text;
alter table public.custom_field_definitions add column if not exists label text;
alter table public.custom_field_definitions add column if not exists field_type text;
alter table public.custom_field_definitions add column if not exists options jsonb;
alter table public.custom_field_definitions add column if not exists is_required boolean not null default false;
alter table public.custom_field_definitions add column if not exists is_active boolean not null default true;
alter table public.custom_field_definitions add column if not exists display_order integer not null default 0;
alter table public.custom_field_definitions add column if not exists created_by uuid;
do $$ begin
  create index if not exists custom_field_defs_form_idx on public.custom_field_definitions (form_type, display_order);
exception when others then
  raise notice 'Skipped index custom_field_defs_form_idx: %', sqlerrm;
end $$;

create table if not exists public.custom_field_values (
  id uuid primary key default gen_random_uuid(),
  field_definition_id uuid not null references public.custom_field_definitions(id) on delete cascade,
  record_id uuid not null,
  value text,
  file_path text,
  updated_at timestamptz not null default now()
);
alter table public.custom_field_values add column if not exists field_definition_id uuid references public.custom_field_definitions(id) on delete cascade;
alter table public.custom_field_values add column if not exists record_id uuid;
alter table public.custom_field_values add column if not exists value text;
alter table public.custom_field_values add column if not exists file_path text;
alter table public.custom_field_values add column if not exists updated_at timestamptz not null default now();

do $$ begin
  create unique index if not exists custom_field_values_key on public.custom_field_values (field_definition_id, record_id);
exception when others then
  raise notice 'Skipped unique index custom_field_values_key (existing data has duplicates): %', sqlerrm;
end $$;
do $$ begin
  create index if not exists custom_field_values_record_idx on public.custom_field_values (record_id);
exception when others then
  raise notice 'Skipped index custom_field_values_record_idx: %', sqlerrm;
end $$;

create table if not exists public.admission_applications (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  application_seq bigint generated always as identity,
  student_full_name text not null,
  parent_contact text,
  status text not null default 'new'
);
alter table public.admission_applications add column if not exists created_at timestamptz not null default now();
alter table public.admission_applications add column if not exists application_seq bigint generated always as identity;
alter table public.admission_applications add column if not exists student_full_name text;
alter table public.admission_applications add column if not exists parent_contact text;
alter table public.admission_applications add column if not exists status text not null default 'new';
alter table public.admission_applications add column if not exists student_photo_path text;
alter table public.admission_applications add column if not exists gender text;
alter table public.admission_applications add column if not exists date_of_birth date;
alter table public.admission_applications add column if not exists place_of_birth text;
alter table public.admission_applications add column if not exists nationality text default 'Pakistani';
alter table public.admission_applications add column if not exists religion text;
alter table public.admission_applications add column if not exists blood_group text;
alter table public.admission_applications add column if not exists bform_number text;
alter table public.admission_applications add column if not exists bform_image_path text;
alter table public.admission_applications add column if not exists student_contact text;
alter table public.admission_applications add column if not exists student_email text;
alter table public.admission_applications add column if not exists city text;
alter table public.admission_applications add column if not exists father_name text;
alter table public.admission_applications add column if not exists father_occupation text;
alter table public.admission_applications add column if not exists caste text;
alter table public.admission_applications add column if not exists guardian_relationship text default 'Father';
alter table public.admission_applications add column if not exists father_cnic text;
alter table public.admission_applications add column if not exists father_cnic_front_path text;
alter table public.admission_applications add column if not exists father_cnic_back_path text;
alter table public.admission_applications add column if not exists last_school_name text;
alter table public.admission_applications add column if not exists last_school_class text;
alter table public.admission_applications add column if not exists last_school_certificate_path text;
alter table public.admission_applications add column if not exists class_applying_for text;
alter table public.admission_applications add column if not exists academic_year_id uuid references public.academic_years(id) on delete set null;
alter table public.admission_applications add column if not exists sibling_enrolled boolean not null default false;
alter table public.admission_applications add column if not exists sibling_name text;
alter table public.admission_applications add column if not exists declaration_accepted boolean not null default false;
alter table public.admission_applications add column if not exists section text;
alter table public.admission_applications add column if not exists gr_number text;
alter table public.admission_applications add column if not exists converted_student_id uuid references public.students(id) on delete set null;
do $$ begin
  create index if not exists admission_applications_status_idx on public.admission_applications (status, created_at desc);
exception when others then
  raise notice 'Skipped index admission_applications_status_idx: %', sqlerrm;
end $$;

create table if not exists public.admissions (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  student_name text not null,
  parent_name text,
  phone text,
  email text,
  grade_applying text,
  notes text,
  status text not null default 'new'
);
alter table public.admissions add column if not exists created_at timestamptz not null default now();
alter table public.admissions add column if not exists student_name text;
alter table public.admissions add column if not exists parent_name text;
alter table public.admissions add column if not exists phone text;
alter table public.admissions add column if not exists email text;
alter table public.admissions add column if not exists grade_applying text;
alter table public.admissions add column if not exists notes text;
alter table public.admissions add column if not exists status text not null default 'new';

insert into storage.buckets (id, name, public) values ('admission-documents', 'admission-documents', false) on conflict (id) do nothing;
insert into storage.buckets (id, name, public) values ('school-assets', 'school-assets', true) on conflict (id) do nothing;
