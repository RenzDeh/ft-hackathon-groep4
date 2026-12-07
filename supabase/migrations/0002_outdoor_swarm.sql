-- Outdoor show swarm: 300 virtual drones for a detailed drawing in the open air.
-- Outdoors the drawing board grows with the drones (stageFor in web/src/lib/swarm.ts),
-- so 300 drones (272 drawing, 28 reserves) give a board of about 27 m and a bike with recognisable wheels.
-- Same ids as mockOutdoorSwarm in web/src/lib/mocks.ts. Only data: no new tables or policies.
-- Running it twice changes nothing.

insert into swarms (id, name, bridge_id)
values ('00000000-0000-0000-0000-000000000002', 'Outdoor show swarm', null)
on conflict do nothing;

insert into drones (id, swarm_id, name, type, uri)
select
  ('00000000-0000-0000-0002-' || lpad(n::text, 12, '0'))::uuid,
  '00000000-0000-0000-0000-000000000002',
  'Drone ' || n,
  'virtual',
  null
from generate_series(1, 300) as n
on conflict do nothing;
