-- Lab 5: database tables. Access rules will be added below these tables.

create table public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  display_name text not null check (length(trim(display_name)) > 0),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.properties (
  property_id text primary key
    check (property_id ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
  title text not null check (length(trim(title)) >= 3),
  property_type text not null
    check (property_type in ('Apartment', 'Condo', 'House')),
  description text not null check (length(trim(description)) >= 10),
  street_address text not null check (length(trim(street_address)) >= 3),
  city text not null check (length(trim(city)) >= 2),
  state text not null default 'CA' check (state = 'CA'),
  zip_code text not null check (zip_code ~ '^[0-9]{5}$'),
  price numeric(12, 2) not null check (price >= 0),
  bedrooms integer not null check (bedrooms >= 0),
  bathrooms numeric(4, 1) not null
    check (bathrooms >= 0 and bathrooms % 0.5 = 0),
  square_feet integer not null check (square_feet > 0),
  amenities text[] not null default '{}'
    check (amenities <@ array[
      'parking', 'laundry', 'balcony',
      'air_conditioning', 'pool', 'gym'
    ]::text[]),
  image_path text not null check (image_path in (
    '/properties/apartment.jpg',
    '/properties/condo.jpg',
    '/properties/house.jpg'
  )),
  image_alt_text text not null
    check (length(trim(image_alt_text)) >= 10),
  owner_id uuid references auth.users(id) on delete set null,
  approved boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.sponsors (
  sponsor_id text primary key
    check (sponsor_id ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
  business_name text not null
    check (length(trim(business_name)) >= 2),
  category text not null
    check (category in ('Mortgage', 'Moving', 'Insurance')),
  message text not null check (length(trim(message)) >= 5),
  website text not null check (website ~ '^https://[^[:space:]]+$'),
  service_zip_codes text[] not null
    check (cardinality(service_zip_codes) >= 1),
  active boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.property_sponsors (
  property_id text not null
    references public.properties(property_id) on delete cascade,
  sponsor_id text not null
    references public.sponsors(sponsor_id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (property_id, sponsor_id)
);

create table public.inquiries (
  inquiry_id uuid primary key default gen_random_uuid(),
  property_id text not null
    references public.properties(property_id) on delete restrict,
  sender_id uuid not null
    references auth.users(id) on delete cascade,
  message text not null
    check (length(trim(message)) between 1 and 2000),
  created_at timestamptz not null default now()
);

alter table public.profiles enable row level security;
alter table public.properties enable row level security;
alter table public.sponsors enable row level security;
alter table public.property_sponsors enable row level security;
alter table public.inquiries enable row level security;

-- Remove any automatic table access before granting specific access.
revoke all on public.profiles, public.properties, public.sponsors,
  public.property_sponsors, public.inquiries
  from public, anon, authenticated;

-- Server-only administrative code can access these tables.
grant select, insert, update, delete on
  public.profiles, public.properties, public.sponsors,
  public.property_sponsors, public.inquiries
  to service_role;

-- Visitors can read public listing fields, active sponsors, and their links.
grant select (
  property_id, title, property_type, description,
  street_address, city, state, zip_code, price,
  bedrooms, bathrooms, square_feet, amenities,
  image_path, image_alt_text, approved, created_at, updated_at
) on public.properties to anon, authenticated;

grant select on public.sponsors to anon, authenticated;
grant select on public.property_sponsors to anon, authenticated;

create policy "Read approved properties"
on public.properties for select
to anon, authenticated
using (approved = true);

create policy "Read active sponsors"
on public.sponsors for select
to anon, authenticated
using (active = true);

create policy "Read links for public listings"
on public.property_sponsors for select
to anon, authenticated
using (
  exists (
    select 1 from public.properties p
    where p.property_id = property_sponsors.property_id
      and p.approved = true
  )
  and exists (
    select 1 from public.sponsors s
    where s.sponsor_id = property_sponsors.sponsor_id
      and s.active = true
  )
);

-- A signed-in owner may also see their own unapproved listings.
create policy "Owners read their properties"
on public.properties for select
to authenticated
using (owner_id = (select auth.uid()));

-- Owners may create their own unapproved listings.
grant insert (
  property_id, title, property_type, description,
  street_address, city, state, zip_code, price,
  bedrooms, bathrooms, square_feet, amenities,
  image_path, image_alt_text, owner_id
) on public.properties to authenticated;

create policy "Owners create unapproved properties"
on public.properties for insert
to authenticated
with check (
  owner_id = (select auth.uid()) and approved = false
);

-- Owners may edit content, but cannot change owner_id or approved.
grant update (
  title, property_type, description, street_address,
  city, state, zip_code, price, bedrooms, bathrooms,
  square_feet, amenities, image_path, image_alt_text
) on public.properties to authenticated;

create policy "Owners edit unapproved properties"
on public.properties for update
to authenticated
using (
  owner_id = (select auth.uid()) and approved = false
)
with check (
  owner_id = (select auth.uid()) and approved = false
);

-- People may see and edit only their own profile.
grant select (id, display_name, created_at, updated_at)
on public.profiles to authenticated;

grant update (display_name)
on public.profiles to authenticated;

create policy "Users read own profile"
on public.profiles for select
to authenticated
using (id = (select auth.uid()));

create policy "Users edit own profile"
on public.profiles for update
to authenticated
using (id = (select auth.uid()))
with check (id = (select auth.uid()));

-- No direct public or owner access is granted to inquiries.
-- A server route must check authorization before using service_role.