alter table public.client_profiles
  drop constraint if exists client_profiles_role_check;

alter table public.client_profiles
  add constraint client_profiles_role_check
  check (role in ('customer', 'freelancer', 'owner', 'student', 'deleted'));

create or replace function public.create_client_profile()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  requested_role text := lower(coalesce(new.raw_user_meta_data ->> 'portal_role', 'customer'));
begin
  if requested_role <> 'student' then
    requested_role := 'customer';
  end if;
  insert into public.client_profiles (id, email, display_name, role)
  values (
    new.id,
    coalesce(new.email, ''),
    coalesce(new.raw_user_meta_data ->> 'full_name', ''),
    requested_role
  )
  on conflict (id) do update set
    email = excluded.email,
    display_name = case when public.client_profiles.display_name = '' then excluded.display_name else public.client_profiles.display_name end,
    role = case
      when public.client_profiles.role in ('owner', 'freelancer', 'deleted') then public.client_profiles.role
      when public.client_profiles.role = 'customer' and excluded.role = 'student' then 'student'
      else public.client_profiles.role
    end;
  return new;
end;
$$;

-- Repair profiles for student registrations that may already exist before the
-- role constraint and student trigger were added.
update public.client_profiles profile
set role = 'student'
from auth.users auth_user
where profile.id = auth_user.id
  and profile.role = 'customer'
  and lower(coalesce(auth_user.raw_user_meta_data ->> 'portal_role', '')) = 'student';

create table if not exists public.courses (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique,
  title text not null,
  subtitle text not null default '',
  description text not null default '',
  exam_code text not null default '',
  access text not null default 'free',
  is_published boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.course_modules (
  id uuid primary key default gen_random_uuid(),
  course_id uuid not null references public.courses(id) on delete cascade,
  title text not null,
  description text not null default '',
  position integer not null default 0,
  unique (course_id, position)
);

create table if not exists public.course_lessons (
  id uuid primary key default gen_random_uuid(),
  module_id uuid not null references public.course_modules(id) on delete cascade,
  title text not null,
  lesson_type text not null check (lesson_type in ('video', 'reading', 'lab', 'quiz', 'flashcards')),
  content text not null default '',
  duration_minutes integer not null default 0,
  position integer not null default 0,
  unique (module_id, position)
);

create table if not exists public.course_enrollments (
  id uuid primary key default gen_random_uuid(),
  course_id uuid not null references public.courses(id) on delete cascade,
  student_id uuid not null references public.client_profiles(id) on delete cascade,
  enrolled_at timestamptz not null default now(),
  completed_at timestamptz,
  unique (course_id, student_id)
);

create table if not exists public.course_lesson_progress (
  student_id uuid not null references public.client_profiles(id) on delete cascade,
  lesson_id uuid not null references public.course_lessons(id) on delete cascade,
  completed_at timestamptz,
  updated_at timestamptz not null default now(),
  primary key (student_id, lesson_id)
);

alter table public.courses enable row level security;
alter table public.course_modules enable row level security;
alter table public.course_lessons enable row level security;
alter table public.course_enrollments enable row level security;
alter table public.course_lesson_progress enable row level security;

create policy "published_course_read" on public.courses for select to authenticated
using (is_published or (select public.is_client_desk_owner()));
create policy "course_module_read" on public.course_modules for select to authenticated
using (exists (select 1 from public.courses c where c.id = course_id and (c.is_published or public.is_client_desk_owner())));
create policy "course_lesson_read" on public.course_lessons for select to authenticated
using (exists (
  select 1 from public.course_modules m join public.courses c on c.id = m.course_id
  where m.id = module_id and (c.is_published or public.is_client_desk_owner())
));
create policy "student_own_enrollment" on public.course_enrollments for all to authenticated
using (student_id = (select auth.uid()) or (select public.is_client_desk_owner()))
with check (student_id = (select auth.uid()) or (select public.is_client_desk_owner()));
create policy "student_own_progress" on public.course_lesson_progress for all to authenticated
using (student_id = (select auth.uid()) or (select public.is_client_desk_owner()))
with check (student_id = (select auth.uid()) or (select public.is_client_desk_owner()));

grant select on public.courses, public.course_modules, public.course_lessons to authenticated;
grant select, insert on public.course_enrollments to authenticated;
grant select, insert, update on public.course_lesson_progress to authenticated;

insert into public.courses (slug, title, subtitle, description, exam_code, access, is_published)
values (
  'comptia-network-plus-n10-009',
  'CompTIA Network+ Preparation',
  'N10-009 practical exam preparation',
  'Build networking knowledge through guided lessons, subnetting practice, troubleshooting labs, flashcards, and timed mock exams.',
  'N10-009',
  'free',
  true
) on conflict (slug) do update set
  title = excluded.title,
  subtitle = excluded.subtitle,
  description = excluded.description,
  exam_code = excluded.exam_code,
  access = excluded.access,
  is_published = true;

create or replace function public.enroll_free_student_course()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
begin
  if new.role = 'student' then
    insert into public.course_enrollments (course_id, student_id)
    select id, new.id
    from public.courses
    where slug = 'comptia-network-plus-n10-009'
      and access = 'free'
      and is_published
    on conflict (course_id, student_id) do nothing;
  end if;
  return new;
end;
$$;

drop trigger if exists student_free_course_enrollment on public.client_profiles;
create trigger student_free_course_enrollment
after insert or update of role on public.client_profiles
for each row execute function public.enroll_free_student_course();
