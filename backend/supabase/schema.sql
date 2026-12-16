create table if not exists public.classes (
  id uuid primary key default gen_random_uuid(),
  name text not null unique,
  grade_level text not null,
  created_at timestamptz not null default now()
);

create table if not exists public.subjects (
  id uuid primary key default gen_random_uuid(),
  name text not null unique,
  created_at timestamptz not null default now()
);

create table if not exists public.students (
  id uuid primary key default gen_random_uuid(),
  auth_user_id uuid unique references auth.users(id) on delete set null,
  student_number text not null unique,
  full_name text not null,
  student_email text not null,
  class_id uuid not null references public.classes(id),
  guardian_name text,
  guardian_email text,
  boarding_status text not null default 'day_scholar' check (boarding_status in ('day_scholar', 'boarding')),
  status text not null default 'active' check (status in ('active', 'inactive', 'transferred')),
  created_at timestamptz not null default now()
);

create table if not exists public.teacher_assignments (
  id uuid primary key default gen_random_uuid(),
  teacher_email text not null,
  class_id uuid not null references public.classes(id) on delete cascade,
  subject_id uuid not null references public.subjects(id) on delete cascade,
  active boolean not null default true,
  created_at timestamptz not null default now(),
  unique (teacher_email, class_id, subject_id)
);

create table if not exists public.homework (
  id uuid primary key default gen_random_uuid(),
  teacher_email text not null,
  teacher_name text not null,
  class_id uuid not null references public.classes(id),
  subject_id uuid not null references public.subjects(id),
  title text not null,
  instructions text not null,
  storage_path text not null,
  original_file_name text not null,
  mime_type text not null check (mime_type in ('application/pdf', 'application/msword', 'application/vnd.openxmlformats-officedocument.wordprocessingml.document')),
  active_from timestamptz not null,
  deadline timestamptz not null,
  status text not null default 'published' check (status in ('draft', 'published', 'cancelled')),
  created_at timestamptz not null default now(),
  check (deadline > active_from)
);

create table if not exists public.homework_completions (
  id uuid primary key default gen_random_uuid(),
  homework_id uuid not null references public.homework(id) on delete cascade,
  student_id uuid not null references public.students(id) on delete cascade,
  completed_at timestamptz not null default now(),
  unique (homework_id, student_id)
);

create table if not exists public.exams (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  term text not null,
  status text not null default 'collecting' check (status in ('collecting', 'processed', 'released')),
  grading_system jsonb not null default '[]'::jsonb,
  created_at timestamptz not null default now(),
  released_at timestamptz,
  unique (name, term)
);

create table if not exists public.exam_subjects (
  id uuid primary key default gen_random_uuid(),
  exam_id uuid not null references public.exams(id) on delete cascade,
  class_id uuid not null references public.classes(id),
  subject_id uuid not null references public.subjects(id),
  teacher_email text not null,
  max_score numeric(7,2) not null check (max_score > 0),
  unique (exam_id, class_id, subject_id)
);

create table if not exists public.exam_marks (
  id uuid primary key default gen_random_uuid(),
  exam_id uuid not null references public.exams(id) on delete cascade,
  student_id uuid not null references public.students(id) on delete cascade,
  subject_id uuid not null references public.subjects(id),
  teacher_email text not null,
  score numeric(7,2) not null check (score >= 0),
  submitted_at timestamptz not null default now(),
  unique (exam_id, student_id, subject_id)
);

create table if not exists public.exam_results (
  id uuid primary key default gen_random_uuid(),
  exam_id uuid not null references public.exams(id) on delete cascade,
  student_id uuid not null references public.students(id) on delete cascade,
  class_id uuid not null references public.classes(id),
  total_score numeric(9,2) not null,
  average_score numeric(7,2) not null,
  overall_grade text not null,
  class_rank integer not null,
  created_at timestamptz not null default now(),
  unique (exam_id, student_id)
);

create table if not exists public.fee_accounts (
  id uuid primary key default gen_random_uuid(),
  student_id uuid not null references public.students(id) on delete cascade,
  term text not null,
  total_due numeric(12,2) not null default 0 check (total_due >= 0),
  amount_paid numeric(12,2) not null default 0 check (amount_paid >= 0),
  balance numeric(12,2) generated always as (greatest(total_due - amount_paid, 0)) stored,
  updated_at timestamptz not null default now(),
  unique (student_id, term)
);

create table if not exists public.fee_payments (
  id uuid primary key default gen_random_uuid(),
  receipt_number text not null unique,
  student_id uuid not null references public.students(id) on delete cascade,
  term text not null,
  amount numeric(12,2) not null check (amount > 0),
  method text not null check (method in ('mobile_money', 'bank_slip', 'cash_receipt')),
  reference text,
  recorded_by text not null,
  paid_at timestamptz not null default now()
);

create table if not exists public.school_notices (
  id uuid primary key default gen_random_uuid(),
  title text not null,
  message text not null,
  audience text not null check (audience in ('students', 'parents', 'families', 'staff')),
  class_id uuid references public.classes(id),
  published_by text not null,
  published_at timestamptz not null default now(),
  active boolean not null default true
);

create table if not exists public.family_messages (
  id uuid primary key default gen_random_uuid(),
  student_id uuid not null references public.students(id) on delete cascade,
  sender_email text not null,
  sender_display text not null,
  sender_role text not null check (sender_role in ('school', 'student', 'parent')),
  message text not null,
  created_at timestamptz not null default now()
);

create table if not exists public.school_site_content (
  id text primary key default 'main' check (id = 'main'),
  hero_heading text not null default 'Welcome to our school',
  hero_copy text not null default '',
  about_copy text not null default '',
  contact_email text not null default '',
  contact_phone text not null default '',
  contact_address text not null default '',
  map_location text not null default '',
  subjects text[] not null default '{}',
  activities text[] not null default '{}',
  updated_at timestamptz not null default now(),
  updated_by text
);

create table if not exists public.school_site_photos (
  id uuid primary key default gen_random_uuid(),
  storage_path text not null unique,
  original_file_name text not null,
  mime_type text not null check (mime_type in ('image/jpeg', 'image/png', 'image/webp')),
  alt_text text not null,
  description text not null,
  sort_order integer not null default 0,
  active boolean not null default true,
  created_by text not null,
  created_at timestamptz not null default now()
);

create index if not exists students_class_status_idx on public.students(class_id, status);
create index if not exists teacher_assignments_email_idx on public.teacher_assignments(teacher_email, active);
create index if not exists homework_active_class_idx on public.homework(class_id, status, active_from, deadline);
create index if not exists exam_marks_exam_subject_idx on public.exam_marks(exam_id, subject_id);
create index if not exists exam_results_exam_class_idx on public.exam_results(exam_id, class_id, class_rank);
create index if not exists fee_accounts_student_idx on public.fee_accounts(student_id, updated_at desc);
create index if not exists fee_payments_student_idx on public.fee_payments(student_id, paid_at desc);
create index if not exists school_notices_audience_date_idx on public.school_notices(audience, published_at desc) where active;
create index if not exists family_messages_student_date_idx on public.family_messages(student_id, created_at desc);
create index if not exists school_site_photos_order_idx on public.school_site_photos(active, sort_order, created_at);

create or replace function public.current_school_role()
returns text
language sql
stable
security definer
set search_path = public, auth
as $$
  select lower(replace(coalesce((
    select p.role from public.profiles p where lower(p.email) = lower(auth.jwt() ->> 'email') limit 1
  ), ''), ' ', '_'));
$$;

create or replace function public.is_school_staff()
returns boolean
language sql
stable
security definer
set search_path = public, auth
as $$
  select public.current_school_role() in ('admin', 'teacher', 'examination_officer', 'exam_officer', 'finance', 'finance_officer', 'librarian');
$$;

alter table public.classes enable row level security;
alter table public.subjects enable row level security;
alter table public.students enable row level security;
alter table public.teacher_assignments enable row level security;
alter table public.homework enable row level security;
alter table public.homework_completions enable row level security;
alter table public.exams enable row level security;
alter table public.exam_subjects enable row level security;
alter table public.exam_marks enable row level security;
alter table public.exam_results enable row level security;
alter table public.fee_accounts enable row level security;
alter table public.fee_payments enable row level security;
alter table public.school_notices enable row level security;
alter table public.family_messages enable row level security;
alter table public.school_site_content enable row level security;
alter table public.school_site_photos enable row level security;

create policy "authenticated users read classes" on public.classes for select to authenticated using (true);
create policy "authenticated users read subjects" on public.subjects for select to authenticated using (true);

create policy "students read own or assigned records" on public.students for select to authenticated using (
  auth_user_id = auth.uid()
  or lower(coalesce(guardian_email, '')) = lower(auth.jwt() ->> 'email')
  or public.current_school_role() in ('admin', 'teacher', 'examination_officer', 'exam_officer', 'finance', 'finance_officer')
);
create policy "admins manage students" on public.students for all to authenticated using (public.current_school_role() = 'admin') with check (public.current_school_role() = 'admin');

create policy "teachers and admins read assignments" on public.teacher_assignments for select to authenticated using (
  lower(teacher_email) = lower(auth.jwt() ->> 'email') or public.current_school_role() = 'admin'
);
create policy "admins manage teacher assignments" on public.teacher_assignments for all to authenticated using (public.current_school_role() = 'admin') with check (public.current_school_role() = 'admin');

create policy "view active class homework" on public.homework for select to authenticated using (
  (status = 'published' and active_from <= now() and deadline > now() and exists (
    select 1 from public.students s where s.class_id = homework.class_id and s.status = 'active'
      and (s.auth_user_id = auth.uid() or lower(coalesce(s.guardian_email, '')) = lower(auth.jwt() ->> 'email'))
  ))
  or lower(teacher_email) = lower(auth.jwt() ->> 'email')
  or public.current_school_role() in ('admin', 'examination_officer', 'exam_officer')
);
create policy "assigned teachers manage homework" on public.homework for all to authenticated using (
  lower(teacher_email) = lower(auth.jwt() ->> 'email') and exists (
    select 1 from public.teacher_assignments a where a.teacher_email = homework.teacher_email and a.class_id = homework.class_id and a.subject_id = homework.subject_id and a.active
  )
) with check (
  lower(teacher_email) = lower(auth.jwt() ->> 'email') and exists (
    select 1 from public.teacher_assignments a where a.teacher_email = homework.teacher_email and a.class_id = homework.class_id and a.subject_id = homework.subject_id and a.active
  )
);

create policy "view own homework completion" on public.homework_completions for select to authenticated using (
  exists (select 1 from public.students s where s.id = student_id and (s.auth_user_id = auth.uid() or lower(coalesce(s.guardian_email, '')) = lower(auth.jwt() ->> 'email')))
  or public.current_school_role() in ('admin', 'teacher')
);
create policy "students complete own homework" on public.homework_completions for insert to authenticated with check (
  exists (select 1 from public.students s where s.id = student_id and (s.auth_user_id = auth.uid() or lower(coalesce(s.guardian_email, '')) = lower(auth.jwt() ->> 'email')))
);
create policy "students update own homework completion" on public.homework_completions for update to authenticated using (
  exists (select 1 from public.students s where s.id = student_id and (s.auth_user_id = auth.uid() or lower(coalesce(s.guardian_email, '')) = lower(auth.jwt() ->> 'email')))
) with check (
  exists (select 1 from public.students s where s.id = student_id and (s.auth_user_id = auth.uid() or lower(coalesce(s.guardian_email, '')) = lower(auth.jwt() ->> 'email')))
);

create policy "staff and students read exams" on public.exams for select to authenticated using (
  public.current_school_role() in ('admin', 'teacher', 'examination_officer', 'exam_officer')
  or (status = 'released' and exists (select 1 from public.exam_results r join public.students s on s.id = r.student_id where r.exam_id = exams.id and (s.auth_user_id = auth.uid() or lower(coalesce(s.guardian_email, '')) = lower(auth.jwt() ->> 'email'))))
);
create policy "exam office manages exams" on public.exams for all to authenticated using (public.current_school_role() in ('admin', 'examination_officer', 'exam_officer')) with check (public.current_school_role() in ('admin', 'examination_officer', 'exam_officer'));

create policy "authenticated users read exam requirements" on public.exam_subjects for select to authenticated using (true);
create policy "exam office manages requirements" on public.exam_subjects for all to authenticated using (public.current_school_role() in ('admin', 'examination_officer', 'exam_officer')) with check (public.current_school_role() in ('admin', 'examination_officer', 'exam_officer'));

create policy "authorized users read marks" on public.exam_marks for select to authenticated using (
  lower(teacher_email) = lower(auth.jwt() ->> 'email')
  or public.current_school_role() in ('admin', 'examination_officer', 'exam_officer')
  or (exists (select 1 from public.exams e where e.id = exam_id and e.status = 'released') and exists (
    select 1 from public.students s where s.id = student_id and (s.auth_user_id = auth.uid() or lower(coalesce(s.guardian_email, '')) = lower(auth.jwt() ->> 'email'))
  ))
);
create policy "assigned teachers submit marks" on public.exam_marks for insert to authenticated with check (
  lower(teacher_email) = lower(auth.jwt() ->> 'email')
  and exists (
    select 1 from public.exam_subjects es join public.students s on s.class_id = es.class_id
    join public.exams e on e.id = es.exam_id
    where es.exam_id = exam_marks.exam_id and es.subject_id = exam_marks.subject_id and es.teacher_email = exam_marks.teacher_email
      and es.class_id = s.class_id and s.id = exam_marks.student_id and s.status = 'active'
      and e.status = 'collecting' and exam_marks.score <= es.max_score
  )
);
create policy "assigned teachers update marks" on public.exam_marks for update to authenticated using (
  lower(teacher_email) = lower(auth.jwt() ->> 'email') and exists (
    select 1 from public.exam_subjects es join public.students s on s.class_id = es.class_id join public.exams e on e.id = es.exam_id
    where es.exam_id = exam_marks.exam_id and es.subject_id = exam_marks.subject_id and es.teacher_email = exam_marks.teacher_email
      and s.id = exam_marks.student_id and s.status = 'active' and e.status = 'collecting' and exam_marks.score <= es.max_score
  )
) with check (
  lower(teacher_email) = lower(auth.jwt() ->> 'email') and exists (
    select 1 from public.exam_subjects es join public.students s on s.class_id = es.class_id join public.exams e on e.id = es.exam_id
    where es.exam_id = exam_marks.exam_id and es.subject_id = exam_marks.subject_id and es.teacher_email = exam_marks.teacher_email
      and s.id = exam_marks.student_id and s.status = 'active' and e.status = 'collecting' and exam_marks.score <= es.max_score
  )
);

create policy "released results visible to student and staff" on public.exam_results for select to authenticated using (
  public.current_school_role() in ('admin', 'teacher', 'examination_officer', 'exam_officer')
  or (exists (select 1 from public.exams e where e.id = exam_id and e.status = 'released') and exists (
    select 1 from public.students s where s.id = student_id and (s.auth_user_id = auth.uid() or lower(coalesce(s.guardian_email, '')) = lower(auth.jwt() ->> 'email'))
  ))
);
create policy "exam office manages results" on public.exam_results for all to authenticated using (public.current_school_role() in ('admin', 'examination_officer', 'exam_officer')) with check (public.current_school_role() in ('admin', 'examination_officer', 'exam_officer'));

create policy "authorized users read fee accounts" on public.fee_accounts for select to authenticated using (
  public.current_school_role() in ('admin', 'finance', 'finance_officer')
  or exists (select 1 from public.students s where s.id = student_id and (s.auth_user_id = auth.uid() or lower(coalesce(s.guardian_email, '')) = lower(auth.jwt() ->> 'email')))
);
create policy "finance manages fee accounts" on public.fee_accounts for all to authenticated using (public.current_school_role() in ('admin', 'finance', 'finance_officer')) with check (public.current_school_role() in ('admin', 'finance', 'finance_officer'));

create policy "authorized users read fee payments" on public.fee_payments for select to authenticated using (
  public.current_school_role() in ('admin', 'finance', 'finance_officer')
  or exists (select 1 from public.students s where s.id = student_id and (s.auth_user_id = auth.uid() or lower(coalesce(s.guardian_email, '')) = lower(auth.jwt() ->> 'email')))
);

create policy "families read published notices" on public.school_notices for select to authenticated using (
  active and (
    public.current_school_role() in ('admin', 'teacher', 'examination_officer', 'exam_officer', 'finance', 'finance_officer', 'librarian')
    or (audience in ('students', 'families') and exists (
      select 1 from public.students s where (s.auth_user_id = auth.uid() or lower(coalesce(s.guardian_email, '')) = lower(auth.jwt() ->> 'email'))
        and (school_notices.class_id is null or school_notices.class_id = s.class_id)
    ))
    or (audience in ('parents', 'families') and exists (
      select 1 from public.students s where lower(coalesce(s.guardian_email, '')) = lower(auth.jwt() ->> 'email')
        and (school_notices.class_id is null or school_notices.class_id = s.class_id)
    ))
  )
);
create policy "admins publish school notices" on public.school_notices for all to authenticated using (public.current_school_role() = 'admin') with check (public.current_school_role() = 'admin');

create policy "families and office read private message threads" on public.family_messages for select to authenticated using (
  public.current_school_role() in ('admin', 'teacher')
  or exists (select 1 from public.students s where s.id = student_id and (s.auth_user_id = auth.uid() or lower(coalesce(s.guardian_email, '')) = lower(auth.jwt() ->> 'email')))
);
create policy "families and office send private messages" on public.family_messages for insert to authenticated with check (
  (sender_role in ('student', 'parent') and exists (
    select 1 from public.students s where s.id = student_id and (s.auth_user_id = auth.uid() or lower(coalesce(s.guardian_email, '')) = lower(auth.jwt() ->> 'email'))
  ))
  or (sender_role = 'school' and public.current_school_role() in ('admin', 'teacher'))
);

create policy "public can read school website content" on public.school_site_content for select to anon, authenticated using (true);
create policy "admins manage school website content" on public.school_site_content for all to authenticated using (public.current_school_role() = 'admin') with check (public.current_school_role() = 'admin');
create policy "public can read active school photos" on public.school_site_photos for select to anon, authenticated using (active);
create policy "admins manage school photos" on public.school_site_photos for all to authenticated using (public.current_school_role() = 'admin') with check (public.current_school_role() = 'admin');

create or replace function public.record_fee_payment(
  p_student_id uuid,
  p_term text,
  p_amount numeric,
  p_method text,
  p_reference text,
  p_recorded_by text
)
returns public.fee_payments
language plpgsql
security definer
set search_path = public, auth
as $$
declare
  account public.fee_accounts;
  payment public.fee_payments;
  next_receipt text;
begin
  if coalesce(auth.role(), '') <> 'service_role' and public.current_school_role() not in ('admin', 'finance', 'finance_officer') then
    raise exception 'Finance role required to record payments';
  end if;
  if p_amount is null or p_amount <= 0 or p_method not in ('mobile_money', 'bank_slip', 'cash_receipt') then
    raise exception 'Invalid payment details';
  end if;
  select * into account from public.fee_accounts where student_id = p_student_id and term = p_term for update;
  if not found then raise exception 'Create a fee account before recording a payment'; end if;
  if p_amount > account.balance then raise exception 'Payment exceeds the outstanding balance'; end if;
  next_receipt := 'RCP-' || to_char(now(), 'YYYYMMDD') || '-' || upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 8));
  insert into public.fee_payments(receipt_number, student_id, term, amount, method, reference, recorded_by)
    values (next_receipt, p_student_id, p_term, p_amount, p_method, nullif(trim(p_reference), ''), p_recorded_by)
    returning * into payment;
  update public.fee_accounts set amount_paid = amount_paid + p_amount, updated_at = now() where id = account.id;
  return payment;
end;
$$;

revoke all on function public.record_fee_payment(uuid, text, numeric, text, text, text) from public;
grant execute on function public.record_fee_payment(uuid, text, numeric, text, text, text) to authenticated, service_role;

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('homework-files', 'homework-files', false, 10485760, array['application/pdf', 'application/msword', 'application/vnd.openxmlformats-officedocument.wordprocessingml.document'])
on conflict (id) do update set public = false, file_size_limit = 10485760, allowed_mime_types = excluded.allowed_mime_types;

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('school-site-media', 'school-site-media', false, 10485760, array['image/jpeg', 'image/png', 'image/webp'])
on conflict (id) do update set public = false, file_size_limit = 10485760, allowed_mime_types = excluded.allowed_mime_types;

create policy "teachers upload homework files" on storage.objects for insert to authenticated with check (
  bucket_id = 'homework-files' and (storage.foldername(name))[1] = auth.uid()::text and public.current_school_role() = 'teacher'
);
create policy "homework files visible to assigned students and teachers" on storage.objects for select to authenticated using (
  bucket_id = 'homework-files' and (
    (storage.foldername(name))[1] = auth.uid()::text
    or exists (
      select 1 from public.homework h join public.students s on s.class_id = h.class_id
      where h.storage_path = name and h.status = 'published' and h.active_from <= now() and h.deadline > now() and s.status = 'active'
        and (s.auth_user_id = auth.uid() or lower(coalesce(s.guardian_email, '')) = lower(auth.jwt() ->> 'email'))
    )
  )
);

create policy "admins upload school website media" on storage.objects for insert to authenticated with check (
  bucket_id = 'school-site-media' and public.current_school_role() = 'admin'
);

do $$
begin
  alter publication supabase_realtime add table public.fee_accounts;
exception
  when duplicate_object then null;
  when undefined_object then null;
end;
$$;
