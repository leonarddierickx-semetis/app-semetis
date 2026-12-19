# Fuel

Eten fotograferen → kcal en eiwit, sport aanduiden, streaks, trainingsschema, water en gewicht.

- Draait op `https://<gebruiker>.github.io/app-semetis/health/`. Installeren: Safari → Deel → "Zet op beginscherm".
- Alle data staat in IndexedDB op het toestel. Exporteer af en toe via Instellingen → Back-up.
- Claude (API-sleutel op het toestel, of die van de agents-app) doet de foto-analyse, tekstinvoer, het "Wat eet ik nog?"-advies en nieuwe schema's.
- Code in `src/main.js`, bundelen met:
  `npx esbuild src/main.js --bundle --minify --format=iife --target=es2020,safari15 --outfile=app.js`
  en daarna `VERSION` in `sw.js` verhogen.
