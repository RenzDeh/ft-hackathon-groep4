# GuessInput

Het invoerveld om te raden, met de lijst van gokken erboven.

## Gebruik

- Onderaan het gsm-scherm, boven het toetsenbord; het veld blijft zichtbaar als het toetsenbord opent.
- Een juiste gok toont nooit het woord aan de anderen: "Abdullah heeft het geraden" in `success`.
- Bijna juist (één letter verschil) toont alleen bij de rader zelf `bijna` in `warning`.
- Na een juiste gok verdwijnt het veld en zie je `Juist!` met je punten.

## Wat je meegeeft

`onSubmit` met de gok; de lijst gokken komt van de host. Leeg het veld na versturen en houd de focus erin.
