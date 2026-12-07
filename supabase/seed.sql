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

-- Woordenlijst (Engels, want de app is Engelstalig): makkelijk te tekenen met lijnen
-- (drones vormen maar een beperkt aantal punten).

-- Oude Nederlandse woorden uit een eerdere versie van deze seed opruimen.
delete from words where word in (
  'huis', 'boom', 'zon', 'maan', 'ster', 'hart', 'vis', 'kat', 'hond', 'auto',
  'fiets', 'bloem', 'appel', 'banaan', 'bal', 'boot', 'wolk', 'bril', 'sleutel', 'paraplu',
  'ijsje', 'taart', 'kroon', 'pijl', 'vliegtuig', 'raket', 'gitaar', 'slang', 'spin',
  'vlinder', 'kasteel', 'trein', 'bliksem', 'regenboog', 'snoepje', 'schaar', 'stoel', 'tafel',
  'berg', 'brug', 'kerstboom', 'sneeuwman', 'anker', 'vuurtoren', 'windmolen', 'olifant', 'giraf',
  'piramide', 'eiffeltoren', 'helikopter', 'spook'
);

-- Woorden die te moeilijk bleken voor een handvol drones.
delete from words where word in (
  'cat', 'dog', 'car', 'bicycle', 'banana', 'glasses', 'umbrella', 'airplane', 'guitar',
  'spider', 'butterfly', 'castle', 'train', 'candy', 'scissors', 'lamp', 'chair', 'table',
  'bridge', 'christmas tree', 'snowman', 'lighthouse', 'windmill', 'elephant', 'giraffe',
  'eiffel tower', 'helicopter', 'robot'
);

-- Vooral eenvoudige vormen en dingen van een paar lijnen. Bestaande woorden worden overgeslagen.
insert into words (word) values
  ('circle'), ('square'), ('triangle'), ('rectangle'), ('diamond'),
  ('oval'), ('pentagon'), ('hexagon'), ('star'), ('heart'),
  ('cross'), ('arrow'), ('spiral'), ('zigzag'), ('wave'),
  ('smiley'), ('sun'), ('moon'), ('cloud'), ('lightning'),
  ('rainbow'), ('house'), ('tree'), ('flower'), ('apple'),
  ('fish'), ('snake'), ('ball'), ('key'), ('ladder'),
  ('crown'), ('boat'), ('rocket'), ('drone'), ('kite'),
  ('flag'), ('envelope'), ('cup'), ('tent'), ('mountain'),
  ('pyramid'), ('ice cream'), ('cake'), ('anchor'), ('ghost')
on conflict (word) do nothing;
