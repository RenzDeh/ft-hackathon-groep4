# Drone Skribbl: projectplan

## Het idee

Pictionary (zoals skribbl.io) met een zwerm drones. Eén speler tekent op zijn gsm, de drones vliegen de tekening in een 3D-simulatie, de anderen raden op hun gsm.

- Alles gebeurt in een **virtuele ruimte** (vaste kamer met standby-plek en marges).
- **1 echte drone** wordt écht verbonden om te bewijzen dat de connectie werkt. Hij vliegt niet, hij verbindt alleen.
- In de app lijkt het alsof je met een volledige swarm verbonden bent (bv. 49 virtueel + 1 echt).

## Spelverloop

1. **Lobby:** de host maakt een game op het grote scherm (QR-code + code). Spelers joinen met hun gsm.
2. **Woord kiezen:** de tekenaar krijgt 3 woorden en kiest er één.
3. **Tekenen:** de tekenaar tekent lijnen zoals in skribbl.io. Een inkt-bar toont hoeveel er nog kan.
4. **Opbouw:** de app verdeelt de drones gelijk over de lijnen. Ze vliegen één per één van standby naar hun punt.
5. **Raden:** de anderen typen hun gok. Sneller juist = meer punten.
6. **Einde ronde:** drones terug naar standby, volgende tekenaar.

## Gamemodes

1. **Skribbl:** de volledige tekening wordt gevormd door de drones.
2. **Repeat (nice to have):** ongeveer 10 drones lopen het getekende pad steeds opnieuw af.
3. **Live follow (nice to have):** drones volgen live je vinger op de gsm.

## Hoe het technisch werkt

```
Gsm (PWA) ──> Supabase Realtime ──> Hostscherm (3D-sim)
                                         │
                                         └──> Bridge (laptop + USB-stick) ──> Echte drone
```

| Onderdeel               | Technologie                  |
| ----------------------- | ---------------------------- |
| App (gsm + hostscherm)  | Next.js PWA op Vercel        |
| 3D-simulatie            | React Three Fiber (Three.js) |
| Realtime + database     | Supabase                     |
| Verbinding met de drone | Python + cflib op een laptop |

- Het **hostscherm** is de baas van het spel (houdt de game-state bij).
- Elke drone heeft dezelfde commando's (`goTo`, `land`, `setLed`). Virtuele drones voeren ze uit in de sim, de echte drone logt ze alleen (**dry run**).

## De echte drone

- De laptop praat met de drone via een **Crazyradio**: een USB-stickje, zoals het ontvangertje van een draadloze muis.
- Eén stick bedient maar een handvol drones (om de beurt). Meer drones = meer sticks of meer laptops. Voor ons is **1 stick genoeg**.
- Het **adres** van een drone staat vast. De **verbinding** maakt de bridge telkens opnieuw (automatisch reconnecten).
- De bridge toont live: verbonden, batterij, signaalsterkte. Optioneel laten we de LED knipperen in de kleur van de lijn.

## Swarms

- Een swarm = een lijst drones. Elke drone is `virtual` of `real` (met een radio-adres).
- Je uploadt een swarm via **CSV**:

```
naam,type,adres
Drone 1,real,radio://0/80/2M/E7E7E7E7E1
Drone 2,virtual,
```

- De **drone-eigenaar** stelt de drones in en levert de lijst. Onze app verbindt en stuurt aan.
- Swarm kapot? Kies een andere swarm, het spel loopt door.

## Veiligheid (gesimuleerd)

- Noodstop: alle drones landen
- Geofence: punten blijven binnen de kamer, met marge
- Minimale afstand tussen drones (ongeveer 40 cm, 50 cm verticaal)
- Gesimuleerde batterij en crashes: een reservedrone neemt het punt over
- Batterijcheck voor de start

## Pagina's

| Pagina         | Voor wie  | Wat                                                              |
| -------------- | --------- | ---------------------------------------------------------------- |
| `/`            | Iedereen  | Game aanmaken of joinen                                          |
| `/play/[code]` | Spelers   | Tekenen of raden                                                 |
| `/host/[code]` | Host      | Lobby, 3D-sim, scores, **operator-tab** (status, logs, noodstop) |
| `/admin`       | Beheerder | Swarms (CSV), drones, bridge-status. Beveiligd met pincode       |

## Instellingen per game

- Gamemode
- Aantal drones (minimum voor mode 1, max 10 voor mode 2 en 3)
- Aantal rondes en tekentijd

## Taakverdeling

| Wie          | Rol                            | Taken                                                                                                                                                          | Map                                          |
| ------------ | ------------------------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------- |
| **Rune**     | Frontend 1: speler-app + hostscherm | Join-scherm, woord kiezen, tekencanvas met kleuren en inkt-bar, raden, score. Hostscherm: lobby (QR, code, spelers), rondes, timer, scorebord, eindscherm (3D-sim en operator-tab van Lars erin plaatsen). Alles van de PWA: manifest, iconen, service worker, installeerbaar maken | `app/play/`, `app/host/`, `components/canvas/`, `app/manifest.ts`, `public/` (PWA) |
| **Lars**     | Frontend 2: admin + 3D-sim     | Admin-UI (swarms, CSV, drones, bridge-status, pincode), 3D-sim, operator-tab (status, logs, noodstop) als component voor het hostscherm                          | `app/admin/`, `components/sim/`, `components/admin/` |
| **Abdullah** | Backend 1: game + realtime     | Supabase (kanalen, Presence, tabellen `swarms` en `drones`), rondes, timer, raden checken, punten, woorden, CSV opslaan, admin-pincode                         | `lib/realtime.ts`, `lib/game.ts`, `app/api/` |
| **Renz**     | Backend 2: swarm + drone       | Resample, punten toewijzen, geofence, minimale afstand, standby, gesimuleerde batterij en crashes, noodstop-logica, Python-bridge (cflib, telemetrie, dry run) | `lib/swarm.ts`, `lib/resample.ts`, `bridge/` |

**Berichttypes:** `player_join`, `start_round`, `word_chosen`, `stroke`, `guess`, `correct_guess`, `round_end`, `drone_command`, `drone_telemetry`, `emergency_stop`

## Fases (5 uur)

| Tijd | Fase                  | Wat                                                                                                         |
| ---- | --------------------- | ----------------------------------------------------------------------------------------------------------- |
| 0:00 | **0. Samen**          | Repo, Supabase, Vercel, `types.ts` (berichttypes) en `mocks.ts` (nep-data)                                  |
| 0:20 | **1. Apart**          | Iedereen bouwt zijn deel met nep-data, niemand wacht op een ander                                           |
| 1:45 | **2. Duo's koppelen** | Rune + Abdullah: lobby, tekenen, raden via realtime. Lars + Renz: sim + swarm-berekening + echte telemetrie |
| 3:00 | **3. Alles samen**    | Tekening van gsm naar sim, raden werkt, echte drone "LIVE", veiligheid en admin testen                      |
| 4:00 | **4. Afwerking**      | Bugs, mode 2 en 3 als er tijd is, README, deployen, pitch oefenen                                           |

**Afspraken:** `types.ts` alleen wijzigen na overleg, iedereen in eigen map en branch, elk uur mergen naar `main`.

## Pitch (3 minuten)

1. **Probleem:** drones zijn moeilijk en saai voor gewone mensen.
2. **Voor wie:** iedereen, zonder pilotervaring.
3. **Hoe:** live demo met de hele klas, plus bewijs dat de echte drone verbonden is.
