-- Run after loading the fictional Lab 6 demo records.
-- These are the candidate-query inputs for the 90001 demo listing.
explain (analyze, buffers)
select id, name, message, website, approved, active_status, placements,
       starts_at, ends_at, priority, service_zip_codes
from public.sponsors
where approved
  and active_status
  and placements @> array['property-detail']
  and starts_at <= now()
  and ends_at > now()
  and service_zip_codes && array['90001', '90002']
order by priority desc, id
limit 1000;
