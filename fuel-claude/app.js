// Fuel (Claude-versie): eten fotograferen, sport bijhouden, streaks en een trainingsschema.
// Draait als Claude-artifact: Claude-oproepen gaan via het Claude-abonnement van wie de pagina opent,
// data staat in de privé-opslag van die persoon (data/users/<id>), niet zichtbaar voor anderen.
{
// ---------- opslag ----------
const DEFAULTS = { kcal: 2500, protein: 150, water: 2500, sessions: 4, tier: 'default', ai: true, sports: ['Fitness', 'Lopen', 'Voetbal'] };
let S = { settings: { ...DEFAULTS }, days: {}, weights: [], plan: null, recent: [], foods: [] };
let DB = null, BASE = null, mode = 'none', ready = false;
const saved = {}; // doc-id -> laatst bewaarde JSON
const C = () => window.claude;
const STANDALONE = !window.claude; // als losse app op het beginscherm: alles lokaal, zonder Claude

function applyDoc(id, v) {
  saved[id] = JSON.stringify(v);
  if (id === 'meta') {
    S.settings = { ...DEFAULTS, ...(v.settings || {}) };
    S.weights = Array.isArray(v.weights) ? [...v.weights] : [];
    S.plan = v.plan || null;
    S.recent = Array.isArray(v.recent) ? [...v.recent] : [];
    S.foods = Array.isArray(v.foods) ? [...v.foods] : [];
  } else if (id.startsWith('d-')) {
    S.days[id.slice(2)] = { meals: [...(v.meals || [])], water: +v.water || 0, workouts: [...(v.workouts || [])] };
  }
}
async function load() {
  const [db, user] = C() ? await Promise.all([C().use('db'), C().use('user')]) : [null, null];
  const uid = user ? await user.id() : null;
  if (db && uid) {
    DB = db; BASE = 'data/users/' + uid; mode = 'db';
    await new Promise(res => {
      const t = setTimeout(() => { banner('Je gegevens laden nog… Wijzigingen worden bewaard zodra ze binnen zijn.'); }, 10000);
      const un = DB.collection(BASE).onSnapshot(snap => {
        if (snap.metadata.fromCache) return;
        clearTimeout(t); un(); banner('');
        snap.docs.forEach(d => d.exists && applyDoc(d.id, JSON.parse(JSON.stringify(d.data()))));
        res();
      }, err => { clearTimeout(t); banner('Je gegevens konden niet geladen worden (' + err.code + '). Er wordt niets bewaard.'); mode = 'none'; res(); });
    });
    ready = mode === 'db';
  } else {
    try {
      for (let i = 0; i < localStorage.length; i++) { const k = localStorage.key(i); if (k.startsWith('fuel:')) applyDoc(k.slice(5), JSON.parse(localStorage.getItem(k))); }
      mode = 'local'; ready = true;
      if (STANDALONE) navigator.storage?.persist?.().catch(() => {});
      else banner('Niet aangemeld bij Claude: alles blijft enkel in deze browser. Open Fuel in de Claude-app om te synchroniseren.');
    } catch { banner('Opslag is hier niet beschikbaar: wat je invoert verdwijnt bij herladen.'); }
  }
  if (!S.plan) S.plan = defaultPlan();
  if (STANDALONE) S.settings.ai = false;
}
function docsOf() {
  const o = { meta: { settings: S.settings, weights: S.weights, plan: S.plan, recent: S.recent, foods: S.foods } };
  for (const [k, d] of Object.entries(S.days)) o['d-' + k] = d;
  return o;
}
let saveT, writing = false;
function save() { clearTimeout(saveT); saveT = setTimeout(flush, 400); }
async function flush() {
  if (!ready) return;
  if (writing) { save(); return; }
  writing = true;
  try {
    for (const [id, v] of Object.entries(docsOf())) {
      const j = JSON.stringify(v);
      if (saved[id] === j) continue;
      if (!saved[id] && id.startsWith('d-') && !v.meals.length && !v.workouts.length && !v.water) continue;
      if (mode === 'db') await DB.collection(BASE).doc(id).set(JSON.parse(j));
      else localStorage.setItem('fuel:' + id, j);
      saved[id] = j;
    }
  } catch (e) {
    toast(e.code === 'quota_exceeded' ? 'Opslag vol: verwijder oude gegevens.' : 'Bewaren mislukt, probeer opnieuw.');
  }
  writing = false;
}
function banner(t) { bannerText = t; const b = document.getElementById('banner'), l = document.querySelector('#app .load p'); if (b) { b.textContent = t; b.hidden = !t; } else if (l && t) l.textContent = t; }
let bannerText = '';

// ---------- Claude (via het abonnement van de gebruiker) ----------
const ERR = {
  not_granted: 'Je gaf Fuel geen toestemming om Claude te gebruiken. Herlaad de pagina om opnieuw te vragen.',
  sampling_disabled: 'Claude is niet beschikbaar voor dit account.',
  rate_limited: 'Je Claude-limiet is even bereikt. Probeer het straks opnieuw.',
  session_expired: 'Meld je opnieuw aan bij Claude.',
  image_rejected: 'Deze foto kon niet gelezen worden. Probeer een andere (JPEG of PNG).',
  images_unavailable: 'Foto\'s sturen kan hier niet. Typ wat je at.',
  refused: 'Claude weigerde dit verzoek.',
  invalid_json: 'Antwoord kon niet gelezen worden. Probeer opnieuw.',
};
async function ask(prompt, { images, cache } = {}) {
  const sample = C() ? await C().use('sample') : null;
  if (!sample) throw new Error('Claude is hier niet beschikbaar. Open Fuel via claude.ai of de Claude-app.');
  try {
    return await sample.json(prompt, { images, modelTier: S.settings.tier === 'complex' ? 'complex' : 'default', ...(cache === false ? { cache: false } : {}) });
  } catch (e) {
    throw new Error(ERR[e?.code] || 'Er liep iets mis bij Claude. Probeer opnieuw.');
  }
}
const num = x => Math.max(0, +x || 0);
// ---------- helpers ----------
const $ = (s, el = document) => el.querySelector(s);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const n0 = x => Math.round(x || 0).toLocaleString('en-US');
const key = d => { const x = new Date(d); return x.getFullYear() + '-' + String(x.getMonth() + 1).padStart(2, '0') + '-' + String(x.getDate()).padStart(2, '0'); };
const today = () => key(new Date());
const addDays = (k, n) => { const d = new Date(k + 'T12:00'); d.setDate(d.getDate() + n); return key(d); };
const day = k => (S.days[k] ||= { meals: [], water: 0, workouts: [] });
const totals = k => (S.days[k]?.meals || []).reduce((a, m) => ({ kcal: a.kcal + m.kcal, protein: a.protein + m.protein, carbs: a.carbs + m.carbs, fat: a.fat + m.fat }), { kcal: 0, protein: 0, carbs: 0, fat: 0 });
const DOW = ['zo', 'ma', 'di', 'wo', 'do', 'vr', 'za'];
const DOWL = ['Zondag', 'Maandag', 'Dinsdag', 'Woensdag', 'Donderdag', 'Vrijdag', 'Zaterdag'];
const weekStart = k => { const d = new Date(k + 'T12:00'); const w = (d.getDay() + 6) % 7; return addDays(k, -w); };
function toast(t, undo) { const e = $('#toast'); e.textContent = t; if (undo) { const b = document.createElement('button'); b.textContent = 'Ongedaan maken'; b.onclick = () => { e.classList.remove('on'); undo(); }; e.append(b); } e.classList.add('on'); clearTimeout(e._t); e._t = setTimeout(() => e.classList.remove('on'), undo ? 5000 : 2600); }
function buzz() { navigator.vibrate?.(12); }

// ---------- streaks ----------
function logStreak() {
  let k = today(), n = 0;
  if (!(S.days[k]?.meals.length)) k = addDays(k, -1); // vandaag nog niets: streak telt tot gisteren
  while (S.days[k]?.meals.length) { n++; k = addDays(k, -1); }
  return n;
}
function sessionsInWeek(ws) { let n = 0; for (let i = 0; i < 7; i++) n += (S.days[addDays(ws, i)]?.workouts.length ? 1 : 0); return n; }
function trainStreak() {
  // aantal weken op rij dat het weekdoel gehaald is; de lopende week telt mee zodra het doel gehaald is
  let ws = weekStart(today()), n = 0;
  if (sessionsInWeek(ws) >= S.settings.sessions) n++;
  ws = addDays(ws, -7);
  while (sessionsInWeek(ws) >= S.settings.sessions) { n++; ws = addDays(ws, -7); }
  return n;
}

// ---------- trainingsschema ----------
const ex = (name, detail) => ({ name, detail });
const PRESETS = [
  {
    title: '4× fitness + 2× lopen',
    note: 'Laat elke set 1 à 2 herhalingen over. Haal je bij alle sets de bovenkant van de range, ga de volgende keer iets zwaarder.',
    days: [
      { dow: 1, type: 'gym', title: 'Upper A (kracht)', items: [ex('Bankdrukken', '4 × 5-7'), ex('Barbell row', '4 × 6-8'), ex('Militaire press', '3 × 6-8'), ex('Lat pulldown', '3 × 8-10'), ex('Biceps curl', '2 × 10-12'), ex('Triceps pushdown', '2 × 10-12')] },
      { dow: 2, type: 'run', title: 'Rustig lopen', items: [ex('Rustige duurloop', '30-35 min, je kan nog praten'), ex('Strides', '4 × 20 s vlot, 60 s wandelen')] },
      { dow: 3, type: 'gym', title: 'Lower A (kracht)', items: [ex('Squat', '4 × 5-7'), ex('Roemeense deadlift', '3 × 6-8'), ex('Bulgarian split squat', '3 × 8 per been'), ex('Leg curl', '3 × 10-12'), ex('Kuiten', '3 × 12-15'), ex('Plank', '3 × 45 s')] },
      { dow: 4, type: 'rest', title: 'Rust of wandelen', items: [ex('Wandelen', '30+ min of 8,000 stappen'), ex('Mobiliteit', '10 min heupen en schouders')] },
      { dow: 5, type: 'gym', title: 'Upper B (volume)', items: [ex('Incline dumbbell press', '3 × 8-10'), ex('Pull-ups (of assisted)', '3 × 6-10'), ex('Seated cable row', '3 × 10-12'), ex('Lateral raise', '3 × 12-15'), ex('Face pull', '3 × 12-15'), ex('Dips', '2 × 8-12')] },
      { dow: 6, type: 'gym', title: 'Lower B (volume)', items: [ex('Deadlift (of trap bar)', '3 × 4-6'), ex('Leg press', '3 × 10-12'), ex('Walking lunges', '3 × 10 per been'), ex('Hip thrust', '3 × 8-10'), ex('Hanging leg raise', '3 × 10-12')] },
      { dow: 0, type: 'run', title: 'Intervallen', items: [ex('Opwarmen', '10 min rustig'), ex('Intervallen', '6 × 2 min vlot, 1.5 min dribbelen'), ex('Uitlopen', '5-10 min rustig')] },
    ],
  },
  {
    title: '3× full body + 2× lopen',
    note: 'Ideaal bij een drukke week. Elke spiergroep krijgt 3 prikkels. Eerst zwaarder, dan pas meer sets.',
    days: [
      { dow: 1, type: 'gym', title: 'Full body A', items: [ex('Squat', '3 × 5-8'), ex('Bankdrukken', '3 × 5-8'), ex('Barbell row', '3 × 6-10'), ex('Roemeense deadlift', '2 × 8-10'), ex('Plank', '3 × 45 s')] },
      { dow: 2, type: 'run', title: 'Rustig lopen', items: [ex('Rustige duurloop', '30-40 min, praattempo')] },
      { dow: 3, type: 'gym', title: 'Full body B', items: [ex('Deadlift', '3 × 4-6'), ex('Militaire press', '3 × 6-8'), ex('Lat pulldown', '3 × 8-12'), ex('Bulgarian split squat', '2 × 8 per been'), ex('Face pull', '2 × 12-15')] },
      { dow: 4, type: 'rest', title: 'Rust of wandelen', items: [ex('Wandelen', '30+ min'), ex('Mobiliteit', '10 min')] },
      { dow: 5, type: 'gym', title: 'Full body C', items: [ex('Leg press', '3 × 10-12'), ex('Incline dumbbell press', '3 × 8-12'), ex('Seated cable row', '3 × 10-12'), ex('Hip thrust', '3 × 8-12'), ex('Hanging leg raise', '2 × 10-12')] },
      { dow: 6, type: 'run', title: 'Tempoloop', items: [ex('Opwarmen', '10 min rustig'), ex('Tempo', '15-20 min comfortabel stevig'), ex('Uitlopen', '5-10 min rustig')] },
      { dow: 0, type: 'rest', title: 'Rust', items: [ex('Herstel', 'Vrij, of rustig wandelen')] },
    ],
  },
  {
    title: '5× fitness + 1× lopen',
    note: 'Push/pull/legs en daarna upper/lower. Veel volume: slaap en eiwit zijn hier de beperkende factor.',
    days: [
      { dow: 1, type: 'gym', title: 'Push', items: [ex('Bankdrukken', '4 × 5-8'), ex('Incline dumbbell press', '3 × 8-12'), ex('Militaire press', '3 × 6-10'), ex('Lateral raise', '3 × 12-15'), ex('Triceps pushdown', '3 × 10-12')] },
      { dow: 2, type: 'gym', title: 'Pull', items: [ex('Barbell row', '4 × 6-8'), ex('Pull-ups (of assisted)', '3 × 6-10'), ex('Seated cable row', '3 × 10-12'), ex('Face pull', '3 × 12-15'), ex('Biceps curl', '3 × 10-12')] },
      { dow: 3, type: 'gym', title: 'Legs', items: [ex('Squat', '4 × 5-8'), ex('Roemeense deadlift', '3 × 6-10'), ex('Leg press', '3 × 10-12'), ex('Leg curl', '3 × 10-12'), ex('Kuiten', '3 × 12-15')] },
      { dow: 4, type: 'run', title: 'Rustig lopen', items: [ex('Rustige duurloop', '30 min, praattempo')] },
      { dow: 5, type: 'gym', title: 'Upper', items: [ex('Incline bankdrukken', '3 × 6-10'), ex('Lat pulldown', '3 × 8-12'), ex('Dumbbell shoulder press', '3 × 8-12'), ex('Cable row', '3 × 10-12'), ex('Dips', '2 × 8-12')] },
      { dow: 6, type: 'gym', title: 'Lower', items: [ex('Deadlift', '3 × 3-5'), ex('Bulgarian split squat', '3 × 8 per been'), ex('Hip thrust', '3 × 8-12'), ex('Leg extension', '2 × 12-15'), ex('Plank', '3 × 45 s')] },
      { dow: 0, type: 'rest', title: 'Rust', items: [ex('Herstel', 'Vrij, of rustig wandelen')] },
    ],
  },
  {
    title: 'Loopfocus: 3× lopen + 2× kracht',
    note: '80% van je kilometers rustig, 20% snel. Bouw de lange duurloop met maximaal 10% per week op.',
    days: [
      { dow: 1, type: 'gym', title: 'Kracht A', items: [ex('Squat', '3 × 5-8'), ex('Roemeense deadlift', '3 × 8'), ex('Bankdrukken', '3 × 6-10'), ex('Barbell row', '3 × 8-10'), ex('Kuiten', '3 × 15')] },
      { dow: 2, type: 'run', title: 'Intervallen', items: [ex('Opwarmen', '10 min rustig'), ex('Intervallen', '5 × 3 min snel, 2 min dribbelen'), ex('Uitlopen', '10 min rustig')] },
      { dow: 3, type: 'rest', title: 'Rust of wandelen', items: [ex('Wandelen', '30+ min'), ex('Mobiliteit', '10 min heupen en kuiten')] },
      { dow: 4, type: 'gym', title: 'Kracht B', items: [ex('Deadlift', '3 × 5'), ex('Bulgarian split squat', '3 × 8 per been'), ex('Pull-ups (of assisted)', '3 × 6-10'), ex('Militaire press', '3 × 8'), ex('Plank', '3 × 45 s')] },
      { dow: 5, type: 'run', title: 'Rustig lopen', items: [ex('Rustige duurloop', '30 min, praattempo')] },
      { dow: 6, type: 'run', title: 'Lange duurloop', items: [ex('Duurloop', '50-70 min, praattempo')] },
      { dow: 0, type: 'rest', title: 'Rust', items: [ex('Herstel', 'Vrij')] },
    ],
  },
];
const clone = o => JSON.parse(JSON.stringify(o));
function defaultPlan() { return clone(PRESETS[0]); }
function cleanPlan(o) {
  const days = (Array.isArray(o?.days) ? o.days : []).map(d => ({
    dow: Math.min(6, Math.max(0, Math.round(+d.dow || 0))),
    type: ['gym', 'run', 'sport', 'rest'].includes(d.type) ? d.type : 'sport',
    title: String(d.title || ''),
    items: (Array.isArray(d.items) ? d.items : []).map(i => ({ name: String(i.name || ''), detail: String(i.detail || '') })),
  }));
  if (!days.length) throw new Error('Claude gaf geen bruikbaar schema. Probeer opnieuw.');
  return { title: String(o.title || 'Mijn schema'), note: String(o.note || ''), days };
}
const PLAN_FORMAT = 'Antwoord met alleen JSON in deze vorm: {"title": string, "note": string, "days": [{"dow": 0-6 (0 = zondag, 1 = maandag … 6 = zaterdag), "type": "gym"|"run"|"sport"|"rest", "title": string, "items": [{"name": string, "detail": string}]}]}. Precies 7 dagen, elke dow één keer.';

// ---------- eten ----------
const FOOD_SYSTEM = 'Je schat voedingswaarden voor een fitness-app. Herken elk onderdeel van de maaltijd, schat realistische portiegroottes in gram (let op bordgrootte, bestek, verpakkingen) en geef kcal, eiwit, koolhydraten en vet per onderdeel. Gebruik Belgische/Europese producten en porties. Verborgen calorieën (olie, sauzen, boter) tellen mee. Twijfel je, kies de meest waarschijnlijke portie en zeg in note wat je aannam. Geen eten te zien: geef een lege items-lijst en leg uit in note.\n\nAntwoord met alleen JSON in deze vorm: {"title": "korte naam van de maaltijd, Nederlands", "items": [{"name": string, "grams": number, "kcal": number, "protein": number, "carbs": number, "fat": number}], "confidence": "hoog"|"middel"|"laag", "note": "één korte zin, of leeg"}';
function cleanFood(o) {
  const items = (Array.isArray(o?.items) ? o.items : []).map(i => ({ name: String(i.name || '?'), grams: num(i.grams), kcal: num(i.kcal), protein: num(i.protein), carbs: num(i.carbs), fat: num(i.fat) }));
  return { title: String(o?.title || 'Maaltijd'), items, confidence: ['hoog', 'middel', 'laag'].includes(o?.confidence) ? o.confidence : 'middel', note: String(o?.note || '') };
}

async function thumbOf(file, ts = 64) {
  try {
    const img = await new Promise((res, rej) => { const i = new Image(); i.onload = () => res(i); i.onerror = rej; i.src = URL.createObjectURL(file); });
    const t = document.createElement('canvas'), r = Math.min(img.width, img.height);
    t.width = t.height = ts; t.getContext('2d').drawImage(img, (img.width - r) / 2, (img.height - r) / 2, r, r, 0, 0, ts, ts);
    URL.revokeObjectURL(img.src);
    return t.toDataURL('image/jpeg', 0.55);
  } catch { return null; }
}
async function analyzePhoto(file, hint) {
  const [out, thumb] = await Promise.all([ask(FOOD_SYSTEM + '\n\nDe foto toont een maaltijd. Schat de voedingswaarden.' + (hint ? ' Extra uitleg: ' + hint : ''), { images: [file] }), thumbOf(file)]);
  return { ...cleanFood(out), thumb };
}
async function analyzeText(text) {
  return cleanFood(await ask(FOOD_SYSTEM + '\n\nSchat de voedingswaarden van: ' + text));
}

// ---------- voedingsdatabank (lokaal, kost niets) ----------
const norm = x => String(x).toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
const allFoods = () => [...S.foods.map(f => ({ ...f, own: true })), ...(window.FOODS || [])];
const findFood = n => (window.FOODS || []).find(f => f.n === n);
function searchFoods(q) {
  const t = norm(q).split(/\s+/).filter(Boolean);
  if (!t.length) return S.foods.map(f => ({ ...f, own: true }));
  return allFoods().map(f => {
    const hay = norm(f.n + ' ' + (f.z || ''));
    if (!t.every(w => hay.includes(w))) return null;
    const nn = norm(f.n);
    return [(f.own ? 0 : 10) + (nn.startsWith(t[0]) ? 0 : nn.includes(t[0]) ? 3 : 6), f];
  }).filter(Boolean).sort((a, b) => a[0] - b[0] || a[1].n.localeCompare(b[1].n)).slice(0, 40).map(x => x[1]);
}
const portions = f => String(f.s || '').split('|').filter(Boolean).map(x => { const i = x.lastIndexOf(':'); return { l: x.slice(0, i), g: +x.slice(i + 1) }; }).filter(p => p.l && p.g > 0);
const unit = f => (f.u === 'ml' ? 'ml' : 'g');
const macro = (f, g) => ({ kcal: f.k * g / 100, protein: f.p * g / 100, carbs: f.c * g / 100, fat: f.f * g / 100 });
const r1 = x => Math.round((+x || 0) * 10) / 10;
const tot4 = m => `<div><b>${n0(m.kcal)}</b><small>kcal</small></div><div><b>${n0(m.protein)}</b><small>g eiwit</small></div><div><b>${n0(m.carbs)}</b><small>g KH</small></div><div><b>${n0(m.fat)}</b><small>g vet</small></div>`;
const sumOf = list => list.reduce((a, x) => ({ kcal: a.kcal + x.kcal, protein: a.protein + x.protein, carbs: a.carbs + x.carbs, fat: a.fat + x.fat }), { kcal: 0, protein: 0, carbs: 0, fat: 0 });
const nowTime = () => new Date().toTimeString().slice(0, 5);

// mandje: meerdere producten samen bewaren als één maaltijd
let lastQ = '';
function openFoodSheet(basket = []) {
  sheet(`<h2>Eten toevoegen</h2>
    <div id="bk" class="bk"></div>
    <input id="fq" class="search" type="search" placeholder="Zoek: kip, skyr, pistolet, pils…" autocomplete="off" value="${esc(lastQ)}">
    <div id="fr" class="results"></div>
    <div class="row2"><button class="btn ghost" id="fQuick">Snel kcal</button><button class="btn ghost" id="fOwn">+ Eigen product</button></div>`);
  const drawBasket = () => {
    const el = $('#bk');
    if (!basket.length) { el.innerHTML = ''; return; }
    const t = sumOf(basket);
    const name = basket.map(b => b.name).join(', ');
    el.innerHTML = `<ul class="items">${basket.map((b, i) => `<li><span>${esc(b.name)} <small>${r1(b.g)} ${b.u}</small></span><b>${n0(b.kcal)}</b><button class="x" data-bdel="${i}" aria-label="Verwijderen">✕</button></li>`).join('')}</ul>
      <div class="rvtot">${tot4(t)}</div>
      <input id="bName" class="title" value="${esc(name.length > 48 ? name.slice(0, 46) + '…' : name)}" aria-label="Naam van de maaltijd">
      <button class="btn acc" id="bSave">Bewaar maaltijd</button>`;
    el.querySelectorAll('[data-bdel]').forEach(b => b.onclick = () => { basket.splice(+b.dataset.bdel, 1); drawBasket(); });
    $('#bSave').onclick = () => {
      const t2 = sumOf(basket);
      addMeal({ name: $('#bName').value.trim() || name, ...t2, items: basket.map(b => ({ n: b.name, g: r1(b.g), u: b.u })), thumb: null, time: nowTime() });
      lastQ = ''; closeSheet();
    };
  };
  const drawResults = () => {
    const q = $('#fq').value; lastQ = q;
    const r = searchFoods(q);
    $('#fr').innerHTML = r.length
      ? r.map((f, i) => `<button class="fi" data-fi="${i}"><span>${esc(f.n)}${f.own ? ' <em>eigen</em>' : ''}</span><small>${n0(f.k)} kcal · ${r1(f.p)} g eiwit per 100 ${unit(f)}</small></button>`).join('')
      : `<p class="empty">${q.trim() ? 'Niets gevonden. Voeg het toe als eigen product (waarden van het etiket) of via Snel kcal.' : `Zoek in ${allFoods().length} producten. Je eigen producten verschijnen hier.`}</p>`;
    $('#fr').querySelectorAll('[data-fi]').forEach(b => b.onclick = () => openPortion(r[+b.dataset.fi], basket));
  };
  $('#fq').oninput = drawResults;
  $('#fQuick').onclick = () => openQuick(basket);
  $('#fOwn').onclick = () => openOwn(basket);
  drawBasket(); drawResults();
}
function openPortion(f, basket) {
  const ps = portions(f), u = unit(f);
  let base = ps[0]?.g || 100, cnt = 1;
  sheet(`<h2>${esc(f.n)}</h2>
    <p class="hint">Per 100 ${u}: ${n0(f.k)} kcal · ${r1(f.p)} g eiwit · ${r1(f.c)} g KH · ${r1(f.f)} g vet</p>
    <div class="seg wrap">${[...ps, { l: '100 ' + u, g: 100 }].map(p => `<button data-g="${p.g}">${esc(p.l)}${p.l === '100 ' + u ? '' : ` <small>${p.g} ${u}</small>`}</button>`).join('')}</div>
    <div class="qty"><button class="btn" id="cMin" aria-label="Minder">−</button><div><b id="cN">1</b><small>× portie</small></div><button class="btn" id="cPlus" aria-label="Meer">+</button></div>
    <label class="form qrow">Totaal<input id="pg" type="number" inputmode="decimal" min="0" step="any"><span>${u}</span></label>
    <div class="rvtot" id="pm"></div>
    <div class="row2"><button class="btn ghost" id="pBack">Terug</button><button class="btn acc" id="pAdd">Toevoegen</button></div>`);
  const g = () => Math.max(0, +$('#pg').value || 0);
  const upd = (fromInput) => {
    if (!fromInput) $('#pg').value = r1(base * cnt);
    $('#cN').textContent = r1(fromInput ? g() / base : cnt);
    $('#pm').innerHTML = tot4(macro(f, g()));
    document.querySelectorAll('[data-g]').forEach(b => b.classList.toggle('on', +b.dataset.g === base));
  };
  document.querySelectorAll('[data-g]').forEach(b => b.onclick = () => { base = +b.dataset.g; cnt = 1; upd(); });
  $('#cMin').onclick = () => { cnt = Math.max(0.5, r1(g() / base) - 0.5); upd(); };
  $('#cPlus').onclick = () => { cnt = r1(g() / base) + 0.5; upd(); };
  $('#pg').oninput = () => upd(true);
  $('#pBack').onclick = () => openFoodSheet(basket);
  $('#pAdd').onclick = () => { if (!g()) { toast('Geef een hoeveelheid in.'); return; } basket.push({ name: f.n, g: g(), u, ...macro(f, g()) }); lastQ = ''; openFoodSheet(basket); };
  upd();
}
function openQuick(basket) {
  sheet(`<h2>Snel kcal</h2>
    <div class="form col">
      <label>Wat<input id="qN" placeholder="bv. Restaurant: pasta"></label>
      <div class="grid2"><label>Kcal<input id="qK" type="number" inputmode="decimal"></label><label>Eiwit (g)<input id="qP" type="number" inputmode="decimal" placeholder="optioneel"></label>
      <label>KH (g)<input id="qC" type="number" inputmode="decimal" placeholder="optioneel"></label><label>Vet (g)<input id="qF" type="number" inputmode="decimal" placeholder="optioneel"></label></div>
    </div>
    <div class="row2"><button class="btn ghost" id="qBack">Terug</button><button class="btn acc" id="qAdd">Toevoegen</button></div>`);
  $('#qBack').onclick = () => openFoodSheet(basket);
  $('#qAdd').onclick = () => {
    const k = num($('#qK').value); if (!k) { toast('Vul minstens de kcal in.'); return; }
    basket.push({ name: $('#qN').value.trim() || 'Snel kcal', g: 1, u: 'portie', kcal: k, protein: num($('#qP').value), carbs: num($('#qC').value), fat: num($('#qF').value) });
    openFoodSheet(basket);
  };
}
function openOwn(basket) {
  sheet(`<h2>Eigen product</h2>
    <p class="hint">Neem de waarden per 100 g over van het etiket. Daarna vind je het altijd terug bij zoeken.</p>
    <div class="form col">
      <label>Naam<input id="oN" placeholder="bv. Proteïnebrood Delhaize"></label>
      <div class="grid2"><label>Kcal /100<input id="oK" type="number" inputmode="decimal"></label><label>Eiwit /100<input id="oP" type="number" inputmode="decimal"></label>
      <label>KH /100<input id="oC" type="number" inputmode="decimal"></label><label>Vet /100<input id="oF" type="number" inputmode="decimal"></label>
      <label>Eenheid<select id="oU"><option value="g">gram</option><option value="ml">ml</option></select></label><label>Portie (optioneel)<input id="oS" type="number" inputmode="decimal" placeholder="bv. 40"></label></div>
    </div>
    <div class="row2"><button class="btn ghost" id="oBack">Terug</button><button class="btn acc" id="oAdd">Bewaar product</button></div>`);
  $('#oBack').onclick = () => openFoodSheet(basket);
  $('#oAdd').onclick = () => {
    const n = $('#oN').value.trim(), k = num($('#oK').value);
    if (!n || !k) { toast('Vul minstens naam en kcal in.'); return; }
    const f = { n, k, p: num($('#oP').value), c: num($('#oC').value), f: num($('#oF').value), u: $('#oU').value, s: num($('#oS').value) ? 'portie:' + num($('#oS').value) : '' };
    S.foods = [f, ...S.foods.filter(x => norm(x.n) !== norm(n))]; save();
    openPortion({ ...f, own: true }, basket);
  };
}

// ---------- coach (lokaal) ----------
const IDEAS = [
  ['Skyr met blauwe bessen', [['Skyr natuur', 150], ['Blauwe bessen', 75]]],
  ['Platte kaas met banaan', [['Magere platte kaas', 250], ['Banaan', 120]]],
  ['Eiwitshake met melk', [['Whey proteïne (poeder)', 30], ['Melk halfvol', 250]]],
  ['Eiwitpudding', [['Eiwitpudding', 200]]],
  ['Griekse yoghurt 0% met granola', [['Griekse yoghurt 0%', 200], ['Granola', 30]]],
  ['Cottage cheese op 2 rijstwafels', [['Cottage cheese', 100], ['Rijstwafel', 16]]],
  ['Tonijn met yoghurt en tomaat', [['Tonijn in water (uitgelekt)', 120], ['Griekse yoghurt 0%', 50], ['Tomaat', 120]]],
  ['3 eieren met 2 sneetjes volkoren', [['Ei', 165], ['Volkorenbrood', 70]]],
  ['3 boterhammen met kipfilet', [['Volkorenbrood', 105], ['Kipfilet (beleg)', 45], ['Halvarine', 10]]],
  ['Kip, rijst en broccoli', [['Kipfilet (rauw gewicht)', 150], ['Rijst wit (gekookt)', 200], ['Broccoli', 150]]],
  ['Zalm, aardappelen en groenten', [['Zalm (rauw)', 125], ['Aardappelen (gekookt)', 200], ['Gemengde groenten', 200]]],
  ['Pasta met mager gehakt', [['Pasta (gekookt)', 200], ['Rundergehakt mager (rauw)', 125], ['Pastasaus (tomaat)', 125]]],
  ['Garnalen met couscous en paprika', [['Garnalen (gekookt)', 150], ['Couscous (gekookt)', 200], ['Paprika', 150]]],
  ['Proteïnereep', [['Proteïnereep (gemiddeld)', 60]]],
  ['Hummus met wortels', [['Hummus', 60], ['Wortel', 160]]],
  ['Handvol amandelen', [['Amandelen', 25]]],
].map(([name, parts]) => {
  const items = parts.map(([n, g]) => { const f = findFood(n); return f ? { name: f.n, g, u: unit(f), ...macro(f, g) } : null; });
  return items.every(Boolean) ? { name, items, ...sumOf(items) } : null;
}).filter(Boolean);
function coachLocal() {
  const t = totals(viewDay), g = S.settings, kLeft = g.kcal - t.kcal, pLeft = g.protein - t.protein;
  const late = viewDay === today() && new Date().getHours() >= 20;
  const cap = Math.min(Math.max(kLeft, 0) + 50, late ? 450 : 900);
  let pool = IDEAS.filter(x => x.kcal <= cap);
  if (!pool.length) pool = [...IDEAS].sort((a, b) => a.kcal - b.kcal).slice(0, 3);
  const target = Math.min(Math.max(kLeft, 150), late ? 400 : 700);
  pool.sort(pLeft > 10 ? (a, b) => b.protein / b.kcal - a.protein / a.kcal : (a, b) => Math.abs(a.kcal - target) - Math.abs(b.kcal - target));
  const picks = pool.slice(0, 3);
  let advice;
  if (kLeft <= 0) advice = `Je zit ${n0(-kLeft)} kcal boven je doel.` + (pLeft > 0 ? ` Eiwit mist nog ${n0(pLeft)} g: kies iets mager en eiwitrijk.` : ' Eiwit zit goed. Morgen gewoon verder, niet compenseren.');
  else if (pLeft <= 0) advice = `Nog ${n0(kLeft)} kcal over en je eiwitdoel is gehaald. Vul aan met wat je wil.`;
  else advice = `Nog ${n0(kLeft)} kcal en ${n0(pLeft)} g eiwit.` + (pLeft * 100 / kLeft > 7 ? ' Veel eiwit voor weinig kcal: ga voor mager zuivel, kip, vis of een shake.' : ' Dat past makkelijk in een normale maaltijd.');
  sheet(`<h2>💡 Rest van de dag</h2><p>${esc(advice)}</p>
    <div class="ideas">${picks.map((x, i) => `<button class="fi" data-idea="${i}"><span>${esc(x.name)}</span><small>${n0(x.kcal)} kcal · ${n0(x.protein)} g eiwit</small></button>`).join('')}</div>
    <small class="hint">Tik op een idee om het (aanpasbaar) toe te voegen.</small>
    <div class="row2">${S.settings.ai ? '<button class="btn ghost" id="cAi">✨ Vraag Claude</button>' : ''}<button class="btn" id="cOk">Sluiten</button></div>`);
  document.querySelectorAll('[data-idea]').forEach(b => b.onclick = () => { const x = picks[+b.dataset.idea]; openFoodSheet(x.items.map(it => ({ ...it }))); });
  $('#cOk').onclick = closeSheet;
  if ($('#cAi')) $('#cAi').onclick = coachAi;
}

async function openAiSheet() {
  sheet(`<h2>✨ Laat Claude schatten</h2>
    <p>Geen extra kosten, wel binnen je Claude-gebruikslimiet. Voor gewone producten is zoeken sneller en exacter.</p>
    <textarea id="aiT" rows="3" placeholder="Beschrijf wat je at, of geef extra uitleg bij je foto (bv. gebakken in olie)"></textarea>
    <label class="btn acc">📸 Foto van je bord<input id="aiPhoto" type="file" accept="image/*" hidden></label>
    <button class="btn" id="aiGo">Bereken uit tekst</button>`);
  $('#aiPhoto').onchange = async e => {
    const f = e.target.files[0], hint = $('#aiT').value.trim(); e.target.value = ''; if (!f) return;
    loading('Claude bekijkt je bord…');
    try { reviewMeal(await analyzePhoto(f, hint)); } catch (err) { sheet(`<h2>Mislukt</h2><p>${esc(err.message)}</p>`); }
  };
  $('#aiGo').onclick = async () => {
    const t = $('#aiT').value.trim(); if (!t) { toast('Beschrijf eerst wat je at.'); return; }
    loading('Even rekenen…');
    try { reviewMeal(await analyzeText(t)); } catch (err) { sheet(`<h2>Mislukt</h2><p>${esc(err.message)}</p>`); }
  };
}
async function coachAi() {
  const t = totals(viewDay), g = S.settings;
  loading('Even nadenken…');
  try {
    const raw = await ask(`Je bent een nuchtere sportvoedingscoach. Nederlands, kort, geen moraal. Concrete, makkelijk te halen opties (supermarkt, snel klaar, Belgisch). Waarden realistisch.

Het is ${new Date().toTimeString().slice(0, 5)}. Gegeten vandaag: ${t.kcal.toFixed(0)} kcal, ${t.protein.toFixed(0)} g eiwit. Doel: ${g.kcal} kcal, ${g.protein} g eiwit. Maaltijden: ${day(viewDay).meals.map(m => m.name).join(', ') || 'nog niets'}. Training vandaag: ${day(viewDay).workouts.map(w => w.type).join(', ') || 'geen'}. Geef in één of twee zinnen advies voor de rest van de dag en 3 opties die passen in wat er nog over is.

Antwoord met alleen JSON: {"advies": string, "opties": [{"naam": string, "kcal": number, "eiwit": number}]}`, { cache: false });
    const out = { advies: String(raw?.advies || ''), opties: (Array.isArray(raw?.opties) ? raw.opties : []).map(o => ({ naam: String(o.naam || ''), kcal: num(o.kcal), eiwit: num(o.eiwit) })) };
    sheet(`<h2>💡 Rest van de dag</h2><p>${esc(out.advies)}</p><ul class="items">${out.opties.map(o => `<li><span>${esc(o.naam)}</span><b>${n0(o.kcal)} · ${n0(o.eiwit)} g</b></li>`).join('')}</ul><button class="btn" id="cOk">Oké</button>`);
    $('#cOk').onclick = closeSheet;
  } catch (err) { sheet(`<h2>Mislukt</h2><p>${esc(err.message)}</p>`); }
}

// ---------- UI ----------
let tab = 'today', viewDay = today();
function render() {
  const app = $('#app');
  app.innerHTML = { today: viewToday, sport: viewSport, plan: viewPlan, progress: viewProgress, settings: viewSettings }[tab]();
  document.querySelectorAll('nav button').forEach(b => b.classList.toggle('on', b.dataset.tab === tab));
  bind[tab]?.();
}

function ring(val, goal, size = 168, stroke = 14, color = 'var(--acc)') {
  const r = (size - stroke) / 2, c = 2 * Math.PI * r, p = Math.min(1, goal ? val / goal : 0);
  const over = val > goal;
  return `<svg width="${size}" height="${size}" viewBox="0 0 ${size} ${size}" class="ring">
   <circle cx="${size / 2}" cy="${size / 2}" r="${r}" stroke="var(--track)" stroke-width="${stroke}" fill="none"/>
   <circle cx="${size / 2}" cy="${size / 2}" r="${r}" stroke="${over ? 'var(--warn)' : color}" stroke-width="${stroke}" fill="none" stroke-linecap="round"
     stroke-dasharray="${c}" stroke-dashoffset="${c * (1 - p)}" transform="rotate(-90 ${size / 2} ${size / 2})"/></svg>`;
}
function bar(label, val, goal, unit, cls = '') {
  const p = Math.min(100, goal ? (val / goal) * 100 : 0);
  return `<div class="bar ${cls}"><div class="bl"><span>${label}</span><b>${n0(val)}<small> / ${n0(goal)} ${unit}</small></b></div><div class="bt"><i style="width:${p}%"></i></div></div>`;
}

function header() {
  const ls = logStreak(), ts = trainStreak();
  return `${bannerText ? `<p class="banner" id="banner">${esc(bannerText)}</p>` : ''}<header class="hd">
    <div><h1>${viewDay === today() ? 'Vandaag' : DOWL[new Date(viewDay + 'T12:00').getDay()] + ' ' + viewDay.slice(8) + '/' + viewDay.slice(5, 7)}</h1>
      <div class="daynav"><button data-d="-1" aria-label="Vorige dag">‹</button><button data-d="0">vandaag</button><button data-d="1" aria-label="Volgende dag" ${viewDay >= today() ? 'disabled' : ''}>›</button></div></div>
    <div class="streaks">
      <div class="flame ${ls ? 'lit' : ''}" title="Dagen op rij gelogd"><span>🔥</span><b>${ls}</b><small>dagen</small></div>
      <div class="flame ${ts ? 'lit' : ''}" title="Weken op rij weekdoel gehaald"><span>💪</span><b>${ts}</b><small>weken</small></div>
    </div></header>`;
}

function viewToday() {
  const d = day(viewDay), t = totals(viewDay), g = S.settings;
  const left = g.kcal - t.kcal, pLeft = g.protein - t.protein;
  const ws = weekStart(today()), done = sessionsInWeek(ws);
  const planToday = S.plan.days.find(x => x.dow === new Date(viewDay + 'T12:00').getDay());
  return `${header()}
  <section class="card hero">
    <div class="rw">${ring(t.kcal, g.kcal)}<div class="rc"><b>${n0(Math.abs(left))}</b><span>${left >= 0 ? 'kcal over' : 'kcal te veel'}</span></div></div>
    <div class="macros">
      ${bar('Eiwit', t.protein, g.protein, 'g', 'p')}
      ${bar('Kcal', t.kcal, g.kcal, '')}
      <div class="mini"><span>KH ${n0(t.carbs)} g</span><span>Vet ${n0(t.fat)} g</span></div>
      ${pLeft > 0 && viewDay === today() ? `<p class="hint">Nog ${n0(pLeft)} g eiwit te gaan.</p>` : ''}
    </div>
  </section>
  <section class="add">
    <button id="addFood" class="big">🍽️ Eten toevoegen</button>
    <div class="row2"><button id="coach" class="btn">💡 Wat eet ik nog?</button>${g.ai ? '<button id="aiFood" class="btn">✨ Claude schatten</button>' : ''}</div>
  </section>
  ${S.recent.length ? `<section><h2>Snel opnieuw</h2><div class="chips">${S.recent.slice(0, 10).map((m, i) => `<button data-recent="${i}">${esc(m.name)} <small>${n0(m.kcal)}</small></button>`).join('')}</div></section>` : ''}
  <section><h2>Maaltijden <small>${d.meals.length}</small></h2>
    ${d.meals.length ? d.meals.map((m, i) => `<div class="meal" data-edit="${i}" role="button" tabindex="0">${m.thumb ? `<img src="${m.thumb}" alt="">` : '<span class="ph">🍽️</span>'}
      <div><b>${esc(m.name)}</b><small>${m.time} · ${n0(m.protein)} g eiwit · ${n0(m.carbs)} KH · ${n0(m.fat)} vet</small></div>
      <span class="kc">${n0(m.kcal)}</span><button class="x" data-del="${i}" aria-label="Verwijderen">✕</button></div>`).join('') : '<p class="empty">Nog niets gelogd. Tik op Eten toevoegen.</p>'}
  </section>
  <section class="card water"><div><h2>Water</h2><b>${(d.water / 1000).toFixed(2)} / ${(g.water / 1000).toFixed(1)} L</b></div>
    <div class="glasses">${Array.from({ length: Math.ceil(g.water / 250) }, (_, i) => `<i class="${i < d.water / 250 ? 'f' : ''}"></i>`).join('')}</div>
    <div class="row2"><button class="btn" data-w="-250">−</button><button class="btn acc" data-w="250">+ glas</button><button class="btn" data-w="500">+ fles</button></div></section>
  <section class="card"><h2>Training <small>${done}/${g.sessions} deze week</small></h2>
    ${planToday ? `<p class="plan-today"><span class="tag ${planToday.type}">${{ gym: 'Fitness', run: 'Lopen', sport: 'Sport', rest: 'Rust' }[planToday.type]}</span> ${esc(planToday.title)}</p>` : ''}
    <div class="sports">${g.sports.map(s => `<button class="sp ${d.workouts.some(w => w.type === s) ? 'on' : ''}" data-sport="${esc(s)}">${icon(s)}<span>${esc(s)}</span></button>`).join('')}</div>
    ${d.workouts.length ? `<ul class="wl">${d.workouts.map((w, i) => `<li>${icon(w.type)} ${esc(w.type)}${w.min ? ' · ' + w.min + ' min' : ''}${w.km ? ' · ' + w.km + ' km' : ''}<button class="x" data-wdel="${i}">✕</button></li>`).join('')}</ul>` : ''}
  </section>`;
}
const icon = s => ({ fitness: '🏋️', lopen: '🏃', voetbal: '⚽', fietsen: '🚴', zwemmen: '🏊', padel: '🎾', wandelen: '🚶' }[String(s).toLowerCase()] || '⚡');

function viewSport() {
  const g = S.settings, ws = weekStart(today());
  const weeks = Array.from({ length: 8 }, (_, i) => addDays(ws, -7 * (7 - i)));
  const counts = {}; let runKm = 0;
  Object.entries(S.days).forEach(([k, d]) => { if (k >= addDays(today(), -29)) d.workouts.forEach(w => { counts[w.type] = (counts[w.type] || 0) + 1; runKm += +w.km || 0; }); });
  return `${header()}
  <section class="card"><h2>Deze week</h2>
    <div class="week">${Array.from({ length: 7 }, (_, i) => { const k = addDays(ws, i), w = S.days[k]?.workouts || []; return `<div class="wd ${k === today() ? 'now' : ''} ${w.length ? 'done' : ''}"><small>${DOW[(i + 1) % 7]}</small><span>${w.length ? icon(w[0].type) : '·'}</span></div>`; }).join('')}</div>
    ${bar('Weekdoel', sessionsInWeek(ws), g.sessions, 'sessies', 'p')}
  </section>
  <section class="card"><h2>Laatste 8 weken</h2>
    <div class="cols">${weeks.map(w => { const n = sessionsInWeek(w); return `<div class="col ${n >= g.sessions ? 'hit' : ''}"><i style="height:${Math.min(100, (n / Math.max(g.sessions, 1)) * 100)}%"></i><small>${n}</small></div>`; }).join('')}</div>
  </section>
  <section class="card"><h2>Laatste 30 dagen</h2>
    <div class="stats">${Object.keys(counts).length ? Object.entries(counts).map(([k, v]) => `<div><span>${icon(k)}</span><b>${v}×</b><small>${esc(k)}</small></div>`).join('') : '<p class="empty">Nog geen trainingen.</p>'}${runKm ? `<div><span>📏</span><b>${runKm.toFixed(1)}</b><small>km gelopen</small></div>` : ''}</div>
  </section>
  <section class="card"><h2>Training toevoegen</h2>
    <div class="form">
      <select id="wType">${g.sports.map(s => `<option>${esc(s)}</option>`).join('')}</select>
      <input id="wMin" type="number" inputmode="numeric" placeholder="min (optioneel)">
      <input id="wKm" type="number" inputmode="decimal" step="0.1" placeholder="km (optioneel)">
      <input id="wDate" type="date" value="${viewDay}" max="${today()}">
      <button id="wAdd" class="btn acc">Toevoegen</button>
    </div></section>`;
}

function viewPlan() {
  const dowToday = new Date().getDay();
  const order = [1, 2, 3, 4, 5, 6, 0];
  const P = S.plan;
  return `<header class="hd"><div><h1>Schema</h1><p class="sub">${esc(P.title)}</p></div></header>
  ${order.map(dw => { const d = P.days.find(x => x.dow === dw); if (!d) return ''; const k = addDays(weekStart(today()), (dw + 6) % 7); const done = S.days[k]?.workouts.length;
    return `<details class="pd ${dw === dowToday ? 'now' : ''}" ${dw === dowToday ? 'open' : ''}>
     <summary><span class="dn">${DOW[dw]}</span><span class="tag ${d.type}">${{ gym: 'Fitness', run: 'Lopen', sport: 'Sport', rest: 'Rust' }[d.type]}</span><b>${esc(d.title)}</b>${done ? '<span class="ok">✓</span>' : ''}</summary>
     <ul>${d.items.map(it => `<li><span>${esc(it.name)}</span><small>${esc(it.detail)}</small></li>`).join('')}</ul>
     ${d.type !== 'rest' && dw === dowToday && !done ? `<button class="btn acc" data-plandone="${dw}">✓ Gedaan</button>` : ''}
    </details>`; }).join('')}
  <p class="note">${esc(P.note)}</p>
  <section class="card form col"><h2>Ander schema</h2>
    <label>Kies<select id="pPreset">${PRESETS.map((p, i) => `<option value="${i}" ${p.title === P.title ? 'selected' : ''}>${esc(p.title)}</option>`).join('')}</select></label>
    <button id="pUse" class="btn acc">Gebruik dit schema</button>
  </section>
  ${S.settings.ai ? `<section class="card"><h2>✨ Schema op maat (Claude)</h2>
    <div class="form col">
      <label>Doel<select id="pGoal"><option>Spiermassa opbouwen</option><option>Vet verliezen, kracht behouden</option><option>Algemeen fit en sterker</option><option>Sneller lopen (5 of 10 km)</option></select></label>
      <label>Dagen fitness per week<input id="pGym" type="number" min="0" max="6" value="4"></label>
      <label>Dagen lopen per week<input id="pRun" type="number" min="0" max="5" value="2"></label>
      <label>Andere sport (vaste dagen)<input id="pOther" placeholder="bv. voetbal op woensdag en zaterdag"></label>
      <label>Niveau<select id="pLvl"><option>Gevorderd (1+ jaar regelmatig)</option><option>Beginner</option><option>Ervaren (3+ jaar)</option></select></label>
      <label>Extra (blessures, materiaal, tijd)<input id="pExtra" placeholder="bv. max 60 min, knie gevoelig"></label>
      <button id="pGen" class="btn">Maak mijn schema</button>
    </div></section>` : ''}`;
}

function viewProgress() {
  const g = S.settings;
  const last7 = Array.from({ length: 7 }, (_, i) => addDays(today(), -6 + i));
  const logged = last7.filter(k => S.days[k]?.meals.length);
  const avg = f => logged.length ? logged.reduce((a, k) => a + totals(k)[f], 0) / logged.length : 0;
  const hitP = logged.filter(k => totals(k).protein >= g.protein * 0.9).length;
  const ws = [...S.weights].sort((a, b) => a.date < b.date ? -1 : 1).slice(-30);
  const cal = Array.from({ length: 35 }, (_, i) => addDays(weekStart(today()), -28 + i));
  return `<header class="hd"><div><h1>Voortgang</h1></div></header>
  <section class="card"><h2>Laatste 7 dagen</h2>
   <table class="tb"><tr><th></th><th>Gemiddeld</th><th>Doel</th></tr>
    <tr><td>Kcal</td><td>${n0(avg('kcal'))}</td><td>${n0(g.kcal)}</td></tr>
    <tr><td>Eiwit</td><td>${n0(avg('protein'))} g</td><td>${n0(g.protein)} g</td></tr>
    <tr><td>Eiwitdoel gehaald</td><td>${hitP} / ${logged.length} dagen</td><td></td></tr>
    <tr><td>Trainingen</td><td>${last7.filter(k => S.days[k]?.workouts.length).length}</td><td>${g.sessions}</td></tr></table>
   <div class="kbars">${last7.map(k => { const t = totals(k); return `<div><div class="kb"><i style="height:${Math.min(100, (t.kcal / (g.kcal * 1.3)) * 100)}%" class="${t.kcal > g.kcal * 1.1 ? 'over' : ''}"></i><b style="bottom:${(100 / 1.3).toFixed(1)}%"></b></div><small>${DOW[new Date(k + 'T12:00').getDay()]}</small></div>`; }).join('')}</div>
   <p class="hint">Stippellijn = je kcal-doel. Rood = meer dan 10% erboven.</p>
  </section>
  <section class="card"><h2>Kalender <small>🔥 gelogd · 💪 getraind</small></h2>
    <div class="cal">${['ma', 'di', 'wo', 'do', 'vr', 'za', 'zo'].map(x => `<small>${x}</small>`).join('')}${cal.map(k => { const d = S.days[k]; return `<div class="${k === today() ? 'now' : ''} ${k > today() ? 'fut' : ''} ${d?.meals.length ? 'm' : ''} ${d?.workouts.length ? 'w' : ''}">${k.slice(8)}</div>`; }).join('')}</div>
  </section>
  <section class="card"><h2>Gewicht</h2>
    ${ws.length > 1 ? sparkline(ws) : '<p class="empty">Weeg je 1 à 2 keer per week, altijd \'s ochtends nuchter. De trend telt, niet de dag.</p>'}
    <div class="form"><input id="kg" type="number" inputmode="decimal" step="0.1" placeholder="kg"><button id="kgAdd" class="btn acc">Bewaar</button></div>
    ${ws.length ? `<ul class="wl">${ws.slice(-5).reverse().map(w => `<li>${w.date.slice(8)}/${w.date.slice(5, 7)} · <b>${w.kg} kg</b><button class="x" data-kdel="${w.date}" aria-label="Verwijderen">✕</button></li>`).join('')}</ul>` : ''}
  </section>`;
}
function sparkline(ws) {
  const w = 320, h = 90, vals = ws.map(x => x.kg), mn = Math.min(...vals) - 0.5, mx = Math.max(...vals) + 0.5;
  const pts = ws.map((x, i) => [i / (ws.length - 1) * (w - 20) + 10, h - 10 - ((x.kg - mn) / (mx - mn)) * (h - 20)]);
  const diff = vals[vals.length - 1] - vals[0];
  return `<svg viewBox="0 0 ${w} ${h}" class="spark"><polyline points="${pts.map(p => p.join(',')).join(' ')}" fill="none" stroke="var(--acc)" stroke-width="3" stroke-linejoin="round" stroke-linecap="round"/>${pts.map(p => `<circle cx="${p[0]}" cy="${p[1]}" r="3" fill="var(--acc)"/>`).join('')}</svg>
  <p class="hint">${diff >= 0 ? '+' : ''}${diff.toFixed(1)} kg over ${ws.length} metingen.</p>`;
}

function viewSettings() {
  const g = S.settings;
  return `<header class="hd"><div><h1>Instellingen</h1></div></header>
  <section class="card form col">
    <h2>Dagdoelen</h2>
    <label>Kcal per dag<input id="sKcal" type="number" value="${g.kcal}"></label>
    <label>Eiwit per dag (g)<input id="sProt" type="number" value="${g.protein}"></label>
    <label>Water per dag (ml)<input id="sWater" type="number" step="250" value="${g.water}"></label>
    <label>Trainingen per week<input id="sSess" type="number" min="1" max="14" value="${g.sessions}"></label>
    <label>Sporten (komma-gescheiden)<input id="sSports" value="${esc(g.sports.join(', '))}"></label>
  </section>
  <section class="card form col">
    <h2>Doelen berekenen</h2>
    <div class="grid2">
      <label>Gewicht (kg)<input id="cW" type="number" step="0.1"></label>
      <label>Lengte (cm)<input id="cH" type="number"></label>
      <label>Leeftijd<input id="cA" type="number"></label>
      <label>Geslacht<select id="cS"><option value="m">Man</option><option value="v">Vrouw</option></select></label>
    </div>
    <label>Activiteit<select id="cAct"><option value="1.375">3 keer sporten per week</option><option value="1.55" selected>4-5 keer sporten per week</option><option value="1.725">6+ keer of fysieke job</option></select></label>
    <label>Doel<select id="cGoal"><option value="0">Gewicht behouden</option><option value="-400">Vet verliezen (−400 kcal)</option><option value="250">Lean bulk (+250 kcal)</option></select></label>
    <button id="calc" class="btn">Bereken en vul in</button>
    <small>Mifflin-St Jeor × activiteit. Eiwit: 1.8 g per kg. Een startpunt: na 2 weken bijsturen op je gewichtstrend.</small>
  </section>
  ${STANDALONE ? '' : `<section class="card form col">
    <h2>Claude</h2>
    <label class="tg"><input type="checkbox" id="sAi" ${g.ai ? 'checked' : ''}><span>Claude-functies tonen (foto of tekst schatten, schema op maat)</span></label>
    <label>Nauwkeurigheid<select id="sTier"><option value="default" ${g.tier !== 'complex' ? 'selected' : ''}>Standaard (snel, spaart je limiet)</option><option value="complex" ${g.tier === 'complex' ? 'selected' : ''}>Nauwkeurigst (trager, verbruikt meer)</option></select></label>
    <small>Alles behalve de ✨-functies werkt zonder Claude. De ✨-functies lopen via je eigen Claude-abonnement: geen extra kosten, wel binnen je gewone gebruikslimiet.</small>
  </section>`}
  <section class="card"><h2>Eigen producten <small>${S.foods.length}</small></h2>
    ${S.foods.length ? `<ul class="wl">${S.foods.map((f, i) => `<li>${esc(f.n)} · ${n0(f.k)} kcal/100 ${unit(f)}<button class="x" data-fdel="${i}" aria-label="Verwijderen">✕</button></li>`).join('')}</ul>` : '<p class="empty">Voeg producten toe via Eten toevoegen → Eigen product.</p>'}
  </section>
  <section class="card form col">
    <h2>Back-up</h2>
    <button id="exp" class="btn">Kopieer alles (JSON)</button>
    <button id="imp" class="btn ghost">Plak een back-up</button>
    <small>${mode === 'db' ? 'Je gegevens staan privé in je Claude-account: enkel jij ziet ze, op elk toestel.' : 'Je gegevens staan enkel op deze gsm. Kopieer af en toe een back-up naar een notitie, zeker voor je van gsm wisselt.'}</small>
  </section>`;
}

// ---------- sheets ----------
function sheet(html) {
  const s = $('#sheet'); s.innerHTML = `<div class="sh"><button class="shx" aria-label="Sluiten">✕</button>${html}</div>`; s.classList.add('on');
  s.querySelector('.shx').onclick = closeSheet;
  s.onclick = e => { if (e.target === s) closeSheet(); };
  return s;
}
function closeSheet() { $('#sheet').classList.remove('on'); }

function reviewMeal(res) {
  if (!res.items.length) { sheet(`<h2>Geen eten herkend</h2><p>${esc(res.note)}</p><button class="btn" onclick="document.getElementById('sheet').classList.remove('on')">Oké</button>`); return; }
  let mult = 1;
  const draw = () => {
    const sum = f => res.items.reduce((a, it) => a + it[f], 0) * mult;
    const s = sheet(`
      ${res.thumb ? `<img class="rv" src="${res.thumb}" alt="">` : ''}
      <input id="mName" class="title" value="${esc(res.title)}">
      <div class="rvtot"><div><b>${n0(sum('kcal'))}</b><small>kcal</small></div><div><b>${n0(sum('protein'))}</b><small>g eiwit</small></div><div><b>${n0(sum('carbs'))}</b><small>g KH</small></div><div><b>${n0(sum('fat'))}</b><small>g vet</small></div></div>
      <div class="seg">${[0.5, 0.75, 1, 1.25, 1.5, 2].map(m => `<button data-m="${m}" class="${m === mult ? 'on' : ''}">${m}×</button>`).join('')}</div>
      <ul class="items">${res.items.map((it, i) => `<li><span>${esc(it.name)} <small>${n0(it.grams * mult)} g</small></span><b>${n0(it.kcal * mult)}</b><button class="x" data-rm="${i}">✕</button></li>`).join('')}</ul>
      <p class="conf ${res.confidence}">Zekerheid: ${res.confidence}${res.note ? ' · ' + esc(res.note) : ''}</p>
      <div class="row2"><button class="btn ghost" id="mCancel">Annuleer</button><button class="btn acc" id="mSave">Bewaar</button></div>`);
    s.querySelectorAll('[data-m]').forEach(b => b.onclick = () => { mult = +b.dataset.m; draw(); });
    s.querySelectorAll('[data-rm]').forEach(b => b.onclick = () => { res.items.splice(+b.dataset.rm, 1); res.items.length ? draw() : closeSheet(); });
    $('#mCancel').onclick = closeSheet;
    $('#mSave').onclick = () => {
      const m = { name: $('#mName').value.trim() || res.title, kcal: sum('kcal'), protein: sum('protein'), carbs: sum('carbs'), fat: sum('fat'), thumb: res.thumb || null, time: new Date().toTimeString().slice(0, 5) };
      addMeal(m); closeSheet();
    };
  };
  draw();
}
function editMeal(k, i) {
  const m = day(k).meals[i]; if (!m) return;
  const base = { kcal: m.kcal, protein: m.protein, carbs: m.carbs, fat: m.fat };
  sheet(`<h2>Maaltijd aanpassen</h2>
    <input id="eN" class="title" value="${esc(m.name)}" aria-label="Naam">
    ${m.items?.length ? `<p class="hint">${esc(m.items.map(x => `${x.n} ${x.u === 'portie' ? '' : x.g + ' ' + x.u}`.trim()).join(', '))}</p>` : ''}
    <div class="seg">${[0.5, 0.75, 1, 1.25, 1.5, 2].map(x => `<button data-em="${x}" class="${x === 1 ? 'on' : ''}">${x}×</button>`).join('')}</div>
    <div class="form col"><div class="grid2">
      <label>Kcal<input id="eK" type="number" inputmode="decimal" value="${r1(m.kcal)}"></label><label>Eiwit (g)<input id="eP" type="number" inputmode="decimal" value="${r1(m.protein)}"></label>
      <label>KH (g)<input id="eC" type="number" inputmode="decimal" value="${r1(m.carbs)}"></label><label>Vet (g)<input id="eF" type="number" inputmode="decimal" value="${r1(m.fat)}"></label>
      <label>Tijd<input id="eT" type="time" value="${esc(m.time || '')}"></label></div></div>
    <div class="row2"><button class="btn ghost" id="eDel">Verwijder</button><button class="btn acc" id="eSave">Bewaar</button></div>`);
  document.querySelectorAll('[data-em]').forEach(b => b.onclick = () => {
    const x = +b.dataset.em;
    $('#eK').value = r1(base.kcal * x); $('#eP').value = r1(base.protein * x); $('#eC').value = r1(base.carbs * x); $('#eF').value = r1(base.fat * x);
    document.querySelectorAll('[data-em]').forEach(o => o.classList.toggle('on', o === b));
  });
  $('#eDel').onclick = () => { const [rm] = day(k).meals.splice(i, 1); save(); closeSheet(); render(); toast(`${rm.name} verwijderd`, () => { day(k).meals.splice(i, 0, rm); save(); render(); }); };
  $('#eSave').onclick = () => {
    Object.assign(m, { name: $('#eN').value.trim() || m.name, kcal: num($('#eK').value), protein: num($('#eP').value), carbs: num($('#eC').value), fat: num($('#eF').value), time: $('#eT').value || m.time });
    save(); closeSheet(); render(); toast('Aangepast.');
  };
}
function addMeal(m) {
  const wasStreak = logStreak();
  day(viewDay).meals.push(m);
  S.recent = [{ name: m.name, kcal: m.kcal, protein: m.protein, carbs: m.carbs, fat: m.fat, thumb: m.thumb }, ...S.recent.filter(r => r.name.toLowerCase() !== m.name.toLowerCase())].slice(0, 20);
  save(); buzz(); render();
  const now = logStreak();
  toast(now > wasStreak ? `🔥 ${now} ${now === 1 ? 'dag' : 'dagen'} op rij!` : `${m.name}: ${n0(m.kcal)} kcal, ${n0(m.protein)} g eiwit`);
}
function loading(text) { sheet(`<div class="load"><div class="spin"></div><p>${text}</p></div>`); }

function addWorkout(type, extra = {}, k = viewDay) {
  const ws = weekStart(today()), before = sessionsInWeek(ws);
  day(k).workouts.push({ type, ...extra });
  save(); buzz(); render();
  const after = sessionsInWeek(ws);
  toast(after >= S.settings.sessions && before < S.settings.sessions ? `💪 Weekdoel gehaald: ${after}/${S.settings.sessions}!` : `${icon(type)} ${type} gelogd · ${after}/${S.settings.sessions} deze week`);
}

// ---------- events ----------
const bind = {
  today() {
    bindHeader();
    $('#addFood').onclick = () => openFoodSheet([]);
    if ($('#aiFood')) $('#aiFood').onclick = openAiSheet;
    $('#coach').onclick = coachLocal;
    document.querySelectorAll('[data-recent]').forEach(b => b.onclick = () => { const r = S.recent[+b.dataset.recent]; addMeal({ ...r, time: new Date().toTimeString().slice(0, 5) }); });
    document.querySelectorAll('[data-edit]').forEach(el => el.onclick = e => { if (!e.target.closest('.x')) editMeal(viewDay, +el.dataset.edit); });
    document.querySelectorAll('[data-del]').forEach(b => b.onclick = () => { const k = viewDay, i = +b.dataset.del, [m] = day(k).meals.splice(i, 1); save(); render(); toast(`${m.name} verwijderd`, () => { day(k).meals.splice(i, 0, m); save(); render(); }); });
    document.querySelectorAll('[data-w]').forEach(b => b.onclick = () => { const d = day(viewDay); d.water = Math.max(0, d.water + +b.dataset.w); save(); buzz(); render(); });
    document.querySelectorAll('[data-sport]').forEach(b => b.onclick = () => {
      const t = b.dataset.sport;
      if (day(viewDay).workouts.some(w => w.type === t)) { toast(`${t} staat al genoteerd vandaag.`); return; }
      if (/lopen|fietsen|zwemmen|wandelen/i.test(t)) {
        sheet(`<h2>${icon(t)} ${esc(t)}</h2><div class="form"><input id="rKm" type="number" inputmode="decimal" step="0.1" placeholder="km"><input id="rMin" type="number" inputmode="numeric" placeholder="min"></div><button class="btn acc" id="rOk">Bewaar</button><button class="btn ghost" id="rSkip">Gewoon aanduiden</button>`);
        $('#rOk').onclick = () => { closeSheet(); addWorkout(t, { km: +$('#rKm').value || undefined, min: +$('#rMin').value || undefined }); };
        $('#rSkip').onclick = () => { closeSheet(); addWorkout(t); };
      } else addWorkout(t);
    });
    document.querySelectorAll('[data-wdel]').forEach(b => b.onclick = () => { const k = viewDay, i = +b.dataset.wdel, [w] = day(k).workouts.splice(i, 1); save(); render(); toast(`${w.type} verwijderd`, () => { day(k).workouts.splice(i, 0, w); save(); render(); }); });
  },
  sport() {
    bindHeader();
    $('#wAdd').onclick = () => { const k = $('#wDate').value || today(); addWorkout($('#wType').value, { min: +$('#wMin').value || undefined, km: +$('#wKm').value || undefined }, k); };
  },
  plan() {
    document.querySelectorAll('[data-plandone]').forEach(b => b.onclick = () => { const d = S.plan.days.find(x => x.dow === +b.dataset.plandone); addWorkout({ gym: 'Fitness', run: 'Lopen' }[d.type] || d.title, {}, today()); });
    $('#pUse').onclick = () => { const old = S.plan; S.plan = clone(PRESETS[+$('#pPreset').value]); save(); render(); scrollTo(0, 0); toast('Schema aangepast', () => { S.plan = old; save(); render(); }); };
    if ($('#pGen')) $('#pGen').onclick = async () => {
      loading('Claude maakt je schema…');
      try {
        S.plan = cleanPlan(await ask(`Je bent een ervaren strength & conditioning coach. Je maakt een weekschema (7 dagen) dat fitness en lopen combineert zonder dat ze elkaar saboteren: zware beendagen niet vlak voor intervallen, minstens één rustdag. Fitness: oefening met sets × reps of tijd, 5-7 oefeningen, compound eerst. Lopen: duur en intensiteit (praattempo, tempo, intervallen). Nederlands, korte details. note: 1-2 zinnen over progressie.

Doel: ${$('#pGoal').value}. Fitness: ${$('#pGym').value} dagen. Lopen: ${$('#pRun').value} dagen. Andere sport: ${$('#pOther').value || 'geen'}. Niveau: ${$('#pLvl').value}. Extra: ${$('#pExtra').value || 'geen'}.

${PLAN_FORMAT}`, { cache: false }));
        save(); closeSheet(); render(); toast('Nieuw schema klaar.');
      } catch (err) { sheet(`<h2>Mislukt</h2><p>${esc(err.message)}</p>`); }
    };
  },
  progress() {
    document.querySelectorAll('[data-kdel]').forEach(b => b.onclick = () => { const d = b.dataset.kdel, old = S.weights.find(w => w.date === d); S.weights = S.weights.filter(w => w.date !== d); save(); render(); toast('Meting verwijderd', () => { S.weights.push(old); save(); render(); }); });
    $('#kgAdd').onclick = () => { const kg = +$('#kg').value; if (!kg) return; S.weights = S.weights.filter(w => w.date !== today()); S.weights.push({ date: today(), kg }); save(); render(); toast('Gewicht bewaard.'); };
  },
  settings() {
    const g = S.settings;
    const num = (id, f) => $(id).onchange = e => { const v = +e.target.value; if (v > 0) { g[f] = v; save(); } };
    num('#sKcal', 'kcal'); num('#sProt', 'protein'); num('#sWater', 'water'); num('#sSess', 'sessions');
    $('#sSports').onchange = e => { g.sports = e.target.value.split(',').map(s => s.trim()).filter(Boolean); save(); };
    if ($('#sTier')) $('#sTier').onchange = e => { g.tier = e.target.value; save(); };
    if ($('#sAi')) $('#sAi').onchange = e => { g.ai = e.target.checked; save(); };
    document.querySelectorAll('[data-fdel]').forEach(b => b.onclick = () => { const i = +b.dataset.fdel, [f] = S.foods.splice(i, 1); save(); render(); toast(`${f.n} verwijderd`, () => { S.foods.splice(i, 0, f); save(); render(); }); });
    $('#calc').onclick = () => {
      const w = +$('#cW').value, h = +$('#cH').value, a = +$('#cA').value;
      if (!w || !h || !a) { toast('Vul gewicht, lengte en leeftijd in.'); return; }
      const bmr = 10 * w + 6.25 * h - 5 * a + ($('#cS').value === 'm' ? 5 : -161);
      g.kcal = Math.round((bmr * +$('#cAct').value + +$('#cGoal').value) / 10) * 10;
      g.protein = Math.round(w * 1.8 / 5) * 5;
      save(); render(); toast(`Doel: ${n0(g.kcal)} kcal, ${g.protein} g eiwit.`);
    };
    $('#exp').onclick = async () => { try { await navigator.clipboard.writeText(JSON.stringify(S)); toast('Back-up gekopieerd. Plak ze in een notitie of mail aan jezelf.'); } catch { sheet(`<h2>Kopieer deze tekst</h2><textarea rows="8" readonly>${esc(JSON.stringify(S))}</textarea>`); } };
    $('#imp').onclick = () => {
      sheet(`<h2>Back-up terugzetten</h2><textarea id="impT" rows="6" placeholder="Plak hier je back-up"></textarea><button class="btn acc" id="impGo">Terugzetten</button><small>Dagen uit de back-up vervangen dezelfde dagen hier. Instellingen, schema en gewicht worden overschreven.</small>`);
      $('#impGo').onclick = () => { try { const v = JSON.parse($('#impT').value); if (!v.days) throw 0; S = { ...S, ...v, days: { ...S.days, ...v.days }, foods: Array.isArray(v.foods) ? v.foods : S.foods, settings: { ...DEFAULTS, ...(v.settings || {}) } }; save(); closeSheet(); render(); toast('Back-up teruggezet.'); } catch { toast('Ongeldige back-up.'); } };
    };
  },
};
function bindHeader() {
  document.querySelectorAll('.daynav button').forEach(b => b.onclick = () => { const d = +b.dataset.d; viewDay = d ? addDays(viewDay, d) : today(); if (viewDay > today()) viewDay = today(); render(); });
}

// ---------- start ----------
document.querySelectorAll('nav button').forEach(b => b.onclick = () => { tab = b.dataset.tab; closeSheet(); render(); scrollTo(0, 0); });
document.addEventListener('visibilitychange', () => { if (!document.hidden && viewDay !== today() && tab === 'today') { viewDay = today(); render(); } if (document.hidden) flush(); });
load().then(() => { render(); if (location.hash === '#eten') openFoodSheet([]); });
if (STANDALONE && 'serviceWorker' in navigator && location.protocol === 'https:') navigator.serviceWorker.register('sw.js').catch(() => {});
window.__fuel = { get S() { return S; }, get mode() { return mode; } }; // voor tests
}
