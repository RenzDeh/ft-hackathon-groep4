# EmergencyStop

De noodstop: één tik laat elke drone landen, virtueel en echt.

## Gebruik

- Altijd zichtbaar in de operator-tab van het hostscherm en in de admin, op dezelfde plek (rechtsboven of rechtsonder), nooit achter een menu.
- Rond, 160px, vlak `danger` met tekst `on-danger`, label in `display`: `NOODSTOP` plus de uitleg `Land alle drones`.
- Werkt met één tik, zonder bevestiging. Ook met de spatiebalk op het hostscherm.
- Na de tik verschijnt de balk `dg-estop-bar` met wat er gebeurt ("Noodstop actief. 50 drones landen.") en een knop `Hervat`.

## Wat je meegeeft

`onClick` die `emergency_stop` verstuurt. Het aantal drones in de bevestigingsbalk.

## Do en don't

- `danger` is enkel voor gevaar: gebruik deze kleur nergens anders als groot vlak.
- Nooit uitschakelen, ook niet als er geen drones vliegen.
