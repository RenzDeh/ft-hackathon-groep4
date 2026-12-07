# InkBar

Hoeveel lijn je nog kan trekken: elke drone is een beetje inkt.

## Staten

- normaal: vulling `cyan` (de zwerm), tekst "36 drones left".
- weinig (onder 20%): vulling `orange`, tekst "Almost out".
- op: de balk wiebelt één keer, tekst "Out of drones"; tekenen stopt tot je wist of op Done tikt.

## Wat je meegeeft

Resterende drones en het totaal. Pas de breedte rechtstreeks aan tijdens het tekenen, niet via React-state per punt.
