# Drone Draw (groep 4)

Pictionary with a drone swarm, built in a 5 hour hackathon. The idea, game flow, task division and phases are in [TAAKVERDELING.md](TAAKVERDELING.md); read it before building a feature. Setup is in [README.md](README.md). A working demo matters more than completeness: build the core flow (mode 1) before the nice to haves (mode 2 and 3).

## General

- Structure: `web/` (Next.js app, deployed on Vercel), `bridge/` (Python, runs locally on the laptop with the Crazyradio), `supabase/migrations/` (database)
- Always use npm as package manager in `web/`, and `pip` in a `.venv` for `bridge/`
- Always remind me to be on a specific branch for features (never work on `main`, always ask if the branch seems unrelated)
- Create feature branches from `develop` and merge them back into `develop`; `develop` goes to `main` at least every hour
- Always work on a different branch; two people on the same branch is forbidden
- Always use the linter (`npm run lint` in `web/`)
- Always communicate assumptions and decisions you made that were not specified in the requirements or by me
- Always fix a merge conflict without losing features from both incoming and current changes
- If a teammate takes a different approach, build upon that; the final result is what matters most
- Always keep the file structure compatible with Vercel's hosting (root directory `web`)
- Never write comments in code files, except in `web/src/app/globals.css`, where short comments explain and group the design tokens
- No CI or CD in this repository: never add GitHub Actions workflows (`.github/workflows/`) or any other CI configuration; checks only run locally
- Commit messages are in Dutch with a prefix (`feat:`, `fix:`, `setup:`)

## Task division

| Who      | Role                            | Folders                                                        |
| -------- | ------------------------------- | -------------------------------------------------------------- |
| Rune     | Player app (phone), host screen (lobby, rounds, scoreboard) and everything PWA (manifest, icons, service worker) | `web/src/app/play/`, `web/src/app/host/`, `web/src/components/canvas/`, `web/src/app/manifest.ts`, PWA files in `web/public/` |
| Lars     | Admin, 3D sim and operator tab  | `web/src/app/admin/`, `web/src/components/sim/`, `web/src/components/admin/` |
| Abdullah | Game and realtime               | `web/src/lib/realtime.ts`, `web/src/lib/game.ts`, `web/src/app/api/` |
| Renz     | Swarm and drone                 | `web/src/lib/swarm.ts`, `web/src/lib/resample.ts`, `bridge/`   |

- Stay in the folders of the person you are working for; if a change is needed in someone else's folder, say so and ask first
- Build with mock data (`web/src/lib/mocks.ts`) so nobody waits on someone else

## Guardrails

- Shared types, message types and event names only in `web/src/lib/types.ts`; change it only after the team agreed, and always say so in your reply
- No tests: never write test files or install a test framework; verify changes with the linter and by running the app
- Use plan mode for larger changes (several folders, a new message flow); small, clearly scoped changes can go straight to auto mode
- Never commit `.env` or `.env.local`; every new variable goes in the matching `.env.example`

## Frontend

- Next.js 16 App Router with React 19. This version differs from your training data: read the relevant guide in `web/node_modules/next/dist/docs/` before writing code (see [web/AGENTS.md](web/AGENTS.md))
- `cacheComponents` is on: reading `params` or other request data happens inside `<Suspense>`
- Server Components by default; `"use client"` only where state, effects, Realtime, canvas or Three.js need it
- Always work with Tailwind CSS 4; design tokens live in `web/src/app/globals.css`
- Follow the design system in `design-system/` (read its `README.md` before building UI): colors, type, spacing and component rules come from there
- Always check if a component already exists before making something new, and use that
- All UI texts are in Dutch
- `/play/[code]` is mobile first (touch, safe areas, no page scroll while drawing); `/host/[code]` is made for a projector (large text, readable from the back of the room)
- Status is always shown with text, never with color alone
- 3D uses React Three Fiber and drei; keep 50 drones smooth (instancing, no React state updates per frame)

## Game and realtime

- The host screen owns the game state; phones only send input and show what the host sends
- Realtime goes through `useChannel` in `web/src/lib/realtime.ts`; do not create a second wrapper
- Message types: `player_join`, `start_round`, `word_chosen`, `stroke`, `guess`, `correct_guess`, `round_end`, `drone_command`, `drone_telemetry`, `emergency_stop`
- Validate incoming messages with zod
- The word to draw is never sent to guessers
- Live telemetry goes over Realtime broadcast, never into the database; only important events go into `drone_events`

## Drones and safety

- Virtual and real drones get the same commands (`goTo`, `land`, `setLed`)
- The real drone only connects: commands are logged as a dry run. Never send takeoff, motor or movement commands to a real drone unless I explicitly ask for it
- The game keeps working without the bridge or the drone (`MODE=sim`)
- Always keep these rules: emergency stop lands every drone, points stay inside the geofence with margin, minimum distance about 40 cm (50 cm vertical), a reserve drone takes over after a crash, battery check before start
- `bridge/` stays runnable on Windows and macOS

## Database

- Supabase Postgres; every schema change is a new file in `supabase/migrations/` (`0002_...sql`), never edit a migration that was already run
- New tables get RLS and a policy; the open policies are a hackathon choice
- Always state very clearly, in a separate and visible part of your reply, every database change you make (table, column, index, policy, publication, migration) and that the migration still has to be run in the Supabase SQL editor; only when something actually changed

## Documentation

- Keep the README up to date (getting started, `.env.example`, routes, CSV format)
