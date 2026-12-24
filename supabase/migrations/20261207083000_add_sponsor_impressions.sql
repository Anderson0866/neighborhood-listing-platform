create table public.sponsor_impressions (
  id uuid primary key default gen_random_uuid(),
  sponsor_id uuid not null references public.sponsors (id) on delete cascade,
  placement text not null,
  occurred_at timestamptz not null,
  page_context text not null
);

alter table public.sponsor_impressions enable row level security;
revoke all on public.sponsor_impressions from public, anon, authenticated, service_role;
grant insert on public.sponsor_impressions to service_role;
