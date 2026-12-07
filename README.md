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
| `/admin/sim` | Tijdelijke preview van de 3D-sim met de mock-swarm: mock-tekening laten vliegen, crash simuleren, ronde beëindigen |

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
cp .env.example .env          # MODE=sim of real
python main.py
```

`MODE=sim` draait zonder drones (`SimDrone`), `MODE=real` gebruikt Crazyflies via cflib (`RealDrone`).
