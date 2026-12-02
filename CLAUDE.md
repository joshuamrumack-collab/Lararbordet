# Lärarbordet – instruktioner för Claude

## Testa alltid innan du är klar
Efter varje ändring, kör alla fyra stegen och åtgärda allt som blir rött innan du säger att något är klart:

1. `npm run build` – bygger dist/index.html
2. `npm test` – logiktester (tests/logic.test.mjs)
3. `python tests/ui_test.py` – klicktest i Playwright (dator/telefon, ljust/mörkt)
4. `python tests/perf_test.py` – storlek, laddtid och ritningstid

Playwright behövs för steg 3–4: `pip install playwright && python -m playwright install chromium`.

## Skriv tester för det du bygger
- Ny eller ändrad logik (filer `src/js/01*`–`03*`): lägg till ett test i tests/logic.test.mjs.
- Ny flik, ruta eller knapp: lägg till ett steg i tests/ui_test.py.
- Rättat fel: lägg till ett test som hade fångat felet.

## Övrigt
- Pusha aldrig direkt till main från automatiska uppgifter; öppna en pull request så att arbetsflödet "Tester" körs.
- Krediteras som DorkTeach.
