begin;

alter table public.client_profiles
  add column if not exists portal_access boolean not null default true,
  add column if not exists bio text not null default '',
  add column if not exists profile_photo_path text;

alter table public.client_profiles
  alter column portal_access set default false;

alter table public.client_profiles
  drop constraint if exists client_profiles_bio_length_check,
  drop constraint if exists client_profiles_photo_path_length_check;

alter table public.client_profiles
  add constraint client_profiles_bio_length_check check (char_length(bio) <= 500),
  add constraint client_profiles_photo_path_length_check check (
    profile_photo_path is null or char_length(profile_photo_path) <= 1024
  );

create or replace function public.is_client_desk_active()
returns boolean
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select exists (
    select 1
    from public.client_profiles
    where id = (select auth.uid())
      and portal_access
      and role in ('customer', 'freelancer', 'owner', 'student')
  );
$$;

create or replace function public.is_client_desk_owner()
returns boolean
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select exists (
    select 1
    from public.client_profiles
    where id = (select auth.uid())
      and role = 'owner'
      and portal_access
  );
$$;

create or replace function public.is_project_freelancer(p_project_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select exists (
    select 1
    from public.project_team_members tm
    join public.client_profiles cp on cp.id = tm.user_id
    where tm.project_id = p_project_id
      and tm.user_id = (select auth.uid())
      and cp.role = 'freelancer'
      and cp.portal_access
  );
$$;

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

  if requested_role <> 'student' then
    requested_role := 'customer';
  end if;
  insert into public.client_profiles (id, email, display_name, role, portal_access)
  values (
    new.id,
    incoming_email,
    coalesce(new.raw_user_meta_data ->> 'full_name', ''),
    requested_role,
    false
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

  select role into target_role
  from public.client_profiles
  where id = p_user_id
  for update;
  if not found or target_role not in ('customer', 'freelancer', 'student') then
    raise exception 'Account not found or cannot be changed.';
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

drop policy if exists "profiles_update_own_name" on public.client_profiles;
create policy "profiles_update_own_name" on public.client_profiles for update to authenticated
using (
  id = (select auth.uid())
  and (select public.is_client_desk_active())
  and role in ('customer', 'freelancer', 'owner', 'student')
)
with check (
  id = (select auth.uid())
  and (select public.is_client_desk_active())
  and role in ('customer', 'freelancer', 'owner', 'student')
);

grant update (display_name, bio, profile_photo_path)
  on public.client_profiles to authenticated;

drop policy if exists "team_messages_read_participant_staff" on public.team_messages;
create policy "team_messages_read_participant_staff"
on public.team_messages for select to authenticated
using (
  (select public.is_client_desk_active())
  and (recipient_id is null or author_id = (select auth.uid()) or recipient_id = (select auth.uid()))
  and exists (
    select 1 from public.client_profiles profile
    where profile.id = (select auth.uid())
      and profile.role in ('owner', 'freelancer')
      and profile.portal_access
  )
);

drop policy if exists "team_messages_add_staff" on public.team_messages;
create policy "team_messages_add_staff"
on public.team_messages for insert to authenticated
with check (
  (select public.is_client_desk_active())
  and author_id = (select auth.uid())
  and exists (
    select 1 from public.client_profiles profile
    where profile.id = (select auth.uid())
      and profile.role in ('owner', 'freelancer')
      and profile.portal_access
  )
  and (
    recipient_id is null
    or (
      recipient_id <> (select auth.uid())
      and exists (
        select 1 from public.client_profiles recipient
        where recipient.id = recipient_id
          and recipient.role in ('owner', 'freelancer')
          and recipient.portal_access
      )
    )
  )
);

create or replace function public.set_team_message_author()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  author_role text;
begin
  select coalesce(nullif(trim(profile.display_name), ''), profile.email), profile.role
  into new.author_display_name, author_role
  from public.client_profiles profile
  where profile.id = new.author_id and profile.portal_access;
  if not found or author_role not in ('owner', 'freelancer') then
    raise exception 'An active staff profile is required.';
  end if;

  if new.recipient_id is not null and not exists (
    select 1 from public.client_profiles recipient
    where recipient.id = new.recipient_id
      and recipient.role in ('owner', 'freelancer')
      and recipient.portal_access
  ) then
    raise exception 'Choose an active staff member for a private message.';
  end if;

  return new;
end;
$$;

create or replace function public.get_team_directory()
returns table (id uuid, display_name text)
language plpgsql
security definer
set search_path = public, pg_temp
as $$
begin
  if not (select public.is_client_desk_active()) or not exists (
    select 1 from public.client_profiles profile
    where profile.id = (select auth.uid())
      and profile.role in ('owner', 'freelancer')
      and profile.portal_access
  ) then
    raise exception 'Staff access is required.';
  end if;

  return query
  select profile.id,
         coalesce(nullif(trim(profile.display_name), ''), 'Team member')::text
  from public.client_profiles profile
  where profile.role in ('owner', 'freelancer')
    and profile.portal_access
    and profile.id <> (select auth.uid())
  order by coalesce(nullif(trim(profile.display_name), ''), profile.email);
end;
$$;

create or replace function public.validate_team_message_mentions()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  mentioned_id uuid;
begin
  if not (select public.is_client_desk_active()) then
    raise exception 'Active portal access is required.';
  end if;
  if cardinality(new.mentioned_user_ids) > 20 then
    raise exception 'A message can mention up to 20 team members.';
  end if;

  if new.recipient_id is not null then
    new.mentioned_user_ids := '{}';
    return new;
  end if;

  foreach mentioned_id in array new.mentioned_user_ids loop
    if mentioned_id is null or mentioned_id = new.author_id or not exists (
      select 1 from public.client_profiles profile
      where profile.id = mentioned_id
        and profile.role in ('owner', 'freelancer')
        and profile.portal_access
    ) then
      raise exception 'Mentions must refer to other active staff members.';
    end if;
  end loop;

  select coalesce(array_agg(distinct mention_id order by mention_id), '{}')
  into new.mentioned_user_ids
  from unnest(new.mentioned_user_ids) as mentions(mention_id);
  return new;
end;
$$;

create or replace function public.can_access_team_message(p_message_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select (select public.is_client_desk_active()) and exists (
    select 1
    from public.team_messages message
    join public.client_profiles profile on profile.id = (select auth.uid())
    where message.id = p_message_id
      and profile.role in ('owner', 'freelancer')
      and profile.portal_access
      and (
        message.recipient_id is null
        or message.author_id = (select auth.uid())
        or message.recipient_id = (select auth.uid())
      )
  );
$$;

create or replace function public.can_add_team_message_attachment(p_message_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select (select public.is_client_desk_active()) and exists (
    select 1
    from public.team_messages message
    join public.client_profiles profile on profile.id = (select auth.uid())
    where message.id = p_message_id
      and message.author_id = (select auth.uid())
      and profile.role in ('owner', 'freelancer')
      and profile.portal_access
      and message.created_at > now() - interval '30 days'
  );
$$;

drop policy if exists "team_message_mentions_read_recipient" on public.team_message_mentions;
create policy "team_message_mentions_read_recipient"
on public.team_message_mentions for select to authenticated
using (
  (select public.is_client_desk_active())
  and mentioned_user_id = (select auth.uid())
);

drop policy if exists "team_message_mentions_mark_read" on public.team_message_mentions;
create policy "team_message_mentions_mark_read"
on public.team_message_mentions for update to authenticated
using (
  (select public.is_client_desk_active())
  and mentioned_user_id = (select auth.uid())
)
with check (
  (select public.is_client_desk_active())
  and mentioned_user_id = (select auth.uid())
);

drop policy if exists "team_message_attachments_storage_delete_uploader_or_owner" on storage.objects;
create policy "team_message_attachments_storage_delete_uploader_or_owner"
on storage.objects for delete to authenticated
using (
  bucket_id = 'team-message-attachments'
  and (select public.is_client_desk_active())
  and (
    (select public.is_client_desk_owner())
    or (storage.foldername(name))[1] = (select auth.uid())::text
  )
);

drop policy if exists "staff_payment_disputes_read_employee_or_owner" on public.staff_payment_disputes;
create policy "staff_payment_disputes_read_employee_or_owner"
on public.staff_payment_disputes for select to authenticated
using (
  (select public.is_client_desk_active())
  and (
    (select public.is_client_desk_owner())
    or (
      employee_id = (select auth.uid())
      and exists (
        select 1 from public.client_profiles profile
        where profile.id = (select auth.uid())
          and profile.role = 'freelancer'
          and profile.portal_access
      )
    )
  )
);

drop policy if exists "staff_payment_disputes_create_own" on public.staff_payment_disputes;
create policy "staff_payment_disputes_create_own"
on public.staff_payment_disputes for insert to authenticated
with check (
  (select public.is_client_desk_active())
  and employee_id = (select auth.uid())
  and status = 'open'
  and reviewed_by is null
  and resolution_note is null
  and resolved_at is null
  and exists (
    select 1 from public.client_profiles profile
    where profile.id = (select auth.uid())
      and profile.role = 'freelancer'
      and profile.portal_access
  )
);

drop policy if exists "site_announcements_read_portal" on public.site_announcements;
create policy "site_announcements_read_portal"
on public.site_announcements for select to authenticated
using (
  (select public.is_client_desk_active())
  and is_published
  and audience in ('portal', 'both')
  and published_at <= now()
  and (expires_at is null or expires_at > now())
  and exists (
    select 1
    from public.client_profiles profile
    where profile.id = (select auth.uid())
      and profile.role in ('customer', 'owner', 'freelancer')
      and profile.portal_access
  )
);

drop policy if exists "published_course_read" on public.courses;
create policy "published_course_read" on public.courses for select to authenticated
using (
  (select public.is_client_desk_active())
  and (is_published or (select public.is_client_desk_owner()))
);

drop policy if exists "course_module_read" on public.course_modules;
create policy "course_module_read" on public.course_modules for select to authenticated
using (
  (select public.is_client_desk_active())
  and exists (
    select 1 from public.courses c
    where c.id = course_id and (c.is_published or public.is_client_desk_owner())
  )
);

drop policy if exists "course_lesson_read" on public.course_lessons;
create policy "course_lesson_read" on public.course_lessons for select to authenticated
using (
  (select public.is_client_desk_active())
  and exists (
    select 1
    from public.course_modules m
    join public.courses c on c.id = m.course_id
    where m.id = module_id and (c.is_published or public.is_client_desk_owner())
  )
);

drop policy if exists "student_own_enrollment" on public.course_enrollments;
create policy "student_own_enrollment" on public.course_enrollments for all to authenticated
using (
  (select public.is_client_desk_active())
  and (student_id = (select auth.uid()) or (select public.is_client_desk_owner()))
)
with check (
  (select public.is_client_desk_active())
  and (student_id = (select auth.uid()) or (select public.is_client_desk_owner()))
);

drop policy if exists "student_own_progress" on public.course_lesson_progress;
create policy "student_own_progress" on public.course_lesson_progress for all to authenticated
using (
  (select public.is_client_desk_active())
  and (student_id = (select auth.uid()) or (select public.is_client_desk_owner()))
)
with check (
  (select public.is_client_desk_active())
  and (student_id = (select auth.uid()) or (select public.is_client_desk_owner()))
);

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
        and p_status in ('not_started', 'in_progress', 'in_review') then
    null;
  elsif actor_role = 'customer'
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

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'client-profile-photos',
  'client-profile-photos',
  false,
  5242880,
  array['image/jpeg', 'image/png', 'image/webp']
)
on conflict (id) do update
set public = false,
    file_size_limit = 5242880,
    allowed_mime_types = array['image/jpeg', 'image/png', 'image/webp'];

drop policy if exists "client_profile_photos_read_own" on storage.objects;
create policy "client_profile_photos_read_own"
on storage.objects for select to authenticated
using (
  bucket_id = 'client-profile-photos'
  and (select public.is_client_desk_active())
  and (storage.foldername(name))[1] = (select auth.uid())::text
);

drop policy if exists "client_profile_photos_add_own" on storage.objects;
create policy "client_profile_photos_add_own"
on storage.objects for insert to authenticated
with check (
  bucket_id = 'client-profile-photos'
  and (select public.is_client_desk_active())
  and (storage.foldername(name))[1] = (select auth.uid())::text
);

drop policy if exists "client_profile_photos_update_own" on storage.objects;
create policy "client_profile_photos_update_own"
on storage.objects for update to authenticated
using (
  bucket_id = 'client-profile-photos'
  and (select public.is_client_desk_active())
  and (storage.foldername(name))[1] = (select auth.uid())::text
)
with check (
  bucket_id = 'client-profile-photos'
  and (select public.is_client_desk_active())
  and (storage.foldername(name))[1] = (select auth.uid())::text
);

drop policy if exists "client_profile_photos_delete_own" on storage.objects;
create policy "client_profile_photos_delete_own"
on storage.objects for delete to authenticated
using (
  bucket_id = 'client-profile-photos'
  and (select public.is_client_desk_active())
  and (storage.foldername(name))[1] = (select auth.uid())::text
);

do $$
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime')
     and not exists (
       select 1 from pg_publication_tables
       where pubname = 'supabase_realtime'
         and schemaname = 'public'
         and tablename = 'client_profiles'
     ) then
    alter publication supabase_realtime add table public.client_profiles;
  end if;
end;
$$;

commit;
