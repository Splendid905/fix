begin;

alter table public.project_steps
  add column if not exists is_internal boolean not null default false,
  add column if not exists description text not null default '';

alter table public.project_steps
  drop constraint if exists project_steps_description_length_check;

alter table public.project_steps
  add constraint project_steps_description_length_check
  check (char_length(description) <= 2000);

drop policy if exists "project_steps_read_project_participants" on public.project_steps;
create policy "project_steps_read_project_participants"
on public.project_steps for select to authenticated
using (
  (select public.is_client_desk_active())
  and (
    (select public.is_client_desk_owner())
    or (
      not is_internal
      and (
        exists (
          select 1 from public.projects project
          where project.id = project_id
            and project.customer_id = (select auth.uid())
        )
        or (select public.is_project_freelancer(project_id))
      )
    )
    or (
      is_internal
      and owner_id = (select auth.uid())
      and (select public.is_project_freelancer(project_id))
    )
  )
);

create or replace function public.audit_project_step_change()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  event_title text;
  event_description text;
  actor_role text;
begin
  if old.is_internal or new.is_internal then
    return new;
  end if;

  if old.status is not distinct from new.status
     and old.owner_id is not distinct from new.owner_id
     and old.owner_display_name is not distinct from new.owner_display_name
     and old.due_at is not distinct from new.due_at
     and old.review_feedback is not distinct from new.review_feedback then
    return new;
  end if;

  select profile.role into actor_role
  from public.client_profiles profile
  where profile.id = (select auth.uid());

  if new.status is distinct from old.status then
    if actor_role = 'customer' and new.status = 'done' then
      event_title := 'Deliverable approved';
    elsif actor_role = 'customer' and old.status = 'in_review' and new.status = 'in_progress' then
      event_title := 'Changes requested';
    elsif new.status = 'in_review' then
      event_title := 'Ready for review';
    elsif new.status = 'done' then
      event_title := 'Step completed';
    else
      event_title := 'Project step updated';
    end if;
    event_description := new.title;
  elsif new.owner_id is distinct from old.owner_id
        or new.owner_display_name is distinct from old.owner_display_name then
    event_title := 'Project step reassigned';
    event_description := new.title || ' — ' ||
      case when new.owner_display_name = '' then 'Unassigned' else 'Assigned to ' || new.owner_display_name end;
  elsif new.due_at is distinct from old.due_at then
    event_title := 'Project step schedule updated';
    event_description := new.title;
  else
    event_title := 'Review feedback added';
    event_description := new.title;
  end if;

  if new.review_feedback is distinct from old.review_feedback and new.review_feedback is not null then
    event_description := event_description || ' — ' || new.review_feedback;
  end if;

  insert into public.project_events (project_id, actor_id, event_type, title, description, visible_to_customer)
  values (new.project_id, (select auth.uid()), 'project_step', event_title, event_description, true);

  update public.projects set updated_at = now() where id = new.project_id;
  return new;
end;
$$;

create or replace function public.update_project_step(p_step_id uuid, p_status text, p_feedback text default null)
returns void
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  step_row public.project_steps%rowtype;
  project_customer uuid;
  actor_role text;
  feedback text := nullif(trim(p_feedback), '');
begin
  if not (select public.is_client_desk_active()) then
    raise exception 'Active portal access is required.';
  end if;
  if (select auth.uid()) is null then raise exception 'Authentication required.'; end if;
  if p_status not in ('not_started', 'in_progress', 'in_review', 'done') then
    raise exception 'Invalid project step status.';
  end if;
  if feedback is not null and char_length(feedback) > 1000 then
    raise exception 'Review feedback must be 1000 characters or fewer.';
  end if;

  select step.* into step_row
  from public.project_steps step
  where step.id = p_step_id
  for update;
  if not found then raise exception 'Project step not found.'; end if;

  select project.customer_id into project_customer
  from public.projects project
  where project.id = step_row.project_id;

  select profile.role into actor_role
  from public.client_profiles profile
  where profile.id = (select auth.uid())
    and profile.portal_access;

  if actor_role = 'owner' then
    null;
  elsif actor_role = 'freelancer'
        and (select public.is_project_freelancer(step_row.project_id))
        and (not step_row.is_internal or step_row.owner_id = (select auth.uid()))
        and p_status in ('not_started', 'in_progress', 'in_review') then
    null;
  elsif actor_role = 'customer'
        and not step_row.is_internal
        and project_customer = (select auth.uid())
        and step_row.status = 'in_review'
        and p_status in ('done', 'in_progress') then
    if p_status = 'in_progress' and feedback is null then
      raise exception 'Add a short note describing the changes you need.';
    end if;
  else
    raise exception 'You are not allowed to update this project step.';
  end if;

  update public.project_steps
  set status = p_status,
      completed_at = case when p_status = 'done' then coalesce(completed_at, now()) else null end,
      reviewed_at = case when actor_role = 'customer' then now() else reviewed_at end,
      reviewed_by = case when actor_role = 'customer' then (select auth.uid()) else reviewed_by end,
      review_feedback = case
        when actor_role = 'customer' and p_status = 'in_progress' then feedback
        when p_status = 'done' then null
        else review_feedback
      end,
      updated_at = now()
  where id = p_step_id;
end;
$$;

revoke all on function public.update_project_step(uuid, text, text) from public, anon;
grant execute on function public.update_project_step(uuid, text, text) to authenticated;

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
      and profile.role = 'freelancer'
      and profile.portal_access;
    if not found then raise exception 'Choose an active freelancer assigned to this project.'; end if;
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
      and profile.role = 'freelancer'
      and profile.portal_access;
    if not found then
      raise exception 'Choose an active freelancer assigned to this project.';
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

commit;
