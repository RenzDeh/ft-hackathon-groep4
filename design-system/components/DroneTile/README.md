# DroneTile

Eén drone in de operator-tab en de admin: naam, type, adres, batterij en status.

## Gebruik

- In een raster van tegels (220px breed, `space-4` ertussen). 50 tegels mogen; houd ze statisch en update alleen de cijfers.
- Type als woord: `Echt · dry run` in `brand-ink` of `Virtueel` in `accent-ink`.
- De echte drone krijgt de badge `LIVE`; verder één `StatusBadge` per tegel.
- Een gecrashte drone krijgt een rand in `danger` en zegt welke reservedrone overneemt.

## Wat je meegeeft

Naam, type (`real` of `virtual`), radio-adres, batterij, signaal of toegewezen punt, en de status uit `drone_telemetry`.
