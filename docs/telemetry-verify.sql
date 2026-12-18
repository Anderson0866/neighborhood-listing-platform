-- Read-only owner-side check of the same aggregate as the analytics RPC.
-- The SQL Editor can run this without assuming an application user JWT.
with eligible as (
    select distinct i.id, i.sponsor_id, i.property_zip_code, i.occurred_at, i.clicked_at
    from public.sponsor_impressions i
    where i.placement = 'property-detail'
      and i.is_clickable
      and i.property_zip_code is not null
      and i.occurred_at >= (now() - interval '7 days') and i.occurred_at < now()
  ),
  valid_clicks as (
    select distinct e.id
    from eligible e
    where e.clicked_at is not null
      and e.clicked_at >= e.occurred_at
      and e.clicked_at < now()
      and e.clicked_at < e.occurred_at + interval '24 hours'
  )
  select e.sponsor_id, e.property_zip_code as neighborhood_zip,
    count(distinct e.id) as impressions,
    count(distinct c.id) as unique_clicks,
    round(100.0 * count(distinct c.id) / nullif(count(distinct e.id), 0), 2) as ctr_pct
  from eligible e left join valid_clicks c on c.id = e.id
  group by e.sponsor_id, e.property_zip_code
  order by e.sponsor_id, e.property_zip_code;
