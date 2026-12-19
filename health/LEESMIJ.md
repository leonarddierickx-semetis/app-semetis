# Fuel

Calorieën en eiwit bijhouden, sport aanduiden, streaks, trainingsschema, water en gewicht. Werkt volledig zonder AI en zonder kosten.

- Installeren: open `https://<gebruiker>.github.io/app-semetis/health/` in Safari → Deel → "Zet op beginscherm".
- Data staat in localStorage op het toestel. Kopieer af en toe een back-up via Instellingen.
- Dezelfde code draait ook als Claude-artifact (`../fuel-claude/`); daar zijn de ✨-functies (foto/tekst schatten via Claude) beschikbaar.
- Code: `app.js` (app), `foods.js` (voedingsdatabank, waarden per 100 g). Geen build-stap. Na een wijziging `VERSION` in `sw.js` verhogen.
