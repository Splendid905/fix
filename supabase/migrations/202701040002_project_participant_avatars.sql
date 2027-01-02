begin;

create or replace function public.can_read_client_profile_photo(p_profile_folder text)
returns boolean
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select
    p_profile_folder = (select auth.uid())::text
    or (
      (select public.is_client_desk_active())
      and exists (
        select 1
        from public.client_profiles subject
        where subject.id::text = p_profile_folder
          and subject.portal_access
          and (
            (select public.is_client_desk_role('owner'))
            or (
              subject.role = 'owner'
              and exists (
                select 1
                from public.projects project
                where (select public.can_access_project(project.id))
              )
            )
            or (
              exists (
                select 1
                from public.client_profile_portal_memberships membership
                where membership.profile_id = subject.id
                  and membership.portal_role = 'customer'
              )
              and exists (
                select 1
                from public.projects project
                where project.customer_id = subject.id
                  and (select public.can_access_project(project.id))
              )
            )
            or (
              exists (
                select 1
                from public.client_profile_portal_memberships membership
                join public.client_staff_agreements agreement
                  on agreement.profile_id = membership.profile_id
                 and agreement.is_current
                 and agreement.status = 'signed'
                where membership.profile_id = subject.id
                  and membership.portal_role = 'freelancer'
              )
              and exists (
                select 1
                from public.project_team_members team
                join public.projects project on project.id = team.project_id
                where team.user_id = subject.id
                  and (select public.can_access_project(project.id))
              )
            )
          )
      )
    );
$$;

revoke all on function public.can_read_client_profile_photo(text) from public, anon;
grant execute on function public.can_read_client_profile_photo(text) to authenticated;

drop policy if exists "client_profile_photos_read_own" on storage.objects;
create policy "client_profile_photos_read_own"
on storage.objects for select to authenticated
using (
  bucket_id = 'client-profile-photos'
  and (select public.can_read_client_profile_photo((storage.foldername(name))[1]))
);

create or replace function public.get_project_message_authors(p_project_ids uuid[])
returns table (id uuid, display_name text, profile_photo_path text)
language plpgsql
stable
security definer
set search_path = public, pg_temp
as $$
begin
  if not (select public.is_client_desk_active()) then
    raise exception 'Active portal access is required.';
  end if;

  return query
  select distinct profile.id,
         coalesce(nullif(trim(profile.display_name), ''), 'Project participant')::text,
         profile.profile_photo_path
  from public.project_messages message
  join public.client_profiles profile on profile.id = message.author_id
  where message.project_id = any(coalesce(p_project_ids, '{}'::uuid[]))
    and (select public.can_access_project(message.project_id))
    and (not message.is_internal or (select public.is_client_desk_role('owner')));
end;
$$;

revoke all on function public.get_project_message_authors(uuid[]) from public, anon;
grant execute on function public.get_project_message_authors(uuid[]) to authenticated;

commit;
