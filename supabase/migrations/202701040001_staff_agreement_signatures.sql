begin;

create table if not exists public.client_staff_agreements (
  id uuid primary key default gen_random_uuid(),
  profile_id uuid not null references public.client_profiles(id) on delete restrict,
  version integer not null check (version > 0),
  engagement_type text not null check (engagement_type in ('employee', 'independent_contractor')),
  template_version text not null,
  worker_legal_name text not null,
  job_title text not null,
  employer_legal_name text not null,
  employer_registration_number text not null default '',
  employer_address text not null,
  effective_date date not null,
  work_location text not null,
  remuneration_terms text not null,
  pay_frequency text not null,
  working_hours text not null,
  notice_period text not null,
  non_solicitation_period text not null,
  counsel_reviewed boolean not null,
  agreement_text text not null check (char_length(agreement_text) between 3000 and 50000),
  agreement_sha256 text not null check (agreement_sha256 ~ '^[0-9a-f]{64}$'),
  issued_by uuid not null references public.client_profiles(id) on delete restrict,
  issued_at timestamptz not null default now(),
  employer_signature_name text not null,
  employer_signed_by uuid not null references public.client_profiles(id) on delete restrict,
  employer_signed_at timestamptz not null,
  employee_signature_name text,
  employee_signed_by uuid references public.client_profiles(id) on delete restrict,
  employee_signed_at timestamptz,
  signed_document_sha256 text check (signed_document_sha256 is null or signed_document_sha256 ~ '^[0-9a-f]{64}$'),
  signature_method text not null default 'typed_name_acceptance' check (signature_method = 'typed_name_acceptance'),
  status text not null check (status in ('pending', 'signed', 'superseded', 'withdrawn')),
  is_current boolean not null default true,
  created_at timestamptz not null default now(),
  check (is_current = (status in ('pending', 'signed'))),
  check (
    (employee_signature_name is null and employee_signed_by is null and employee_signed_at is null and signed_document_sha256 is null)
    or (employee_signature_name is not null and employee_signed_by is not null and employee_signed_at is not null and signed_document_sha256 = agreement_sha256)
  ),
  check (
    (status = 'signed' and employee_signature_name is not null and employee_signed_by = profile_id)
    or (status <> 'signed')
  ),
  unique (profile_id, version)
);

create unique index if not exists client_staff_agreements_one_current_idx
  on public.client_staff_agreements(profile_id)
  where is_current;

create index if not exists client_staff_agreements_profile_status_idx
  on public.client_staff_agreements(profile_id, status, issued_at desc);

alter table public.client_staff_agreements enable row level security;
revoke all on public.client_staff_agreements from public, anon, authenticated;
grant select on public.client_staff_agreements to authenticated;

drop policy if exists "staff_agreements_read_subject_or_owner" on public.client_staff_agreements;
create policy "staff_agreements_read_subject_or_owner"
on public.client_staff_agreements for select to authenticated
using (
  profile_id = (select auth.uid())
  or (select public.is_client_desk_role('owner'))
);

create or replace function public.owner_issue_staff_agreement(
  p_profile_id uuid,
  p_agreement_data jsonb,
  p_agreement_text text
)
returns uuid
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  data jsonb := coalesce(p_agreement_data, '{}'::jsonb);
  engagement text := trim(coalesce(data ->> 'engagement_type', ''));
  worker_name text := trim(coalesce(data ->> 'worker_legal_name', ''));
  role_name text := trim(coalesce(data ->> 'job_title', ''));
  employer_name text := trim(coalesce(data ->> 'employer_legal_name', ''));
  registration_number text := trim(coalesce(data ->> 'employer_registration_number', ''));
  employer_address text := trim(coalesce(data ->> 'employer_address', ''));
  work_location_value text := trim(coalesce(data ->> 'work_location', ''));
  remuneration text := trim(coalesce(data ->> 'remuneration_terms', ''));
  pay_frequency_value text := trim(coalesce(data ->> 'pay_frequency', ''));
  working_hours_value text := trim(coalesce(data ->> 'working_hours', ''));
  notice_period_value text := trim(coalesce(data ->> 'notice_period', ''));
  non_solicit_value text := trim(coalesce(data ->> 'non_solicitation_period', ''));
  employer_signer text := trim(coalesce(data ->> 'employer_signature_name', ''));
  effective_date_value date;
  next_version integer;
  agreement_id uuid;
begin
  if not (select public.is_client_desk_role('owner')) then
    raise exception 'Admin access is required.';
  end if;
  if p_agreement_text is null or char_length(p_agreement_text) not between 3000 and 50000 then
    raise exception 'The agreement text is incomplete or too long.';
  end if;
  if engagement not in ('employee', 'independent_contractor') then
    raise exception 'Choose Employee or Independent Contractor.';
  end if;
  if char_length(worker_name) not between 2 and 120
    or char_length(role_name) not between 2 and 160
    or char_length(employer_name) not between 2 and 200
    or char_length(registration_number) > 100
    or char_length(employer_address) not between 2 and 500
    or char_length(work_location_value) not between 2 and 200
    or char_length(remuneration) not between 2 and 1000
    or char_length(pay_frequency_value) not between 2 and 80
    or char_length(working_hours_value) not between 2 and 500
    or char_length(notice_period_value) not between 2 and 500
    or char_length(non_solicit_value) not between 2 and 120
    or char_length(employer_signer) not between 2 and 120 then
    raise exception 'Complete all required agreement details before issuing.';
  end if;
  if non_solicit_value ~* '(counsel|placeholder|insert)'
    or position('[' in non_solicit_value) > 0
    or position(']' in non_solicit_value) > 0 then
    raise exception 'Enter the specific non-solicitation period approved by legal counsel.';
  end if;
  if data ->> 'counsel_reviewed' is distinct from 'true' then
    raise exception 'Legal counsel must review the agreement before it is issued.';
  end if;
  if data ->> 'employer_authority_confirmed' is distinct from 'true' then
    raise exception 'Confirm that you are authorized to sign for the employer.';
  end if;
  begin
    effective_date_value := (data ->> 'effective_date')::date;
  exception when others then
    raise exception 'Choose a valid agreement effective date.';
  end;
  if position(worker_name in p_agreement_text) = 0
    or position(employer_name in p_agreement_text) = 0
    or position(employer_signer in p_agreement_text) = 0
    or position(role_name in p_agreement_text) = 0
    or position(non_solicit_value in p_agreement_text) = 0
    or position(effective_date_value::text in p_agreement_text) = 0
    or position('CONFIDENTIALITY AND CLIENT NON-DISCLOSURE' in upper(p_agreement_text)) = 0
    or position('CLIENT NON-SOLICITATION AND NON-CIRCUMVENTION' in upper(p_agreement_text)) = 0
    or position('POPIA' in upper(p_agreement_text)) = 0
    or (engagement = 'employee' and position('EMPLOYMENT AGREEMENT' in upper(p_agreement_text)) = 0)
    or (engagement = 'independent_contractor' and position('INDEPENDENT CONTRACTOR SERVICES AGREEMENT' in upper(p_agreement_text)) = 0) then
    raise exception 'The agreement snapshot does not match the reviewed type and schedule.';
  end if;
  perform 1
  from public.client_profiles profile
  where profile.id = p_profile_id
  for update;
  if not found then
    raise exception 'Staff account not found.';
  end if;
  if not exists (
    select 1
    from public.client_profiles profile
    join public.client_profile_portal_memberships membership
      on membership.profile_id = profile.id
     and membership.portal_role = 'freelancer'
    where profile.id = p_profile_id
      and profile.role <> 'owner'
      and profile.role <> 'deleted'
      and profile.portal_access
  ) then
    raise exception 'Enable Staff portal access and approval before issuing an agreement.';
  end if;
  if exists (
    select 1
    from public.client_staff_agreements agreement
    where agreement.profile_id = p_profile_id
      and agreement.is_current
  ) and data ->> 'confirm_replacement' is distinct from 'true' then
    raise exception 'Confirm that the current agreement will be replaced.';
  end if;

  select coalesce(max(agreement.version), 0) + 1
    into next_version
  from public.client_staff_agreements agreement
  where agreement.profile_id = p_profile_id;

  update public.client_staff_agreements
  set is_current = false,
      status = case when status = 'pending' then 'withdrawn' else 'superseded' end
  where profile_id = p_profile_id
    and is_current;

  insert into public.client_staff_agreements (
    profile_id, version, engagement_type, template_version,
    worker_legal_name, job_title, employer_legal_name,
    employer_registration_number, employer_address, effective_date,
    work_location, remuneration_terms, pay_frequency, working_hours,
    notice_period, non_solicitation_period, counsel_reviewed,
    agreement_text, agreement_sha256, issued_by, employer_signature_name,
    employer_signed_by, employer_signed_at, status
  )
  values (
    p_profile_id, next_version, engagement, '1.0',
    worker_name, role_name, employer_name,
    registration_number, employer_address, effective_date_value,
    work_location_value, remuneration, pay_frequency_value, working_hours_value,
    notice_period_value, non_solicit_value, true,
    p_agreement_text, encode(digest(p_agreement_text, 'sha256'), 'hex'),
    (select auth.uid()), employer_signer, (select auth.uid()), now(), 'pending'
  )
  returning id into agreement_id;

  insert into public.client_desk_audit_log (actor_id, action, details)
  values (
    (select auth.uid()),
    'staff_agreement_issued',
    jsonb_build_object('agreement_id', agreement_id, 'profile_id', p_profile_id, 'version', next_version, 'engagement_type', engagement)
  );
  return agreement_id;
end;
$$;

revoke all on function public.owner_issue_staff_agreement(uuid, jsonb, text) from public, anon;
grant execute on function public.owner_issue_staff_agreement(uuid, jsonb, text) to authenticated;

create or replace function public.sign_my_staff_agreement(
  p_agreement_id uuid,
  p_signature_name text,
  p_accept boolean
)
returns void
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  agreement public.client_staff_agreements%rowtype;
  signer_name text := trim(coalesce(p_signature_name, ''));
begin
  if (select auth.uid()) is null then
    raise exception 'Authentication is required.';
  end if;
  if p_accept is distinct from true then
    raise exception 'Confirm that you have read and accept the agreement.';
  end if;
  if char_length(signer_name) not between 2 and 120 then
    raise exception 'Enter your full legal name to sign the agreement.';
  end if;

  select * into agreement
  from public.client_staff_agreements
  where id = p_agreement_id
    and profile_id = (select auth.uid())
    and is_current
    and status = 'pending'
  for update;
  if not found then
    raise exception 'There is no current agreement awaiting your signature.';
  end if;
  if lower(signer_name) <> lower(trim(agreement.worker_legal_name)) then
    raise exception 'The signature name must match the legal name on the agreement.';
  end if;
  if not exists (
    select 1
    from public.client_profiles profile
    join public.client_profile_portal_memberships membership
      on membership.profile_id = profile.id
     and membership.portal_role = 'freelancer'
    where profile.id = (select auth.uid())
      and profile.role = 'freelancer'
      and profile.portal_access
  ) then
    raise exception 'Approved, enabled Staff portal access is required to sign.';
  end if;

  update public.client_staff_agreements
  set employee_signature_name = signer_name,
      employee_signed_by = (select auth.uid()),
      employee_signed_at = now(),
      signed_document_sha256 = agreement.agreement_sha256,
      status = 'signed'
  where id = agreement.id;

  insert into public.client_desk_audit_log (actor_id, action, details)
  values (
    (select auth.uid()),
    'staff_agreement_signed',
    jsonb_build_object('agreement_id', agreement.id, 'version', agreement.version, 'document_sha256', agreement.agreement_sha256)
  );
end;
$$;

revoke all on function public.sign_my_staff_agreement(uuid, text, boolean) from public, anon;
grant execute on function public.sign_my_staff_agreement(uuid, text, boolean) to authenticated;

create or replace function public.has_current_signed_staff_agreement(p_profile_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select exists (
    select 1
    from public.client_profiles profile
    join public.client_profile_portal_memberships membership
      on membership.profile_id = profile.id
     and membership.portal_role = 'freelancer'
    join public.client_staff_agreements agreement
      on agreement.profile_id = profile.id
     and agreement.is_current
     and agreement.status = 'signed'
     and agreement.employee_signed_by = profile.id
     and agreement.signed_document_sha256 = agreement.agreement_sha256
    where profile.id = p_profile_id
      and profile.portal_access
  );
$$;

revoke all on function public.has_current_signed_staff_agreement(uuid) from public, anon, authenticated;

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
      or not (select public.has_current_signed_staff_agreement(profile.id))
  ) then
    raise exception 'Every assigned staff member must have enabled Staff access and a current signed agreement.';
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
      and (select public.has_current_signed_staff_agreement(profile.id));
    if not found then raise exception 'Choose a project team member with a current signed agreement.'; end if;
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
      and (select public.has_current_signed_staff_agreement(profile.id));
    if not found then
      raise exception 'Choose a project team member with a current signed agreement.';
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

create or replace function public.auto_assign_stale_client_requests()
returns integer
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  request_row record;
  selected_staff_id uuid;
  selected_staff_name text;
  selected_step_id uuid;
  assignment_count integer := 0;
begin
  if not pg_try_advisory_xact_lock(hashtext('client-desk-stale-request-assignment')) then
    return 0;
  end if;
  if not exists (
    select 1 from public.client_desk_settings
    where setting_key = 'portal' and automatic_assignment_enabled
  ) then
    return 0;
  end if;

  for request_row in
    select project.id
    from public.projects project
    where project.status = 'received'
      and project.created_at <= now() - interval '24 hours'
      and not exists (
        select 1 from public.project_team_members team
        where team.project_id = project.id
      )
    order by project.created_at, project.id
    for update of project skip locked
  loop
    select profile.id, coalesce(nullif(trim(profile.display_name), ''), profile.email)
    into selected_staff_id, selected_staff_name
    from public.client_profiles profile
    where profile.role = 'freelancer'
      and (select public.has_current_signed_staff_agreement(profile.id))
    order by
      (
        select count(*)
        from public.project_steps step
        where step.owner_id = profile.id
          and step.status <> 'done'
          and exists (
            select 1 from public.project_team_members team
            where team.project_id = step.project_id and team.user_id = profile.id
          )
      ),
      (
        select max(team.assigned_at)
        from public.project_team_members team
        where team.user_id = profile.id
      ) nulls first,
      profile.id
    limit 1;

    if selected_staff_id is null then
      exit;
    end if;

    insert into public.project_team_members (project_id, user_id, assigned_by, assigned_via)
    values (request_row.id, selected_staff_id, null, 'automatic')
    on conflict (project_id, user_id) do nothing;

    select step.id into selected_step_id
    from public.project_steps step
    join public.project_stages stage on stage.id = step.stage_id
    where step.project_id = request_row.id and step.status <> 'done'
    order by stage.position, step.position
    limit 1;

    if selected_step_id is not null then
      update public.project_steps
      set owner_id = selected_staff_id,
          owner_display_name = selected_staff_name,
          updated_at = now()
      where id = selected_step_id;
    else
      insert into public.project_events (project_id, actor_id, event_type, title, description, visible_to_customer)
      values (
        request_row.id,
        null,
        'automatic_assignment',
        'Project team assigned',
        'The request was assigned to ' || selected_staff_name || ' using the fair workload rotation.',
        true
      );
    end if;

    insert into public.client_desk_audit_log (actor_id, action, details)
    values (
      null,
      'client_request_automatically_assigned',
      jsonb_build_object(
        'project_id', request_row.id,
        'staff_id', selected_staff_id,
        'step_id', selected_step_id,
        'rule', 'fewest_open_tasks_then_least_recently_assigned'
      )
    );

    assignment_count := assignment_count + 1;
    selected_staff_id := null;
    selected_staff_name := null;
    selected_step_id := null;
  end loop;

  return assignment_count;
end;
$$;

revoke all on function public.auto_assign_stale_client_requests() from public, anon, authenticated;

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
    when p_role = 'freelancer' then exists (
      select 1
      from public.client_profiles profile
      join public.client_profile_portal_memberships membership
        on membership.profile_id = profile.id
       and membership.portal_role = 'freelancer'
      join public.client_staff_agreements agreement
        on agreement.profile_id = profile.id
       and agreement.is_current
       and agreement.status = 'signed'
       and agreement.employee_signed_by = profile.id
       and agreement.signed_document_sha256 = agreement.agreement_sha256
      where profile.id = (select auth.uid())
        and profile.role = 'freelancer'
        and profile.portal_access
    )
    when p_role in ('customer', 'student') then exists (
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

create or replace function public.get_team_directory()
returns table (id uuid, display_name text, profile_photo_path text)
language plpgsql
security definer
set search_path = public, pg_temp
as $$
begin
  if not (select public.is_client_desk_role('owner'))
    and not (select public.is_client_desk_role('freelancer')) then
    raise exception 'Active Staff access is required.';
  end if;

  return query
  select profile.id,
         coalesce(nullif(trim(profile.display_name), ''), 'Team member')::text,
         profile.profile_photo_path
  from public.client_profiles profile
  where profile.id <> (select auth.uid())
    and profile.portal_access
    and (
      profile.role = 'owner'
      or exists (
        select 1
        from public.client_profile_portal_memberships membership
        join public.client_staff_agreements agreement
          on agreement.profile_id = membership.profile_id
         and agreement.is_current
         and agreement.status = 'signed'
        where membership.profile_id = profile.id
          and membership.portal_role = 'freelancer'
      )
    )
  order by coalesce(nullif(trim(profile.display_name), ''), profile.email);
end;
$$;

revoke all on function public.get_team_directory() from public, anon;
grant execute on function public.get_team_directory() to authenticated;

do $$
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime')
    and not exists (
      select 1
      from pg_publication_tables
      where pubname = 'supabase_realtime'
        and schemaname = 'public'
        and tablename = 'client_staff_agreements'
    ) then
    alter publication supabase_realtime add table public.client_staff_agreements;
  end if;
end;
$$;

commit;
