# PlayerChip

Een speler als spelstuk: avatar met initialen, naam en eventueel status of punten.

## Staten

- standaard: `paper`. De avatarkleur komt uit de naam (altijd dezelfde kleur per speler).
- tekent: `yellow`, avatar wipt op en neer (`bob`), label `drawing`.
- geraden: `lime`, label `guessed it`.
- met punten: het getal als label.

## Wat je meegeeft

Naam (max. 20 tekens, afkappen met …) en de staat. Nieuwe spelers verschijnen met `pop-in`.
