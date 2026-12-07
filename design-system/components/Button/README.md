# Button

Een knop voor één actie; primair (`brand`) hooguit één keer per scherm.

## Varianten

- `dg-btn--primary`: de actie waar het scherm voor is (`Start ronde`, `Raad`, `Kies dit woord`). `brand` met `on-brand`.
- `dg-btn--secondary`: andere acties. `surface-raised` met rand `line-strong`.
- `dg-btn--ghost`: terug, annuleren, minder belangrijk.
- `dg-btn--danger`: verwijderen in de admin. Niet voor de noodstop: daarvoor is `EmergencyStop`.
- `dg-btn--lg`: de hoofdknop onderaan de gsm, `tap-lg` hoog; vaak samen met `dg-btn--block`.

## Wat je meegeeft

Een label dat met een werkwoord begint, in het Nederlands. Optioneel een Lucide-icoon van 20px vóór het label. `disabled` als de actie nog niet kan, met een label dat zegt waarom (`Wacht op spelers`).

## Do en don't

- Minstens `tap-min` (48px) hoog; op de gsm de hoofdknop `tap-lg`.
- Geen twee primaire knoppen naast elkaar.
- Focus: ring in `focus`, 3px, 2px los.
