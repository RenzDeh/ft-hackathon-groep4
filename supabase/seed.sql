-- Startdata: demo-swarm (1 echte Crazyflie + 49 virtuele drones) en de woordenlijst.
-- Vaste id, zodat iedereen in code/mocks naar dezelfde swarm kan verwijzen:
--   00000000-0000-0000-0000-000000000001
-- Uitvoeren na migrations/0001_init.sql. Mag opnieuw uitgevoerd worden.

delete from swarms where id = '00000000-0000-0000-0000-000000000001';

insert into swarms (id, name, bridge_id)
values ('00000000-0000-0000-0000-000000000001', 'Demo swarm', 'bridge-1');

insert into drones (swarm_id, name, type, uri)
values ('00000000-0000-0000-0000-000000000001', 'Drone 1', 'real', 'radio://0/80/2M/E7E7E7E7E1');

insert into drones (swarm_id, name, type, uri)
select '00000000-0000-0000-0000-000000000001', 'Drone ' || n, 'virtual', null
from generate_series(2, 50) as n;

-- Woordenlijst: makkelijk te tekenen met lijnen (drones vormen maar een beperkt aantal punten).
-- Bestaande woorden worden overgeslagen.
insert into words (word) values
  ('huis'), ('boom'), ('zon'), ('maan'), ('ster'),
  ('hart'), ('vis'), ('kat'), ('hond'), ('auto'),
  ('fiets'), ('bloem'), ('appel'), ('banaan'), ('bal'),
  ('boot'), ('wolk'), ('bril'), ('sleutel'), ('paraplu'),
  ('ijsje'), ('taart'), ('kroon'), ('pijl'), ('ladder'),
  ('vliegtuig'), ('raket'), ('gitaar'), ('slang'), ('spin'),
  ('vlinder'), ('kasteel'), ('trein'), ('bliksem'), ('regenboog'),
  ('snoepje'), ('schaar'), ('lamp'), ('stoel'), ('tafel'),
  ('berg'), ('brug'), ('kerstboom'), ('sneeuwman'), ('anker'),
  ('drone'), ('vuurtoren'), ('windmolen'), ('olifant'), ('giraf'),
  ('piramide'), ('eiffeltoren'), ('helikopter'), ('spook'), ('robot')
on conflict (word) do nothing;
