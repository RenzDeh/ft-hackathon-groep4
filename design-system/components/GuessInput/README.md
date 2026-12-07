# GuessInput

De chat met gokken en het invoerveld, zoals in skribbl.io.

## Gebruik

- Iedereen ziet de chat: raders, tekenaar en hostscherm. Elke gok verschijnt ook ±3 s als tekstballon naast de naam in de spelerslijst.
- Juist geraden: een `lime` regel "Abdullah guessed the word!"; het woord nooit.
- Bijna juist: alleen de rader zelf ziet een `orange` regel "birds is close!".
- Wie al geraden heeft, chat alleen nog met wie ook al geraden heeft.
- De tekenaar kan niet raden: veld disabled met "You're drawing".

## Wat je meegeeft

`onSubmit` met de gok; de berichten komen van de host. Veld leegmaken na versturen en de focus houden.
