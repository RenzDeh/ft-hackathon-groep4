# InkBar

Hoeveel lijn de tekenaar nog kan trekken; lege inkt betekent geen drones meer over.

## Staten

- normaal: vulling in `brand`, procent in `mono`.
- `dg-ink--low` (onder 20%): vulling `warning` en de tekst `Bijna op`.
- `dg-ink--empty` (0%): de tekst `Op` in `danger`; het canvas neemt geen nieuwe lijnen meer aan.

## Wat je meegeeft

Het resterende percentage (0 tot 100). Update hem tijdens het tekenen niet via React-state per punt: pas de breedte rechtstreeks aan of throttle.
