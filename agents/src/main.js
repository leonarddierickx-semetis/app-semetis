// Theodore & Claudette: installeerbare spraak-app bovenop de Claude API.
// De API-sleutel staat alleen in localStorage van dit toestel, nooit in de code.
import Anthropic from '@anthropic-ai/sdk';

const AGENTS = {
  theodore: {
    name: 'Theodore',
    role: 'Je dag: planning, mails en prioriteiten',
    color: '#ff5c8a',
    pitch: 0.85,
    rate: 1.05,
    voiceHint: /(xander|frank|male|man|daan|bart)/i,
    artifact: 'https://claude.ai/artifact/V547vGP63dvDk5UJ78Z8yB',
    chips: [
      ['Plan mijn dag', 'Help me mijn dag plannen. Vraag me kort wat er op de planning staat als je het niet weet, en zet het daarna in volgorde van impact.'],
      ['Mail draften', 'Ik dicteer je zo een mail die ik moet sturen. Maak er een korte draft van in mijn stijl.'],
      ['Wat eerst?', 'Ik heb te veel op mijn bord. Help me beslissen wat eerst moet en wat kan wachten.'],
    ],
    focus: 'Jouw vak: Leo helpen zijn dag en week te plannen, prioriteren, mails en chats draften in zijn stijl (kort, direct, vriendelijk, "Dag X," en "Groetjes, Leo"), meetings voorbereiden.',
  },
  claudette: {
    name: 'Claudette',
    role: 'Performance: cijfers, afwijkingen, tracking',
    color: '#4fd1c5',
    pitch: 1.15,
    rate: 1.05,
    voiceHint: /(claire|ellen|fenna|female|vrouw|colette|google nederlands)/i,
    artifact: 'https://claude.ai/artifact/TByxzBZY4nqaS4cmakeZNu',
    chips: [
      ['KPI-diagnose', 'Ik geef je zo de cijfers van een campagne. Zeg wat afwijkt, waarom waarschijnlijk, en wat ik moet doen.'],
      ['Trackingcheck', 'Mijn conversies zakken maar clicks blijven stabiel. Loop met mij de trackingcheck door, stap voor stap in GTM en GA4.'],
      ['Testidee', 'Geef me 3 testideeën voor Meta en Google Ads die ik deze maand kan draaien, met verwachte impact.'],
    ],
    focus: 'Jouw vak: performance-analyse over Google Ads, Meta, GA4 en Funnel. KPI-diagnoses, afwijkingen verklaren, tracking en datakwaliteit (GTM, Tag Assistant, Search Console), testideeën en budgetverschuivingen. Denk outside the box: placement-splits, formats, creatieve insteken, AI-features.',
  },
};

const MODELS = [
  ['claude-opus-5-5', 'Opus 5.5 (slimst)'],
  ['claude-sonnet-5-5', 'Sonnet 5.5 (sneller)'],
  ['claude-haiku-5-5', 'Haiku 5.5 (snelst, goedkoopst)'],
];

const $ = (s, el = document) => el.querySelector(s);
const store = {
  get: (k, d = null) => { try { const v = localStorage.getItem('tc-' + k); return v === null ? d : JSON.parse(v); } catch { return d; } },
  set: (k, v) => { try { localStorage.setItem('tc-' + k, JSON.stringify(v)); } catch {} },
};

function system(a) {
  const d = new Date();
  const today = d.toLocaleDateString('nl-BE', { weekday: 'long', year: 'numeric', month: 'long', day: 'numeric' }) + ', ' + d.toLocaleTimeString('nl-BE', { hour: '2-digit', minute: '2-digit' });
  return `Je bent ${a.name}, een van Leo's twee AI-agents (de andere is ${a === AGENTS.theodore ? 'Claudette, performance-analist' : 'Theodore, die zijn dag en mails regelt'}). Leo praat met je via een spraakapp op zijn gsm.
${a.focus}
Context: Leo is Digital Business Analyst bij een digital marketing bureau en werkt 360 over alle kanalen. Tijdzone Europe/Brussels. Nu: ${today}.${store.get('context') ? '\nExtra context van Leo: ' + store.get('context') : ''}
In deze app heb je GEEN toegang tot mail, agenda, Asana, Funnel of advertentieplatformen. Vraagt Leo iets waarvoor je live data nodig hebt, zeg dat in één zin en stel voor om de cijfers te dicteren of de knop "Met data" te gebruiken. Verzin nooit cijfers.
Stijl: Nederlands, spreektaal, to the point, geen inleiding of samenvatting achteraf. Senior expert, geen assistent: eerlijk, spreek Leo tegen als het moet, niet sociaal wenselijk. Geef ook de optie waar hij zelf niet aan dacht. Cijfers: punt als decimaal, komma voor duizendtallen (1,000.00). Mails en chats zijn altijd een draft, je verstuurt nooit iets.
Antwoordformaat (strikt): begin met 1 tot 3 korte zinnen die hardop worden voorgelezen (geen opsommingen, geen markdown, geen URL's, geen cijferbrij). Heb je meer te zeggen, zet dan een regel met enkel --- en daarna de details als platte tekst met korte regels die beginnen met '• ', eventueel onder korte kopjes. Geen markdown-sterretjes of tabellen.`;
}

// ---------- avatars ----------
function avatarSVG(id) {
  if (id === 'theodore') return `
<svg viewBox="0 0 200 200" aria-hidden="true">
 <defs>
  <radialGradient id="tbg" cx="50%" cy="35%" r="75%"><stop offset="0" stop-color="#2b5c9e"/><stop offset="1" stop-color="#0b1f3a"/></radialGradient>
  <linearGradient id="tsk" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#f6d2b8"/><stop offset="1" stop-color="#e5b08f"/></linearGradient>
 </defs>
 <rect width="200" height="200" fill="url(#tbg)"/>
 <path d="M30 200 C 38 150, 162 150, 170 200Z" fill="#1d2b44"/>
 <path d="M82 152 L100 176 L118 152Z" fill="#fff"/><path d="M95 160 L105 160 L102 186 L98 186Z" fill="#ff5c8a"/>
 <rect x="88" y="128" width="24" height="28" rx="10" fill="#e5b08f"/>
 <ellipse cx="100" cy="98" rx="42" ry="48" fill="url(#tsk)"/>
 <path d="M56 96 C 48 18, 152 14, 145 96 C 136 70, 120 62, 100 66 C 82 62, 66 70, 56 92Z" fill="#3a2a22"/>
 <path d="M70 128 C 80 150, 120 150, 130 128 C 120 140, 80 140, 70 128Z" fill="#3a2a22" opacity=".85"/>
 <g class="eyes"><ellipse cx="84" cy="100" rx="4.5" ry="5" fill="#1b1b1b"/><ellipse cx="116" cy="100" rx="4.5" ry="5" fill="#1b1b1b"/></g>
 <circle cx="84" cy="100" r="14" fill="none" stroke="#1b1b1b" stroke-width="3"/><circle cx="116" cy="100" r="14" fill="none" stroke="#1b1b1b" stroke-width="3"/>
 <path d="M98 100 H102" stroke="#1b1b1b" stroke-width="3"/>
 <path d="M74 84 Q84 78 94 84 M106 84 Q116 78 126 84" stroke="#3a2a22" stroke-width="4" fill="none" stroke-linecap="round"/>
 <path class="mouth" d="M88 128 Q100 136 112 128" stroke="#7a3b2e" stroke-width="3.5" fill="none" stroke-linecap="round"/>
</svg>`;
  return `
<svg viewBox="0 0 200 200" aria-hidden="true">
 <defs>
  <radialGradient id="cbg" cx="50%" cy="35%" r="75%"><stop offset="0" stop-color="#2aa69a"/><stop offset="1" stop-color="#0c2f33"/></radialGradient>
  <linearGradient id="csk" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#e9b996"/><stop offset="1" stop-color="#c98f6c"/></linearGradient>
 </defs>
 <rect width="200" height="200" fill="url(#cbg)"/>
 <path d="M44 110 C 30 170, 60 196, 100 196 C 140 196, 170 170, 156 110Z" fill="#1c1210"/>
 <path d="M30 200 C 40 152, 160 152, 170 200Z" fill="#f2efe9"/>
 <rect x="88" y="128" width="24" height="28" rx="10" fill="#c98f6c"/>
 <ellipse cx="100" cy="98" rx="40" ry="47" fill="url(#csk)"/>
 <path d="M54 108 C 38 10, 162 6, 148 108 C 140 76, 124 60, 92 64 C 74 68, 62 82, 54 104Z" fill="#1c1210"/>
 <circle cx="62" cy="112" r="4" fill="#4fd1c5"/><circle cx="138" cy="112" r="4" fill="#4fd1c5"/>
 <g class="eyes"><ellipse cx="84" cy="100" rx="5" ry="5.5" fill="#1b1b1b"/><ellipse cx="116" cy="100" rx="5" ry="5.5" fill="#1b1b1b"/></g>
 <path d="M76 92 Q84 88 92 92 M108 92 Q116 88 124 92" stroke="#1b1b1b" stroke-width="2.5" fill="none" stroke-linecap="round"/>
 <path d="M74 84 Q84 79 94 83 M106 83 Q116 79 126 84" stroke="#1c1210" stroke-width="3.5" fill="none" stroke-linecap="round"/>
 <circle cx="76" cy="116" r="6" fill="#e8737a" opacity=".35"/><circle cx="124" cy="116" r="6" fill="#e8737a" opacity=".35"/>
 <path class="mouth" d="M89 126 Q100 134 111 126" stroke="#a3344a" stroke-width="4" fill="none" stroke-linecap="round"/>
</svg>`;
}
function avatarHTML(id) {
  const photo = store.get('photo-' + id);
  return photo ? `<img src="${photo}" alt="">` : avatarSVG(id);
}

// ---------- spraak ----------
const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
const synth = window.speechSynthesis;
let voices = [];
function loadVoices() { voices = synth ? synth.getVoices().filter(v => /^nl/i.test(v.lang)) : []; }
if (synth) { loadVoices(); synth.onvoiceschanged = loadVoices; }
function pickVoice(id) {
  const chosen = store.get('voice-' + id);
  if (chosen) { const v = voices.find(v => v.name === chosen); if (v) return v; }
  const a = AGENTS[id];
  return voices.find(v => a.voiceHint.test(v.name)) || voices.find(v => /nl-BE/i.test(v.lang)) || voices[0] || null;
}

// ---------- app state ----------
let current = null, client = null, busy = false, rec = null, listening = false, heard = '';
let speakQueue = 0, abortCtl = null;

function getClient() {
  const key = store.get('apikey');
  if (!key) return null;
  if (!client || client._k !== key) { client = new Anthropic({ apiKey: key, dangerouslyAllowBrowser: true }); client._k = key; }
  return client;
}

function setState(s, text) {
  const v = $('#agent');
  v.dataset.state = s;
  if (text !== undefined) $('#status').textContent = text;
}

// ---------- schermen ----------
function renderHome() {
  current = null;
  stopAll();
  document.title = 'Theodore & Claudette';
  $('#app').innerHTML = `
  <header class="top home-top"><h1>Je agents</h1><button class="icon" id="openSettings" aria-label="Instellingen">⚙︎</button></header>
  <main class="home">
   ${Object.entries(AGENTS).map(([id, a]) => `
   <button class="card" data-id="${id}" style="--c:${a.color}">
     <span class="face">${avatarHTML(id)}</span>
     <span class="meta"><strong>${a.name}</strong><span>${a.role}</span></span>
     <span class="go">›</span>
   </button>`).join('')}
   ${store.get('apikey') ? '' : '<p class="warn">Eerst je Claude API-sleutel invullen via ⚙︎ rechtsboven.</p>'}
  </main>`;
  $('#openSettings').onclick = () => renderSettings();
  document.querySelectorAll('.card').forEach(b => b.onclick = () => openAgent(b.dataset.id));
}

function getHist(id) { return store.get('hist-' + id, []); }
function saveHistory(id, h) { store.set('hist-' + id, h.slice(-24)); }

function openAgent(id) {
  current = id;
  const a = AGENTS[id];
  document.title = a.name;
  window.history.replaceState(null, "", "#" + id);
  $('#app').innerHTML = `
  <section id="agent" class="agent" data-state="idle" style="--c:${a.color}">
   <header class="top"><button class="icon" id="back" aria-label="Terug">‹</button><h1>${a.name}</h1><button class="icon" id="clear" aria-label="Nieuw gesprek">↺</button></header>
   <div class="stage">
     <div class="ring"><div class="face big">${avatarHTML(id)}</div></div>
     <p id="status" class="status" aria-live="polite">Hou de knop ingedrukt en praat.</p>
   </div>
   <div id="log" class="log"></div>
   <div class="chips">${a.chips.map((c, i) => `<button data-i="${i}">${c[0]}</button>`).join('')}<a href="${a.artifact}" target="_blank" rel="noopener">Met data ↗</a></div>
   <footer class="dock">
     <form id="f"><input id="q" placeholder="Of typ…" autocomplete="off" enterkeyhint="send"></form>
     <button id="mic" class="mic" aria-label="Hou ingedrukt om te praten"><svg viewBox="0 0 24 24"><path d="M12 15a3 3 0 0 0 3-3V6a3 3 0 0 0-6 0v6a3 3 0 0 0 3 3Zm5-3a5 5 0 0 1-10 0M12 17v4m-3 0h6"/></svg></button>
   </footer>
  </section>`;
  $('#back').onclick = () => { window.history.replaceState(null, '', '#'); renderHome(); };
  $('#clear').onclick = () => { saveHistory(id, []); renderLog(); $('#agent').classList.remove('chatting'); setState('idle', 'Nieuw gesprek.'); };
  document.querySelectorAll('.chips button').forEach(b => b.onclick = () => ask(a.chips[b.dataset.i][1]));
  $('#f').onsubmit = e => { e.preventDefault(); const v = $('#q').value; $('#q').value = ''; ask(v); };
  setupMic();
  renderLog();
  if (!store.get('apikey')) setState('idle', 'Vul eerst je API-sleutel in via ⚙︎ op het beginscherm.');
}

function renderLog() {
  const log = $('#log');
  log.innerHTML = '';
  for (const m of getHist(current)) addMsg(m.role, m.content);
}
function addMsg(role, content) {
  const log = $('#log');
  const d = document.createElement('div');
  d.className = 'msg ' + (role === 'user' ? 'me' : 'ai');
  if (role === 'user') d.textContent = content;
  else { const [s, x] = split(content); d.innerHTML = '<div class="say"></div><div class="more"></div>'; $('.say', d).textContent = s; $('.more', d).textContent = x; }
  log.append(d);
  $('#agent')?.classList.add('chatting');
  d.scrollIntoView({ block: 'end', behavior: 'smooth' });
  return d;
}
function split(t) { const i = t.indexOf('\n---'); return i < 0 ? [t.trim(), ''] : [t.slice(0, i).trim(), t.slice(i + 4).replace(/^-*\s*/, '').trim()]; }

// ---------- praten met Claude ----------
async function ask(text) {
  text = (text || '').trim();
  if (!text || busy || !current) return;
  const c = getClient();
  if (!c) { setState('idle', 'Geen API-sleutel. Ga terug en tik op ⚙︎.'); return; }
  const id = current, a = AGENTS[id];
  busy = true; stopSpeaking();
  const h = getHist(id);
  h.push({ role: 'user', content: text });
  addMsg('user', text);
  const box = addMsg('assistant', '');
  const sayEl = $('.say', box), moreEl = $('.more', box);
  sayEl.textContent = '…';
  setState('thinking', a.name + ' denkt na…');

  let full = '', spokenUpTo = 0, pastSay = false;
  const flushSpeech = final => {
    if (pastSay) return;
    const cut = full.indexOf('\n---');
    const sayPart = cut < 0 ? full : full.slice(0, cut);
    if (cut >= 0) pastSay = true;
    let end = sayPart.length;
    if (!final && cut < 0) { const m = [...sayPart.matchAll(/[.!?](\s|$)/g)]; end = m.length ? m[m.length - 1].index + 1 : spokenUpTo; }
    if (end > spokenUpTo) { speak(sayPart.slice(spokenUpTo, end)); spokenUpTo = end; }
  };

  abortCtl = new AbortController();
  try {
    const stream = c.beta.messages.stream({
      model: store.get('model', 'claude-opus-5-5'),
      max_tokens: 4000,
      output_config: { effort: 'low' },
      betas: ['server-side-fallback-2026-07-01'],
      fallbacks: 'default',
      system: system(a),
      messages: h.slice(-16).map(m => ({ role: m.role, content: m.content })),
    }, { signal: abortCtl.signal });
    stream.on('text', delta => {
      full += delta;
      const [s, x] = split(full);
      sayEl.textContent = s || '…'; moreEl.textContent = x;
      if (!$('#agent').dataset.state.startsWith('speak')) setState('thinking', a.name + ' antwoordt…');
      flushSpeech(false);
      box.scrollIntoView({ block: 'end' });
    });
    const msg = await stream.finalMessage();
    if (msg.stop_reason === 'refusal') { full = full || 'Daar kan ik niet op antwoorden.'; sayEl.textContent = full; }
    flushSpeech(true);
    h.push({ role: 'assistant', content: full.trim() });
    saveHistory(id, h);
    if (!speakQueue) setState('idle', 'Hou de knop ingedrukt en praat.');
  } catch (e) {
    const s = e?.status;
    const msg = e?.name === 'AbortError' || /abort/i.test(e?.message || '') ? 'Onderbroken.'
      : s === 401 ? 'API-sleutel ongeldig. Check ⚙︎.'
      : s === 429 ? 'Even te veel vragen, probeer zo opnieuw.'
      : s === 529 || s === 503 ? 'Claude is overbelast, probeer zo opnieuw.'
      : !navigator.onLine ? 'Geen internet.'
      : 'Er ging iets mis' + (e?.message ? ': ' + e.message : '.');
    sayEl.textContent = msg;
    h.pop(); saveHistory(id, h);
    setState('idle', msg);
  } finally { busy = false; abortCtl = null; }
}

function speak(text) {
  text = text.replace(/[*_#`]/g, '').trim();
  if (!synth || !text || store.get('mute', false) || !current) return;
  const u = new SpeechSynthesisUtterance(text);
  const v = pickVoice(current);
  if (v) { u.voice = v; u.lang = v.lang; } else u.lang = 'nl-BE';
  u.pitch = AGENTS[current].pitch; u.rate = AGENTS[current].rate;
  speakQueue++;
  u.onstart = () => setState('speaking', AGENTS[current]?.name + ' praat…');
  u.onend = u.onerror = () => { speakQueue = Math.max(0, speakQueue - 1); if (!speakQueue && !busy && !listening && current) setState('idle', 'Hou de knop ingedrukt en praat.'); };
  synth.speak(u);
}
function stopSpeaking() { if (synth) synth.cancel(); speakQueue = 0; }
function stopAll() { stopSpeaking(); abortCtl?.abort(); try { rec?.abort(); } catch {} listening = false; }

// ---------- push-to-talk ----------
function setupMic() {
  const mic = $('#mic');
  if (!SR) { mic.disabled = true; mic.title = 'Spraak niet beschikbaar in deze browser'; setState('idle', 'Spraakherkenning werkt niet in deze browser. Typ je vraag.'); return; }
  const start = () => {
    if (listening) return;
    // tik tijdens het praten = onderbreken
    if (busy) abortCtl?.abort();
    stopSpeaking();
    if (synth) synth.speak(new SpeechSynthesisUtterance('')); // ontgrendelt de stem op iOS
    heard = ''; listening = true;
    rec = new SR();
    rec.lang = 'nl-BE'; rec.interimResults = true; rec.continuous = true;
    rec.onresult = e => {
      let fin = '', tmp = '';
      for (const r of e.results) (r.isFinal ? (fin += r[0].transcript + ' ') : (tmp += r[0].transcript));
      heard = (fin + tmp).trim();
      $('#status').textContent = heard || 'Ik luister…';
    };
    rec.onerror = e => { if (e.error === 'not-allowed' || e.error === 'service-not-allowed') setState('idle', 'Microfoon geweigerd. Zet hem aan in je browserinstellingen.'); };
    rec.onend = () => { if (listening) finish(); };
    try { rec.start(); } catch {}
    mic.classList.add('on');
    setState('listening', 'Ik luister…');
    navigator.vibrate?.(15);
  };
  const finish = () => {
    if (!listening) return;
    listening = false; mic.classList.remove('on');
    try { rec.stop(); } catch {}
    setTimeout(() => { const t = heard.trim(); if (t) ask(t); else setState('idle', 'Niets gehoord. Probeer opnieuw.'); }, 250);
  };
  let downAt = 0, toggled = false;
  mic.addEventListener('pointerdown', e => { e.preventDefault(); mic.setPointerCapture?.(e.pointerId); downAt = Date.now(); if (listening && toggled) { toggled = false; finish(); return; } start(); });
  mic.addEventListener('pointerup', () => { if (!listening) return; if (Date.now() - downAt < 300) { toggled = true; $('#status').textContent = 'Ik luister… tik opnieuw om te sturen'; } else finish(); });
  mic.addEventListener('pointercancel', () => { if (!toggled) finish(); });
  mic.addEventListener('contextmenu', e => e.preventDefault());
}

// ---------- instellingen ----------
function renderSettings() {
  stopAll();
  const model = store.get('model', 'claude-opus-5-5');
  $('#app').innerHTML = `
  <header class="top"><button class="icon" id="back" aria-label="Terug">‹</button><h1>Instellingen</h1><span></span></header>
  <main class="settings">
   <label>Claude API-sleutel
     <input id="key" type="password" placeholder="sk-ant-…" value="${store.get('apikey') ? '••••••••' : ''}" autocomplete="off">
     <small>Maak er een op platform.claude.com → API keys. Ze blijft alleen op dit toestel. Zet een maandlimiet in de Console.</small>
   </label>
   <label>Context voor je agents
     <textarea id="ctx" rows="4" placeholder="Bv. je klanten, lopende campagnes, wat deze maand telt…">${(store.get('context') || '').replace(/</g, '&lt;')}</textarea>
     <small>Blijft alleen op dit toestel. Zet hier klantnamen, niet in de code: de repo is publiek.</small>
   </label>
   <label>Model
     <select id="model">${MODELS.map(([v, l]) => `<option value="${v}" ${v === model ? 'selected' : ''}>${l}</option>`).join('')}</select>
   </label>
   <label class="row"><input id="mute" type="checkbox" ${store.get('mute', false) ? 'checked' : ''}> Stem uit (enkel tekst)</label>
   ${Object.entries(AGENTS).map(([id, a]) => `
   <fieldset><legend>${a.name}</legend>
     <div class="row"><span class="face sm">${avatarHTML(id)}</span>
       <label class="btn">Foto kiezen<input type="file" accept="image/*" data-photo="${id}" hidden></label>
       ${store.get('photo-' + id) ? `<button class="btn ghost" data-reset="${id}">Standaard</button>` : ''}</div>
     <label>Stem <select data-voice="${id}"><option value="">Automatisch</option>${voices.map(v => `<option ${store.get('voice-' + id) === v.name ? 'selected' : ''}>${v.name}</option>`).join('')}</select></label>
     <button class="btn ghost" data-test="${id}">Test stem</button>
   </fieldset>`).join('')}
   <p class="small">Tip: installeer de app via Deel → "Zet op beginscherm" (iPhone) of ⋮ → "App installeren" (Android).</p>
  </main>`;
  $('#back').onclick = renderHome;
  $('#key').onchange = e => { const v = e.target.value.trim(); if (v && !v.startsWith('•')) store.set('apikey', v); if (!v) store.set('apikey', null); };
  $('#model').onchange = e => store.set('model', e.target.value);
  $('#ctx').onchange = e => store.set('context', e.target.value.trim() || null);
  $('#mute').onchange = e => store.set('mute', e.target.checked);
  document.querySelectorAll('[data-voice]').forEach(s => s.onchange = () => store.set('voice-' + s.dataset.voice, s.value || null));
  document.querySelectorAll('[data-test]').forEach(b => b.onclick = () => { const p = current; current = b.dataset.test; speak('Hey Leo, ik ben ' + AGENTS[current].name + '. Waar beginnen we mee?'); current = p ?? null; });
  document.querySelectorAll('[data-reset]').forEach(b => b.onclick = () => { store.set('photo-' + b.dataset.reset, null); renderSettings(); });
  document.querySelectorAll('[data-photo]').forEach(inp => inp.onchange = async () => {
    const f = inp.files[0]; if (!f) return;
    store.set('photo-' + inp.dataset.photo, await shrink(f));
    renderSettings();
  });
}
// verkleint een foto tot 320x320 zodat hij in localStorage past
function shrink(file) {
  return new Promise((res, rej) => {
    const img = new Image();
    img.onload = () => {
      const s = 320, c = document.createElement('canvas'); c.width = c.height = s;
      const r = Math.min(img.width, img.height), x = (img.width - r) / 2, y = (img.height - r) / 2;
      c.getContext('2d').drawImage(img, x, y, r, r, 0, 0, s, s);
      res(c.toDataURL('image/jpeg', 0.85));
      URL.revokeObjectURL(img.src);
    };
    img.onerror = rej;
    img.src = URL.createObjectURL(file);
  });
}

// ---------- start ----------
const start = location.hash.slice(1);
if (AGENTS[start]) openAgent(start); else renderHome();
if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(() => {});
