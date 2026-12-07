# Drone Games design system

Live versie met voorbeelden van elk component: [Drone Games design system](https://claude.ai/artifact/LcpKZDGSgK1SuLiGTLWikW). De tokens staan in [tokens.json](tokens.json), de componenten als CSS-klassen in [components/bundle.css](components/bundle.css), met per component een `README.md` en een `preview.html`. In de app staan dezelfde tokens in `web/src/app/globals.css` en de React-componenten in `web/src/components/ui/`.

Drone Games is de huisstijl voor partyspellen met een drone-zwerm, te beginnen met Drone Draw. De stijl heet **Arcade**: een nachtlucht vol drone-lichtjes, met daarop dikke kaarten van papier, felle kleuren en knoppen die je echt indrukt. Denk aan skribbl.io, Kahoot, Jackbox en Gartic Phone: speels en luid, maar altijd duidelijk wat je moet doen.

## Drie schermen, één systeem

- **Gsm (`/play`)**: mobile first, één hand. Alles wat je aantikt is minstens `tap-min`; de hoofdknop is `tap-lg` en staat onderaan in een vaste balk (`sky-raised`, rand bovenaan in ink) binnen de safe area. Paginamarge `space-4`. Geen scroll tijdens het tekenen.
- **Hostscherm (`/host`)**: voor een projector. Tekst nooit kleiner dan `body-lg`; koppen in `display-lg`, de gamecode in `code-xl`, één tegel per letter.
- **Admin (`/admin`)**: zelfde stijl, maar dichter: `body`, `heading-3`, telemetrie in `code`.
- Elke pagina heeft een eigen layout voor **desktop én mobile**; ontwerp en test allebei.

## Toon en tekst

- De app is **Engelstalig**. Spreek de speler aan met **you**: "Draw with your finger", "You're up next".
- Kort, actief, een beetje speels: "Warming up the drones…", "Got the big screen?", "You got it!". Nooit grappig ten koste van duidelijkheid: knoppen zeggen gewoon wat ze doen (`Join game`, `Create game`, `Start game`, `Guess`).
- Titels in zinsvorm (alleen eerste letter hoofdletter). Hoofdletters alleen in `caption`: `GAME CODE`, `SELECTED`, `COMING SOON`.
- Geen emoji in de interface.
- Het woord dat getekend wordt, verschijnt nooit bij een rader; raders zien streepjes: `_ _ _ _ _`.

## Kleur

- De grond is altijd `sky` met de twinkelende drone-lichtjes erover (`SkyBackground`). Tekst rechtstreeks op de lucht is `on-sky` of `on-sky-muted`.
- Inhoud staat op **papier**: `paper` met een rand van 3px in `ink`, `radius-xl` en `shadow-panel`. Invoervelden en lege plekken zijn `paper-sunken`. Tekst op papier is `ink`, secundair `ink-muted`.
- De **arcadekleuren** `yellow`, `pink`, `cyan`, `lime`, `orange`, `violet`, `red` zijn vlakken, nooit tekst. Tekst en randen erop zijn altijd `ink`. Het zijn ook de LED- en tekenkleuren van de drones.
- `primary` (geel) is de ene hoofdactie per scherm. `cyan` voor de tweede actie (Host a game).
- Keuzetegels krijgen elk hun eigen arcadekleur, zoals de antwoordvakken in Kahoot. Een gekozen tegel komt omhoog (`-translate-y-1`, `shadow-chunky-lg`), kantelt een graad en krijgt een sticker `SELECTED`.
- Status: `success` (lime), `warning` (orange), `danger` (red), altijd met een woord erbij in een `StatusBadge`. **Status is nooit kleur alleen.**
- Geen kleurverlopen. Gloed alleen op de drone-lichtjes.

## Typografie

- **Lilita One** (`display`) voor alles wat luid is: titels, knoppen, getallen, de gamecode, tegeltitels. Eén gewicht; laat het lettertype het werk doen.
- **Nunito** (`sans`) voor lezen, op gewicht 600 (`body`) tot 800 (`label`, `caption`).
- **Geist Mono** (`mono`) alleen voor adressen, telemetrie en logs.
- Het logo en grote paginatitels krijgen een omlijning en een harde schaduw: `-webkit-text-stroke: 8–10px ink` met `paint-order: stroke fill` en `text-shadow: 0 5–6px 0 ink`.
- Getallen die tellen (timer, score, drones, rondes) altijd met `tabular-nums`.

## Vorm en diepte

- Alles is een spelstuk: rand van 3px in `ink` (`border-outline`), afgeronde hoeken (`radius-md` knoppen en velden, `radius-lg` tegels, `radius-xl` panelen, `radius-pill` badges en chips) en een **harde schaduw zonder blur** (`shadow-chunky*`).
- Kleine dingen mogen scheef staan om het speels te maken: stapnummers `±3°`, stickers `6°`, het ticket `1°`. Nooit tekst die je moet lezen in een lopende alinea.
- Spacing op een raster van 4px: `space-1` (4) tot `space-16` (64).

## Beweging

Beweging maakt het spel levendig, maar staat nooit in de weg.

- **Knoppen**: hover komt 2px omhoog met een grotere schaduw; indrukken zakt 5px en de schaduw verdwijnt (100 ms). Zo voelt een knop als een echte knop.
- **pop-in** (420 ms, veerkrachtig `cubic-bezier(.34,1.56,.64,1)`): nieuwe dingen verschijnen met een kleine sprong: letters van het logo na elkaar (60 ms per letter), ingevulde codetegels, een nieuwe speler in de lobby, een getal dat verandert.
- **slide-in** (360 ms): de volgende stap van een wizard op de gsm.
- **wiggle** (600 ms): een stap met een fout, eenmalig.
- **shake**: de timer in de laatste 10 seconden.
- **bob**: de avatar van wie aan het tekenen is.
- **twinkle** en **float**: de drone-lichtjes op de achtergrond en de LIVE-stip.
- **light-up** (5 s, herhaald): stipjes die één voor één aangaan, zoals drones die naar hun plek vliegen (logo-ster, voorbeelden van de opbouw).
- `prefers-reduced-motion`: alle animaties staan dan stil; de interface werkt hetzelfde.

## Focus en toegankelijkheid

- Focus is een effen ring van 3px in `focus` (roze), 2px los van het element. Minstens 3:1 op `sky`, `sky-raised`, `paper` en `paper-sunken`.
- Tekst haalt 4.5:1 op zijn grond: `ink` op elke arcadekleur minstens 5.5:1.
- Eigen keuzes (tegels, chips) zijn echte radioknoppen (`sr-only`) in een `label`, zodat toetsenbord en schermlezer werken.

## Componenten

In `components/bundle.css` als klassen met prefix `dg-`; in de app als React-componenten in `web/src/components/ui/`.

- **Basis:** `Button` (primary, secondary, cyan, pink, danger, ghost), `Panel`, `StatusBadge`, `PlayerChip` met `Avatar`
- **Merk:** `DroneLogo`, `SwarmStar`, `SkyBackground`
- **Lobby:** `GameCode`
- **Tekenen:** `ColorPicker`, `InkBar`
- **Spel:** `RoundTimer`, `GuessInput`, `Scoreboard`
- **Zwerm:** `DroneTile`, `EmergencyStop`

## Iconen

- Eenvoudige eigen SVG's in de stijl van het systeem: dikke lijn (3px) in `ink`, vlakken in arcadekleuren (huisje voor indoor, zon voor outdoor).
- Een drone is een stip (een lichtje), nooit een vliegtuig of een emoji.
- Er is nog geen logo-bestand: het logo is de woordmerk `DroneLogo` (Drone in yellow, Draw in wit, met omlijning).
