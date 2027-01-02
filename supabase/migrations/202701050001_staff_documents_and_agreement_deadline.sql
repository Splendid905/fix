begin;

alter table public.client_staff_agreements
  add column if not exists signature_deadline_at timestamptz;

update public.client_staff_agreements
set signature_deadline_at = issued_at + interval '10 days'
where signature_deadline_at is null;

alter table public.client_staff_agreements
  alter column signature_deadline_at set default (now() + interval '10 days'),
  alter column signature_deadline_at set not null,
  drop constraint if exists client_staff_agreements_status_check,
  add constraint client_staff_agreements_status_check
    check (status in ('pending', 'signed', 'superseded', 'withdrawn', 'expired'));

update public.client_staff_agreements
set status = 'expired',
    is_current = false
where status = 'pending'
  and is_current
  and signature_deadline_at <= now();

create or replace function public.can_access_own_staff_documents()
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
    where profile.id = (select auth.uid())
      and profile.role = 'freelancer'
      and profile.portal_access
  );
$$;

revoke all on function public.can_access_own_staff_documents() from public, anon;
grant execute on function public.can_access_own_staff_documents() to authenticated;

create or replace function public.enforce_staff_agreement_signature_deadline()
returns trigger
language plpgsql
set search_path = public, pg_temp
as $$
begin
  if old.status = 'pending'
    and old.signature_deadline_at <= now()
    and new.status = 'signed' then
    raise exception 'The signature window expired. Contact an Admin to request a replacement agreement.';
  end if;

  if old.status = 'pending'
    and old.signature_deadline_at <= now()
    and new.status = 'withdrawn' then
    new.status := 'expired';
    new.is_current := false;
  end if;

  return new;
end;
$$;

drop trigger if exists staff_agreement_signature_deadline on public.client_staff_agreements;
create trigger staff_agreement_signature_deadline
before update of status, is_current on public.client_staff_agreements
for each row execute function public.enforce_staff_agreement_signature_deadline();

revoke all on function public.enforce_staff_agreement_signature_deadline() from public, anon, authenticated;

create or replace function public.expire_pending_staff_agreements()
returns integer
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  expired_count integer;
begin
  if (select public.is_client_desk_role('owner')) then
    update public.client_staff_agreements
    set status = 'expired',
        is_current = false
    where status = 'pending'
      and is_current
      and signature_deadline_at <= now();
  elsif (select public.can_access_own_staff_documents()) then
    update public.client_staff_agreements
    set status = 'expired',
        is_current = false
    where profile_id = (select auth.uid())
      and status = 'pending'
      and is_current
      and signature_deadline_at <= now();
  else
    raise exception 'Active Staff onboarding or Admin access is required.';
  end if;

  get diagnostics expired_count = row_count;
  return expired_count;
end;
$$;

revoke all on function public.expire_pending_staff_agreements() from public, anon;
grant execute on function public.expire_pending_staff_agreements() to authenticated;

create table if not exists public.client_staff_documents (
  id uuid primary key default gen_random_uuid(),
  profile_id uuid not null references public.client_profiles(id) on delete restrict,
  uploaded_by uuid not null references public.client_profiles(id) on delete restrict,
  category text not null check (category in ('bank_account_proof', 'identity_document', 'tax_document', 'other')),
  storage_path text not null unique,
  file_name text not null check (char_length(file_name) between 1 and 255),
  content_type text not null check (content_type in ('image/jpeg', 'image/png', 'image/webp', 'application/pdf')),
  size_bytes bigint not null check (size_bytes between 1 and 10485760),
  created_at timestamptz not null default now(),
  check (profile_id = uploaded_by),
  check (
    split_part(storage_path, '/', 1) = profile_id::text
    and array_length(string_to_array(storage_path, '/'), 1) = 2
  )
);

create index if not exists client_staff_documents_profile_created_idx
  on public.client_staff_documents(profile_id, created_at desc);

alter table public.client_staff_documents enable row level security;
revoke all on public.client_staff_documents from public, anon, authenticated;
grant select, insert on public.client_staff_documents to authenticated;

drop policy if exists "staff_documents_read_own_or_owner" on public.client_staff_documents;
create policy "staff_documents_read_own_or_owner"
on public.client_staff_documents for select to authenticated
using (
  (profile_id = (select auth.uid()) and (select public.can_access_own_staff_documents()))
  or (select public.is_client_desk_role('owner'))
);

drop policy if exists "staff_documents_add_own" on public.client_staff_documents;
create policy "staff_documents_add_own"
on public.client_staff_documents for insert to authenticated
with check (
  profile_id = (select auth.uid())
  and uploaded_by = (select auth.uid())
  and (select public.can_access_own_staff_documents())
);

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'staff-private-documents',
  'staff-private-documents',
  false,
  10485760,
  array['image/jpeg', 'image/png', 'image/webp', 'application/pdf']
)
on conflict (id) do update
set public = false,
    file_size_limit = 10485760,
    allowed_mime_types = array['image/jpeg', 'image/png', 'image/webp', 'application/pdf'];

drop policy if exists "staff_private_documents_storage_read" on storage.objects;
create policy "staff_private_documents_storage_read"
on storage.objects for select to authenticated
using (
  bucket_id = 'staff-private-documents'
  and (
    (
      (select public.is_client_desk_role('owner'))
      and exists (
        select 1
        from public.client_staff_documents document
        where document.storage_path = name
      )
    )
    or (
      (storage.foldername(name))[1] = (select auth.uid())::text
      and (select public.can_access_own_staff_documents())
      and exists (
        select 1
        from public.client_staff_documents document
        where document.storage_path = name
          and document.profile_id = (select auth.uid())
      )
    )
  )
);

drop policy if exists "staff_private_documents_storage_add_own" on storage.objects;
create policy "staff_private_documents_storage_add_own"
on storage.objects for insert to authenticated
with check (
  bucket_id = 'staff-private-documents'
  and (storage.foldername(name))[1] = (select auth.uid())::text
  and name ~* ('^' || (select auth.uid())::text || '/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.(jpg|png|webp|pdf)$')
  and (select public.can_access_own_staff_documents())
);

drop policy if exists "staff_private_documents_storage_delete_unregistered_own" on storage.objects;
create policy "staff_private_documents_storage_delete_unregistered_own"
on storage.objects for delete to authenticated
using (
  bucket_id = 'staff-private-documents'
  and (storage.foldername(name))[1] = (select auth.uid())::text
  and (select public.can_access_own_staff_documents())
  and not exists (
    select 1
    from public.client_staff_documents document
    where document.storage_path = name
  )
);

drop policy if exists "approved_storage_portal_gate" on storage.objects;
create policy "approved_storage_portal_gate"
on storage.objects as restrictive for all to authenticated
using (
  (
    bucket_id = 'staff-private-documents'
    and (
      (select public.is_client_desk_role('owner'))
      or (select public.can_access_own_staff_documents())
    )
  )
  or (select public.is_client_desk_active())
)
with check (
  (
    bucket_id = 'staff-private-documents'
    and (
      (select public.is_client_desk_role('owner'))
      or (select public.can_access_own_staff_documents())
    )
  )
  or (select public.is_client_desk_active())
);

commit;
