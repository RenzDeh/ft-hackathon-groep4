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
| `/host/[code]` | Hostscherm (projector) met 3D-zwerm |
| `/admin` | Admin dashboard: swarms bouwen, drone-logs |
| `/admin/sim` | Tijdelijke preview van de 3D-sim met de mock-swarm |

## Design system

Kleuren, typografie, spacing en componenten staan in [design-system/](design-system/README.md). Lees de README daar voor je UI bouwt.

## Supabase

Zie [supabase/README.md](supabase/README.md): opzetten, tabellen (swarms, drones, drone-logs, woorden), CSV-formaat en startdata.

## Web

```bash
cd web
cp .env.example .env.local   # Supabase URL + anon key invullen
npm install
npm run dev
```

## Bridge

```bash
cd bridge
python -m venv .venv
.venv\Scripts\activate        # Windows
pip install -r requirements.txt
cp .env.example .env          # MODE=mock of real, SUPABASE_URL/KEY zoals in web/.env.local
python main.py
```

De bridge luistert op `swarm:{SWARM_ID}` en voert `drone_command`-berichten voor de echte drone(s) van die swarm uit als **dry run**: `[DRY RUN] Drone 1 goTo(1.20, 1.50, 1.00)` in de terminal en een rij in `drone_logs` (`type: command`). De drone vliegt nooit. Virtuele drones leven in de browser.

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
