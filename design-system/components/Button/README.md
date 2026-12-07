# Button

Een dikke knop die je echt indrukt: hooguit één gele (`primary`) per scherm.

## Varianten

- `primary` (yellow): de hoofdactie van het scherm (`Join game`, `Create game`, `Start game`, `Guess`).
- `cyan`: de tweede actie (`Host a game`). `pink` mag voor een derde, speelse actie.
- `secondary` (paper): terug, instellingen, minder belangrijk.
- `danger` (red): verwijderen in de admin. Niet voor de noodstop: daarvoor is `EmergencyStop`.
- `ghost`: tekstknop op de lucht (Cancel).
- `lg`: `tap-lg` hoog, voor de knoppenbalk onderaan de gsm en het ticket.

## Gedrag

Hover komt 2px omhoog met `shadow-chunky-lg`; indrukken zakt 5px en de schaduw verdwijnt. Disabled: 50% dekking, geen beweging, en een label dat zegt waarom (`Waiting for players`).

## Wat je meegeeft

Een label in Lilita One dat zegt wat er gebeurt, in het Engels. In de app: `<Button variant size block>` of `buttonClasses()` voor een `Link`.
