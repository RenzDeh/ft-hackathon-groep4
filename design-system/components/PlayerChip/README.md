# PlayerChip

Een speler in de lobby of in de spelerslijst tijdens een ronde.

## Staten

- standaard: initialen in een `accent`-cirkel, naam in `label`.
- `dg-chip--drawing`: de huidige tekenaar, `brand-soft` met `shadow-glow` en het woord `tekent`. Eén per scherm.
- `dg-chip--guessed`: heeft het woord geraden, met het woord `geraden` in `success`.
- met score: de punten in `mono` als `dg-chip__meta`.

## Wat je meegeeft

Naam (maximaal 16 tekens, anders afkappen met …), initialen, en de staat. Nieuwe spelers schuiven binnen met een fade van 240 ms.
