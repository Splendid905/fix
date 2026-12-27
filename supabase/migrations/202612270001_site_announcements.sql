begin;

create table public.site_announcements (
  id uuid primary key default gen_random_uuid(),
  title text not null check (char_length(trim(title)) between 2 and 120),
  body text not null check (char_length(trim(body)) between 1 and 500),
  link_label text not null check (char_length(trim(link_label)) between 2 and 60),
  href text not null check (href like '#/%' or left(href, 8) = 'https://'),
  audience text not null default 'both' check (audience in ('public', 'portal', 'both')),
  published_at timestamptz not null default now(),
  expires_at timestamptz,
  is_published boolean not null default false,
  created_by uuid default auth.uid() references public.client_profiles(id) on delete set null,
  updated_by uuid default auth.uid() references public.client_profiles(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint site_announcements_expiry_after_publish check (expires_at is null or expires_at > published_at)
);

create index site_announcements_published_idx
  on public.site_announcements (audience, published_at)
  where is_published;

alter table public.site_announcements enable row level security;

revoke all on public.site_announcements from public;
grant select on public.site_announcements to anon, authenticated;
grant insert on public.site_announcements to authenticated;
grant update (title, body, link_label, href, audience, published_at, expires_at, is_published, updated_by)
  on public.site_announcements to authenticated;

create policy "site_announcements_read_public"
on public.site_announcements for select to anon
using (
  is_published
  and audience in ('public', 'both')
  and published_at <= now()
  and (expires_at is null or expires_at > now())
);

create policy "site_announcements_read_portal"
on public.site_announcements for select to authenticated
using (
  is_published
  and audience in ('portal', 'both')
  and published_at <= now()
  and (expires_at is null or expires_at > now())
  and exists (
    select 1
    from public.client_profiles profile
    where profile.id = (select auth.uid())
      and profile.role in ('customer', 'owner', 'freelancer')
  )
);

create policy "site_announcements_owner_read"
on public.site_announcements for select to authenticated
using ((select public.is_client_desk_owner()));

create policy "site_announcements_owner_insert"
on public.site_announcements for insert to authenticated
with check (
  (select public.is_client_desk_owner())
  and created_by = (select auth.uid())
  and updated_by = (select auth.uid())
);

create policy "site_announcements_owner_update"
on public.site_announcements for update to authenticated
using ((select public.is_client_desk_owner()))
with check (
  (select public.is_client_desk_owner())
  and updated_by = (select auth.uid())
);

insert into public.site_announcements (
  id, title, body, link_label, href, audience, published_at, is_published
) values
  (
    '7bcad56b-f564-46b6-a5a4-ec0100000001',
    'Welcome to FixerCtrl',
    'Friendly IT support, web solutions, and practical security for individuals and small businesses.',
    'Explore FixerCtrl',
    '#/',
    'portal',
    now() - interval '1 minute',
    true
  ),
  (
    '7bcad56b-f564-46b6-a5a4-ec0100000002',
    'Episode 07: Signals, systems, and the work behind the breach',
    'Explore the featured FixerCtrl Podcast episode on cybersecurity and systems thinking.',
    'Listen to the episode',
    '#/podcast',
    'both',
    now(),
    true
  )
on conflict (id) do nothing;

do $$
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime')
    and not exists (
      select 1
      from pg_publication_tables
      where pubname = 'supabase_realtime'
        and schemaname = 'public'
        and tablename = 'site_announcements'
    ) then
    execute 'alter publication supabase_realtime add table public.site_announcements';
  end if;
end;
$$;

commit;
