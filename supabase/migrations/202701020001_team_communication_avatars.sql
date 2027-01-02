begin;

create or replace function public.can_read_client_profile_photo(p_profile_folder text)
returns boolean
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select (select public.is_client_desk_active())
    and (
      p_profile_folder = (select auth.uid())::text
      or exists (
        select 1
        from public.client_profiles viewer
        join public.client_profiles subject
          on subject.id::text = p_profile_folder
        where viewer.id = (select auth.uid())
          and viewer.role in ('owner', 'freelancer')
          and viewer.portal_access
          and subject.role in ('owner', 'freelancer')
          and subject.portal_access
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

drop function if exists public.get_team_directory();
create function public.get_team_directory()
returns table (id uuid, display_name text, profile_photo_path text)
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
         coalesce(nullif(trim(profile.display_name), ''), 'Team member')::text,
         profile.profile_photo_path
  from public.client_profiles profile
  where profile.role in ('owner', 'freelancer')
    and profile.portal_access
    and profile.id <> (select auth.uid())
  order by coalesce(nullif(trim(profile.display_name), ''), profile.email);
end;
$$;

revoke all on function public.get_team_directory() from public, anon;
grant execute on function public.get_team_directory() to authenticated;

commit;
