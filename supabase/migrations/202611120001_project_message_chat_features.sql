alter table public.project_files
  add column if not exists message_id uuid references public.project_messages(id) on delete cascade;

create index if not exists project_files_message_idx
  on public.project_files(message_id) where message_id is not null;

create or replace function public.validate_project_file_message_link()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  linked_message record;
begin
  if new.message_id is null then
    return new;
  end if;

  select project_id, author_id, is_internal
  into linked_message
  from public.project_messages
  where id = new.message_id;

  if not found
    or linked_message.project_id <> new.project_id
    or linked_message.author_id <> new.uploaded_by
    or linked_message.is_internal <> new.is_internal then
    raise exception 'A message attachment must match its message project, author, and visibility.';
  end if;

  return new;
end;
$$;

revoke all on function public.validate_project_file_message_link() from public, anon, authenticated;

drop trigger if exists project_file_message_link on public.project_files;
create trigger project_file_message_link
before insert or update
on public.project_files
for each row execute function public.validate_project_file_message_link();

drop policy if exists "files_add_project_participants" on public.project_files;
create policy "files_add_project_participants" on public.project_files for insert to authenticated
with check (
  (select public.is_client_desk_active()) and
  uploaded_by = (select auth.uid()) and (
    (select public.is_client_desk_owner()) or
    (
      not is_internal and exists (
        select 1 from public.projects p where p.id = project_id and (
          p.customer_id = (select auth.uid()) or (select public.is_project_freelancer(p.id))
        )
      )
    )
  ) and (
    project_files.message_id is null or exists (
      select 1 from public.project_messages pm
      where pm.id = project_files.message_id
        and pm.project_id = project_files.project_id
        and pm.author_id = project_files.uploaded_by
        and pm.is_internal = project_files.is_internal
    )
  )
);

create table if not exists public.project_message_reactions (
  message_id uuid not null references public.project_messages(id) on delete cascade,
  user_id uuid not null references public.client_profiles(id) on delete cascade,
  emoji text not null check (emoji in ('👍', '❤️', '😂', '🎉', '👀')),
  created_at timestamptz not null default now(),
  primary key (message_id, user_id, emoji)
);

alter table public.project_message_reactions enable row level security;

drop policy if exists "project_message_reactions_read_participants" on public.project_message_reactions;
create policy "project_message_reactions_read_participants"
on public.project_message_reactions for select to authenticated
using (
  (select public.is_client_desk_active()) and exists (
    select 1
    from public.project_messages pm
    where pm.id = message_id and (
      (select public.is_client_desk_owner()) or
      (
        not pm.is_internal and (
          exists (
            select 1 from public.projects p
            where p.id = pm.project_id and p.customer_id = (select auth.uid())
          ) or (select public.is_project_freelancer(pm.project_id))
        )
      )
    )
  )
);

drop policy if exists "project_message_reactions_add_participants" on public.project_message_reactions;
create policy "project_message_reactions_add_participants"
on public.project_message_reactions for insert to authenticated
with check (
  (select public.is_client_desk_active()) and user_id = (select auth.uid()) and exists (
    select 1
    from public.project_messages pm
    where pm.id = message_id and (
      (select public.is_client_desk_owner()) or
      (
        not pm.is_internal and (
          exists (
            select 1 from public.projects p
            where p.id = pm.project_id and p.customer_id = (select auth.uid())
          ) or (select public.is_project_freelancer(pm.project_id))
        )
      )
    )
  )
);

drop policy if exists "project_message_reactions_remove_own" on public.project_message_reactions;
create policy "project_message_reactions_remove_own"
on public.project_message_reactions for delete to authenticated
using (
  (select public.is_client_desk_active()) and user_id = (select auth.uid()) and exists (
    select 1
    from public.project_messages pm
    where pm.id = message_id and (
      (select public.is_client_desk_owner()) or
      (
        not pm.is_internal and (
          exists (
            select 1 from public.projects p
            where p.id = pm.project_id and p.customer_id = (select auth.uid())
          ) or (select public.is_project_freelancer(pm.project_id))
        )
      )
    )
  )
);

revoke all on public.project_message_reactions from public, anon, authenticated;
grant select, insert, delete on public.project_message_reactions to authenticated;
