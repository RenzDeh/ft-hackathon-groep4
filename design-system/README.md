# Drone Games design system

Live versie met voorbeelden van elk component: [Drone Games design system](https://claude.ai/artifact/LcpKZDGSgK1SuLiGTLWikW). De tokens staan in [tokens.json](tokens.json), de componenten als CSS-klassen in [components/bundle.css](components/bundle.css), met per component een `README.md` en een `preview.html`. De voorbeelden hebben de tokens als CSS-variabelen nodig en tonen dus alleen correct in de live versie.

Drone Games is de huisstijl voor spellen waarin een zwerm drones meespeelt: eerst Drone Draw (pictionary met drones), later meer. Het gevoel is een lichtshow in de nacht: een donkere lucht, heldere lichtpunten, grote cijfers. Modern en speels, maar nooit druk. De drones zijn de ster; de interface houdt zich stil en wijst aan.

## Drie schermen, één systeem

- **Gsm (`/play`)**: mobile first, één hand, duim onderaan. Alles wat je aantikt is minstens `tap-min` hoog; de hoofdknop (`Raden`, `Klaar`) is `tap-lg` hoog en staat onderaan, binnen de safe area. Paginamarge `space-4`. Geen scroll tijdens het tekenen.
- **Hostscherm (`/host`)**: voor een projector, leesbaar achteraan in de zaal. Tekst nooit kleiner dan `body-lg`; koppen in `display-lg`, het woord of de winnaar in `display-xl`, de gamecode in `code-xl`. Paginamarge `space-12`.
- **Admin (`/admin`)**: een werkscherm. Dichter: `body`, `heading-3`, telemetrie en adressen in `code`.

## Toon en tekst

- Alle UI-tekst is **Nederlands**. Spreek de speler aan met **je**: "Teken met je vinger", "Jij bent aan de beurt".
- Kort en actief. Knoppen beginnen met een werkwoord: `Start ronde`, `Kies dit woord`, `Raad`, `Land alle drones`.
- Zinnen in gewone hoofdletters (alleen de eerste letter). Hoofdletters overal alleen in `caption` boven een meter of kolom: `INKT`, `TIJD`, `BATTERIJ`.
- Uitroeptekens alleen voor een echt moment: `Juist!`, `Raad!`. Niet in instructies of fouten.
- Geen emoji in de interface.
- Fouten zeggen wat er gebeurt en wat je kan doen: "Drone 1 is niet verbonden. De game loopt door in de simulatie."
- Het woord dat getekend wordt, verschijnt nooit op het scherm van een rader; raders zien streepjes: `_ _ _ _ _`.

## Kleur

- Standaard is het thema **Nacht** (`dark`). Het hostscherm draait altijd in Nacht. **Dag** (`light`) bestaat voor de admin en voor gsm's in fel licht.
- Grond is `surface`, panelen en kaarten `surface-raised`, invoervelden en goten `surface-sunken`. Scheidingslijnen `line`; randen van velden en secundaire knoppen `line-strong`.
- Tekst is `ink`, secundaire tekst `ink-muted`.
- `brand` (signaal-lime, de kleur van een drone-LED) is het ene vlak dat zegt "dit nu": de primaire knop, jouw beurt, de actieve drone. **Eén brand-vlak per scherm.** Tekst erop is `on-brand`, nooit wit. Lime als tekst is `brand-ink`.
- `accent` (drone-cyaan) is de zwerm zelf: de virtuele drones, de voortgang van de opbouw. Tekst als `accent-ink`.
- Statussen: `success` (blauw: verbonden, geraden, klaar), `warning` (batterij laag, opnieuw verbinden, laatste 10 seconden), `danger` (noodstop, gecrasht, niet verbonden). Elk heeft een `-soft` achtergrond.
- **Status is nooit kleur alleen.** Elke status heeft een woord ("Verbonden", "Batterij 18%") en meestal een icoon. `success` is bewust blauw in plaats van groen, zodat het ook voor kleurenblinden van `danger` verschilt.
- Het tekencanvas en de 3D-ruimte zijn `canvas`, in beide thema's donker, met `canvas-grid` voor raster en geofence.
- De acht tekenkleuren `stroke-white` … `stroke-red` zijn ook de LED-kleuren van de drones. Gebruik ze alleen op `canvas` en in de sim, nooit als UI-kleur.
- Geen kleurverlopen. Licht komt uit `shadow-glow`, hooguit één keer per scherm.

## Typografie

- Drie families, alle drie van Google Fonts: **Bricolage Grotesque** (`display`) voor koppen en grote momenten, **Geist** (`sans`) voor tekst en knoppen, **Geist Mono** (`mono`) voor codes, cijfers en telemetrie. Laad ze met `next/font/google`; Geist zit al in de app.
- Koppen: `display-xl`, `display-lg`, `heading-1`, `heading-2`, `heading-3`. Tekst: `body-lg` (host), `body` (gsm, admin), `label` (knoppen, namen), `caption` (hoofdletters boven meters).
- Alles wat telt of aftelt (timer, score, batterij, inkt-procent) staat in `mono` (`numeral` of `code`), zodat cijfers niet verspringen.
- De gamecode staat altijd in `code-xl`, in hoofdletters en zonder spaties: `K7QX`.

## Ruimte, vorm en diepte

- Raster van 4px: `space-1` (4) tot `space-16` (64). Gsm-marge `space-4`, panelpadding `space-6`, host-marge `space-12`.
- Hoeken: `radius-md` voor knoppen en gsm-kaarten, `radius-lg` voor panelen en het canvas, `radius-pill` voor badges, chips, de inkt-bar en kleurstalen. Nooit scherpe hoeken.
- Diepte: `shadow-raised` voor panelen die boven de 3D-sim zweven. Verder plat; randen met `line`.

## Beweging

- Kort en functioneel: 120 ms voor hover en druk, 240 ms voor panelen die in- of uitschuiven, ease-out.
- Een knop krimpt bij indrukken naar 97%.
- De opbouw van de tekening (drones die één per één naar hun punt vliegen) is de enige grote animatie: daar mag het traag en mooi.
- Respecteer `prefers-reduced-motion`: dan geen schaal- of glijbewegingen, alleen een fade.

## Focus en toegankelijkheid

- Focus is een effen ring van 3px in `focus`, 2px los van het element (`outline: 3px solid var(--focus); outline-offset: 2px`). Minstens 3:1 op elke surface, in beide thema's.
- Tekst haalt 4.5:1 op de grond die in zijn token-notitie staat, in beide thema's; randen, iconen en focus 3:1.
- Elk aantikbaar element op de gsm is minstens `tap-min` (48px) groot.

## Componenten

De componenten zijn CSS-klassen met prefix `dg-` in `components/bundle.css`, op basis van de tokens. In de Next.js-app bouw je ze na als React-componenten met Tailwind 4 en dezelfde tokens als CSS-variabelen in `globals.css`.

- **Acties:** `Button` (primair, secundair, ghost, gevaar), `EmergencyStop`
- **Status:** `StatusBadge`
- **Lobby:** `GameCode`, `PlayerChip`
- **Tekenen:** `ColorPicker`, `InkBar`
- **Spel:** `RoundTimer`, `GuessInput`, `Scoreboard`
- **Zwerm:** `DroneTile`

## Iconen

- Lijniconen van [Lucide](https://lucide.dev) (`lucide-react`), 24px, lijndikte 2, in `currentColor`. Op het hostscherm 32px.
- Vaste iconen: `Wifi` / `WifiOff` (verbinding), `BatteryFull` / `BatteryLow` / `BatteryWarning`, `OctagonX` (noodstop), `Check` (geraden), `Timer`, `Pencil` (tekenaar), `Users` (spelers). Voor een drone is er nog geen vast icoon: gebruik een cirkel met vier rotorpunten tot er een is, nooit een vliegtuig.
- Er is nog geen logo. Zet de naam in `display` tot er een is.
