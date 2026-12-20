create table if not exists public.parkir_aktif (
  "ticketId" text primary key,
  "plateNumber" text not null unique,
  "vehicleType" text not null,
  "slotId" text not null unique,
  "ownerName" text not null default '-',
  "entryTime" timestamptz not null
);

create table if not exists public.riwayat_parkir (
  "ticketId" text primary key,
  "plateNumber" text not null,
  "vehicleType" text not null,
  "slotId" text not null,
  "ownerName" text not null default '-',
  "entryTime" timestamptz not null,
  "exitTime" timestamptz not null,
  "durationMinutes" integer not null,
  "totalCost" integer not null
);

alter table public.parkir_aktif enable row level security;
alter table public.riwayat_parkir enable row level security;

create policy "Allow Supabase key access to parkir_aktif"
on public.parkir_aktif
for all
to anon, authenticated
using (true)
with check (true);

create policy "Allow Supabase key access to riwayat_parkir"
on public.riwayat_parkir
for all
to anon, authenticated
using (true)
with check (true);
