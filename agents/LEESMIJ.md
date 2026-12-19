# Theodore & Claudette (spraak-app)

Installeerbare web-app met twee agents, een spraakknop en eigen avatars, rechtstreeks op de Claude API.

## Online zetten
Staat deze repo op GitHub Pages, dan draait de app op `https://<gebruiker>.github.io/app-semetis/agents/`.
Settings → Pages → Branch `main`, map `/ (root)`.

## Eerste keer
1. Maak een API-sleutel op platform.claude.com → API keys, en zet daar een maandlimiet.
2. Open de app, tik op ⚙︎ en plak de sleutel. Die blijft alleen op dat toestel (localStorage), nooit in de code.
3. iPhone: Safari → Deel → "Zet op beginscherm". Android: Chrome → ⋮ → "App installeren".

## Gebruik
- Hou de knop ingedrukt, praat, laat los. Of tik één keer om te starten en nog eens om te sturen.
- Tik tijdens een antwoord op de knop om te onderbreken.
- ⚙︎: model, stem per agent, eigen foto per agent.
- "Met data ↗" opent de claude.ai-versie met Gmail, Agenda, Asana, Funnel en Meta.

## Aanpassen
Code in `src/main.js`, gebundeld naar `app.js`:
`npx esbuild src/main.js --bundle --minify --format=iife --target=es2020,safari15 --outfile=app.js`
Verhoog daarna `VERSION` in `sw.js`.
