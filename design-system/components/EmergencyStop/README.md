# EmergencyStop

De noodstop: één tik laat elke drone landen, virtueel en echt.

## Gebruik

- Altijd zichtbaar in de operator-tab en de admin, op een vaste plek, nooit in een menu.
- Rond, 168px, `red` met een rand van 4px en een diepe harde schaduw: hij moet eruitzien als een echte grote knop. Label `STOP` in Lilita One plus `Land all drones`.
- Eén tik, geen bevestiging. Ook met de spatiebalk op het hostscherm.
- Daarna de balk `dg-estop-bar`: wat er gebeurt en een knop `Resume`.

## Wat je meegeeft

`onClick` die `emergency_stop` verstuurt; het aantal drones in de balk.
