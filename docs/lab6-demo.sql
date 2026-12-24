-- Development Supabase only. Run after applying the Lab 6 migrations.
-- This fictional campaign uses reserved demo IDs.
begin;

do $$
begin
  if not exists (select 1 from public.profiles where role = 'property_owner') then
    raise exception 'The existing Lab 5 property_owner profile is needed for the demo listings.';
  end if;
end
$$;

insert into public.sponsors (
  id, name, tier, active_status, category, message, website, service_zip_codes,
  approved, placements, starts_at, ends_at, priority
)
values (
  '00000000-0000-4000-8000-000000000602',
  'Fictional Neighborhood Moving', 'bronze', true, 'Moving',
  'Fictional moving support for this class demonstration.',
  'https://example.com/', array['90001'], true, array['property-detail'],
  now() - interval '1 day', now() + interval '90 days', 100
)
on conflict (id) do update
  set approved = excluded.approved,
      active_status = excluded.active_status,
      starts_at = excluded.starts_at,
      ends_at = excluded.ends_at;

with owner as (
  select id from public.profiles
  where role = 'property_owner'
  order by id
  limit 1
)
insert into public.properties (
  id, owner_id, address, price, bedrooms, bathrooms, square_feet, status,
  title, property_type, description, street_address, city, state, zip_code,
  amenities, image_path, image_alt_text
)
select
  demo.id::uuid, owner.id, demo.street || ', ' || demo.city || ', CA ' || demo.zip,
  500000, 3, 2, 1200, 'approved', demo.title, 'House',
  'Fictional listing for a class demonstration.', demo.street, demo.city,
  'CA', demo.zip, array['parking'], '/properties/house.jpg',
  'Illustration of a fictional three-bedroom house'
from owner
cross join (values
  ('00000000-0000-4000-8000-000000000601', 'Lab 6 Exact ZIP House', '601 Demo Lane', 'Los Angeles', '90001'),
  ('8a9de889-6dc2-47de-908a-c00d79c0d1b0', 'Lab 6 Nearby ZIP House', '603 Demo Lane', 'Los Angeles', '90002'),
  ('00000000-0000-4000-8000-000000000604', 'Lab 6 Distant ZIP House', '604 Demo Lane', 'San Francisco', '94103')
) as demo(id, title, street, city, zip)
on conflict (id) do nothing;

commit;
