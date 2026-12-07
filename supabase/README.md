# Database (Supabase)

## Kort

In de database staat alleen wat **bewaard moet blijven**. Al de rest gaat via Supabase Realtime.

| Wat | Waar | Waarom |
|---|---|---|
| Swarms en drones | Tabellen `swarms`, `drones` | Moet blijven bestaan na een refresh of herstart |
| Logs van drones en bridge | Tabel `drone_logs` | Achteraf terugzien wat er misliep (crash, verbinding weg, noodstop) |
| Woordenlijst | Tabel `words` | Aan te passen zonder nieuwe deploy |
| Game-state (spelers, rondes, scores, tekening) | Hostscherm, gedeeld via kanaal `game:{code}` | Leeft maar één spel lang; het hostscherm is de baas |
| Live telemetrie en commando's | Kanaal `swarm:{swarmId}` | Te snel en te veel (10x per seconde) voor een tabel |

## Opzetten

Voer in de SQL editor van het Supabase-project uit, in deze volgorde:

1. [`migrations/0001_init.sql`](migrations/0001_init.sql): maakt de tabellen. Verwijdert eerst de oude tabellen (en hun data!), dus je kan het opnieuw uitvoeren.
2. [`seed.sql`](seed.sql): zet een demo-swarm en de woordenlijst klaar (zie hieronder).
3. [`migrations/0002_outdoor_swarm.sql`](migrations/0002_outdoor_swarm.sql): de Outdoor show swarm met 300 virtuele drones (alleen data, geen nieuwe tabellen). Opnieuw uitvoeren verandert niets.
4. [`migrations/0003_sized_swarms.sql`](migrations/0003_sized_swarms.sql): drie swarms van verschillende grootte (Swarm 50, Swarm 100, Swarm 200), alleen virtuele drones (alleen data, geen nieuwe tabellen). Opnieuw uitvoeren verandert niets.
5. [`migrations/0004_lockdown.sql`](migrations/0004_lockdown.sql): de anon key mag alleen nog lezen, Realtime-kanalen worden privé (zie [Beveiliging](#beveiliging)). Opnieuw uitvoeren verandert niets.

Daarna in het dashboard:

1. **Authentication > Sign In / Providers**: *Allow anonymous sign-ins* aan. Elke browser logt anoniem in.
2. **Authentication > Rate Limits**: de limiet voor anonieme logins optrekken (standaard 30 per uur per IP; een klas op één wifi deelt één IP).
3. `SUPABASE_SERVICE_ROLE_KEY` in `web/.env.local` en in Vercel zetten, en als `SUPABASE_KEY` in `bridge/.env`.
4. Pas als de nieuwe versie van de web-app live staat: **Realtime > Settings**: *Allow public access* uit. Dan kan niemand nog op een publiek kanaal.

## Tabellen

### `swarms`

Een swarm is een groep drones die samen een tekening vormen.

| Kolom | Type | Uitleg |
|---|---|---|
| `id` | uuid | Wordt ook gebruikt in het kanaal `swarm:{id}` |
| `name` | text, uniek | Naam die je in `/admin` en bij het kiezen ziet |
| `bridge_id` | text, mag leeg | Welke laptop (bridge) de echte drones aanstuurt, = `BRIDGE_ID` in `bridge/.env`. Leeg als de swarm alleen virtuele drones heeft |
| `created_at` | timestamp | Automatisch |

### `drones`

Eén rij per drone, echt of virtueel.

| Kolom | Type | Uitleg |
|---|---|---|
| `id` | uuid | |
| `swarm_id` | uuid | Bij welke swarm de drone hoort. Swarm weg = drones weg |
| `name` | text | Bv. `Drone 1`. Uniek binnen een swarm |
| `type` | `virtual` of `real` | Virtueel = alleen in de 3D-sim. Echt = Crazyflie via de bridge |
| `uri` | text, mag leeg | Radio-adres, bv. `radio://0/80/2M/E7E7E7E7E1` |
| `created_at` | timestamp | Automatisch |

Regels die de database zelf afdwingt:

- Een `real`-drone **moet** een `uri` hebben, een `virtual`-drone **mag er geen** hebben.
- Een radio-adres hoort bij maximaal één drone.
- Twee drones in dezelfde swarm kunnen niet dezelfde naam hebben.

Zo kan een foute CSV geen half-kapotte data in de database zetten: de insert faalt meteen.

### `drone_logs`

Belangrijke gebeurtenissen, geschreven door de bridge (echte drone) en het hostscherm (virtuele drones). **Geen** live telemetrie: batterij en positie 10x per seconde gaan via Realtime. Log alleen als er iets *gebeurt*.

| Kolom | Type | Uitleg |
|---|---|---|
| `id` | getal | Oplopend |
| `swarm_id` | uuid | Bij welke swarm de log hoort |
| `drone_id` | uuid, mag leeg | Over welke drone. Leeg = over de hele swarm of de bridge (bv. noodstop, bridge gestart) |
| `level` | `info`, `warn` of `error` | Hoe erg het is (kleur in de operator-tab) |
| `type` | text | Soort gebeurtenis, zie lijst hieronder |
| `message` | text | Leesbare zin voor de operator, bv. `Drone 7 batterij bijna leeg` |
| `data` | json | Extra info, bv. `{ "battery": 3.1, "pos": [1.2, 1.5, 0.3] }` |
| `created_at` | timestamp | Automatisch |

Afgesproken waarden voor `type`:

| `type` | `level` | Wanneer |
|---|---|---|
| `connected` | info | Drone (of bridge) verbonden |
| `disconnected` | warn | Verbinding weg (bridge probeert opnieuw) |
| `low_battery` | warn | Batterij onder de grens |
| `crash` | error | Drone gecrasht (gesimuleerd of echt) |
| `takeover` | info | Reservedrone neemt het punt van een andere drone over |
| `emergency_stop` | error | Noodstop: alle drones landen |
| `command` | info | Commando naar de echte drone (dry run: alleen gelogd, niet gevlogen) |

Nieuwe logs komen live binnen via Realtime (`postgres_changes` op `drone_logs`), handig voor de operator-tab en `/admin`.

### `words`

De woordenlijst. De tekenaar krijgt er 3 en kiest er één.

| Kolom | Type | Uitleg |
|---|---|---|
| `id` | getal | |
| `word` | text, uniek | Altijd in kleine letters, zonder spaties vooraan of achteraan (de database weigert anders) |
| `created_at` | timestamp | Automatisch |

3 willekeurige woorden kiezen met supabase-js: haal alle woorden op (`from('words').select('word')`) en kies er in de code 3 willekeurig uit. De lijst is klein genoeg. Een woord niet meer willen? Gewoon verwijderen.

Kleine letters maken het raden makkelijk: vergelijk de gok ook in kleine letters.

## CSV-upload (`/admin`)

Eén regel = één drone. De kolommen komen één op één overeen met de tabel `drones`:

```
naam,type,adres
Drone 1,real,radio://0/80/2M/E7E7E7E7E1
Drone 2,virtual,
```

`naam` → `name`, `type` → `type`, `adres` → `uri` (leeg = `null`).

## Startdata (seed)

`seed.sql` zet klaar:

**Demo-swarm**, die iedereen meteen kan gebruiken:

- id: `00000000-0000-0000-0000-000000000001`
- naam: `Demo swarm`, bridge `bridge-1`
- `Drone 1`: echt (`radio://0/80/2M/E7E7E7E7E1`)
- `Drone 2` t/m `Drone 50`: virtueel

Omdat de id vast is, kan je die in code, mocks en `bridge/.env` gebruiken zonder eerst een CSV te uploaden. Iedereen test zo met dezelfde 50 drones.

**Outdoor show swarm** (`0002_outdoor_swarm.sql`), voor een gedetailleerde tekening buiten:

- id: `00000000-0000-0000-0000-000000000002`, geen bridge
- `Drone 1` t/m `Drone 300`: virtueel, met dezelfde vaste id's als `mockOutdoorDrones` in `web/src/lib/mocks.ts`

**Swarm 50, Swarm 100 en Swarm 200** (`0003_sized_swarms.sql`), om grootten te vergelijken in `/admin` en de sim:

- id's: `00000000-0000-0000-0000-000000000003` (50), `…000000000004` (100) en `…000000000005` (200), geen bridge
- `Drone 1` t/m `Drone 50`/`100`/`200`: virtueel, met dezelfde vaste id's als `mockSizedSwarms` in `web/src/lib/mocks.ts`

**Woordenlijst**: 45 Engelse woorden (de app is Engelstalig), vooral eenvoudige vormen (circle, heart, star, ...) en dingen van een paar lijnen, want de drones vormen maar een beperkt aantal punten; dezelfde stijl als `mockWords` in `web/src/lib/mocks.ts`. Woorden die al bestaan worden overgeslagen, dus je kan de seed opnieuw uitvoeren zonder dubbels. De Nederlandse woorden en de te moeilijke woorden (giraffe, helicopter, ...) uit een eerdere versie worden eerst verwijderd.

## Wat bewust níet in de database staat

| Ding | Waar dan wel |
|---|---|
| Spelers, rondes, scores, tekening | Hostscherm, via `game:{code}` |
| Standby-posities | Berekend in `web/src/lib/swarm.ts` (raster in de kamer) |
| Welke drone reserve is | Beslist tijdens het spel (`drone.ts`): een vrije drone neemt over bij crash of lege batterij |
| Live batterij, positie, status | Via `swarm:{swarmId}` |

## Beveiliging

Sinds [`0004_lockdown.sql`](migrations/0004_lockdown.sql):

- **Tabellen**: iedereen mag `swarms`, `drones`, `words` en `drone_logs` lezen. Schrijven gaat via de API-routes van `/admin` (pincode) met de `service_role`-key, die alleen op de server staat. In `drone_logs` mogen ook de host van een game op die swarm en de admin schrijven; de bridge gebruikt de `service_role`-key.
- **Inloggen**: elke browser logt anoniem in bij Supabase Auth (`ensureSession` in `web/src/lib/supabase.ts`). Het hostscherm claimt zijn gamecode (`claim_game`, tabel `games`), een gsm claimt zijn speler-id in die game (`join_game`, tabel `game_players`). De admin krijgt na de pincode `app_metadata.admin_until` (`PUT /api/admin/session`).
- **Realtime**: alle kanalen zijn privé (`private: true`), met RLS op `realtime.messages` (`can_use_topic`):

| Kanaal | Joinen (ontvangen) | Sturen |
|---|---|---|
| `game:{code}` | iedereen, als de game bestaat | iedereen, als de game bestaat |
| `game:{code}:host` | alleen de host | iedereen in de game (gsm's sturen via REST zonder te joinen, dus ze zien elkaars gokken niet) |
| `game:{code}:player:{id}` | de gsm die `{id}` claimde, en de host | idem |
| `swarm:{id}` | iedereen (de publieke `/sim` kijkt mee) | admin, de host van een game op die swarm, de bridge |
| `drone_logs:*` | iedereen | niemand |

De admin mag op elk `game:`- en `swarm:`-kanaal joinen en sturen.

Wat overblijft: wie de gamecode kent, kan op `game:{code}` sturen (ook berichten die op die van de host lijken). De code is de sleutel, zoals bij een quiz-app.
