-- Three ready-made swarms of different sizes to compare in /admin and the sim:
-- Swarm 50, Swarm 100 and Swarm 200, only virtual drones, no bridge.
-- Same ids as mockSizedSwarms in web/src/lib/mocks.ts. Only data: no new tables or policies.
-- Running it twice changes nothing.

insert into swarms (id, name, bridge_id)
values
  ('00000000-0000-0000-0000-000000000003', 'Swarm 50', null),
  ('00000000-0000-0000-0000-000000000004', 'Swarm 100', null),
  ('00000000-0000-0000-0000-000000000005', 'Swarm 200', null)
on conflict do nothing;

insert into drones (id, swarm_id, name, type, uri)
select
  ('00000000-0000-0000-' || lpad(s.tag::text, 4, '0') || '-' || lpad(n::text, 12, '0'))::uuid,
  ('00000000-0000-0000-0000-' || lpad(s.tag::text, 12, '0'))::uuid,
  'Drone ' || n,
  'virtual',
  null
from (values (3, 50), (4, 100), (5, 200)) as s(tag, size)
cross join lateral generate_series(1, s.size) as n
on conflict do nothing;
