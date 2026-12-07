-- Drone Skribbl: swarms, drones, drone-logs en woorden
--
-- In de database staat alleen wat bewaard moet blijven.
-- Game-state zit bij het hostscherm, live telemetrie en commando's gaan via Realtime
-- (kanalen game:{code} en swarm:{swarmId}), niet via tabellen.
--
-- Mag opnieuw uitgevoerd worden: bestaande tabellen worden eerst verwijderd.

drop table if exists drone_events cascade;  -- oude tabel uit de eerste opzet
drop table if exists drone_logs cascade;
drop table if exists words cascade;
drop table if exists drones cascade;
drop table if exists swarms cascade;

-- Een swarm = een lijst drones (CSV-upload in /admin).
create table swarms (
  id          uuid primary key default gen_random_uuid(),
  name        text not null unique,
  bridge_id   text,                          -- = BRIDGE_ID in bridge/.env; null als de swarm geen echte drones heeft
  created_at  timestamptz not null default now()
);

-- Eén rij per drone. CSV: naam,type,adres
create table drones (
  id          uuid primary key default gen_random_uuid(),
  swarm_id    uuid not null references swarms(id) on delete cascade,
  name        text not null,                 -- CSV "naam", bv. Drone 1
  type        text not null check (type in ('virtual', 'real')),  -- CSV "type"
  uri         text,                          -- CSV "adres", bv. radio://0/80/2M/E7E7E7E7E1
  created_at  timestamptz not null default now(),

  unique (swarm_id, name),
  -- echte drones hebben een radio-adres, virtuele niet
  constraint drones_uri_matches_type check ((type = 'real') = (uri is not null))
);

create index drones_swarm_idx on drones(swarm_id);
-- een radio-adres hoort bij maximaal één drone
create unique index drones_uri_unique on drones(uri) where uri is not null;

-- Belangrijke gebeurtenissen van drones en bridge (crash, lage batterij, verbinding weg, noodstop, ...).
-- Live telemetrie (10x per seconde) komt hier NIET in, die gaat via Realtime.
create table drone_logs (
  id          bigint generated always as identity primary key,
  swarm_id    uuid not null references swarms(id) on delete cascade,
  drone_id    uuid references drones(id) on delete cascade,  -- null = gaat over de hele swarm of de bridge
  level       text not null check (level in ('info', 'warn', 'error')),
  type        text not null,                 -- bv. connected, disconnected, low_battery, crash, takeover, emergency_stop
  message     text,                          -- leesbare tekst voor de operator-tab
  data        jsonb,                         -- extra info, bv. { "battery": 3.1, "pos": [x, y, z] }
  created_at  timestamptz not null default now()
);

create index drone_logs_swarm_idx on drone_logs(swarm_id, created_at desc);
create index drone_logs_drone_idx on drone_logs(drone_id, created_at desc);

-- Operator-tab en admin zien nieuwe logs live binnenkomen.
alter publication supabase_realtime add table drone_logs;

-- Woordenlijst waaruit de tekenaar er 3 krijgt.
create table words (
  id          bigint generated always as identity primary key,
  word        text not null unique check (word = lower(trim(word)) and word <> ''),
  created_at  timestamptz not null default now()
);

-- Hackathon: RLS aan, maar alles open voor de anon key. Niet zo laten in productie.
alter table swarms     enable row level security;
alter table drones     enable row level security;
alter table drone_logs enable row level security;
alter table words      enable row level security;

create policy "open" on swarms     for all using (true) with check (true);
create policy "open" on drones     for all using (true) with check (true);
create policy "open" on drone_logs for all using (true) with check (true);
create policy "open" on words      for all using (true) with check (true);
