begin;

alter table public.client_profiles
  add column if not exists requested_portal_role text;

alter table public.client_profiles
  drop constraint if exists client_profiles_requested_portal_role_check;

alter table public.client_profiles
  add constraint client_profiles_requested_portal_role_check
  check (requested_portal_role is null or requested_portal_role in ('customer', 'student'));

create table if not exists public.client_profile_portal_memberships (
  profile_id uuid not null references public.client_profiles(id) on delete cascade,
  portal_role text not null check (portal_role in ('customer', 'freelancer', 'student')),
  approved_by uuid references public.client_profiles(id) on delete set null,
  approved_at timestamptz not null default now(),
  primary key (profile_id, portal_role)
);

create index if not exists client_profile_portal_memberships_role_idx
  on public.client_profile_portal_memberships(portal_role, profile_id);

insert into public.client_profile_portal_memberships (profile_id, portal_role)
select id, role
from public.client_profiles
where portal_access and role in ('customer', 'freelancer', 'student')
on conflict (profile_id, portal_role) do nothing;

alter table public.client_profile_portal_memberships enable row level security;
revoke all on public.client_profile_portal_memberships from public, anon, authenticated;
grant select on public.client_profile_portal_memberships to authenticated;

drop policy if exists "portal_memberships_read_self_or_owner" on public.client_profile_portal_memberships;
create policy "portal_memberships_read_self_or_owner"
on public.client_profile_portal_memberships for select to authenticated
using (
  profile_id = (select auth.uid())
  or (select public.is_client_desk_owner())
);

create or replace function public.is_client_desk_role(p_role text)
returns boolean
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select case
    when p_role = 'owner' then exists (
      select 1
      from public.client_profiles profile
      where profile.id = (select auth.uid())
        and profile.role = 'owner'
        and profile.portal_access
    )
    when p_role in ('customer', 'freelancer', 'student') then exists (
      select 1
      from public.client_profiles profile
      join public.client_profile_portal_memberships membership
        on membership.profile_id = profile.id
       and membership.portal_role = p_role
      where profile.id = (select auth.uid())
        and profile.role = p_role
        and profile.portal_access
    )
    else false
  end;
$$;

revoke all on function public.is_client_desk_role(text) from public, anon;
grant execute on function public.is_client_desk_role(text) to authenticated, service_role;

create or replace function public.is_client_desk_active()
returns boolean
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select
    (select public.is_client_desk_role('owner'))
    or (select public.is_client_desk_role('customer'))
    or (select public.is_client_desk_role('freelancer'))
    or (select public.is_client_desk_role('student'));
$$;

revoke all on function public.is_client_desk_active() from public, anon;
grant execute on function public.is_client_desk_active() to authenticated, service_role;

create or replace function public.is_client_desk_owner()
returns boolean
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select public.is_client_desk_role('owner');
$$;

revoke all on function public.is_client_desk_owner() from public, anon;
grant execute on function public.is_client_desk_owner() to authenticated, service_role;

create or replace function public.is_project_freelancer(p_project_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select (select public.is_client_desk_role('freelancer'))
    and exists (
      select 1
      from public.project_team_members team
      where team.project_id = p_project_id
        and team.user_id = (select auth.uid())
    );
$$;

revoke all on function public.is_project_freelancer(uuid) from public, anon;
grant execute on function public.is_project_freelancer(uuid) to authenticated, service_role;

create or replace function public.can_access_project(p_project_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select (select public.is_client_desk_role('owner'))
    or (select public.is_project_freelancer(p_project_id))
    or (
      (select public.is_client_desk_role('customer'))
      and exists (
        select 1
        from public.projects project
        where project.id = p_project_id
          and project.customer_id = (select auth.uid())
      )
    );
$$;

revoke all on function public.can_access_project(uuid) from public, anon;
grant execute on function public.can_access_project(uuid) to authenticated, service_role;

create or replace function public.owner_set_portal_memberships(p_user_id uuid, p_portal_roles text[])
returns void
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  approved_roles text[] := coalesce((
    select array_agg(distinct selected.portal_role order by selected.portal_role)
    from unnest(coalesce(p_portal_roles, '{}'::text[])) as selected(portal_role)
  ), '{}'::text[]);
  target_role text;
  has_portal_access boolean;
begin
  if not (select public.is_client_desk_owner()) then
    raise exception 'Admin access is required.';
  end if;
  if exists (
    select 1
    from unnest(coalesce(p_portal_roles, '{}'::text[])) as selected(portal_role)
    where selected.portal_role is null
       or selected.portal_role not in ('customer', 'freelancer', 'student')
  ) then
    raise exception 'Choose only Client, Staff, or Student portal access.';
  end if;

  select profile.role, profile.portal_access
    into target_role, has_portal_access
  from public.client_profiles profile
  where profile.id = p_user_id
    and profile.role <> 'owner'
    and profile.role <> 'deleted'
  for update;
  if not found then
    raise exception 'Account not found or cannot be changed.';
  end if;
  if has_portal_access and cardinality(approved_roles) = 0 then
    raise exception 'Disable portal access before removing the account’s final approved portal.';
  end if;

  delete from public.client_profile_portal_memberships
  where profile_id = p_user_id;

  insert into public.client_profile_portal_memberships (profile_id, portal_role, approved_by)
  select p_user_id, selected.portal_role, (select auth.uid())
  from unnest(approved_roles) as selected(portal_role);

  if not ('freelancer' = any(approved_roles)) then
    delete from public.project_team_members where user_id = p_user_id;
    update public.project_steps
    set owner_id = null,
        owner_display_name = '',
        updated_at = now()
    where owner_id = p_user_id;
  end if;

  update public.client_profiles
  set role = case
        when target_role = any(approved_roles) then target_role
        else coalesce(approved_roles[1], 'customer')
      end,
      updated_at = now()
  where id = p_user_id;

  insert into public.client_desk_audit_log (actor_id, action, details)
  values (
    (select auth.uid()),
    'portal_memberships_updated',
    jsonb_build_object('user_id', p_user_id, 'portal_roles', approved_roles)
  );
end;
$$;

revoke all on function public.owner_set_portal_memberships(uuid, text[]) from public, anon;
grant execute on function public.owner_set_portal_memberships(uuid, text[]) to authenticated;

create or replace function public.switch_my_portal_role(p_portal_role text)
returns void
language plpgsql
security definer
set search_path = public, pg_temp
as $$
begin
  if (select auth.uid()) is null then
    raise exception 'Authentication is required.';
  end if;
  if p_portal_role is null or p_portal_role not in ('customer', 'freelancer', 'student') then
    raise exception 'Choose an approved portal.';
  end if;

  update public.client_profiles profile
  set role = p_portal_role,
      updated_at = now()
  where profile.id = (select auth.uid())
    and profile.portal_access
    and exists (
      select 1
      from public.client_profile_portal_memberships membership
      where membership.profile_id = profile.id
        and membership.portal_role = p_portal_role
    );

  if not found then
    raise exception 'This portal has not been approved for your account.';
  end if;
end;
$$;

revoke all on function public.switch_my_portal_role(text) from public, anon;
grant execute on function public.switch_my_portal_role(text) to authenticated;

create or replace function public.owner_set_freelancer_role(p_user_id uuid, p_role text)
returns void
language plpgsql
security definer
set search_path = public, pg_temp
as $$
begin
  if p_role is null or p_role not in ('customer', 'freelancer') then
    raise exception 'Only Client or Staff portal access can be assigned here.';
  end if;
  perform public.owner_set_portal_memberships(p_user_id, array[p_role]);
end;
$$;

revoke all on function public.owner_set_freelancer_role(uuid, text) from public, anon;
grant execute on function public.owner_set_freelancer_role(uuid, text) to authenticated;

create or replace function public.owner_set_project_team(p_project_id uuid, p_freelancer_ids uuid[])
returns void
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  freelancer_ids uuid[] := coalesce(p_freelancer_ids, '{}'::uuid[]);
begin
  if not (select public.is_client_desk_owner()) then
    raise exception 'Admin access is required.';
  end if;
  if not exists (select 1 from public.projects where id = p_project_id) then
    raise exception 'Project not found.';
  end if;
  if exists (
    select 1
    from unnest(freelancer_ids) selected(user_id)
    left join public.client_profiles profile on profile.id = selected.user_id
    where profile.id is null
      or not profile.portal_access
      or not exists (
        select 1
        from public.client_profile_portal_memberships membership
        where membership.profile_id = profile.id
          and membership.portal_role = 'freelancer'
      )
  ) then
    raise exception 'Every assigned account must have enabled, approved Staff portal access.';
  end if;

  delete from public.project_team_members where project_id = p_project_id;
  insert into public.project_team_members (project_id, user_id, assigned_by)
  select p_project_id, selected.user_id, (select auth.uid())
  from (select distinct unnest(freelancer_ids) as user_id) selected;
end;
$$;

revoke all on function public.owner_set_project_team(uuid, uuid[]) from public, anon;
grant execute on function public.owner_set_project_team(uuid, uuid[]) to authenticated;

create or replace function public.owner_assign_project_step(
  p_step_id uuid,
  p_owner_id uuid default null,
  p_due_at timestamptz default null
)
returns void
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  project_step public.project_steps%rowtype;
  assignee_name text;
begin
  if not (select public.is_client_desk_owner()) then
    raise exception 'Admin access is required.';
  end if;

  select step.* into project_step
  from public.project_steps step
  where step.id = p_step_id
  for update;
  if not found then raise exception 'Project step not found.'; end if;

  if p_owner_id is not null then
    select profile.display_name into assignee_name
    from public.client_profiles profile
    join public.project_team_members team
      on team.user_id = profile.id and team.project_id = project_step.project_id
    where profile.id = p_owner_id
      and profile.portal_access
      and exists (
        select 1
        from public.client_profile_portal_memberships membership
        where membership.profile_id = profile.id
          and membership.portal_role = 'freelancer'
      );
    if not found then raise exception 'Choose an enabled Staff account assigned to this project.'; end if;
  end if;

  update public.project_steps
  set owner_id = p_owner_id,
      owner_display_name = case
        when p_owner_id is null or coalesce(trim(assignee_name), '') = '' then ''
        else trim(assignee_name)
      end,
      due_at = p_due_at,
      updated_at = now()
  where id = p_step_id;
end;
$$;

revoke all on function public.owner_assign_project_step(uuid, uuid, timestamptz) from public, anon;
grant execute on function public.owner_assign_project_step(uuid, uuid, timestamptz) to authenticated;

create or replace function public.owner_create_project_step(
  p_project_id uuid,
  p_stage_id uuid,
  p_title text,
  p_description text,
  p_owner_id uuid,
  p_due_at timestamptz
)
returns uuid
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  stage_project_id uuid;
  assignee_name text;
  next_position integer;
  new_step_id uuid;
  task_title text := trim(coalesce(p_title, ''));
  task_description text := trim(coalesce(p_description, ''));
begin
  if not (select public.is_client_desk_owner()) then
    raise exception 'Admin access is required.';
  end if;
  if char_length(task_title) not between 1 and 240 then
    raise exception 'Enter a task title between 1 and 240 characters.';
  end if;
  if char_length(task_description) not between 1 and 2000 then
    raise exception 'Enter task details between 1 and 2000 characters.';
  end if;
  if p_due_at is null then
    raise exception 'A due date is required for a scheduled task.';
  end if;

  select stage.project_id into stage_project_id
  from public.project_stages stage
  where stage.id = p_stage_id
  for update;
  if not found or stage_project_id <> p_project_id then
    raise exception 'Choose a workflow stage from the selected project.';
  end if;

  if p_owner_id is not null then
    select profile.display_name into assignee_name
    from public.client_profiles profile
    join public.project_team_members team
      on team.user_id = profile.id and team.project_id = p_project_id
    where profile.id = p_owner_id
      and profile.portal_access
      and exists (
        select 1
        from public.client_profile_portal_memberships membership
        where membership.profile_id = profile.id
          and membership.portal_role = 'freelancer'
      );
    if not found then
      raise exception 'Choose an enabled Staff account assigned to this project.';
    end if;
  end if;

  select coalesce(max(step.position), -1) + 1 into next_position
  from public.project_steps step
  where step.stage_id = p_stage_id;

  insert into public.project_steps (
    project_id, stage_id, title, description, position, owner_id,
    owner_display_name, due_at, is_internal
  )
  values (
    p_project_id, p_stage_id, task_title, task_description, next_position,
    p_owner_id, coalesce(nullif(trim(assignee_name), ''), ''), p_due_at, true
  )
  returning id into new_step_id;

  return new_step_id;
end;
$$;

revoke all on function public.owner_create_project_step(uuid, uuid, text, text, uuid, timestamptz) from public, anon;
grant execute on function public.owner_create_project_step(uuid, uuid, text, text, uuid, timestamptz) to authenticated;

create or replace function public.owner_set_portal_access(p_user_id uuid, p_enabled boolean)
returns void
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  target_role text;
begin
  if not (select public.is_client_desk_owner()) then
    raise exception 'Admin access is required.';
  end if;
  if p_enabled is null then
    raise exception 'Choose whether portal access should be enabled.';
  end if;

  select profile.role into target_role
  from public.client_profiles profile
  where profile.id = p_user_id
    and profile.role not in ('owner', 'deleted')
  for update;
  if not found then
    raise exception 'Account not found or cannot be changed.';
  end if;
  if p_enabled and not exists (
    select 1
    from public.client_profile_portal_memberships membership
    where membership.profile_id = p_user_id
      and membership.portal_role = target_role
  ) then
    raise exception 'Approve at least one portal before granting access.';
  end if;

  update public.client_profiles
  set portal_access = p_enabled,
      updated_at = now()
  where id = p_user_id;

  insert into public.client_desk_audit_log (actor_id, action, details)
  values (
    (select auth.uid()),
    case when p_enabled then 'portal_access_granted' else 'portal_access_revoked' end,
    jsonb_build_object('user_id', p_user_id, 'portal_access', p_enabled)
  );
end;
$$;

revoke all on function public.owner_set_portal_access(uuid, boolean) from public, anon;
grant execute on function public.owner_set_portal_access(uuid, boolean) to authenticated;

create or replace function public.create_client_profile()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  orphaned_profile_id uuid;
  replacement_email text;
  incoming_email text := coalesce(new.email, '');
  requested_role text := lower(coalesce(new.raw_user_meta_data ->> 'portal_role', 'customer'));
begin
  if incoming_email <> '' then
    select id into orphaned_profile_id
    from public.client_profiles
    where email = incoming_email and id <> new.id
    for update;

    if found then
      if exists (select 1 from auth.users where id = orphaned_profile_id) then
        raise exception 'An active Client Portal profile already uses this email address.';
      end if;

      replacement_email := 'deleted+' || replace(orphaned_profile_id::text, '-', '') || '@deleted.invalid';
      update public.client_profiles
      set email = replacement_email,
          display_name = 'Deleted customer',
          role = 'deleted',
          portal_access = false,
          updated_at = now()
      where id = orphaned_profile_id;

      update public.message_notification_jobs
      set recipient_email = replacement_email,
          status = case when status = 'sent' then 'sent' else 'failed' end,
          claimed_at = null,
          retry_at = null,
          last_error = null
      where recipient_email = incoming_email;
    end if;
  end if;

  if requested_role not in ('customer', 'student') then
    requested_role := 'customer';
  end if;

  insert into public.client_profiles (
    id, email, display_name, role, portal_access, requested_portal_role
  )
  values (
    new.id,
    incoming_email,
    coalesce(new.raw_user_meta_data ->> 'full_name', ''),
    'customer',
    false,
    requested_role
  )
  on conflict (id) do update set
    email = excluded.email,
    display_name = case
      when public.client_profiles.display_name = '' then excluded.display_name
      else public.client_profiles.display_name
    end,
    requested_portal_role = excluded.requested_portal_role,
    role = case
      when public.client_profiles.role in ('owner', 'freelancer', 'student', 'deleted')
        then public.client_profiles.role
      else 'customer'
    end;
  return new;
end;
$$;

drop policy if exists "approved_portal_access_gate" on public.client_profiles;

do $$
declare
  table_name text;
begin
  for table_name in
    select relation.relname
    from pg_class relation
    join pg_namespace namespace on namespace.oid = relation.relnamespace
    where namespace.nspname = 'public'
      and relation.relkind in ('r', 'p')
      and relation.relrowsecurity
      and relation.relname not in (
        'client_profiles',
        'client_profile_portal_memberships',
        'site_announcements'
      )
  loop
    execute format('drop policy if exists %I on public.%I', 'approved_portal_access_gate', table_name);
    execute format(
      'create policy %I on public.%I as restrictive for all to authenticated using ((select public.is_client_desk_active())) with check ((select public.is_client_desk_active()))',
      'approved_portal_access_gate',
      table_name
    );
  end loop;
end;
$$;

drop policy if exists "approved_project_participant_gate" on public.projects;
create policy "approved_project_participant_gate"
on public.projects as restrictive for all to authenticated
using (
  (select public.is_client_desk_role('owner'))
  or (select public.is_project_freelancer(id))
  or (
    (select public.is_client_desk_role('customer'))
    and customer_id = (select auth.uid())
  )
)
with check (
  (select public.is_client_desk_role('owner'))
  or (select public.is_project_freelancer(id))
  or (
    (select public.is_client_desk_role('customer'))
    and customer_id = (select auth.uid())
  )
);

do $$
declare
  table_name text;
begin
  foreach table_name in array array[
    'project_events',
    'project_messages',
    'project_checklist',
    'quotes',
    'invoices',
    'project_files',
    'project_stages',
    'project_steps'
  ]
  loop
    if to_regclass('public.' || table_name) is not null then
      execute format('drop policy if exists %I on public.%I', 'approved_project_participant_gate', table_name);
      execute format(
        'create policy %I on public.%I as restrictive for all to authenticated using ((select public.can_access_project(project_id))) with check ((select public.can_access_project(project_id)))',
        'approved_project_participant_gate',
        table_name
      );
    end if;
  end loop;
end;
$$;

drop policy if exists "approved_payment_attempt_portal_gate" on public.payment_attempts;
create policy "approved_payment_attempt_portal_gate"
on public.payment_attempts as restrictive for all to authenticated
using (
  (select public.is_client_desk_role('owner'))
  or (
    (select public.is_client_desk_role('customer'))
    and exists (
      select 1
      from public.invoices invoice
      join public.projects project on project.id = invoice.project_id
      where invoice.id = payment_attempts.invoice_id
        and project.customer_id = (select auth.uid())
    )
  )
)
with check (
  (select public.is_client_desk_role('owner'))
  or (
    (select public.is_client_desk_role('customer'))
    and exists (
      select 1
      from public.invoices invoice
      join public.projects project on project.id = invoice.project_id
      where invoice.id = payment_attempts.invoice_id
        and project.customer_id = (select auth.uid())
    )
  )
);

drop policy if exists "approved_payment_provider_portal_gate" on public.payment_providers;
create policy "approved_payment_provider_portal_gate"
on public.payment_providers as restrictive for all to authenticated
using (
  (select public.is_client_desk_role('owner'))
  or (select public.is_client_desk_role('customer'))
)
with check (
  (select public.is_client_desk_role('owner'))
  or (select public.is_client_desk_role('customer'))
);

drop policy if exists "approved_project_team_gate" on public.project_team_members;
create policy "approved_project_team_gate"
on public.project_team_members as restrictive for all to authenticated
using (
  (select public.is_client_desk_role('owner'))
  or (
    (select public.is_client_desk_role('freelancer'))
    and user_id = (select auth.uid())
    and (select public.is_project_freelancer(project_id))
  )
)
with check (
  (select public.is_client_desk_role('owner'))
  or (
    (select public.is_client_desk_role('freelancer'))
    and user_id = (select auth.uid())
    and (select public.is_project_freelancer(project_id))
  )
);

drop policy if exists "approved_project_reaction_gate" on public.project_message_reactions;
create policy "approved_project_reaction_gate"
on public.project_message_reactions as restrictive for all to authenticated
using (
  exists (
    select 1
    from public.project_messages message
    where message.id = message_id
      and (select public.can_access_project(message.project_id))
  )
)
with check (
  exists (
    select 1
    from public.project_messages message
    where message.id = message_id
      and (select public.can_access_project(message.project_id))
  )
);

drop policy if exists "approved_student_course_gate" on public.courses;
create policy "approved_student_course_gate"
on public.courses as restrictive for all to authenticated
using (
  (select public.is_client_desk_role('student'))
  or (select public.is_client_desk_role('owner'))
)
with check (
  (select public.is_client_desk_role('student'))
  or (select public.is_client_desk_role('owner'))
);

drop policy if exists "approved_student_course_gate" on public.course_modules;
create policy "approved_student_course_gate"
on public.course_modules as restrictive for all to authenticated
using (
  (select public.is_client_desk_role('student'))
  or (select public.is_client_desk_role('owner'))
)
with check (
  (select public.is_client_desk_role('student'))
  or (select public.is_client_desk_role('owner'))
);

drop policy if exists "approved_student_course_gate" on public.course_lessons;
create policy "approved_student_course_gate"
on public.course_lessons as restrictive for all to authenticated
using (
  (select public.is_client_desk_role('student'))
  or (select public.is_client_desk_role('owner'))
)
with check (
  (select public.is_client_desk_role('student'))
  or (select public.is_client_desk_role('owner'))
);

drop policy if exists "approved_student_course_gate" on public.course_enrollments;
create policy "approved_student_course_gate"
on public.course_enrollments as restrictive for all to authenticated
using (
  (select public.is_client_desk_role('student'))
  or (select public.is_client_desk_role('owner'))
)
with check (
  (select public.is_client_desk_role('student'))
  or (select public.is_client_desk_role('owner'))
);

drop policy if exists "approved_student_course_gate" on public.course_lesson_progress;
create policy "approved_student_course_gate"
on public.course_lesson_progress as restrictive for all to authenticated
using (
  (select public.is_client_desk_role('student'))
  or (select public.is_client_desk_role('owner'))
)
with check (
  (select public.is_client_desk_role('student'))
  or (select public.is_client_desk_role('owner'))
);

drop policy if exists "approved_student_course_rows" on public.courses;
create policy "approved_student_course_rows"
on public.courses for select to authenticated
using (
  (select public.is_client_desk_role('student'))
  or (select public.is_client_desk_role('owner'))
);

drop policy if exists "approved_student_course_rows" on public.course_modules;
create policy "approved_student_course_rows"
on public.course_modules for select to authenticated
using (
  (select public.is_client_desk_role('student'))
  or (select public.is_client_desk_role('owner'))
);

drop policy if exists "approved_student_course_rows" on public.course_lessons;
create policy "approved_student_course_rows"
on public.course_lessons for select to authenticated
using (
  (select public.is_client_desk_role('student'))
  or (select public.is_client_desk_role('owner'))
);

drop policy if exists "student_own_enrollment" on public.course_enrollments;
create policy "student_own_enrollment"
on public.course_enrollments for all to authenticated
using (
  (select public.is_client_desk_role('owner'))
  or (
    (select public.is_client_desk_role('student'))
    and student_id = (select auth.uid())
  )
)
with check (
  (select public.is_client_desk_role('owner'))
  or (
    (select public.is_client_desk_role('student'))
    and student_id = (select auth.uid())
  )
);

drop policy if exists "student_own_progress" on public.course_lesson_progress;
create policy "student_own_progress"
on public.course_lesson_progress for all to authenticated
using (
  (select public.is_client_desk_role('owner'))
  or (
    (select public.is_client_desk_role('student'))
    and student_id = (select auth.uid())
  )
)
with check (
  (select public.is_client_desk_role('owner'))
  or (
    (select public.is_client_desk_role('student'))
    and student_id = (select auth.uid())
  )
);

do $$
declare
  table_name text;
begin
  foreach table_name in array array[
    'team_messages',
    'team_message_mentions',
    'team_message_attachments',
    'staff_payment_disputes'
  ]
  loop
    if to_regclass('public.' || table_name) is not null then
      execute format('drop policy if exists %I on public.%I', 'approved_staff_portal_gate', table_name);
      execute format(
        'create policy %I on public.%I as restrictive for all to authenticated using ((select public.is_client_desk_role(''owner'')) or (select public.is_client_desk_role(''freelancer''))) with check ((select public.is_client_desk_role(''owner'')) or (select public.is_client_desk_role(''freelancer'')))',
        'approved_staff_portal_gate',
        table_name
      );
    end if;
  end loop;
end;
$$;

drop policy if exists "approved_storage_portal_gate" on storage.objects;
create policy "approved_storage_portal_gate"
on storage.objects as restrictive for all to authenticated
using ((select public.is_client_desk_active()))
with check ((select public.is_client_desk_active()));

drop policy if exists "approved_project_file_storage_gate" on storage.objects;
create policy "approved_project_file_storage_gate"
on storage.objects as restrictive for all to authenticated
using (
  bucket_id <> 'client-project-files'
  or exists (
    select 1
    from public.projects project
    where project.id::text = (storage.foldername(name))[1]
      and (select public.can_access_project(project.id))
  )
)
with check (
  bucket_id <> 'client-project-files'
  or exists (
    select 1
    from public.projects project
    where project.id::text = (storage.foldername(name))[1]
      and (select public.can_access_project(project.id))
  )
);

drop policy if exists "approved_team_attachment_storage_gate" on storage.objects;
create policy "approved_team_attachment_storage_gate"
on storage.objects as restrictive for all to authenticated
using (
  bucket_id <> 'team-message-attachments'
  or (select public.is_client_desk_role('owner'))
  or (select public.is_client_desk_role('freelancer'))
)
with check (
  bucket_id <> 'team-message-attachments'
  or (select public.is_client_desk_role('owner'))
  or (select public.is_client_desk_role('freelancer'))
);

create or replace function public.submit_project(
  p_title text,
  p_service_category text,
  p_description text,
  p_preferred_date date default null
)
returns uuid
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  new_project_id uuid;
  recent_request_count integer;
begin
  if not (select public.is_client_desk_role('customer')) then
    raise exception 'Approved Client portal access is required.';
  end if;
  if (select auth.uid()) is null then raise exception 'Authentication required.'; end if;
  if p_service_category not in ('web', 'it_support', 'security') then raise exception 'Invalid service category.'; end if;
  if char_length(trim(p_title)) not between 2 and 120 then raise exception 'Project title must be 2 to 120 characters.'; end if;
  if char_length(trim(p_description)) not between 2 and 5000 then raise exception 'Describe your request in 2 to 5000 characters.'; end if;

  select count(*) into recent_request_count
  from public.projects
  where customer_id = (select auth.uid())
    and created_at > now() - interval '24 hours';
  if recent_request_count >= 5 then
    raise exception 'Request limit reached. Please follow up on an existing request or try again later.';
  end if;

  insert into public.projects (customer_id, title, service_category, description, preferred_date)
  values ((select auth.uid()), trim(p_title), p_service_category, trim(p_description), p_preferred_date)
  returning id into new_project_id;

  insert into public.project_events (project_id, actor_id, event_type, title, description, visible_to_customer)
  values (new_project_id, (select auth.uid()), 'created', 'Request received', 'FixerCtrl will review the request and follow up here.', true);
  return new_project_id;
end;
$$;

revoke all on function public.submit_project(text, text, text, date) from public, anon;
grant execute on function public.submit_project(text, text, text, date) to authenticated;

create or replace function public.accept_project_quote(p_quote_id uuid)
returns void
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  quote_row public.quotes%rowtype;
begin
  if not (select public.is_client_desk_role('customer')) then
    raise exception 'Approved Client portal access is required.';
  end if;

  select quote.* into quote_row
  from public.quotes quote
  join public.projects project on project.id = quote.project_id
  where quote.id = p_quote_id
    and project.customer_id = (select auth.uid())
    and quote.status = 'sent'
  for update of quote;
  if not found then raise exception 'This quote is unavailable or has already changed.'; end if;
  if quote_row.valid_until < current_date then raise exception 'This quote has expired.'; end if;
  if (
    select coalesce(sum(invoice.amount_minor), 0)
    from public.invoices invoice
    where invoice.quote_id = p_quote_id and invoice.status = 'draft'
  ) <> quote_row.total_minor then
    raise exception 'The invoice schedule must equal the agreed quote total.';
  end if;

  update public.quotes
  set status = 'accepted', accepted_by = (select auth.uid()), accepted_at = now()
  where id = p_quote_id;
  update public.invoices set status = 'scheduled'
  where quote_id = p_quote_id and status = 'draft';
  update public.projects set status = 'awaiting_payment'
  where id = quote_row.project_id;
  insert into public.project_events (project_id, actor_id, event_type, title, description, visible_to_customer)
  values (quote_row.project_id, (select auth.uid()), 'quote_accepted', 'Quote accepted', 'The agreed payment schedule is now active.', true);
end;
$$;

revoke all on function public.accept_project_quote(uuid) from public, anon;
grant execute on function public.accept_project_quote(uuid) to authenticated;

create or replace function public.complete_customer_checklist_item(p_item_id uuid)
returns void
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  completed_project uuid;
  completed_title text;
begin
  if not (select public.is_client_desk_role('customer')) then
    raise exception 'Approved Client portal access is required.';
  end if;

  update public.project_checklist checklist
  set completed_at = now(), completed_by = (select auth.uid())
  from public.projects project
  where checklist.id = p_item_id
    and checklist.project_id = project.id
    and project.customer_id = (select auth.uid())
    and checklist.owner_kind = 'customer'
    and not checklist.is_internal
    and checklist.completed_at is null
  returning checklist.project_id, checklist.title into completed_project, completed_title;
  if not found then raise exception 'This checklist item is unavailable or already complete.'; end if;

  insert into public.project_events (project_id, actor_id, event_type, title, description, visible_to_customer)
  values (completed_project, (select auth.uid()), 'checklist', 'Customer item completed', completed_title, true);
end;
$$;

revoke all on function public.complete_customer_checklist_item(uuid) from public, anon;
grant execute on function public.complete_customer_checklist_item(uuid) to authenticated;

do $$
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime')
     and not exists (
       select 1
       from pg_publication_tables
       where pubname = 'supabase_realtime'
         and schemaname = 'public'
         and tablename = 'client_profile_portal_memberships'
     ) then
    alter publication supabase_realtime add table public.client_profile_portal_memberships;
  end if;
end;
$$;

commit;
