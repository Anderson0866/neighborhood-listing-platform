-- Record of the existing public.properties RLS configuration.
-- Reconstructed from the live pg_policies results for the Lab 5 audit.
-- Documentation only: do not run this file against the existing database.
-- The original table and policies existed before the versioned Lab 5 migrations.

alter table public.properties enable row level security;

create policy properties_public_read
on public.properties for select
to anon, authenticated
using (status = 'approved');

create policy properties_owner_read
on public.properties for select
to authenticated
using (owner_id = (select auth.uid()));

create policy properties_owner_insert
on public.properties for insert
to authenticated
with check (
  owner_id = (select auth.uid())
  and status = 'draft'
  and exists (
    select 1 from public.profiles
    where id = (select auth.uid())
      and role = 'property_owner'
  )
);

create policy properties_owner_update
on public.properties for update
to authenticated
using (
  owner_id = (select auth.uid())
  and status in ('draft', 'rejected')
)
with check (
  owner_id = (select auth.uid())
  and status in ('draft', 'rejected')
);

create policy properties_owner_delete
on public.properties for delete
to authenticated
using (
  owner_id = (select auth.uid())
  and status in ('draft', 'rejected')
);

create policy properties_admin_all
on public.properties for all
to authenticated
using ((select private.is_admin()))
with check ((select private.is_admin()));