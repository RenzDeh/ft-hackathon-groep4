-- Drone Draw: swarms, drones en drone-logs

-- Een swarm = groep drones die samen vliegen, beheerd door één bridge (laptop + Crazyradio).
create table swarms (
  id          uuid primary key default gen_random_uuid(),
  name        text not null,
  bridge_id   text not null,               -- = BRIDGE_ID in bridge/.env
  created_at  timestamptz not null default now()
);

create table drones (
  id          uuid primary key default gen_random_uuid(),
  name        text not null,               -- bv. cf1
  uri         text not null unique,        -- bv. radio://0/80/2M/E7E7E7E7E1
  swarm_id    uuid references swarms(id) on delete set null,
  home_x      real not null default 0,     -- vaste lanceerplaats (m)
  home_y      real not null default 0,
  is_reserve  boolean not null default false,
  created_at  timestamptz not null default now()
);

create index drones_swarm_idx on drones(swarm_id);

-- Belangrijke events van de bridge (crash, lage batterij, verbinding weg, ...).
-- Live telemetrie (10 Hz) gaat NIET hier in, maar via Realtime broadcast.
create table drone_events (
  id          bigint generated always as identity primary key,
  drone_id    uuid references drones(id) on delete cascade,
  swarm_id    uuid references swarms(id) on delete cascade,
  level       text not null check (level in ('info', 'warn', 'error')),
  type        text not null,               -- bv. crash, low_battery, disconnected, takeoff, land
  message     text,
  data        jsonb,                       -- bv. { "vbat": 3.1, "pos": [x, y, z] }
  created_at  timestamptz not null default now()
);

create index drone_events_drone_idx on drone_events(drone_id, created_at desc);
create index drone_events_swarm_idx on drone_events(swarm_id, created_at desc);

-- Admin dashboard ziet nieuwe events live binnenkomen.
alter publication supabase_realtime add table drone_events;

-- Hackathon: RLS aan, maar alles open voor de anon key. Niet zo laten in productie.
alter table swarms       enable row level security;
alter table drones       enable row level security;
alter table drone_events enable row level security;

create policy "open" on swarms       for all using (true) with check (true);
create policy "open" on drones       for all using (true) with check (true);
create policy "open" on drone_events for all using (true) with check (true);
