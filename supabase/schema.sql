-- MUSTAKEEM HAIR CUTTING, MASSAGE & BEAUTY PARLOUR - Supabase schema + RLS
-- Supabase SQL Editor mein poora paste karke Run karein.
create extension if not exists "pgcrypto";

create table if not exists profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  role text not null check (role in ('owner','admin','staff')),
  full_name text not null,
  phone text
);

create table if not exists staff (
  id uuid primary key default gen_random_uuid(),
  user_id uuid unique references auth.users(id) on delete set null,
  name text not null,
  phone text,
  designation text,
  experience_years int default 0,
  photo_url text,
  commission_pct numeric(5,2) default 0,
  active boolean default true,
  created_at timestamptz default now()
);

create table if not exists services (
  id uuid primary key default gen_random_uuid(),
  category text not null check (category in ('haircut','beard','head_massage','body_massage','beauty')),
  name text not null,
  price numeric(10,2) not null,
  duration_min int default 30,
  photo_url text,
  active boolean default true
);

create table if not exists offers (
  id uuid primary key default gen_random_uuid(),
  title text not null,
  description text,
  active boolean default true,
  created_at timestamptz default now()
);

create table if not exists customers (
  phone text primary key,
  name text not null,
  created_at timestamptz default now()
);

create table if not exists bookings (
  id uuid primary key default gen_random_uuid(),
  customer_phone text not null references customers(phone),
  customer_name text not null,
  service_id uuid references services(id) on delete set null,
  staff_id uuid references staff(id) on delete set null,
  starts_at timestamptz not null,
  status text not null default 'pending' check (status in ('pending','confirmed','done','cancelled')),
  source text not null default 'website' check (source in ('website','whatsapp','walkin')),
  amount numeric(10,2) default 0,
  paid_amount numeric(10,2) default 0,
  payment_method text check (payment_method in ('cash','upi') or payment_method is null),
  created_at timestamptz default now()
);
create index if not exists bookings_starts_idx on bookings(starts_at);
create index if not exists bookings_phone_idx on bookings(customer_phone);

create table if not exists expenses (
  id uuid primary key default gen_random_uuid(),
  title text not null,
  amount numeric(10,2) not null,
  spent_on date not null default current_date
);

-- Salon ki settings (ek hi row, id = 1). Dashboard > Settings se badalti hain.
create table if not exists settings (
  id int primary key default 1 check (id = 1),
  salon_name text, phone text, whatsapp text, address text, map_url text, open_hours text,
  owner_name text, owner_photo text, logo_url text,
  upi_id text, upi_qr_url text,
  admin_whatsapp text,            -- owner ke notifications is number par jaate hain (public nahi)
  updated_at timestamptz default now()
);
insert into settings (id) values (1) on conflict do nothing;

-- WhatsApp chatbot state: sirf server (service role) use karta hai
create table if not exists whatsapp_sessions (
  phone text primary key,
  state text not null default 'menu',
  updated_at timestamptz default now()
);

-- Role helper
create or replace function current_role_name() returns text
language sql stable security definer set search_path = public as $$
  select role from profiles where id = auth.uid()
$$;

alter table profiles enable row level security;
alter table staff enable row level security;
alter table services enable row level security;
alter table offers enable row level security;
alter table customers enable row level security;
alter table bookings enable row level security;
alter table expenses enable row level security;
alter table settings enable row level security;
alter table whatsapp_sessions enable row level security;

-- profiles: khud ki row, owner/admin sab dekh sakte hain
drop policy if exists profiles_read on profiles;
create policy profiles_read on profiles for select using (id = auth.uid() or current_role_name() in ('owner','admin'));
drop policy if exists profiles_owner_write on profiles;
create policy profiles_owner_write on profiles for all using (current_role_name() = 'owner') with check (current_role_name() = 'owner');

-- staff: asli table sirf owner/admin aur staff ki apni row. Phone/commission public nahi.
drop policy if exists staff_read on staff;
create policy staff_read on staff for select using (user_id = auth.uid() or current_role_name() in ('owner','admin'));

-- Website ke liye sirf safe columns wala public view (jaanbujhkar owner-rights par chalta hai)
create or replace view staff_public as
  select id, name, designation, experience_years, photo_url from staff where active = true;
grant select on staff_public to anon, authenticated;
drop policy if exists staff_manage on staff;
create policy staff_manage on staff for all using (current_role_name() in ('owner','admin')) with check (current_role_name() in ('owner','admin'));

-- services & offers: public sirf active dekh sakta hai
drop policy if exists services_read on services;
create policy services_read on services for select using (active = true or current_role_name() in ('owner','admin'));
drop policy if exists services_manage on services;
create policy services_manage on services for all using (current_role_name() in ('owner','admin')) with check (current_role_name() in ('owner','admin'));
drop policy if exists offers_read on offers;
create policy offers_read on offers for select using (active = true or current_role_name() in ('owner','admin'));
drop policy if exists offers_manage on offers;
create policy offers_manage on offers for all using (current_role_name() in ('owner','admin')) with check (current_role_name() in ('owner','admin'));

-- customers, expenses: sirf owner/admin
drop policy if exists customers_manage on customers;
create policy customers_manage on customers for all using (current_role_name() in ('owner','admin')) with check (current_role_name() in ('owner','admin'));
drop policy if exists expenses_manage on expenses;
create policy expenses_manage on expenses for all using (current_role_name() in ('owner','admin')) with check (current_role_name() in ('owner','admin'));

-- bookings: owner/admin sab; staff sirf apni assigned bookings dekh sakta hai.
-- Website/WhatsApp bookings server (service role) se save hoti hain, anon insert allowed nahi.
drop policy if exists bookings_read on bookings;
create policy bookings_read on bookings for select using (
  current_role_name() in ('owner','admin')
  or staff_id in (select id from staff where user_id = auth.uid())
);
drop policy if exists bookings_manage on bookings;
create policy bookings_manage on bookings for all using (current_role_name() in ('owner','admin')) with check (current_role_name() in ('owner','admin'));

-- settings: sirf owner/admin padh aur badal sakte hain. Website ko sirf safe columns wala view milta hai.
drop policy if exists settings_manage on settings;
create policy settings_manage on settings for all using (current_role_name() in ('owner','admin')) with check (current_role_name() in ('owner','admin'));
create or replace view settings_public as
  select salon_name, phone, whatsapp, address, map_url, open_hours, owner_name, owner_photo, logo_url, upi_id, upi_qr_url
  from settings where id = 1;
grant select on settings_public to anon, authenticated;

-- whatsapp_sessions: koi policy nahi = client access band

-- Photos: public read, owner/admin upload/edit/delete
insert into storage.buckets (id, name, public) values ('salon-photos','salon-photos', true) on conflict do nothing;
drop policy if exists photos_read on storage.objects;
create policy photos_read on storage.objects for select using (bucket_id = 'salon-photos');
drop policy if exists photos_manage on storage.objects;
create policy photos_manage on storage.objects for all
  using (bucket_id = 'salon-photos' and current_role_name() in ('owner','admin'))
  with check (bucket_id = 'salon-photos' and current_role_name() in ('owner','admin'));
