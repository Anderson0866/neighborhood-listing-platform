alter table public.sponsors
  add column approved boolean not null default false,
  add column placements text[] not null default '{}',
  add column starts_at timestamptz,
  add column ends_at timestamptz,
  add column priority integer not null default 0,
  add constraint sponsors_valid_campaign_window
    check (
      (starts_at is null and ends_at is null)
      or (
        starts_at is not null
        and ends_at is not null
        and starts_at < ends_at
      )
    );