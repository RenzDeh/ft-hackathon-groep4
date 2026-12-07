# ColorPicker

De tekenkleuren onder het canvas op de gsm; elke kleur is ook een LED-kleur van de drones.

## Gebruik

- Acht stalen in `radius-pill`, elk `tap-min` groot, in een zwevende balk (`surface-raised`, `shadow-raised`) onderaan het canvas.
- De gekozen kleur heeft een dikke rand in `ink` en `aria-pressed="true"`.
- Elke staal heeft een `aria-label` met de naam van de kleur in het Nederlands.

## Wat je meegeeft

De gekozen kleur en `onChange`. De kleuren zijn de tokens `stroke-white` tot `stroke-red`; voeg er geen toe die de drone-LED niet kan tonen.
