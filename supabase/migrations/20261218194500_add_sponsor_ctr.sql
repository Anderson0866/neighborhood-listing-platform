-- Extend the actual Lab 6 impression model; never backfill a ZIP or click
-- that was not measured. Historical impressions remain readable but excluded.
begin;

alter table public.sponsor_impressions
  add column property_zip_code text check (property_zip_code ~ '^[0-9]{5}$'),
  add column is_clickable boolean not null default false,
  add column clicked_at timestamptz,
  add constraint sponsor_impressions_click_context
    check (not is_clickable or property_zip_code is not null),
  add constraint sponsor_impressions_click_time
    check (clicked_at is null or (is_clickable and clicked_at >= occurred_at));

create index sponsor_impressions_ctr_window_idx
  on public.sponsor_impressions (occurred_at, sponsor_id, property_zip_code)
  where placement = 'property-detail' and is_clickable and property_zip_code is not null;

-- Only the server's service role can mark the first click. Matching both
-- sponsor and impression prevents a link for one campaign crediting another.
-- One UPDATE is atomic under concurrent requests; repeats are ignored.
create function public.record_sponsor_click(p_impression_id uuid, p_sponsor_id uuid)
returns boolean
language sql
security definer
set search_path = ''
as $$
  with updated as (
    update public.sponsor_impressions
    set clicked_at = now()
    where id = p_impression_id
      and sponsor_id = p_sponsor_id
      and placement = 'property-detail'
      and is_clickable
      and property_zip_code is not null
      and clicked_at is null
      and occurred_at <= now()
      and occurred_at > now() - interval '24 hours'
    returning id
  )
  select exists (select 1 from updated);
$$;
revoke all on function public.record_sponsor_click(uuid, uuid) from public, anon, authenticated, service_role;
grant execute on function public.record_sponsor_click(uuid, uuid) to service_role;

-- The JWT's real admin identity is checked using the existing Lab 5 helper
-- referenced by properties_admin_all. No browser role may select raw events.
create function public.sponsor_ctr_by_neighborhood(p_from timestamptz, p_to timestamptz)
returns table (
  sponsor_id uuid, neighborhood_zip text, impressions bigint,
  unique_clicks bigint, ctr_pct numeric
)
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if not coalesce(private.is_admin(), false) then
    raise exception 'Analytics access denied' using errcode = '42501';
  end if;
  if p_from is null or p_to is null or p_from >= p_to
    or p_to - p_from > interval '30 days'
    or p_from < now() - interval '31 days'
    or p_to > now() + interval '1 minute' then
    raise exception 'Invalid reporting window' using errcode = '22023';
  end if;

  return query
  with eligible as (
    select distinct i.id, i.sponsor_id, i.property_zip_code, i.occurred_at, i.clicked_at
    from public.sponsor_impressions i
    where i.placement = 'property-detail'
      and i.is_clickable
      and i.property_zip_code is not null
      and i.occurred_at >= p_from and i.occurred_at < p_to
  ),
  valid_clicks as (
    select distinct e.id
    from eligible e
    where e.clicked_at is not null
      and e.clicked_at >= e.occurred_at
      and e.clicked_at < p_to
      and e.clicked_at < e.occurred_at + interval '24 hours'
  )
  select e.sponsor_id, e.property_zip_code as neighborhood_zip,
    count(distinct e.id) as impressions,
    count(distinct c.id) as unique_clicks,
    round(100.0 * count(distinct c.id) / nullif(count(distinct e.id), 0), 2) as ctr_pct
  from eligible e left join valid_clicks c on c.id = e.id
  group by e.sponsor_id, e.property_zip_code
  order by e.sponsor_id, e.property_zip_code;
end;
$$;

revoke all on function public.sponsor_ctr_by_neighborhood(timestamptz, timestamptz) from public, anon, authenticated, service_role;
grant execute on function public.sponsor_ctr_by_neighborhood(timestamptz, timestamptz) to authenticated;
-- Preserve the existing RLS and service-role INSERT grant. Do not grant
-- direct browser SELECT/UPDATE; the two narrowly scoped RPCs do the work.
commit;
