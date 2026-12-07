# Drone Draw — groep 4

| Onderdeel | Tech |
|---|---|
| Frontend (PWA), hostscherm | Next.js 16 + React 19 + Tailwind 4 (`web/`) |
| 3D-sim | React Three Fiber + drei (Three.js) |
| Realtime | Supabase Realtime (broadcast + presence) |
| Database | Supabase Postgres |
| Drone bridge | Python + cflib, lokaal met Crazyradio (`bridge/`) |
| Hosting | Frontend op Vercel, bridge lokaal |

## Routes

| Route | Scherm |
|---|---|
| `/` | Startpagina |
| `/play/[code]` | PWA voor spelers (gsm) |
| `/host` | Setup van een nieuwe game. Met `?code=XXXXX` (Change game mode op het eindscherm) blijft de code dezelfde, zodat de spelers in de game blijven |
| `/host/[code]` | Hostscherm (projector): lobby, rondes en eindscherm (Play again / Change game mode) |
| `/host/[code]/room` | 3D-zwerm op een tweede scherm, als stand-in voor de echte drones |
| `/admin` | Admin dashboard: swarms bouwen, drone-logs |
| `/admin/words` | Woordenlijst van de game (tabel `words`): woorden toevoegen (één per regel of met komma's), zoeken en verwijderen. De host leest de lijst bij de start van elke game; minder dan 3 woorden of geen Supabase: de ingebouwde lijst uit `lib/mocks.ts` |
| `/admin/sim` | 3D-sim en operator-tab. Loopt er een game, dan toont de sim die vanzelf (geen code ingeven): het hostscherm meldt zich via Presence op `swarm:{swarmId}`, de drones van die swarm vliegen de tekening en keren na de ronde terug naar standby; de noodstop hier stopt ook de game. Meerdere games tegelijk: kies er een in de balk boven de sim. Geen game: de demo-swarm met Demo round (mock-tekening, crash, mock-bridge). Noodstop: spatiebalk of de knop in de toolbar |
| `/sim` | Openbare 3D-sim voor iedereen met de link, zonder admin-PIN (knoppen *Open public view* en *Copy public link* in `/admin/sim`). Volgt de lopende game zoals `/admin/sim` (meerdere games: kies er een in de balk), anders de demo-swarm op standby. Alleen kijken: geen noodstop, operator-tab of Demo round, stuurt niets op `swarm:{swarmId}` en schrijft geen drone-logs. Een noodstop van de host of de admin landt de drones hier ook |

### API

| Route | Wat |
|---|---|
| `GET /api/swarms` | Alle swarms met hun drones: `{ ok, swarms: [{ id, name, bridge_id, created_at, drones: [{ id, name, type, uri }] }] }` |
| `POST /api/swarms` | Nieuwe swarm uit een CSV. **Alleen als admin** (anders `401`). Body (JSON): `{ name, csv, bridgeId? }`. Antwoord `201 { ok, swarm }`, of een fout met `{ ok: false, message, errors: [{ line, message }] }` (`400` ongeldige aanvraag, `409` naam of adres al in gebruik, `422` fouten in de CSV) |
| `PUT /api/swarms/[id]` | Swarm bewerken (naam, bridge id en drones als volledige CSV). **Alleen als admin**. Body zoals `POST`. Drones worden op naam gematcht: dezelfde naam houdt id en logs, een nieuwe naam wordt toegevoegd, een naam die weg is wordt verwijderd (met zijn logs). Antwoord `200 { ok, swarm, changes: { added, changed, removed } }`, fouten zoals `POST` plus `404` als de swarm niet bestaat |
| `GET /api/words` | Alle woorden: `{ ok, words: [{ id, word, created_at }] }` |
| `POST /api/words` | Woorden toevoegen. **Alleen als admin**. Body: `{ words: string[] }` (max. 500). Woorden worden lowercase en getrimd; bestaande woorden worden overgeslagen. Antwoord `{ ok, added, skipped }`, of `422 { ok: false, message, invalid }` bij ongeldige woorden (enkel letters, cijfers, spaties, `-` en `'`, max. 30 tekens) |
| `DELETE /api/words` | Woorden verwijderen. **Alleen als admin**. Body: `{ ids: number[] }`. Antwoord `{ ok, deleted }` |
| `GET /api/admin/session` | Ben je ingelogd als admin? `{ ok, admin }` |
| `POST /api/admin/session` | Inloggen met `{ pin }`: zet een httpOnly-cookie (12 uur geldig). Foute pincode: `401` |
| `DELETE /api/admin/session` | Uitloggen |

De pincode staat in `ADMIN_PIN` in `web/.env.local` (en op Vercel bij de environment variables), minstens 4 tekens. Zonder `ADMIN_PIN` kan niemand inloggen.

## CSV-formaat (swarm)

Eén regel = één drone. De eerste regel is altijd de kopregel:

```
naam,type,adres
Drone 1,real,radio://0/80/2M/E7E7E7E7E1
Drone 2,virtual,
```

- `type` is `real` of `virtual`. Een `real`-drone moet een adres hebben, een `virtual`-drone mag er geen hebben
- `adres` ziet eruit als `radio://0/80/2M/E7E7E7E7E1`
- Namen zijn uniek binnen de swarm, adressen uniek over alle swarms
- Komma of puntkomma als scheidingsteken (Excel), maximaal 200 drones
- Heeft de swarm echte drones, dan krijgt hij `bridgeId` (standaard `bridge-1`, = `BRIDGE_ID` in `bridge/.env`)

## Speelzone, bord en inkt

Detail hangt af van het bord: drones blijven minstens 50 cm uit elkaar, dus op een bord van 5 m passen er maar 10 naast elkaar. Daarom groeit het bord mee met het aantal drones (`stageFor` in `web/src/lib/swarm.ts`). De inktbalk op de gsm, de vluchtplanning en de 3D-sim rekenen allemaal met diezelfde functie, dus ze kloppen altijd met elkaar.

- **Drones in de game** (`droneCount`): alleen de virtuele drones die tekenen. De echte drone (dry run) en de reserves (10%, minstens 2, voor een crash) komen daarbovenop
- **Bord**: `droneCount × 0,5 m / 5`, zodat de tekenaar altijd ongeveer 5 bordbreedtes lijn (inkt) heeft. Volle inkt = precies `droneCount` drones in de lucht
- **Binnen**: de klas (16 × 36 m) met het plafond uit de setup. Het bord is maximaal `plafond − 0,6 m` (en 9,4 m breed), dus een laag plafond beperkt ook het aantal drones (maximaal 10 bordbreedtes inkt)
- **Buiten**: een open veld zonder plafond, bord tot 40 m, tot 500 drones. Virtuele drones vliegen buiten 4 m/s, binnen 1 m/s
- Voorbeelden: Demo swarm binnen (44 drones) geeft een bord van ~4,4 m; Outdoor show swarm buiten (272 drones) geeft een bord van ~27 m, met ~50 drones per fietswiel
- Een tekening vertrekt binnen ~6 s (grote zwerm: kortere tijd tussen twee drones). Na de ronde vliegen alle drones tegelijk naar standby; start de volgende ronde terwijl er nog onderweg zijn, dan staan die meteen op hun plek

## Design system

Kleuren, typografie, spacing en componenten staan in [design-system/](design-system/README.md). Lees de README daar voor je UI bouwt.

## Supabase

Zie [supabase/README.md](supabase/README.md): opzetten, tabellen (swarms, drones, drone-logs, woorden, games), CSV-formaat, startdata en beveiliging. Na `0004_lockdown.sql` moeten in het dashboard anonieme logins aan staan, anders verbindt geen enkel kanaal.

## Web

```bash
cd web
cp .env.example .env.local   # Supabase URL, anon key, service_role key en ADMIN_PIN invullen
npm install
npm run dev
```

### Installeren als app (PWA)

De app is installeerbaar via `web/src/app/manifest.ts` (iconen in `web/public/icons/` en `web/public/apple-touch-icon.png`). Installeren werkt alleen over HTTPS: op de Vercel-URL, of lokaal met `npx next dev --experimental-https` of een ngrok-tunnel.

- iPhone (Safari): Deel → Zet op beginscherm
- Android (Chrome): de installatiemelding, of menu → App installeren
- Desktop (Chrome/Edge): het installatie-icoon in de adresbalk

Er is geen service worker: offline spelen kan toch niet. Tijdens een game blijft het scherm van de gsm aan (Wake Lock API, waar de browser het toelaat).

## Bridge

```bash
cd bridge
python -m venv .venv
.venv\Scripts\activate        # Windows
pip install -r requirements.txt
cp .env.example .env          # MODE=mock of real, SUPABASE_URL zoals in web/.env.local, SUPABASE_KEY = service_role key
python main.py
```

De bridge luistert op `swarm:{SWARM_ID}` en voert `drone_command`-berichten voor de echte drone(s) van die swarm uit als **dry run**: `[DRY RUN] Drone 1 goTo(1.20, 1.50, 1.00)` in de terminal en een rij in `drone_logs` (`type: command`). De drone vliegt nooit. Virtuele drones leven in de browser.

Elke 0,3 s stuurt de bridge `drone_telemetry` op hetzelfde kanaal: status, batterij **in volt** (3,0 V leeg, 4,2 V vol) en signaal. Telemetrie gaat nooit in de database; enkel `connected`, `disconnected` en `low_battery` (onder 3,3 V) komen in `drone_logs`, en alleen als ze veranderen.

- **Auto-reconnect:** valt de verbinding weg (kabel los, drone uit), dan probeert de bridge elke 3 s opnieuw tot het lukt. In mock-modus test je dat met `d` + Enter in de terminal, of met `MOCK_DROP_SECONDS`
- **Noodstop:** bij `emergency_stop` op het kanaal print de bridge `[DRY RUN] … EMERGENCY STOP`, logt `emergency_stop` (`error`) en negeert alle commando's tot een herstart
- **Ctrl+C:** sluit de verbinding met de drone netjes af
- **Terminal:** elke 5 s een statusregel, bv. `Drone 1: standby, battery 4.20 V (100%)`. Komt er 3 s geen meting van de drone, dan staat hij op `disconnected` (geen oude batterijwaarde)
- **Via USB-kabel** (`DRONE_URI=usb://0`, Zadig-driver voor de Crazyflie): de lader doet de meting springen, daarom toont de bridge de hoogste waarde van de laatste 5 s

- `MODE=mock` (standaard): nep-drone, geen hardware nodig
- `MODE=real`: verbindt echt met de Crazyflie via `DRONE_URI` (of het adres uit de tabel `drones`)

### Verbindingstest met de echte drone

Via de **Crazyradio** (USB-stick) of een micro-USB-kabel die ook data doorgeeft. Onze drone zit op `DRONE_URI=radio://0/82/2M/E7E7E7E701` (niet het standaardadres); krijg je een andere drone en vindt de scan niets, vraag dan zijn adres na. Eenmalig op Windows: Crazyradio (of drone) inpluggen, [Zadig](https://zadig.akeo.ie) openen, Options → List All Devices, **Crazyradio** (of **Crazyflie**) kiezen, driver **libusb-win32** installeren.

```bash
cd bridge
.venv\Scripts\activate
python check_connection.py    # Connected, battery 4.1 V
```

Het script leest enkel de batterij: de drone stijgt niet op.
