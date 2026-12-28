/* Vroom! — main app: screens and games. */
const app = document.getElementById('app');

// ---------- state ----------
const LANGS = [
  { id: 'es', flag: '🇪🇸', code: 'es-ES' },
  { id: 'fr', flag: '🇫🇷', code: 'fr-FR' },
  { id: 'en', flag: '🇬🇧', code: 'en-GB' },
];
const S = {
  lang: localStorage.getItem('vroom.lang') || 'es',
  stars: +localStorage.getItem('vroom.stars') || 0,
  level: localStorage.getItem('vroom.level') || 'easy',
  name: localStorage.getItem('vroom.name') || '',
  realistic: localStorage.getItem('vroom.realistic') === '1',
  second: localStorage.getItem('vroom.second') !== '0',
  cat: 'all',
  paint: {}, // coloured vehicles: id → { c: { shape number: colour }, done: in the garage }
};
try { S.paint = JSON.parse(localStorage.getItem('vroom.paint')) || {}; } catch { /* start again with blank sheets */ }
const save = () => {
  localStorage.setItem('vroom.lang', S.lang);
  localStorage.setItem('vroom.stars', S.stars);
  localStorage.setItem('vroom.level', S.level);
  localStorage.setItem('vroom.name', S.name);
  localStorage.setItem('vroom.realistic', S.realistic ? '1' : '0');
  localStorage.setItem('vroom.second', S.second ? '1' : '0');
};

const t = (k, lang = S.lang) => TXT[k][lang];
const cap = (s) => s.charAt(0).toUpperCase() + s.slice(1);
const vName = (v, lang = S.lang) => v.name[lang];
const pName = (p, lang = S.lang) => PARTS[p][lang];
// greet and congratulate the child by name when one is set in the settings
const named = (key, lang = S.lang) => (S.name.trim() ? t(key + 'Name', lang).replace('{name}', S.name.trim()) : t(key, lang));
const hello = () => named('hello');
const bravo = () => named('bravo');
// the text of a question with a vehicle in it; one from a photo has its own name ("my car"), so no English "the"
const vText = (key, v, lang = S.lang) => (v.photo ? t(key, lang).replace('the {n}', '{n}') : t(key, lang)).replace('{n}', vName(v, lang));
// what kind of vehicle it is: for one from a photo, the one it looks like
const kind = (v) => v.like || v.id;
const whereText = (name, plural, lang = S.lang) => t(plural ? 'wherePl' : 'where', lang).replace('{n}', name);

// ---------- speech ----------
let voices = [];
if ('speechSynthesis' in window) {
  const load = () => (voices = speechSynthesis.getVoices());
  load();
  speechSynthesis.onvoiceschanged = load;
}
// the family's recording of this exact text, if there is one (Settings → Your voices)
const PHRASES = { hello: '👋', bravo: '👏', again: '💪' };
const phrase = (k, lang = S.lang) => (k === 'again' ? t(k, lang) : named(k, lang));
function clipFor(text, lang) {
  const v = VEHICLES.find((x) => cap(vName(x, lang)) === text);
  const k = v ? v.id : Object.keys(PHRASES).filter((p) => phrase(p, lang) === text).map((p) => 'say-' + p)[0];
  return k && Voices.get(`${lang}.${k}`);
}
// a new phrase cuts the current one; queued phrases wait their turn, in order
let talk = null, talkStart = null; // talk: what is being said now, and what waits
function hush() {
  clearTimeout(talkStart);
  talkStart = null;
  if (!talk) return;
  clearTimeout(talk.guard);
  talk.stopClip?.();
  window.speechSynthesis?.cancel();
  talk = null;
}
function say(text, lang = S.lang, queue = false) {
  if (Play.asleep) return; // shh
  talkNow(text, lang, queue);
}
function talkNow(text, lang, queue = false) {
  if (queue && talk) { talk.list.push([text, lang]); return; }
  hush();
  talk = { list: [[text, lang]] };
  talkStart = setTimeout(() => { talkStart = null; sayNext(talk); }, 60);
}
function sayNext(me) {
  if (talk !== me) return;
  clearTimeout(me.guard);
  me.stopClip = null;
  if (!me.list.length) { talk = null; return; }
  const [text, lang] = me.list.shift();
  let over = false;
  const done = () => { if (!over) { over = true; sayNext(me); } };
  const speak = () => {
    if (over || talk !== me) return;
    if (!('speechSynthesis' in window)) return done();
    const code = LANGS.find((l) => l.id === lang).code;
    const u = (me.u = new SpeechSynthesisUtterance(text)); // kept, or Chrome may forget to say it ended
    u.lang = code;
    u.voice =
      voices.find((v) => v.lang.replace('_', '-') === code) ||
      voices.find((v) => v.lang.toLowerCase().startsWith(lang)) || null;
    u.rate = 0.85;
    u.pitch = 1.15;
    u.onend = u.onerror = done;
    speechSynthesis.speak(u);
  };
  me.guard = setTimeout(done, 4000 + text.length * 150); // in case the browser never says it has finished
  const clip = clipFor(text, lang);
  if (!clip) return speak();
  clearTimeout(me.guard);
  me.guard = setTimeout(done, 12000);
  Voices.decoded(clip).then((a) => { if (!over && talk === me) me.stopClip = Sound.clip(a, done); }).catch(speak);
}

// a name, then the same name in the second language (unless it is the same word, like a photo's own name)
const SECOND = { es: 'fr', fr: 'es', en: 'es' };
function sayBoth(name, queue = false) {
  say(cap(name(S.lang)), S.lang, queue);
  const l = SECOND[S.lang];
  if (S.second && name(l) !== name(S.lang)) say(cap(name(l)), l, true);
}
const sayName = (v, queue) => sayBoth((l) => vName(v, l), queue);
const sayPart = (p, queue) => sayBoth((l) => pName(p, l), queue);
// a question: in the chosen language, then in the second one
const sayQ = (q, queue) => sayBoth(q, queue);
const sayBravo = (queue) => sayBoth((l) => named('bravo', l), queue);

// ---------- play time ----------
const isNight = (h = new Date().getHours()) => h >= 20 || h < 7;
// Only counts while a game is on screen (not in the settings). When it is over the vehicles sleep;
// 30 minutes without playing, or a grown-up, wakes them up. Closing the page does not start it again.
const Play = {
  CHOICES: [0, 15, 30, 60], // minutes; 0 = no limit (any other number can be typed in)
  MAX: 600,
  REST: 30 * 60e3,
  limit: +(localStorage.getItem('vroom.minutes') ?? 60),
  used: +localStorage.getItem('vroom.used') || 0, // seconds
  last: +localStorage.getItem('vroom.last') || 0, // when the child last played
  asleep: false,
  save() {
    localStorage.setItem('vroom.minutes', this.limit);
    localStorage.setItem('vroom.used', this.used);
    localStorage.setItem('vroom.last', this.last);
  },
  setLimit(min) { this.limit = min; this.used = 0; this.save(); },
  more(min) { this.used = (this.limit - min) * 60; this.last = Date.now(); this.save(); this.wake(); },
  check() { // rested enough? or is it time to sleep?
    const now = Date.now();
    if (this.last > now) this.last = now; // the clock was changed
    if (now - this.last >= this.REST) this.used = 0;
    const over = this.limit > 0 && this.used >= this.limit * 60;
    if (over && !this.asleep) night();
    else if (!over && this.asleep) this.wake();
  },
  tick() {
    if (document.hidden) return;
    this.check();
    if (this.asleep || !this.limit || app.classList.contains('settings') || app.classList.contains('voices') || app.classList.contains('photo')) return;
    this.used++;
    this.last = Date.now();
    this.save();
    if (this.used === (this.limit - 1) * 60) say(t(isNight() ? 'sleepSoon' : 'restSoon'), S.lang, true);
  },
  wake() {
    this.asleep = false;
    hush();
    document.querySelector('.night')?.remove();
  },
};
if (!(Play.limit >= 0 && Play.limit <= Play.MAX)) Play.limit = 60;

// play time is over: by night the vehicles sleep under the moon, by day they rest in the sun; a padlock for the grown-ups
function night() {
  go(home);
  hush();
  Play.asleep = true;
  Play.save();
  document.querySelector('.gate')?.remove();
  const el = document.createElement('div');
  const dark = isNight();
  el.className = dark ? 'night' : 'night day';
  el.innerHTML = `${!dark ? '<u style="left:8%;top:12%">☁️</u><u style="right:10%;top:22%">☁️</u>' : [...Array(24)].map(() => `<i style="left:${Math.random() * 100}%;top:${Math.random() * 60}%;animation-delay:${Math.random() * 3}s">✦</i>`).join('')}
    <span class="moon">${dark ? '🌙' : '☀️'}</span>
    <div class="sleepers">${VEHICLES.filter((v) => v.mine).slice(0, 3).map((v, k) => `<div><em style="animation-delay:${k * 0.7}s">${dark ? '💤' : '😌'}</em>${svgOf(v)}</div>`).join('')}</div>
    <button class="btn lock" aria-label="${t('grownUps')}">🔒</button>
    <div class="more hidden"><button class="btn" data-more="5">+5 min</button><button class="btn" data-more="15">+15 min</button></div>`;
  document.body.appendChild(el);
  const tell = () => talkNow(named(dark ? 'sleep' : 'rest'), S.lang);
  el.querySelector('.sleepers').onclick = tell;
  el.querySelector('.lock').onclick = () => gate(() => {
    el.querySelector('.lock').classList.add('hidden');
    el.querySelector('.more').classList.remove('hidden');
  });
  el.querySelectorAll('[data-more]').forEach((b) => (b.onclick = () => Play.more(+b.dataset.more)));
  setTimeout(() => { if (Play.asleep && el.isConnected) tell(); }, 800);
}

// big number keys over the screen; onKey(key, close) gets each one
function keypad(title, keys, onKey) {
  const el = document.createElement('div');
  el.className = 'gate';
  el.innerHTML = `<div class="gbox"><b>${title}</b><p></p><div class="keys">${keys.map((k) => `<button class="btn" data-k="${k}">${k}</button>`).join('')}</div></div>`;
  document.body.appendChild(el);
  el.onclick = (e) => { if (e.target === el) el.remove(); };
  el.querySelectorAll('[data-k]').forEach((x) => (x.onclick = () => onKey(x.dataset.k, () => el.remove())));
  return (text) => { el.querySelector('p').textContent = text; };
}
// a sum that a small child cannot do
function gate(onOk, title = `🔒 ${t('grownUps')}`) {
  const rnd = () => 4 + Math.floor(Math.random() * 6);
  let a, b, typed;
  const show = keypad(title, [1, 2, 3, 4, 5, 6, 7, 8, 9, '✖', 0, '⌫'], (k, close) => {
    if (k === '✖') return close();
    typed = k === '⌫' ? typed.slice(0, -1) : typed + k;
    draw();
    if (typed.length < 2) return;
    if (+typed === a * b) { close(); onOk(); } else { Sound.play('oops'); ask(); }
  });
  const draw = () => show(`${a} × ${b} = ${typed.padEnd(2, '_')}`);
  const ask = () => { a = rnd(); b = rnd(); typed = ''; draw(); };
  ask();
}
// any number of minutes
function askMinutes(onOk) {
  let typed = '';
  const show = keypad(`⏰ ${t('playTime')}`, [1, 2, 3, 4, 5, 6, 7, 8, 9, '⌫', 0, '✔'], (k, close) => {
    if (k === '✔') { if (+typed) { close(); onOk(Math.min(+typed, Play.MAX)); } return; }
    typed = k === '⌫' ? typed.slice(0, -1) : (typed + k).slice(0, 3);
    draw();
  });
  const draw = () => show(`${typed || '__'} min`);
  draw();
}

// ---------- small UI helpers ----------
const svgOf = (v, cls = '', viewBox = '0 0 400 300') => v.fine
  ? `<svg class="veh fine ${cls}" viewBox="${viewBox}" preserveAspectRatio="xMidYMid meet" stroke-linejoin="round" stroke-linecap="round">${fineSvg(v)}</svg>`
  : S.realistic
  ? `<svg class="veh real ${cls}" viewBox="${viewBox}" preserveAspectRatio="xMidYMid meet" stroke="#2b2b2b" stroke-width="4" stroke-linejoin="round" stroke-linecap="round">${realSvg(v)}</svg>`
  : `<svg class="veh ${cls}" viewBox="${viewBox}" preserveAspectRatio="xMidYMid meet" stroke="#2b2b2b" stroke-width="4" stroke-linejoin="round" stroke-linecap="round">${v.svg}</svg>`;

// ---------- realistic vehicles (Settings): gradients instead of flat colours ----------
// Every gradient lives once in a hidden <svg> and is shared by all pictures (fill="url(#id)").
const FX = (() => {
  document.body.insertAdjacentHTML('beforeend', '<svg id="fx" width="0" height="0" style="position:absolute" aria-hidden="true"><defs></defs></svg>');
  return document.querySelector('#fx defs');
})();
const madeGrad = new Set();
const rgb = (hex) => {
  let h = hex.slice(1);
  if (h.length === 3) h = [...h].map((c) => c + c).join('');
  return [0, 2, 4].map((i) => parseInt(h.substr(i, 2), 16));
};
const mix = (c, to, f) => `rgb(${c.map((x, i) => Math.round(x + (to[i] - x) * f)).join(',')})`;
const W3 = [255, 255, 255], K3 = [0, 0, 0];
const lum = ([r, g, b]) => (0.2126 * r + 0.7152 * g + 0.0722 * b) / 255;
const stops = (list) => list.map(([o, c, a = 1]) => `<stop offset="${o}" stop-color="${c}" stop-opacity="${a}"/>`).join('');
function grad(kind, hex) {
  const id = `${kind}-${hex.slice(1)}`;
  if (madeGrad.has(id)) return id;
  madeGrad.add(id);
  const c = rgb(hex), base = `rgb(${c.join(',')})`;
  let g;
  if (kind === 'glass') {
    g = `<linearGradient id="${id}" x1="0" y1="0" x2="1" y2="1">${stops([[0, mix(c, W3, 0.55)], [0.36, base], [0.36, mix(c, W3, 0.7)], [0.5, mix(c, W3, 0.7)], [0.5, base], [1, mix(c, [27, 58, 92], 0.45)]])}</linearGradient>`;
  } else if (kind === 'tyre') {
    g = `<radialGradient id="${id}">${stops([[0, mix(c, W3, 0.1)], [0.62, base], [0.85, mix(c, W3, 0.16)], [1, mix(c, K3, 0.5)]])}</radialGradient>`;
  } else if (kind === 'dome') {
    g = `<radialGradient id="${id}" cx="0.36" cy="0.32" r="0.75">${stops([[0, mix(c, W3, 0.65)], [0.55, base], [1, mix(c, K3, 0.35)]])}</radialGradient>`;
  } else {
    g = `<linearGradient id="${id}" x1="0" y1="0" x2="0" y2="1">${stops([[0, mix(c, W3, 0.5)], [0.14, mix(c, W3, 0.22)], [0.45, base], [1, mix(c, K3, 0.32)]])}</linearGradient>`;
  }
  FX.insertAdjacentHTML('beforeend', g);
  return id;
}
const isGlass = ([r, g, b]) => b > 153 && b > r + 30 && lum([r, g, b]) > 0.35;
// the detailed drawings (js/fine.js): their own gradients, whatever the setting says
const fineCache = {};
let fineGrads = 0;
const fineSvg = (v) => (fineCache[v.id] ||= v.fine.replace(/"g\(([^)]*)\)"/g, (_, g) => {
  const [kind, ...list] = g.split(';');
  if (!fineCache[g]) {
    const [type, xy] = kind.split(':'), n = xy.split(','), id = `fine-${fineGrads++}`;
    const st = stops(list.map((s) => s.split(' ')));
    FX.insertAdjacentHTML('beforeend', type === 'l'
      ? `<linearGradient id="${id}" x1="${n[0]}" y1="${n[1]}" x2="${n[2]}" y2="${n[3]}">${st}</linearGradient>`
      : `<radialGradient id="${id}" cx="${n[0]}" cy="${n[1]}" r="${n[2]}">${st}</radialGradient>`);
    fineCache[g] = `"url(#${id})"`;
  }
  return fineCache[g];
}));
const realCache = {};
// only the vehicle's own parts get volume; scenery (sky, snow, rails) stays flat
function realSvg(v) {
  if (v.photo) return v.svg;
  if (realCache[v.id]) return realCache[v.id];
  const shaded = v.svg.replace(/<g class="part"[^>]*>[\s\S]*?<\/g>/g, (grp) =>
    grp.replace(/<(rect|circle|ellipse|path)\b([^>]*?)fill="(#[0-9a-fA-F]{3,6})"/g, (m, tag, mid, hex) => {
      const c = rgb(hex), round = tag === 'circle' || tag === 'ellipse';
      const kind = isGlass(c) ? 'glass' : round ? (lum(c) < 0.12 ? 'tyre' : 'dome') : 'body';
      return `<${tag}${mid}fill="url(#${grad(kind, hex)})"`;
    }));
  return (realCache[v.id] = `<ellipse class="vshadow" cx="200" cy="291" rx="175" ry="9" fill="url(#shadow)" stroke="none"/>` + shaded);
}
FX.insertAdjacentHTML('beforeend', `<radialGradient id="shadow">${stops([[0, '#000', 0.38], [0.5, '#000', 0.18], [1, '#000', 0]])}</radialGradient>`);
const shuffle = (a) => { a = [...a]; for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
const pick = (a) => a[Math.floor(Math.random() * a.length)];
const byId = (id) => (id.startsWith('paint:') ? painted(id.slice(6)) : VEHICLES.find((v) => v.id === id));

function topbar(back, middle = '', icon = '◀') {
  return `<header class="top">
    ${back ? `<button class="btn round back" data-back aria-label="back">${icon}</button>` : '<span></span>'}
    <div class="mid">${middle}</div>
    <div class="stars">⭐ <b>${S.stars}</b></div>
  </header>`;
}
function bindBack(fn) {
  const b = app.querySelector('[data-back]');
  if (b) b.onclick = fn;
}
function addStar() {
  S.stars++; save();
  app.querySelectorAll('.stars b').forEach((b) => (b.textContent = S.stars));
  const s = app.querySelector('.stars'); if (s) { s.classList.remove('bump'); void s.offsetWidth; s.classList.add('bump'); }
}
function confetti(n = 40) {
  const colors = ['#ff595e', '#ffca3a', '#8ac926', '#1982c4', '#6a4c93', '#ff924c'];
  for (let i = 0; i < n; i++) {
    const c = document.createElement('i');
    c.className = 'confetti';
    c.style.left = Math.random() * 100 + 'vw';
    c.style.background = pick(colors);
    c.style.animationDelay = Math.random() * 0.4 + 's';
    c.style.transform = `rotate(${Math.random() * 360}deg)`;
    document.body.appendChild(c);
    setTimeout(() => c.remove(), 2600);
  }
}
const go = (fn, ...args) => { if (!talkStart) hush(); Voices.cancel(); window.scrollTo(0, 0); fn(...args); };

// ======================================================================
// HOME
// ======================================================================
function home() {
  app.className = 'screen home';
  app.innerHTML = `
    ${topbar(true, `<div class="langs">${LANGS.map((l) => `<button class="flag ${l.id === S.lang ? 'on' : ''}" data-lang="${l.id}">${l.flag}</button>`).join('')}</div>`, '⚙️')}
    <h1 class="logo">Vroom!</h1>
    <div class="road"><div class="road-car">${svgOf(pick(VEHICLES))}</div></div>
    <nav class="games">
      <button class="game g1" data-go="discover"><span>🔍</span><b>${t('discover')}</b></button>
      <button class="game g2" data-go="puzzle"><span>🧩</span><b>${t('puzzle')}</b></button>
      <button class="game g3" data-go="quiz"><span>❓</span><b>${t('quiz')}</b></button>
      <button class="game g4" data-go="parts"><span>👆</span><b>${t('findPart')}</b></button>
      <button class="game g5" data-go="workshop"><span>🔧</span><b>${t('workshop')}</b></button>
      <button class="game g6" data-go="garage"><span>🏠</span><b>${t('garage')}</b></button>
      <button class="game g7" data-go="job"><span>📦</span><b>${t('job')}</b></button>
      <button class="game g8" data-go="listen"><span>👂</span><b>${t('listen')}</b></button>
      <button class="game g9" data-go="paint"><span>🎨</span><b>${t('paint')}</b></button>
      <button class="game g10" data-go="count"><span>🔢</span><b>${t('count')}</b></button>
      <button class="game g11" data-go="pairs"><span>🃏</span><b>${t('pairs')}</b></button>
    </nav>`;
  bindBack(() => go(settings));
  app.querySelector('.logo').onclick = () => say(hello());
  app.querySelectorAll('[data-lang]').forEach((b) => (b.onclick = () => {
    S.lang = b.dataset.lang; save(); home(); say(hello());
  }));
  const screens = { discover: explore, puzzle: puzzlePick, quiz, parts: partsQuiz, workshop, garage, job: jobPick, listen, paint: paintPick, count, pairs };
  app.querySelectorAll('[data-go]').forEach((b) => (b.onclick = () => {
    say(b.querySelector('b').textContent);
    go(screens[b.dataset.go]);
  }));
}

// ======================================================================
// DISCOVER — grid, then detail with parts
// ======================================================================
function catChips(onPick) {
  return `<div class="chips">${CATEGORIES.map((c) =>
    `<button class="chip ${c.id === S.cat ? 'on' : ''}" data-cat="${c.id}">${c.icon} <span>${c.name[S.lang]}</span></button>`).join('')}</div>`;
}
function bindChips(rerender) {
  app.querySelectorAll('[data-cat]').forEach((b) => (b.onclick = () => {
    S.cat = b.dataset.cat;
    say(CATEGORIES.find((c) => c.id === S.cat).name[S.lang]);
    rerender();
  }));
}
const inCat = () => VEHICLES.filter((v) => S.cat === 'all' || v.cat === S.cat);

function vehicleGrid(look = (v) => v, list = inCat()) {
  return `<div class="grid">${list.map((v) =>
    `<button class="card" data-id="${v.id}">${svgOf(look(v))}<b>${cap(vName(v))}</b></button>`).join('')}</div>`;
}

function explore() {
  app.className = 'screen explore';
  app.innerHTML = topbar(true, catChips()) + vehicleGrid();
  bindBack(() => go(home));
  bindChips(explore);
  app.querySelectorAll('.card').forEach((c) => (c.onclick = () => go(detail, c.dataset.id)));
}

// ======================================================================
// MY GARAGE — the child's own vehicles and the ones they coloured, each behind a door that rolls up
// ======================================================================
const myVehicles = () => [...VEHICLES.filter((v) => v.photo).reverse(), ...VEHICLES.filter((v) => v.mine && !v.photo), ...VEHICLES.filter((v) => S.paint[v.id]?.done).map((v) => painted(v.id))];

function garage(show) {
  app.className = 'screen mygarage';
  app.innerHTML = topbar(true, `<b class="title">${t('garage')}</b>`) + `<div class="bays">${Photos.supported ? `<button class="bay add"><span>📷</span><b>${t('photoAdd')}</b></button>` : ''}${myVehicles().map((v, i) =>
    `<button class="bay" data-id="${v.id}"><div class="bay-in">${svgOf(v)}<i class="shutter" style="animation-delay:${0.3 + (show ? 0.3 : Math.min(i, 4) * 0.35)}s"></i></div><b>${cap(vName(v))}${v.paintOf ? ' 🎨' : ''}</b></button>`).join('')}</div>`;
  bindBack(() => go(home));
  app.querySelectorAll('.bay[data-id]').forEach((b) => (b.onclick = () => go(detail, b.dataset.id, garage)));
  app.querySelector('.bay.add')?.addEventListener('click', () => gate(() => go(photoScreen)));
  if (show) app.querySelector(`[data-id="${show}"]`)?.scrollIntoView({ block: 'center' });
}

// from: the screen it was opened from (Discover or My garage); ◀ ▶ and back stay inside it
function detail(id, from = explore) {
  const v = byId(id);
  const list = from === garage ? myVehicles() : inCat().length ? inCat() : VEHICLES;
  const idx = list.indexOf(v);
  app.className = 'screen detail';
  app.innerHTML = `
    ${topbar(true)}
    <div class="names">${LANGS.map((l) =>
      `<button class="name ${l.id === S.lang ? 'on' : ''}" data-say="${l.id}"><span>${l.flag}</span>${cap(vName(v, l.id))} 🔊</button>`).join('')}
    </div>
    <div class="stage">
      <button class="btn round nav prev" aria-label="previous">◀</button>
      <div class="big hint">${svgOf(v)}</div>
      <button class="btn round nav next" aria-label="next">▶</button>
      <div class="bubble hidden"></div>
    </div>
    <div class="actions">
      <button class="btn act" data-a="sound">📢</button>
      <button class="btn act" data-a="use">💬</button>
      ${v.paintOf ? '<button class="btn act" data-a="paint">🎨</button>' : '<button class="btn act" data-a="puzzle">🧩</button>'}
      ${v.photo ? '<button class="btn act" data-a="del" aria-label="delete">🗑️</button>' : ''}
    </div>`;
  bindBack(() => go(from, from === garage && v.paintOf ? v.id : undefined));
  app.querySelectorAll('[data-say]').forEach((b) => (b.onclick = () => say(cap(vName(v, b.dataset.say)), b.dataset.say)));
  app.querySelector('.prev').onclick = () => go(detail, list[(idx - 1 + list.length) % list.length].id, from);
  app.querySelector('.next').onclick = () => go(detail, list[(idx + 1) % list.length].id, from);
  app.querySelector('[data-a=sound]').onclick = () => Sound.play(v.sound);
  app.querySelector('[data-a=use]').onclick = () => say(v.use[S.lang]);
  app.querySelector('[data-a=puzzle]')?.addEventListener('click', () => go(puzzle, v.id));
  app.querySelector('[data-a=paint]')?.addEventListener('click', () => go(paint, v.paintOf));
  app.querySelector('[data-a=del]')?.addEventListener('click', () => gate(() => Photos.remove(v.id).catch(console.warn).then(() => go(garage)), `🗑️ ${cap(vName(v))}`));

  const bubble = app.querySelector('.bubble');
  app.querySelectorAll('.big .part').forEach((g) => (g.onclick = (e) => {
    e.stopPropagation();
    const p = g.dataset.part;
    app.querySelectorAll('.big .part').forEach((x) => x.classList.toggle('hl', x === g));
    bubble.innerHTML = LANGS.map((l) =>
      `<button class="pname ${l.id === S.lang ? 'on' : ''}" data-lang="${l.id}"><span>${l.flag}</span>${cap(pName(p, l.id))}</button>`).join('');
    bubble.classList.remove('hidden');
    bubble.querySelectorAll('[data-lang]').forEach((b) => (b.onclick = (ev) => { ev.stopPropagation(); say(cap(pName(p, b.dataset.lang)), b.dataset.lang); }));
    sayPart(p);
  }));
  app.querySelector('.big').onclick = () => {
    bubble.classList.add('hidden');
    app.querySelectorAll('.big .part').forEach((x) => x.classList.remove('hl'));
  };
  sayName(v);
}

// ======================================================================
// PUZZLE
// ======================================================================
// difficulty: pairs in the memory game; for the puzzle, grid size, how visible the guide picture is, how close a piece must be to snap
const LEVELS = {
  easy: { pairs: 2, cols: 2, rows: 2, stars: '⭐', ghost: 'color', snap: 0.45, name: TXT.easy },
  medium: { pairs: 3, cols: 3, rows: 2, stars: '⭐⭐', ghost: 'grey', snap: 0.35, name: TXT.medium },
  hard: { pairs: 4, cols: 4, rows: 3, stars: '⭐⭐⭐', ghost: 'none', snap: 0.3, name: TXT.hard },
};
if (!LEVELS[S.level]) S.level = 'easy';
function levelButtons() {
  return `<div class="levels">${Object.entries(LEVELS).map(([k, l]) =>
    `<button class="lvl lvl-${k} ${k === S.level ? 'on' : ''}" data-lvl="${k}"><span>${l.stars}</span><b>${l.name[S.lang]}</b></button>`).join('')}</div>`;
}
function bindLevels(rerender) {
  app.querySelectorAll('[data-lvl]').forEach((b) => (b.onclick = () => {
    S.level = b.dataset.lvl; save(); say(LEVELS[S.level].name[S.lang]); rerender();
  }));
}

function puzzlePick() {
  app.className = 'screen explore';
  app.innerHTML = topbar(true, levelButtons()) + catChips() + vehicleGrid();
  bindBack(() => go(home));
  bindLevels(puzzlePick);
  bindChips(puzzlePick);
  app.querySelectorAll('.card').forEach((c) => (c.onclick = () => go(puzzle, c.dataset.id)));
}

let curPuzzle = null;
function puzzle(id) {
  curPuzzle = id;
  const v = byId(id);
  const { cols, rows, ghost, snap } = LEVELS[S.level];
  app.className = 'screen puzzle';
  app.innerHTML = topbar(true, levelButtons()) + '<div class="play"></div>';
  bindBack(() => go(puzzlePick));
  bindLevels(() => puzzle(id));

  const play = app.querySelector('.play');
  const W = play.clientWidth, H = play.clientHeight;
  const landscape = W > H * 1.1;
  let bw, bx, by;
  if (landscape) { bw = Math.min(W * 0.58, (H - 20) * 4 / 3); bx = 10; by = (H - bw * 0.75) / 2; }
  else { bw = Math.min(W - 20, H * 0.5 * 4 / 3); bx = (W - bw) / 2; by = 10; }
  const bh = bw * 0.75, pw = bw / cols, ph = bh / rows;
  const tray = landscape
    ? { x: bx + bw + 15, y: 10, w: W - bx - bw - 25, h: H - 20 }
    : { x: 10, y: by + bh + 15, w: W - 20, h: H - by - bh - 25 };

  const board = document.createElement('div');
  board.className = 'board';
  Object.assign(board.style, { left: bx + 'px', top: by + 'px', width: bw + 'px', height: bh + 'px' });
  board.innerHTML = (ghost === 'none' ? '' : svgOf(v, 'ghost ghost-' + ghost)) + Array.from({ length: cols * rows }, (_, i) =>
    `<div class="slot" style="left:${(i % cols) * pw}px;top:${Math.floor(i / cols) * ph}px;width:${pw}px;height:${ph}px"></div>`).join('');
  play.appendChild(board);

  let placed = 0;
  const total = cols * rows;
  // lay the pieces side by side in the tray, shrunk just enough so none overlap
  const GAP = 10;
  let best = { s: 0, tc: 1, tr: total };
  for (let tc = 1; tc <= total; tc++) {
    const tr = Math.ceil(total / tc);
    const s = Math.min(1, (tray.w - GAP * (tc - 1)) / (tc * pw), (tray.h - GAP * (tr - 1)) / (tr * ph));
    if (s > best.s) best = { s, tc, tr };
  }
  const { s, tc, tr } = best;
  const cellW = tray.w / tc, cellH = tray.h / tr;
  let zTop = 10;

  shuffle([...Array(total).keys()]).forEach((i, slot) => {
    const c = i % cols, r = Math.floor(i / cols);
    const el = document.createElement('div');
    el.className = 'piece';
    el.innerHTML = svgOf(v, '', `${(400 / cols) * c} ${(300 / rows) * r} ${400 / cols} ${300 / rows}`);
    const x = tray.x + (slot % tc) * cellW + (cellW - pw * s) / 2;
    const y = tray.y + Math.floor(slot / tc) * cellH + (cellH - ph * s) / 2;
    Object.assign(el.style, { width: pw * s + 'px', height: ph * s + 'px', left: x + 'px', top: y + 'px' });
    el.querySelector('svg').setAttribute('preserveAspectRatio', 'none');
    play.appendChild(el);

    const target = { x: bx + c * pw, y: by + r * ph };
    let dx = 0, dy = 0, dragging = false;
    const local = (e) => { const b = play.getBoundingClientRect(); return [e.clientX - b.left, e.clientY - b.top]; };
    el.onpointerdown = (e) => {
      dragging = true; el.setPointerCapture(e.pointerId);
      const [px, py] = local(e);
      // grow to full size, keeping the same spot under the finger
      const fx = (px - el.offsetLeft) / el.offsetWidth, fy = (py - el.offsetTop) / el.offsetHeight;
      el.style.width = pw + 'px'; el.style.height = ph + 'px';
      dx = fx * pw; dy = fy * ph;
      el.style.left = px - dx + 'px'; el.style.top = py - dy + 'px';
      el.style.zIndex = ++zTop;
      el.classList.add('drag');
    };
    el.onpointermove = (e) => {
      if (!dragging) return;
      const [px, py] = local(e);
      el.style.left = Math.min(Math.max(px - dx, -pw / 2), W - pw / 2) + 'px';
      el.style.top = Math.min(Math.max(py - dy, -ph / 2), H - ph / 2) + 'px';
    };
    el.onpointerup = el.onpointercancel = () => {
      if (!dragging) return;
      dragging = false; el.classList.remove('drag');
      const dist = Math.hypot(el.offsetLeft - target.x, el.offsetTop - target.y);
      if (dist < Math.max(pw, ph) * snap) {
        el.style.left = target.x + 'px'; el.style.top = target.y + 'px';
        el.classList.add('done'); el.style.zIndex = 1; el.onpointerdown = null;
        Sound.play('pop');
        if (++placed === total) puzzleWin(v);
      }
    };
  });
}

function puzzleWin(v) {
  setTimeout(() => {
    Sound.play('win'); confetti(); addStar();
    sayBravo(); sayName(v, true);
    setTimeout(() => Sound.play(v.sound), 1600);
    const list = VEHICLES;
    const next = list[(list.indexOf(v) + 1) % list.length];
    const o = document.createElement('div');
    o.className = 'overlay';
    o.innerHTML = `<div class="win">${svgOf(v)}<b>${cap(vName(v))}</b>
      <div class="row"><button class="btn act" data-r>🔁</button><button class="btn act" data-n>▶</button></div></div>`;
    app.appendChild(o);
    o.querySelector('[data-r]').onclick = () => go(puzzle, v.id);
    o.querySelector('[data-n]').onclick = () => go(puzzle, next.id);
  }, 250);
}

// ======================================================================
// QUIZ — "Where is the …?"
// ======================================================================
let lastQuiz = null;
function quiz() {
  const target = pick(VEHICLES.filter((v) => v.id !== lastQuiz));
  lastQuiz = target.id;
  const options = shuffle([target, ...shuffle(VEHICLES.filter((v) => kind(v) !== kind(target))).slice(0, 2)]);
  const ql = (l) => vText('where', target, l), q = ql(S.lang);
  app.className = 'screen quiz';
  app.innerHTML = `${topbar(true)}
    <button class="question" data-q>🔊 ${q}</button>
    <div class="choices">${options.map((v) => `<button class="card" data-id="${v.id}">${svgOf(v)}</button>`).join('')}</div>`;
  bindBack(() => go(home));
  app.querySelector('[data-q]').onclick = () => sayQ(ql);
  let done = false;
  app.querySelectorAll('.card').forEach((c) => (c.onclick = () => {
    if (done) return;
    if (c.dataset.id === target.id) {
      done = true;
      c.classList.add('right'); Sound.play('win'); confetti(25); addStar();
      sayBravo(); sayName(target, true);
      setTimeout(() => c.isConnected && quiz(), 2600);
    } else {
      c.classList.remove('wrong'); void c.offsetWidth; c.classList.add('wrong');
      Sound.play('oops');
      say(vText('thatIs', byId(c.dataset.id))); say(t('again'), S.lang, true);
    }
  }));
  sayQ(ql);
}

// ======================================================================
// FIND THE PART
// ======================================================================
let lastPart = null;
function partsQuiz() {
  let v, part;
  do { v = pick(VEHICLES.filter((x) => x.parts.length >= 2)); part = pick(v.parts); } while (v.id + part === lastPart);
  lastPart = v.id + part;
  const ql = (l) => whereText(pName(part, l), PARTS[part].pl, l), q = ql(S.lang);
  app.className = 'screen parts';
  app.innerHTML = `${topbar(true)}
    <button class="question" data-q>🔊 ${q}</button>
    <div class="big">${svgOf(v)}</div>`;
  bindBack(() => go(home));
  app.querySelector('[data-q]').onclick = () => sayQ(ql);
  let done = false;
  app.querySelectorAll('.big .part').forEach((g) => (g.onclick = () => {
    if (done) return;
    const p = g.dataset.part;
    if (p === part) {
      done = true;
      app.querySelectorAll(`.big .part[data-part="${p}"]`).forEach((x) => x.classList.add('right'));
      Sound.play('win'); confetti(25); addStar();
      sayBravo(); sayPart(p, true);
      setTimeout(() => app.className.includes('parts') && partsQuiz(), 2600);
    } else {
      g.classList.remove('nope'); void g.getBoundingClientRect(); g.classList.add('nope');
      Sound.play('oops');
      say(t('thatIs').replace('{n}', pName(p))); say(t('again'), S.lang, true);
    }
  }));
  sayQ(ql);
}

// ======================================================================
// SETTINGS — for the grown-ups: the child's name
// ======================================================================
function settings() {
  app.className = 'screen settings';
  app.innerHTML = `${topbar(true, `<h2 class="title">⚙️ ${t('settings')}</h2>`)}
    <div class="panel">
      <label for="kid">👦 ${t('playerName')}</label>
      <input id="kid" type="text" maxlength="24" autocomplete="off" autocapitalize="words" placeholder="Mateo" value="">
      <button class="btn act" data-hear>🔊</button>
    </div>
    <label class="panel real-row">
      <span class="real-pic"></span>
      <span class="real-txt">✨ ${t('realistic')}</span>
      <input type="checkbox" class="switch" data-real>
    </label>
    <label class="panel real-row">
      <span class="second-pic"></span>
      <span class="real-txt">🗣️ ${t('second')}</span>
      <input type="checkbox" class="switch" data-second>
    </label>
    <div class="panel">
      <span class="ptitle">⏰ ${t('playTime')}</span>
      <div class="mins">${Play.CHOICES.map((m) => `<button class="btn" data-min="${m}">${m === 60 ? '1 h' : m || '∞'}</button>`).join('')}<button class="btn field" data-other></button></div>
      <span class="prest">${t('playRest')}</span>
    </div>
    ${Voices.supported ? `<button class="btn panel voices-go" data-voices><span>🎙️</span><b>${t('voices')}</b><span>▶</span></button>` : ''}
    <button class="btn ok" data-ok>✔</button>`;
  const other = app.querySelector('[data-other]');
  const drawMins = () => {
    const custom = !Play.CHOICES.includes(Play.limit);
    app.querySelectorAll('[data-min]').forEach((x) => x.classList.toggle('on', +x.dataset.min === Play.limit));
    other.classList.toggle('on', custom);
    other.textContent = custom ? `✏️ ${Play.limit}` : '✏️ __';
  };
  drawMins();
  app.querySelectorAll('[data-min]').forEach((b) => (b.onclick = () => gate(() => { Play.setLimit(+b.dataset.min); drawMins(); })));
  other.onclick = () => gate(() => askMinutes((m) => { Play.setLimit(m); drawMins(); }));
  app.querySelector('[data-voices]')?.addEventListener('click', () => go(voicesScreen));
  const input = app.querySelector('#kid');
  input.value = S.name;
  input.oninput = () => { S.name = input.value; save(); };
  const done = () => { input.blur(); go(home); say(hello()); };
  input.onkeydown = (e) => { if (e.key === 'Enter') done(); };
  app.querySelector('[data-hear]').onclick = () => say(hello());
  // realistic vehicles: the little car shows the difference straight away
  const real = app.querySelector('[data-real]'), pic = app.querySelector('.real-pic');
  const drawPic = () => { pic.innerHTML = svgOf(byId('car')); };
  real.checked = S.realistic;
  drawPic();
  real.onchange = () => { S.realistic = real.checked; save(); drawPic(); Sound.play('pop'); };
  const second = app.querySelector('[data-second]'), pair = app.querySelector('.second-pic');
  second.checked = S.second;
  pair.textContent = `${LANGS.find((l) => l.id === S.lang).flag} ➜ ${LANGS.find((l) => l.id === SECOND[S.lang]).flag}`;
  second.onchange = () => { S.second = second.checked; save(); Sound.play('pop'); sayName(byId('car')); };
  app.querySelector('[data-ok]').onclick = done;
  bindBack(() => go(home));
}

// ======================================================================
// COLOURING — a blank vehicle: choose a colour, touch (or slide over) its shapes
// ======================================================================
const PAINTABLE = ['rect', 'circle', 'ellipse', 'path'].map((s) => `${s}[fill^="#"]`).join(',');
const ruleCache = {}, paintCache = {};
// For every filled shape, the shape whose colour it takes: itself; a bigger one it belongs to (tyre treads);
// or -1 if it is too small to touch and keeps its own colour.
function paintRule(v) {
  if (ruleCache[v.id]) return ruleCache[v.id];
  const g = svgEl('g', {});
  g.innerHTML = v.svg;
  document.getElementById('fx').append(g);
  const rule = [], shapes = [...g.querySelectorAll(PAINTABLE)];
  const part = (e) => e.closest('.part')?.dataset.part;
  shapes.forEach((e, i) => {
    const b = e.getBBox();
    let to = i;
    if (b.width * b.height < 300) {
      to = -1;
      for (let j = i - 1; j >= 0 && to < 0; j--) if (rule[j] === j && part(shapes[j]) === part(e) && shapes[j].getAttribute('fill') === e.getAttribute('fill')) to = j;
    }
    rule.push(to);
  });
  g.remove();
  return (ruleCache[v.id] = rule);
}
function paintedSvg(v, colors) {
  const rule = paintRule(v);
  let i = -1;
  return v.svg.replace(/<(rect|circle|ellipse|path)\b([^>]*?)fill="(#[0-9a-fA-F]{3,6})"/g, (m, tag, mid) => {
    i++;
    return rule[i] < 0 ? m : `<${tag}${mid}fill="${colors[rule[i]] || '#ffffff'}"`;
  });
}
// the coloured version of a vehicle
const painted = (id) => paintCache[id] ||= (() => {
  const v = VEHICLES.find((x) => x.id === id);
  return { ...v, fine: null, id: 'paint:' + id, paintOf: id, svg: paintedSvg(v, S.paint[id]?.c || {}) };
})();
function savePaint(id, c, done) {
  if (Object.keys(c).length) S.paint[id] = { c, done }; else delete S.paint[id];
  delete paintCache[id]; delete realCache['paint:' + id];
  localStorage.setItem('vroom.paint', JSON.stringify(S.paint));
}

function paintPick() {
  app.className = 'screen explore';
  app.innerHTML = topbar(true, `<b class="title">${t('paint')}</b>`) + catChips() + vehicleGrid((v) => (S.paint[v.id] ? painted(v.id) : v), inCat().filter((v) => !v.photo));
  bindBack(() => go(home));
  bindChips(paintPick);
  app.querySelectorAll('.card').forEach((c) => (c.onclick = () => go(paint, c.dataset.id)));
}

let brush = PAINTS[0].hex;
function paint(id) {
  const v = byId(id), rule = paintRule(v), undo = [];
  let colors = { ...S.paint[id]?.c };
  app.className = 'screen paint';
  app.innerHTML = `${topbar(true, `<b class="title">${t('paint')}</b>`)}
    <div class="paintarea">
      <div class="sheet"><svg class="veh" viewBox="-6 -6 412 312" stroke="#2b2b2b" stroke-width="4" stroke-linejoin="round" stroke-linecap="round">${paintedSvg(v, colors)}</svg></div>
      <div class="paintbox">
        <div class="paints">${PAINTS.map((p) => `<button class="paintpot" data-hex="${p.hex}" style="background:${p.hex}" aria-label="${p.name[S.lang]}"></button>`).join('')}</div>
        <div class="row"><button class="btn act" data-a="undo">↩️</button><button class="btn act" data-a="clear">🧽</button><button class="btn act" data-a="done">✅</button></div>
      </div>
    </div>`;
  bindBack(() => go(paintPick));
  const sheet = app.querySelector('.sheet'), svg = sheet.querySelector('svg');
  // only the shapes that can be painted feel the finger
  svg.querySelectorAll('*').forEach((e) => (e.style.pointerEvents = 'none'));
  const shapes = [...svg.querySelectorAll(PAINTABLE)];
  shapes.forEach((e, i) => { if (rule[i] >= 0) e.style.pointerEvents = 'all'; });
  const redraw = () => {
    shapes.forEach((e, i) => { if (rule[i] >= 0) e.setAttribute('fill', colors[rule[i]] || '#ffffff'); });
    savePaint(id, colors, !!S.paint[id]?.done);
  };
  const choose = (hex) => {
    brush = hex;
    app.querySelectorAll('.paintpot').forEach((b) => b.classList.toggle('on', b.dataset.hex === hex));
  };
  choose(brush);
  app.querySelectorAll('.paintpot').forEach((b) => (b.onclick = () => {
    choose(b.dataset.hex);
    const p = PAINTS.find((p) => p.hex === brush);
    sayBoth((l) => p.name[l]);
  }));

  let before = null, finger = null; // colours when the finger went down; where it is
  const touch = (x, y) => {
    const i = shapes.indexOf(document.elementFromPoint(x, y));
    if (i < 0) return;
    const to = rule[i];
    if ((colors[to] || '#ffffff') === brush) return;
    colors = { ...colors, [to]: brush };
    Sound.play('pop');
    redraw();
  };
  sheet.onpointerdown = (e) => {
    if (finger) return;
    sheet.setPointerCapture(e.pointerId);
    finger = { id: e.pointerId, x: e.clientX, y: e.clientY };
    before = colors;
    touch(e.clientX, e.clientY);
  };
  sheet.onpointermove = (e) => {
    if (finger?.id !== e.pointerId) return;
    const dx = e.clientX - finger.x, dy = e.clientY - finger.y, n = Math.max(1, Math.ceil(Math.hypot(dx, dy) / 8));
    for (let k = 1; k <= n; k++) touch(finger.x + (dx * k) / n, finger.y + (dy * k) / n);
    finger.x = e.clientX; finger.y = e.clientY;
  };
  sheet.onpointerup = sheet.onpointercancel = (e) => {
    if (finger?.id !== e.pointerId) return;
    if (colors !== before) undo.push(before);
    finger = null;
  };
  const act = (a, fn) => (app.querySelector(`[data-a=${a}]`).onclick = fn);
  act('undo', () => { if (undo.length) { colors = undo.pop(); Sound.play('pop'); redraw(); } });
  act('clear', () => { if (Object.keys(colors).length) { undo.push(colors); colors = {}; Sound.play('scrub'); redraw(); } });
  act('done', () => {
    if (!Object.keys(colors).length) return say(t('paintGo').replace('{n}', vName(v)));
    const news = undo.length || !S.paint[id]?.done;
    savePaint(id, colors, true);
    go(garage, 'paint:' + id);
    Sound.play('win'); confetti();
    if (news) addStar();
    say(t('paintDone'));
  });
  say(t('paintGo').replace('{n}', vName(v)));
}

// ======================================================================
// COUNT — touch the vehicles (or the wheels) one by one, then the right number
// ======================================================================
let countTop = 3, lastCount = ''; // the biggest number so far: it grows with every right answer, up to 10
function count() {
  let n, v, wheels;
  do {
    wheels = Math.random() < 0.4;
    if (wheels) { // choose the number first: most vehicles show two wheels
      n = pick([2, 3, 4].filter((k) => k <= countTop));
      v = pick(VEHICLES.filter((x) => x.wheels.length === n));
    } else {
      n = 1 + Math.floor(Math.random() * countTop);
      v = pick(VEHICLES);
    }
  } while (lastCount === `${wheels}${n}`);
  lastCount = `${wheels}${n}`;
  const near = shuffle([n - 2, n - 1, n + 1, n + 2].filter((k) => k >= 1 && k <= 10)).slice(0, 2);
  const answers = [n, ...near].sort((a, b) => a - b);
  const word = (k) => cap(NUMBERS[k - 1][S.lang]);
  const ql = (l) => t(wheels ? 'howManyWheels' : 'howMany', l), q = ql(S.lang);
  const spots = wheels ? v.wheels.map(([cx, cy, r]) => `<g class="thing"><circle cx="${cx}" cy="${cy}" r="${Math.max(r, 26)}" fill="#fff" fill-opacity="0" stroke="none" pointer-events="all"/><g class="badge" stroke="none"><circle cx="${cx}" cy="${cy}" r="24" fill="#ff8a00"/><text x="${cx}" y="${cy + 12}" font-size="34" font-weight="bold" text-anchor="middle" fill="#fff"></text></g></g>`).join('') : '';
  app.className = 'screen count';
  app.innerHTML = `${topbar(true)}
    <button class="question" data-q>🔊 ${q}</button>
    <div class="things">${wheels ? svgOf(v).replace('</svg>', spots + '</svg>')
      : Array(n).fill(`<button class="thing">${svgOf(v)}<i class="badge"></i></button>`).join('')}</div>
    <div class="numbers">${answers.map((k) => `<button class="btn number" data-n="${k}">${k}</button>`).join('')}</div>`;
  bindBack(() => go(home));
  app.querySelector('[data-q]').onclick = () => sayQ(ql);
  const area = app.querySelector('.things'), things = [...area.querySelectorAll('.thing')];
  if (!wheels) { // as many columns as make the pictures biggest
    const fit = () => {
      let best = [0, 1];
      for (let c = 1; c <= n; c++) {
        const w = Math.min(area.clientWidth / c, (area.clientHeight / Math.ceil(n / c)) * (4 / 3));
        if (w > best[0] + 0.5) best = [w, c];
      }
      area.style.setProperty('--w', `${Math.floor(best[0]) - 10}px`);
      area.style.setProperty('--c', best[1]);
    };
    area.classList.add('many');
    fit();
    new ResizeObserver(fit).observe(area);
  }
  let counted = 0, done = false;
  const clear = () => { counted = 0; things.forEach((x) => x.classList.remove('on')); app.querySelectorAll('.number').forEach((b) => b.classList.remove('next')); };
  things.forEach((x) => (x.onclick = () => {
    if (done || x.classList.contains('on')) return;
    x.classList.add('on');
    (x.querySelector('text') || x.querySelector('.badge')).textContent = ++counted;
    Sound.play('pop'); say(word(counted));
    if (counted === n) app.querySelector(`[data-n="${n}"]`).classList.add('next');
  }));
  app.querySelectorAll('.number').forEach((b) => (b.onclick = () => {
    if (done) return;
    const k = +b.dataset.n;
    if (k === n) {
      done = true;
      countTop = Math.min(10, countTop + 1);
      b.classList.remove('next'); b.classList.add('yes');
      Sound.play('win'); confetti(25); addStar();
      say(word(k)); sayBravo(true);
      setTimeout(() => b.isConnected && count(), 2800);
    } else {
      b.classList.remove('wrong'); void b.offsetWidth; b.classList.add('wrong');
      Sound.play('oops');
      clear();
      say(word(k)); say(t('countAgain'), S.lang, true);
    }
  }));
  sayQ(ql);
}

// ======================================================================
// PAIRS — turn the cards over and find the two that are the same
// ======================================================================
function pairs(quiet) {
  const n = LEVELS[S.level].pairs, chosen = [];
  for (const v of shuffle(VEHICLES)) {
    if (chosen.length < n && !chosen.some((c) => kind(c) === kind(v) || LOOKALIKES.some((g) => g.includes(kind(v)) && g.includes(kind(c))))) chosen.push(v);
  }
  app.className = 'screen pairs';
  app.innerHTML = `${topbar(true, levelButtons())}
    <div class="deck" style="--n:${n}">${shuffle([...chosen, ...chosen]).map((v) =>
      `<button class="flip" data-id="${v.id}"><span class="inner"><span class="back">⭐</span><span class="face">${svgOf(v)}</span></span></button>`).join('')}</div>`;
  bindBack(() => go(home));
  bindLevels(() => pairs(true));
  const deck = app.querySelector('.deck');
  let open = [], found = 0, timer; // open: the one or two cards turned over and not yet matched
  const hide = () => { clearTimeout(timer); open.forEach((c) => c.classList.remove('up')); open = []; };
  deck.querySelectorAll('.flip').forEach((c) => (c.onclick = () => {
    if (c.classList.contains('up')) return;
    if (open.length === 2) hide(); // no need to wait for the wrong pair to turn back
    c.classList.add('up');
    open.push(c);
    const v = byId(c.dataset.id);
    Sound.play('pop'); sayName(v);
    if (open.length < 2) return;
    if (open[0].dataset.id !== open[1].dataset.id) { timer = setTimeout(hide, 1800); return; }
    open.forEach((x) => x.classList.add('match'));
    open = [];
    if (++found < n) { sayBravo(true); return; }
    addStar();
    setTimeout(() => {
      if (!deck.isConnected) return;
      Sound.play('win'); confetti(); sayBravo();
      const o = document.createElement('div');
      o.className = 'overlay';
      o.innerHTML = `<div class="win"><div class="won">${chosen.map((x) => svgOf(x)).join('')}</div><b>${bravo()}</b><div class="row"><button class="btn act" data-a="again">🔁</button><button class="btn act" data-a="home">🏠</button></div></div>`;
      app.append(o);
      o.querySelector('[data-a=again]').onclick = () => go(pairs);
      o.querySelector('[data-a=home]').onclick = () => go(home);
    }, 1200);
  }));
  if (!quiet) say(t('pairsGo'));
}

// ======================================================================
// WHAT'S THAT SOUND? — hear a sound, touch the vehicle that makes it
// ======================================================================
let lastListen = null;
function listen() {
  // choose the sound first, so the many "engine" vehicles don't come up all the time
  const sounds = shuffle([...new Set(VEHICLES.map((v) => v.sound))].filter((s) => s !== lastListen));
  const chosen = [sounds[0]];
  for (const s of sounds) if (chosen.length < 3 && !chosen.some((c) => SOUND_FAMILIES[c] === SOUND_FAMILIES[s])) chosen.push(s);
  const [target, ...others] = chosen.map((s) => pick(VEHICLES.filter((v) => v.sound === s)));
  lastListen = target.sound;
  app.className = 'screen quiz';
  app.innerHTML = `${topbar(true)}
    <button class="question listen" data-q><span>👂</span> ${t('listen')}</button>
    <div class="choices">${shuffle([target, ...others]).map((v) => `<button class="card" data-id="${v.id}">${svgOf(v)}</button>`).join('')}</div>`;
  bindBack(() => go(home));
  const q = app.querySelector('[data-q]');
  let done = false, timer;
  const playIt = () => {
    if (!q.isConnected) return;
    Sound.play(target.sound);
    q.classList.remove('ringing'); void q.offsetWidth; q.classList.add('ringing');
  };
  const later = (fn, ms) => { clearTimeout(timer); timer = setTimeout(() => q.isConnected && fn(), ms); };
  q.onclick = () => { if (!done) { clearTimeout(timer); playIt(); } };
  app.querySelectorAll('.card').forEach((c) => (c.onclick = () => {
    if (done) return;
    if (c.dataset.id === target.id) {
      done = true;
      c.classList.add('right'); Sound.play('win'); confetti(25); addStar();
      sayBravo(); sayName(target, true);
      later(() => { playIt(); later(listen, 2800); }, 2000);
    } else {
      c.classList.remove('wrong'); void c.offsetWidth; c.classList.add('wrong');
      Sound.play('oops');
      say(vText('thatIs', byId(c.dataset.id))); say(t('again'), S.lang, true);
      later(playIt, 3600); // hear it once more
    }
  }));
  sayQ((l) => t('listen', l));
  later(playIt, S.second ? 3400 : 1400); // after both questions
}

// ======================================================================
// LET'S WORK — drive the K5 forklift: pick up each box and put it on the shelf of its colour
// ======================================================================
// Scene units: 600 x 460, floor at y = 410. x = how far the forklift has driven, h = how high the forks are.
// Same numbers and rules in the Android app (ui/JobScreen.kt).
const JOB = {
  K: 0.6, FLOOR: 410, HMAX: 290, SPEED: 130,
  TIP: 62, GRAB: 97,          // x where the fork tips reach the box on the floor / where it is picked up
  EDGE: 160, DROP: 277,       // x where the carried box reaches the shelves / where it is put down
  BOX_X: 300, CARRY: 203,     // left side of the box on the floor / when carried (from x)
  SHELVES: [30, 145, 260],    // heights
  TOL: 24,
  COLORS: { Red: '#e53935', Blue: '#2f7fd6', Yellow: '#ffc400' },
};
function jobPick() {
  app.className = 'screen jobpick';
  app.innerHTML = topbar(true, `<b class="title">${t('job')}</b>`) + `<div class="grid">${['forkliftk5', ...JOBS.map((j) => j.id)].map((id) =>
    `<button class="card" data-id="${id}">${svgOf(byId(id))}<b>${cap(vName(byId(id)))}</b></button>`).join('')}</div>`;
  bindBack(() => go(home));
  app.querySelectorAll('.card').forEach((c) => (c.onclick = () => (c.dataset.id === 'forkliftk5' ? go(job) : go(work, c.dataset.id))));
}
function job() {
  const J = JOB, v = byId('forkliftk5');
  const shelfOf = {}; // colour → height of its shelf
  shuffle(Object.keys(J.COLORS)).forEach((c, i) => (shelfOf[c] = J.SHELVES[i]));
  const todo = shuffle(Object.keys(J.COLORS));
  let x = 0, h = 0, color = null, carrying = false, auto = false, lastHint = 0;
  const held = { x: 0, h: 0 }, lastSound = {};

  // a box on its pallet, bottom left corner at 0,0
  const box = (c) => `<g stroke="#2b2b2b" stroke-width="3" stroke-linejoin="round"><rect x="2" y="-20" width="12" height="20" fill="#a9763f"/><rect x="62" y="-20" width="12" height="20" fill="#a9763f"/>
    <rect x="0" y="-27" width="76" height="8" fill="#c8935a"/><rect x="3" y="-91" width="70" height="64" rx="4" fill="${J.COLORS[c]}"/><path d="M3 -59 H73 M38 -91 V-27" fill="none" stroke="#0004" stroke-width="5"/></g>`;
  app.className = 'screen job';
  app.innerHTML = `${topbar(true)}
    <button class="question"></button>
    <div class="jobarea">
      <div class="pad"><button class="jb" data-ax="x" data-d="-1">◀</button><button class="jb" data-ax="x" data-d="1">▶</button></div>
      <div class="site"><svg viewBox="0 0 600 460" preserveAspectRatio="xMidYMax meet">
        <g stroke="#8a6d4b" stroke-width="10"><rect x="60" y="-250" width="300" height="180" rx="8" fill="#bfe9ff"/><g fill="#fff" stroke="none"><ellipse cx="135" cy="-185" rx="38" ry="16"/><ellipse cx="290" cy="-140" rx="34" ry="14"/></g><path d="M210 -250 V-70 M60 -160 H360"/></g>
        <path d="M520 -3000 V-190" stroke="#5d6b78" stroke-width="5"/><path d="M470 -145 Q475 -190 520 -190 Q565 -190 570 -145 Z" fill="#16907a"/><ellipse cx="520" cy="-145" rx="50" ry="9" fill="#ffe066"/>
        <rect x="-3000" y="410" width="6600" height="50" fill="#9aa3ab"/><rect x="-3000" y="432" width="6600" height="6" fill="#ffc400"/>
        <path d="M452 410 V40 M588 410 V40" stroke="#5d6b78" stroke-width="10"/>
        ${Object.keys(shelfOf).map((c) => `<rect x="444" y="${J.FLOOR - shelfOf[c]}" width="152" height="13" rx="3" fill="${J.COLORS[c]}" stroke="#2b2b2b" stroke-width="3"/>`).join('')}
        <rect class="spot" x="480" width="76" height="91" rx="6" fill="#fff8" stroke="#2b2b2b" stroke-width="3" stroke-dasharray="8 7"/>
        <g class="stored"></g><g class="truck">${svgOf(v).replace('<svg ', `<svg width="240" height="180" style="overflow:visible" `)}</g><g class="load"></g>
      </svg></div>
      <div class="pad"><button class="jb" data-ax="h" data-d="1">▲</button><button class="jb" data-ax="h" data-d="-1">▼</button></div>
    </div>`;
  bindBack(() => go(jobPick));
  const $ = (s) => app.querySelector(s);
  const site = $('.site'), truck = $('.truck'), load = $('.load'), spot = $('.spot'), question = $('.question');
  truck.querySelector('.vshadow')?.remove();
  // the mast stretches: two copies of it slide up behind
  const forks = truck.querySelector('[data-part=forks]'), mast = truck.querySelector('[data-part=mast]');
  const stretch = [1, 0.5].map((f) => { const m = mast.cloneNode(true); mast.before(m); return [m, f]; });
  // each wheel in its own group, so it can roll
  const wheels = [...truck.querySelector('[data-part=wheel]').children];
  const rolling = [105, 245].map((cx, i) => {
    const g = svgEl('g', {}), n = wheels.length / 2;
    wheels[i * n].before(g);
    g.append(...wheels.slice(i * n, (i + 1) * n));
    return [g, cx];
  });
  const jobText = () => t('job' + color);
  question.onclick = () => color && say(jobText());

  const sound = (name, every) => {
    const now = performance.now();
    if (now - (lastSound[name] || -1e9) > every) { lastSound[name] = now; Sound.play(name); }
  };
  const hint = (key) => {
    const now = performance.now();
    if (now - lastHint > 2500) { lastHint = now; Sound.play('oops'); say(t(key)); }
  };
  const goal = () => shelfOf[color];
  const aligned = () => Math.abs(h - goal()) <= J.TOL;
  // the button to press next (it glows)
  const nextMove = () => {
    if (auto) return null;
    if (!carrying) return h >= 14 ? 'h-1' : 'x1';
    return x > J.EDGE || aligned() ? 'x1' : h < goal() ? 'h1' : 'h-1';
  };
  function nextBox() {
    color = todo.pop();
    load.innerHTML = box(color);
    spot.setAttribute('y', J.FLOOR - goal() - 91);
    question.textContent = `🔊 ${jobText()}`;
    say(jobText(), S.lang, true);
    auto = false;
  }
  async function putDown() {
    auto = true; carrying = false;
    const g = svgEl('g', { transform: `translate(480 ${J.FLOOR - goal()})` });
    g.innerHTML = load.innerHTML; load.innerHTML = '';
    $('.stored').append(g);
    Sound.play('pop'); addStar();
    sayBravo();
    const from = [x, h], t0 = performance.now();
    while (site.isConnected) { // back to the start by itself
      const f = Math.min(1, (performance.now() - t0) / 1800);
      x = from[0] * (1 - f);
      h = from[1] * (1 - Math.max(0, Math.min(1, (f - 0.6) / 0.4))); // forks only come down once clear of the shelves
      if (f === 1) break;
      await wait(16);
    }
    if (!site.isConnected) return;
    if (todo.length) return nextBox();
    Sound.play('win'); confetti();
    say(t('jobDone'), S.lang, true);
    const o = document.createElement('div');
    o.className = 'overlay';
    o.innerHTML = `<div class="win">${svgOf(v)}<b>${t('jobDone').split('!')[0]}!</b><div class="row"><button class="btn act" data-a="again">🔁</button><button class="btn act" data-a="home">🏠</button></div></div>`;
    app.append(o);
    o.querySelector('[data-a=again]').onclick = () => go(job);
    o.querySelector('[data-a=home]').onclick = () => go(home);
  }
  function move(dx, dh) {
    if (auto || !color) return;
    // forks are free to move, except under the box or inside the shelves
    if (!(carrying ? x > J.EDGE : x > J.TIP)) h = Math.max(0, Math.min(J.HMAX, h + dh));
    let nx = Math.max(0, x + dx);
    if (!carrying) {
      if (nx > J.TIP && x <= J.TIP) {
        if (h >= 14) { nx = J.TIP; hint('jobLower'); } else h = 0;
      }
      if (nx >= J.GRAB) { nx = J.GRAB; carrying = true; Sound.play('clank'); }
    } else if (nx > J.EDGE && x <= J.EDGE && !aligned()) {
      nx = J.EDGE; hint(h < goal() ? 'jobHigher' : 'jobLower');
    }
    x = Math.min(nx, J.DROP);
    if (carrying && x >= J.DROP) putDown();
  }
  function draw() {
    truck.setAttribute('transform', `translate(${x} ${J.FLOOR - 162})`);
    const up = h / J.K;
    forks.setAttribute('transform', `translate(0 ${-up})`);
    stretch.forEach(([m, f]) => m.setAttribute('transform', `translate(0 ${-Math.max(0, h - 55) / J.K * f})`));
    rolling.forEach(([g, cx]) => g.setAttribute('transform', `rotate(${(x / 22.8) * 57.3} ${cx} 232)`));
    load.setAttribute('transform', carrying ? `translate(${x + J.CARRY} ${J.FLOOR - h})` : `translate(${J.BOX_X} ${J.FLOOR})`);
    spot.style.display = auto || !color ? 'none' : '';
    const n = nextMove();
    app.querySelectorAll('.jb').forEach((b) => b.classList.toggle('next', b.dataset.ax + b.dataset.d === n));
  }
  let last = performance.now();
  function frame(now) {
    if (!site.isConnected) return;
    const dt = Math.min(0.05, Math.max(0, (now - last) / 1000)); last = now;
    if (!auto && (held.x || held.h)) {
      if (held.x > 0) sound('engine', 2500); else if (held.x < 0) sound('beep', 1500);
      if (held.h) sound('hum', 2500);
      move(held.x * J.SPEED * dt, held.h * J.SPEED * dt);
    }
    if (carrying && x > J.EDGE) h += (goal() - h) * Math.min(1, dt * 8);
    draw();
    requestAnimationFrame(frame);
  }
  app.querySelectorAll('.jb').forEach((b) => {
    const ax = b.dataset.ax, d = +b.dataset.d;
    const off = () => { if (held[ax] === d) held[ax] = 0; b.classList.remove('down'); };
    b.onpointerdown = (e) => { e.preventDefault(); b.setPointerCapture(e.pointerId); held[ax] = d; b.classList.add('down'); };
    b.onpointerup = b.onpointercancel = b.onlostpointercapture = off;
    b.oncontextmenu = (e) => e.preventDefault();
  });
  // or just drag a finger on the scene: sideways drives, up and down moves the forks
  let finger = null;
  site.onpointerdown = (e) => { site.setPointerCapture(e.pointerId); finger = { id: e.pointerId, x: e.clientX, y: e.clientY }; };
  site.onpointermove = (e) => {
    if (finger?.id !== e.pointerId) return;
    const k = Math.min(site.clientWidth / 600, site.clientHeight / 460);
    move((e.clientX - finger.x) / k, (finger.y - e.clientY) / k);
    finger.x = e.clientX; finger.y = e.clientY;
  };
  site.onpointerup = site.onpointercancel = () => (finger = null);

  nextBox();
  requestAnimationFrame(frame);
}

// The other jobs (JOBS in data.js): same buttons, one step after another. Same numbers in the Android app (ui/WorkScreen.kt).
function work(id) {
  const def = JOBS.find((j) => j.id === id), v = byId(id), F = JOB.FLOOR, K = JOB.K, TIMES = 3;
  let { x, h } = def, step = 0, count = 0, phase = 'play', p = 0; // phase: play → pour (p goes 0..1) → back → play … won
  let from = x;
  const held = { x: 0, h: 0 }, lastSound = {};
  const pic = (veh, cls) => `<g class="${cls}">${svgOf(veh).replace('<svg ', '<svg width="240" height="180" style="overflow:visible" ')}</g>`;
  const prop = (k) => `<g data-prop="${k}">${fineSvg({ id: 'prop:' + k, fine: FINE.props[k] })}</g>`; // js/fine.js
  const ground = { dumptruck: '#b98d5a', excavator: '#b98d5a' }[id] || '#a9b85a';
  const still = { // what never moves, behind the vehicle
    tractortrailer: `<g stroke="#2b2b2b" stroke-width="4" stroke-linejoin="round"><path d="M430 410 V280 L515 215 L600 280 V410 Z" fill="#c0392b"/><path d="M420 286 L515 210 L610 286" fill="none" stroke="#fff" stroke-width="9"/><rect x="468" y="318" width="94" height="92" fill="#5a2a20"/></g>`,
    dumptruck: `<path d="M20 408 H140 L128 452 H32 Z" fill="#5f3f22"/>`,
    excavator: pic(byId('dumptruck'), 'other'),
    combine: '',
    fishbackhoe: ['harbour', 'boat', 'fish', 'quay', 'stones', 'stones', 'stones', 'rock'].map((k) => prop(k)).join(''),
  }[id];
  app.className = 'screen job';
  app.innerHTML = `${topbar(true)}
    <button class="question"></button>
    <div class="jobarea">
      <div class="pad"><button class="jb" data-ax="x" data-d="-1">◀</button><button class="jb" data-ax="x" data-d="1">▶</button></div>
      <div class="site out"><svg viewBox="0 0 600 460" preserveAspectRatio="xMidYMax meet">
        <circle cx="60" cy="60" r="34" fill="#ffd94a"/><path d="M-3000 ${F} H3600 V360 Q2000 300 600 350 Q430 300 300 345 Q120 290 -100 350 Q-1500 300 -3000 360 Z" fill="#b9dd8c"/>
        <rect x="-3000" y="${F}" width="6600" height="60" fill="${ground}"/>
        ${still}<g class="behind"></g>${pic(v, 'truck')}<g class="ahead"></g><g class="dots"></g>
      </svg></div>
      <div class="pad"><button class="jb" data-ax="h" data-d="1">▲</button><button class="jb" data-ax="h" data-d="-1">▼</button></div>
    </div>`;
  bindBack(() => go(jobPick));
  const $ = (s) => app.querySelector(s);
  const site = $('.site'), truck = $('.truck'), back = $('.behind'), front = $('.ahead'), question = $('.question');
  app.querySelectorAll('.vshadow').forEach((e) => e.remove());
  const part = (n, g = truck) => g.querySelector(`[data-part=${n}]`);
  if (id === 'excavator') $('.other').setAttribute('transform', `translate(372 ${F - 162})`);
  part('hay')?.remove();
  const props = (k) => [...site.querySelectorAll(`[data-prop=${k}]`)];
  site.querySelectorAll('.part').forEach((g) => { g.style.transformBox = 'view-box'; g.style.transformOrigin = '0 0'; }); // turn around points of the picture
  const cur = () => def.steps[step];
  const text = () => t(cur()[2]);
  const tell = (queue) => { question.textContent = `🔊 ${text()}`; say(text(), S.lang, queue); };
  question.onclick = () => phase === 'play' && say(text());
  const sound = (name, every) => {
    const now = performance.now();
    if (now - (lastSound[name] || -1e9) > every) { lastSound[name] = now; Sound.play(name); }
  };

  const bale = (bx, by) => `<g transform="translate(${bx} ${by})" stroke="#2b2b2b" stroke-width="3"><rect x="-32" y="-44" width="64" height="44" rx="8" fill="#f2c84b"/><path d="M-12 -44 V0 M12 -44 V0" stroke="#b98a1c"/></g>`;
  const sand = (cx, cy, r) => (r > 1 ? `<ellipse cx="${cx}" cy="${cy}" rx="${r}" ry="${r * 0.7}" fill="#c8a165" stroke="#8a6a3a" stroke-width="3"/>` : '');
  const pouring = (ax, ay, bx, by) => [0, 0.25, 0.5, 0.75].map((o) => { const f = (p * 4 + o) % 1; return sand(ax + (bx - ax) * f, ay + (by - ay) * f * f, 9); }).join('');
  const scenes = {
    tractortrailer() {
      const on = phase === 'play' && step === 2;
      let b = '';
      if (phase === 'play' && !on) { const y = 322 - h * 110; b = `<path d="M120 -3000 V${y - 44}" stroke="#555" stroke-width="5"/>` + bale(120, y); }
      else if (on) b = bale(x + 60, 322);
      else if (phase === 'pour') b = bale(x + 60 + (515 - x - 60) * p, 322 + 84 * p - Math.sin(p * Math.PI) * 90);
      back.innerHTML = b;
    },
    dumptruck() {
      const full = (count + (phase === 'pour' ? p : 0)) / TIMES, y = 452 - 44 * full, w = 48 + 12 * full;
      back.innerHTML = full ? `<path d="M${80 - w} ${y} H${80 + w} L128 452 H32 Z" fill="#c8a165"/>` : '';
      [part('bed'), part('sand')].forEach((g) => g.setAttribute('transform', `rotate(${-42 * h} 52 212)`));
      part('sand').style.display = phase === 'play' || (phase === 'pour' && p < 0.6) ? '' : 'none';
      front.innerHTML = phase === 'pour' ? pouring(x + 18, 345, 85, 440) : '';
    },
    excavator() {
      const a = 15 - 70 * h, r = (a * Math.PI) / 180;
      [part('arm'), part('bucket')].forEach((g) => g.setAttribute('transform', `rotate(${a} 214 174)`));
      const bx = x + (214 + 136 * Math.cos(r) + 24 * Math.sin(r)) * K, by = F - 162 + (174 + 136 * Math.sin(r) - 24 * Math.cos(r)) * K;
      const has = phase === 'play' && step > 0;
      back.innerHTML = phase === 'play' && !step ? `<path d="M168 ${F} Q214 ${F - 78} 262 ${F} Z" fill="#c8a165" stroke="#8a6a3a" stroke-width="3"/>` : '';
      front.innerHTML = has ? sand(bx, by, 17) : phase === 'pour' ? pouring(bx, by + 20, 450, 310) : '';
      const full = Math.max(0.01, (count + (phase === 'pour' ? p : 0)) / TIMES);
      part('sand', $('.other')).setAttribute('transform', `translate(0 100) scale(1 ${full}) translate(0 -100)`);
    },
    fishbackhoe() { // breaks rocks in the harbour, and every time a (bigger) fish jumps out of the sea
      const put = (g, tx, ty, deg = 0, sc = 1) => g.setAttribute('transform', `translate(${tx} ${ty}) rotate(${deg}) scale(${sc})`);
      const show = (g, on) => (g.style.display = on ? '' : 'none');
      const now = performance.now() / 1000, pour = phase === 'pour', back = phase === 'back', hit = pour && p < 0.6;
      const apart = pour && !hit ? (p - 0.6) / 0.4 : 0; // the rock falls apart
      // the arm bends like a real one: boom, arm and hammer, each around its joint. First the legs come down
      const { foot, elbow, pin, tip } = def.joints, k = Math.min(1, h * 2);
      const turn = ([px, py], [cx, cy], deg) => { const r = (deg * Math.PI) / 180, dx = px - cx, dy = py - cy; return [dx * Math.cos(r) - dy * Math.sin(r), dx * Math.sin(r) + dy * Math.cos(r)]; };
      const b = 6 * k, a = 38 + 20 * k, c = 12 * k;
      const e1 = turn(elbow, foot, b).map((v, i) => v + foot[i]), p1 = turn(pin, elbow, a).map((v, i) => v + e1[i]);
      p1[1] += hit ? p * 16 + Math.abs(Math.sin(now * 32)) * -5 : pour ? 10 : 0;
      part('boom').setAttribute('transform', `rotate(${b} ${foot})`);
      part('arm').setAttribute('transform', `translate(${e1}) rotate(${a}) translate(${-elbow[0]} ${-elbow[1]})`);
      part('breaker').setAttribute('transform', `translate(${p1}) rotate(${c}) translate(${-pin[0]} ${-pin[1]})`);
      part('legs').setAttribute('transform', `translate(0 ${-14 * Math.max(0, h * 2 - 1)})`);
      // the rock, its cracks and its two halves; the next one drops from above
      const rock = props('rock')[0], fall = back ? Math.min(1, Math.max(0, (p - 0.5) / 0.35)) : 1;
      show(rock, phase !== 'won' && (!back || fall > 0));
      put(rock, 100, F - 300 * (1 - fall * fall));
      part('a', rock).setAttribute('transform', `translate(${-16 * apart} 0) rotate(${-24 * apart} -44 0)`);
      part('b', rock).setAttribute('transform', `translate(${14 * apart} 0) rotate(${24 * apart} 44 0)`);
      ['c1', 'c2', 'c3'].forEach((n, i) => show(part(n, rock), hit && p > 0.08 + i * 0.17));
      // broken stones: they hop aside to leave room for the next rock
      props('stones').forEach((g, i) => {
        const go = i === count - 1 ? (back ? Math.min(1, p * 2.2) : phase === 'won' ? 0 : 1) : 1;
        show(g, i < count);
        put(g, 100 + ([24, 172, 100][i] - 100) * go, F - Math.sin(go * Math.PI) * 50);
      });
      // sea: the boat rocks, the fish jumps
      put(props('boat')[0], 520, 372 + Math.sin(now * 1.6) * 3, Math.sin(now * 1.1) * 2.5);
      const fish = props('fish')[0];
      show(fish, apart > 0);
      put(fish, 372 + 88 * apart, 412 - 4 * 205 * apart * (1 - apart), -65 + 130 * apart, 0.9 + count * 0.35);
      let f = '';
      if (apart) for (const [sx, s0] of [[372, 0], [460, 0.72]]) for (let i = 0; i < 7; i++) { const s = (apart - s0) / 0.28; if (s > 0 && s < 1) f += `<circle cx="${sx + (i - 3) * 13 * s}" cy="${400 - Math.sin(s * Math.PI) * (52 - Math.abs(i - 3) * 9)}" r="${4.5 - 2.5 * s}" fill="#e8f8ff"/>`; }
      if (hit) for (let i = 0; i < 9; i++) { const s = (p * 7 + i / 9) % 1, d = i / 4 - 1; f += `<circle cx="${102 + d * 74 * s}" cy="${376 - Math.sin(s * Math.PI) * (26 + (i % 3) * 16) + 26 * s}" r="${2 + (i % 3)}" fill="${i % 2 ? '#8d8982' : '#c9c6c0'}"/>`; }
      if (pour) for (let i = 0; i < 6; i++) { const s = hit ? (p * 4 + i / 6) % 1 : apart; f += `<circle cx="${100 + (i - 2.5) * (12 + 14 * s)}" cy="${402 - 26 * s * (1 + (i % 2) * 0.5)}" r="${7 + 17 * s}" fill="#d8d2c6" opacity="${((1 - s) * 0.5).toFixed(2)}"/>`; }
      front.innerHTML = f;
    },
    combine() {
      part('reel').setAttribute('transform', `translate(0 ${-34 * h})`);
      let b = '';
      for (let wx = 262; wx < 600; wx += 13) {
        const cut = phase !== 'play' || x + 228 > wx;
        b += cut ? `<path d="M${wx} ${F} v-12" stroke="#c99a2e" stroke-width="4"/>` : `<path d="M${wx} ${F} v-62" stroke="#c99a2e" stroke-width="4"/><ellipse cx="${wx}" cy="${F - 68}" rx="5" ry="15" fill="#f2c84b" stroke="#b98a1c" stroke-width="2"/>`;
      }
      back.innerHTML = b;
    },
  };
  function draw() {
    const shake = id === 'fishbackhoe' && phase === 'pour' && p < 0.6 ? Math.sin(p * 400) * 0.9 : 0;
    truck.setAttribute('transform', `translate(${x} ${F - 162 + shake})`);
    scenes[id]();
    $('.dots').innerHTML = [...Array(TIMES)].map((_, k) => `<circle cx="${260 + k * 40}" cy="30" r="13" fill="${k < count ? '#4bb543' : '#fff'}" stroke="#2b2b2b" stroke-width="3"/>`).join('');
    const n = phase === 'play' ? cur()[0] + Math.sign(cur()[1] - from) : '';
    app.querySelectorAll('.jb').forEach((b) => b.classList.toggle('next', b.dataset.ax + b.dataset.d === n));
  }
  function begin(queue) {
    from = cur()[0] === 'x' ? x : h;
    tell(queue);
  }
  function move(dx, dh) {
    if (phase !== 'play') return;
    const [ax, to] = cur();
    let val = (ax === 'x' ? x : h) + (ax === 'x' ? dx : dh);
    val = Math.max(Math.min(from, to), Math.min(Math.max(from, to), val));
    if (ax === 'x') x = val; else h = val;
    if (Math.abs(val - to) > (ax === 'x' ? 1 : 0.02)) return;
    if (ax === 'x') x = to; else h = to;
    Sound.play('clank');
    if (++step < def.steps.length) begin(true);
    else finish();
  }
  const glide = async (ms, each) => {
    const t0 = performance.now();
    for (let f = 0; f < 1 && site.isConnected;) { f = Math.min(1, (performance.now() - t0) / ms); each(f); await wait(16); }
    return site.isConnected;
  };
  async function finish() {
    phase = 'pour'; p = 0;
    const breaks = id === 'fishbackhoe';
    let split = false;
    if (breaks) Sound.play('breaker');
    if (!(await glide(breaks ? 3000 : id === 'combine' ? 300 : 1300, (f) => { p = f; if (breaks && f > 0.6 && !split) { split = true; Sound.play('splash'); } }))) return;
    count++;
    Sound.play('pop'); addStar(); sayBravo();
    phase = 'back'; p = 0;
    const [x0, h0] = [x, h];
    if (count < TIMES) {
      const ok = await glide(1600, (f) => {
        // the digger first lifts its hammer and its legs, then drives
        const fx = breaks ? Math.max(0, (f - 0.45) / 0.55) : f, fh = breaks ? Math.min(1, f / 0.45) : f;
        p = f; x = x0 + (def.x - x0) * fx; h = h0 + (def.h - h0) * fh;
      });
      if (!ok) return;
      phase = 'play'; step = 0; p = 0;
      begin(true);
      return;
    }
    phase = 'won';
    Sound.play('win'); confetti();
    say(t('workDone'), S.lang, true);
    await wait(900);
    if (!site.isConnected) return;
    const o = document.createElement('div');
    o.className = 'overlay';
    o.innerHTML = `<div class="win">${svgOf(v)}<b>${t('workDone').split('!')[0]}!</b><div class="row"><button class="btn act" data-a="again">🔁</button><button class="btn act" data-a="jobs">📦</button><button class="btn act" data-a="home">🏠</button></div></div>`;
    app.append(o);
    o.querySelector('[data-a=again]').onclick = () => go(work, id);
    o.querySelector('[data-a=jobs]').onclick = () => go(jobPick);
    o.querySelector('[data-a=home]').onclick = () => go(home);
  }
  let last = performance.now();
  function frame(now) {
    if (!site.isConnected) return;
    const dt = Math.min(0.05, Math.max(0, (now - last) / 1000)); last = now;
    if (phase === 'play' && (held.x || held.h)) {
      if (held.x > 0) sound('engine', 2500); else if (held.x < 0) sound('beep', 1500);
      if (held.h) sound('hum', 2500);
      move(held.x * JOB.SPEED * dt, held.h * 0.6 * dt);
    }
    draw();
    requestAnimationFrame(frame);
  }
  app.querySelectorAll('.jb').forEach((b) => {
    const ax = b.dataset.ax, d = +b.dataset.d;
    const off = () => { if (held[ax] === d) held[ax] = 0; b.classList.remove('down'); };
    b.onpointerdown = (e) => { e.preventDefault(); b.setPointerCapture(e.pointerId); held[ax] = d; b.classList.add('down'); };
    b.onpointerup = b.onpointercancel = b.onlostpointercapture = off;
    b.oncontextmenu = (e) => e.preventDefault();
  });
  let finger = null;
  site.onpointerdown = (e) => { site.setPointerCapture(e.pointerId); finger = { id: e.pointerId, x: e.clientX, y: e.clientY }; };
  site.onpointermove = (e) => {
    if (finger?.id !== e.pointerId) return;
    const k = Math.min(site.clientWidth / 600, site.clientHeight / 460);
    move((e.clientX - finger.x) / k, (finger.y - e.clientY) / k / 150);
    finger.x = e.clientX; finger.y = e.clientY;
  };
  site.onpointerup = site.onpointercancel = () => (finger = null);
  begin(false);
  requestAnimationFrame(frame);
}

// ======================================================================
// WORKSHOP — a vehicle comes in with problems; drag the right tool onto it
// ======================================================================
const PUMP_SVG = `<svg class="pump" viewBox="0 0 100 100"><rect x="18" y="86" width="50" height="10" rx="4" fill="#555"/><rect x="40" y="12" width="6" height="25" fill="#9e9e9e"/><rect x="18" y="6" width="50" height="10" rx="5" fill="#2b2b2b"/><rect x="30" y="30" width="26" height="58" rx="7" fill="#e53935" stroke="#2b2b2b" stroke-width="3.5"/><path d="M56 78 C85 80 95 55 82 35" fill="none" stroke="#2b2b2b" stroke-width="6" stroke-linecap="round"/></svg>`;
const TOOLS = {
  pump: { key: 'tPump', sound: 'pump', icon: PUMP_SVG },
  sponge: { key: 'tSponge', sound: 'scrub', icon: '🧽' },
  wrench: { key: 'tWrench', sound: 'clank', icon: '🔧' },
  fuel: { key: 'tFuel', sound: 'glug', icon: '⛽' },
};
const PROBLEMS = {
  flat: { key: 'pFlat', tool: 'pump' },
  dirty: { key: 'pDirty', tool: 'sponge' },
  smoke: { key: 'pSmoke', tool: 'wrench' },
  fuel: { key: 'pFuel', tool: 'fuel' },
};
const NO_ENGINE = ['bicycle', 'kickscooter'];
const NOT_IN_GARAGE = ['train', 'tram', 'metro', 'snowplow']; // rails, or a snowy scene drawn behind it
const SVGNS = 'http://www.w3.org/2000/svg';
const svgEl = (tag, attrs) => { const e = document.createElementNS(SVGNS, tag); for (const k in attrs) e.setAttribute(k, attrs[k]); return e; };
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
let shopRun = 0;

// parts that can break and be swapped in the big repair (not the whole body)
const BREAKABLE = ['wheel', 'engine', 'exhaust', 'bucket', 'hook', 'ladder', 'hose', 'siren', 'window', 'door', 'headlight', 'bin',
  'sign', 'seat', 'handlebar', 'pedals', 'reel', 'pipe', 'forks', 'roller', 'blade', 'loader', 'suspension', 'drum', 'breaker', 'legs'];

/** A button that says something when tapped and can be dragged (a copy of [icon] follows the finger). */
function draggable(el, { icon, onTap, onStart, onMove, onDrop }) {
  let down = null, ghost = null;
  el.style.touchAction = 'none';
  el.onpointerdown = (e) => { down = { x: e.clientX, y: e.clientY }; try { el.setPointerCapture(e.pointerId); } catch {} };
  el.onpointermove = (e) => {
    if (!down) return;
    if (!ghost && Math.hypot(e.clientX - down.x, e.clientY - down.y) > 10) {
      ghost = document.createElement('div');
      ghost.className = 'tool-drag';
      ghost.innerHTML = icon();
      document.body.appendChild(ghost);
      el.classList.add('dim');
      onStart?.();
    }
    if (ghost) { ghost.style.left = e.clientX + 'px'; ghost.style.top = e.clientY + 'px'; onMove?.(e.clientX, e.clientY); }
  };
  el.onpointerup = (e) => {
    if (!down) return;
    down = null;
    if (ghost) { ghost.remove(); ghost = null; el.classList.remove('dim'); onDrop?.(e.clientX, e.clientY); } else onTap?.();
  };
  el.onpointercancel = () => { down = null; ghost?.remove(); ghost = null; el.classList.remove('dim'); };
}

function workshop() {
  const run = ++shopRun;
  const alive = () => run === shopRun && app.classList.contains('workshop');
  const later = (fn, ms) => setTimeout(() => alive() && fn(), ms);

  app.className = 'screen workshop';
  app.innerHTML = `${topbar(true, `<h2 class="title">🔧 ${t('workshop')}</h2>`)}
    <div class="shop">
      <div class="garage">
        <div class="lift"></div>
        <div class="car"></div>
        <svg class="gauge hidden" viewBox="0 0 100 62">
          <path d="M10 56 A40 40 0 0 1 30 21.4" stroke="#e0241b"/><path d="M30 21.4 A40 40 0 0 1 70 21.4" stroke="#ffc400"/><path d="M70 21.4 A40 40 0 0 1 90 56" stroke="#4bb543"/>
          <text x="50" y="44" font-size="14" text-anchor="middle">⛽</text>
          <line class="needle" x1="50" y1="56" x2="50" y2="22"/><circle cx="50" cy="56" r="5" fill="#2b2b2b"/>
        </svg>
      </div>
      <div class="toolbox"></div>
    </div>`;
  bindBack(() => go(home));

  const carBox = app.querySelector('.car');
  const box = app.querySelector('.toolbox');
  const gauge = app.querySelector('.gauge');
  const needle = gauge.querySelector('.needle');
  let number = 0, last = null, job = null, hintTimer = null, lastScrub = 0;
  const pending = () => job.problems.filter((p) => !job.fixed.includes(p));
  const partName = () => pName(job.part);

  function start() {
    const v = pick(VEHICLES.filter((x) => x.parts.includes('wheel') && !NOT_IN_GARAGE.includes(x.id) && x.id !== last));
    last = v.id;
    // every other customer (after the first) needs a big repair: a broken part to swap
    const repair = number % 2 === 1;
    const possible = Object.keys(PROBLEMS).filter((p) => p === 'flat' || p === 'dirty' || !NO_ENGINE.includes(v.id));
    const count = number < 2 ? 1 : 1 + Math.floor(Math.random() * 3);
    job = { v, repair, problems: repair ? [] : shuffle(possible).slice(0, count), fixed: [], fixing: [], arrived: false, mud: [] };

    carBox.style.transition = 'none';
    carBox.style.transform = 'translateX(-130%)';
    carBox.innerHTML = svgOf(v);
    const svg = (job.svg = carBox.querySelector('svg'));
    svg.querySelector('.vshadow')?.remove(); // the lift is the ground here
    // frame the drawing tightly, wheels standing on the bottom edge (the lift)
    const b = (job.box = svg.getBBox());
    svg.setAttribute('viewBox', `${b.x - 6} ${b.y - 6} ${b.width + 12} ${b.height + 9}`);
    svg.setAttribute('preserveAspectRatio', 'xMidYMax meet');

    if (job.problems.includes('flat')) svg.querySelectorAll('.part[data-part=wheel]').forEach((g) => g.classList.add('flat'));
    if (job.problems.includes('dirty')) {
      const body = [...svg.querySelectorAll('.part:not([data-part=wheel])')].map((g) => g.getBBox());
      const layer = svgEl('g', { class: 'mud' });
      for (let i = 0; i < 5; i++) {
        const bb = body.length ? pick(body) : b;
        const x = bb.x + bb.width * (0.2 + Math.random() * 0.6), y = bb.y + bb.height * (0.2 + Math.random() * 0.6);
        const r = 14 + Math.random() * 10;
        const el = svgEl('g', { transform: `translate(${x} ${y})` });
        el.appendChild(svgEl('circle', { r, fill: '#7a4f24', stroke: 'none' }));
        for (let k = 0; k < 3; k++) el.appendChild(svgEl('circle', { cx: (Math.random() - 0.5) * r * 1.4, cy: (Math.random() - 0.5) * r * 1.2, r: r * (0.45 + Math.random() * 0.3), fill: '#7a4f24', stroke: 'none' }));
        layer.appendChild(el);
        job.mud.push({ x, y, r, left: 1, el });
      }
      svg.appendChild(layer);
    }
    const engine = svg.querySelector('.part[data-part=engine]') || svg.querySelector('.part[data-part=exhaust]');
    const eb = engine?.getBBox();
    job.smokeAt = eb ? { x: eb.x + eb.width / 2, y: eb.y } : { x: b.x + b.width * 0.7, y: b.y + b.height * 0.3 };
    if (job.problems.includes('smoke')) {
      const smoke = (job.smoke = svgEl('g', { class: 'smoke', transform: `translate(${job.smokeAt.x} ${job.smokeAt.y - 10})` }));
      for (let i = 0; i < 3; i++) smoke.appendChild(svgEl('circle', { r: 20, fill: '#7d7d7d', stroke: 'none' }));
      svg.appendChild(smoke);
    }
    gauge.classList.toggle('hidden', !job.problems.includes('fuel'));
    needle.style.transition = 'none';
    needle.style.transform = 'rotate(-90deg)';
    if (repair) breakPart(); else toolsPanel();

    // drive in with its own sound, then tell what's wrong
    Sound.play(v.sound);
    void carBox.offsetWidth;
    carBox.style.transition = 'transform 1.6s ease-in-out';
    carBox.style.transform = 'none';
    later(() => {
      job.arrived = true;
      sayQ((l) => t('arrives', l).replace('{n}', vName(v, l)));
      if (repair) sayQ((l) => t('broken', l), true);
      else job.problems.forEach((p) => sayQ((l) => t(PROBLEMS[p].key, l), true));
      armHint();
    }, 1600);
  }

  // stuck for a while? the right tool bounces and the instruction is said again
  function armHint() {
    clearTimeout(hintTimer);
    app.querySelectorAll('.bounce').forEach((x) => x.classList.remove('bounce'));
    if (!job.arrived || job.done) return;
    hintTimer = later(() => {
      if (job.repair) return job.hint?.();
      const p = pending()[0];
      if (!p) return;
      box.querySelector(`[data-tool=${PROBLEMS[p].tool}]`)?.classList.add('bounce');
      sayQ((l) => t(PROBLEMS[p].key, l));
    }, 9000);
  }

  // ---------- quick fixes: pump, sponge, wrench, fuel ----------
  function toolsPanel() {
    box.innerHTML = Object.entries(TOOLS).map(([k, tl]) => `<button class="tool" data-tool="${k}" aria-label="${t(tl.key)}">${tl.icon}</button>`).join('');
    box.querySelectorAll('.tool').forEach((btn) => {
      const tool = btn.dataset.tool;
      draggable(btn, {
        icon: () => TOOLS[tool].icon,
        onTap: () => { armHint(); sayQ((l) => t(TOOLS[tool].key, l)); },
        onStart: armHint,
        onMove: (x, y) => tool === 'sponge' && scrub(x, y),
        onDrop: (x, y) => drop(tool, x, y),
      });
    });
  }

  async function fix(p) {
    if (job.fixed.includes(p) || job.fixing.includes(p)) return;
    const j = job;
    j.fixing.push(p);
    if (p === 'flat') { j.svg.querySelectorAll('.flat').forEach((g) => g.classList.remove('flat')); await wait(1300); }
    if (p === 'fuel') { needle.style.transition = 'transform 1.4s ease-in-out'; needle.style.transform = 'rotate(90deg)'; await wait(1400); }
    if (p === 'smoke') {
      const w = svgEl('text', { x: j.smokeAt.x, y: j.smokeAt.y, class: 'spin', 'font-size': 44, 'text-anchor': 'middle', 'dominant-baseline': 'central', stroke: 'none' });
      w.textContent = '🔧';
      j.svg.appendChild(w);
      await wait(900);
      j.smoke.classList.add('gone');
      await wait(500);
      w.remove();
    }
    if (j !== job || !alive()) return;
    j.fixed.push(p);
    if (pending().length) { sayBravo(); armHint(); } else finish();
  }

  // everything fixed: celebrate and wave goodbye
  function finish() {
    job.done = true;
    clearTimeout(hintTimer);
    const v = job.v;
    later(() => {
      Sound.play('win'); confetti(); addStar();
      sayBravo(); sayQ((l) => t('fixed', l).replace('{N}', cap(vName(v, l))).replace('{n}', vName(v, l)), true);
      later(() => {
        Sound.play(v.sound);
        carBox.style.transition = 'transform 1.5s ease-in-out';
        carBox.style.transform = 'translateX(130%)';
        later(() => { number++; start(); }, 1500);
      }, 2600);
    }, 500);
  }

  /** Screen point → drawing coordinates. */
  const toSvg = (cx, cy) => {
    const ctm = job.svg.getScreenCTM();
    return ctm ? new DOMPoint(cx, cy).matrixTransform(ctm.inverse()) : null;
  };
  /** Where a screen point falls on the vehicle drawing, or null if off the vehicle. */
  function onCar(cx, cy) {
    const q = toSvg(cx, cy);
    const b = job.box, m = 30;
    return q && q.x > b.x - m && q.x < b.x + b.width + m && q.y > b.y - m && q.y < b.y + b.height + m ? q : null;
  }

  function scrub(cx, cy) {
    if (!job.arrived || !pending().includes('dirty')) return;
    const q = onCar(cx, cy);
    if (!q) return;
    let touched = false;
    for (const m of job.mud) {
      if (m.left > 0 && Math.hypot(q.x - m.x, q.y - m.y) < m.r + 30) {
        m.left = Math.max(0, m.left - 0.07); touched = true;
        m.el.setAttribute('transform', `translate(${m.x} ${m.y}) scale(${0.6 + 0.4 * m.left})`);
        m.el.setAttribute('opacity', 0.9 * m.left);
      }
    }
    if (touched && Date.now() - lastScrub > 900) { lastScrub = Date.now(); Sound.play('scrub'); }
    if (job.mud.every((m) => m.left <= 0)) { Sound.play('pop'); fix('dirty'); }
  }

  function drop(tool, cx, cy) {
    armHint();
    if (!job.arrived || !onCar(cx, cy)) return;
    if (tool === 'sponge') { scrub(cx, cy); if (pending().includes('dirty')) return; }
    const p = pending().find((x) => PROBLEMS[x].tool === tool);
    if (p) {
      if (tool !== 'sponge') Sound.play(TOOLS[tool].sound);
      fix(p);
    } else if (pending().length) {
      Sound.play('oops');
      sayQ((l) => t('useTool', l).replace('{n}', t(TOOLS[PROBLEMS[pending()[0]].tool].key, l)));
    }
  }

  // ---------- big repair: diagnose → spare part → take off → fit → tighten ----------
  const partGroups = (svg = job.svg) => [...svg.querySelectorAll(`.part[data-part="${job.part}"]`)];
  const union = (els) => {
    const bs = els.map((g) => g.getBBox());
    const x = Math.min(...bs.map((b) => b.x)), y = Math.min(...bs.map((b) => b.y));
    return { x, y, width: Math.max(...bs.map((b) => b.x + b.width)) - x, height: Math.max(...bs.map((b) => b.y + b.height)) - y };
  };
  /** A small picture of one part of the current vehicle, new and shiny. */
  // [one]: just one of its pieces (one wheel, one window), so it shows big on a small card
  const partPicture = (part, one = false) => {
    const key = part + (one ? '1' : '');
    if (job.pics?.[key]) return job.pics[key];
    const groups = [...job.svg.querySelectorAll(`.part[data-part="${part}"]`)];
    let els = groups.flatMap((g) => [...g.children]);
    if (one) {
      const big = els.map((e) => [e, e.getBBox()]).sort((a, c) => c[1].width * c[1].height - a[1].width * a[1].height)[0][1];
      els = els.filter((e) => {
        const r = e.getBBox(), cx = r.x + r.width / 2, cy = r.y + r.height / 2;
        return cx >= big.x - 5 && cx <= big.x + big.width + 5 && cy >= big.y - 5 && cy <= big.y + big.height + 5;
      });
    }
    const b = union(els);
    const m = 6;
    job.pics = job.pics || {};
    return (job.pics[key] = `<svg class="spare-pic" viewBox="${b.x - m} ${b.y - m} ${b.width + 2 * m} ${b.height + 2 * m}" stroke="#2b2b2b" stroke-width="4" stroke-linejoin="round" stroke-linecap="round">${els.map((e) => e.outerHTML).join('')}</svg>`);
  };

  function breakPart() {
    const options = job.v.parts.filter((p) => BREAKABLE.includes(p));
    job.part = pick(options.length ? options : ['wheel']);
    partPicture(job.part); partPicture(job.part, true); // keep pictures of it before it gets taken off
    const groups = partGroups();
    groups.forEach((g) => g.classList.add('broken'));
    // cracks across the broken part
    const b = (job.partBox = union(groups));
    const crack = (job.crack = svgEl('g', { class: 'crack' }));
    for (const g of groups) {
      const gb = g.getBBox();
      const x0 = gb.x + gb.width * 0.25, y0 = gb.y + gb.height * 0.2, w = gb.width * 0.5, h = gb.height * 0.6;
      crack.appendChild(svgEl('path', { d: `M${x0} ${y0} l${w * 0.35} ${h * 0.3} l${-w * 0.2} ${h * 0.15} l${w * 0.6} ${h * 0.55}`, fill: 'none', stroke: '#2b2b2b', 'stroke-width': 3 }));
    }
    job.svg.appendChild(crack);
    job.stage = 'diagnose';
    job.hint = () => { box.querySelector('[data-lens]')?.classList.add('bounce'); sayQ((l) => t('broken', l)); };
    box.innerHTML = `<button class="tool" data-lens aria-label="${t('tLens')}">🔍</button>`;
    draggable(box.querySelector('[data-lens]'), {
      icon: () => '🔍',
      onTap: () => { armHint(); sayQ((l) => t('tLens', l)); },
      onStart: armHint,
      onMove: (x, y) => look(x, y),
      onDrop: (x, y) => look(x, y),
    });
    job.partCentre = { x: b.x + b.width / 2, y: b.y + b.height / 2 };
  }

  /** Is the screen point over the broken part? (the magnifying glass sits just above the finger) */
  function overPart(cx, cy, slack = 12) {
    for (const [dx, dy] of [[0, 0], [0, -40]]) {
      const q = toSvg(cx + dx, cy + dy);
      if (!q) continue;
      for (const g of partGroups()) {
        const b = g.getBBox();
        if (q.x > b.x - slack && q.x < b.x + b.width + slack && q.y > b.y - slack && q.y < b.y + b.height + slack) return true;
      }
    }
    return false;
  }

  function look(cx, cy) {
    if (!job.arrived || job.stage !== 'diagnose' || !overPart(cx, cy)) return;
    job.stage = 'found';
    document.querySelector('.tool-drag')?.remove();
    partGroups().forEach((g) => g.classList.add('found'));
    Sound.play('beep');
    sayQ((l) => t('found', l).replace('{n}', pName(job.part, l)));
    sayQ((l) => t('mustChange', l).replace('{n}', pName(job.part, l)), true);
    armHint();
    later(sparesPanel, 3000);
  }

  function sparesPanel() {
    job.stage = 'spares';
    partGroups().forEach((g) => g.classList.remove('found'));
    const others = shuffle(job.v.parts.filter((p) => p !== job.part)).slice(0, 2);
    const cards = shuffle([job.part, ...others]);
    box.innerHTML = cards.map((p) => `<button class="tool spare" data-spare="${p}" aria-label="${pName(p)}">${partPicture(p, true)}</button>`).join('');
    job.hint = () => { box.querySelector(`[data-spare="${job.part}"]`)?.classList.add('bounce'); sayQ((l) => t('pickSpare', l)); };
    sayQ((l) => t('pickSpare', l));
    armHint();
    box.querySelectorAll('[data-spare]').forEach((btn) => (btn.onclick = () => {
      if (job.stage !== 'spares') return;
      armHint();
      const p = btn.dataset.spare;
      if (p === job.part) {
        Sound.play('pop');
        btn.classList.add('right');
        sayQ((l) => t('thatsIt', l)); sayPart(job.part, true);
        job.stage = 'picked';
        later(removePanel, 2200);
      } else {
        btn.classList.remove('wrong'); void btn.offsetWidth; btn.classList.add('wrong');
        Sound.play('oops');
        sayQ((l) => t('thatIs', l).replace('{n}', pName(p, l))); sayQ((l) => t('needN', l).replace('{n}', pName(job.part, l)), true);
      }
    }));
  }

  function removePanel() {
    job.stage = 'remove';
    // the bin stands in the garage; the new part waits in the toolbox
    box.innerHTML = `<div class="tool spare waiting">${partPicture(job.part, true)}</div>`;
    const trash = document.createElement('div');
    trash.className = 'trash';
    trash.textContent = '🗑️';
    app.querySelector('.garage').appendChild(trash);
    job.hint = () => { trash.classList.add('bounce'); partGroups().forEach((g) => g.classList.add('found')); sayQ((l) => t('removeOld', l)); };
    sayQ((l) => t('removeOld', l));
    armHint();
    // drag the broken part itself off the vehicle
    const groups = partGroups();
    const layer = svgEl('g', { class: 'old' });
    groups.forEach((g) => layer.appendChild(g));
    layer.appendChild(job.crack);
    job.svg.appendChild(layer);
    let from = null;
    job.svg.style.touchAction = 'none';
    layer.onpointerdown = (e) => {
      if (job.stage !== 'remove') return;
      from = toSvg(e.clientX, e.clientY);
      try { layer.setPointerCapture(e.pointerId); } catch {}
      layer.classList.add('lifted');
      groups.forEach((g) => g.classList.remove('found'));
      armHint();
    };
    layer.onpointermove = (e) => {
      if (!from) return;
      const q = toSvg(e.clientX, e.clientY);
      layer.setAttribute('transform', `translate(${q.x - from.x} ${q.y - from.y})`);
    };
    layer.onpointerup = layer.onpointercancel = (e) => {
      if (!from) return;
      const q = toSvg(e.clientX, e.clientY);
      const moved = Math.hypot(q.x - from.x, q.y - from.y);
      const tr = trash.getBoundingClientRect();
      const inTrash = e.clientX > tr.left - 30 && e.clientX < tr.right + 30 && e.clientY > tr.top - 30 && e.clientY < tr.bottom + 30;
      from = null;
      layer.classList.remove('lifted');
      if (inTrash || moved > 90) {
        // away it goes
        job.stage = 'removed';
        Sound.play('clank');
        layer.classList.add('gone');
        trash.classList.add('gulp');
        later(() => { layer.remove(); trash.remove(); mountPanel(); }, 700);
      } else {
        layer.setAttribute('transform', '');
      }
    };
  }

  function mountPanel() {
    job.stage = 'mount';
    // the empty spot, drawn as a dashed outline
    const slot = (job.slot = svgEl('g', { class: 'slot' }));
    slot.innerHTML = partPicture(job.part).replace(/^<svg[^>]*>|<\/svg>$/g, '');
    job.svg.appendChild(slot);
    box.innerHTML = `<button class="tool spare" data-new aria-label="${partName()}">${partPicture(job.part, true)}</button>`;
    const btn = box.querySelector('[data-new]');
    job.hint = () => { btn.classList.add('bounce'); slot.classList.add('pulse'); sayQ((l) => t('mountNew', l)); };
    sayQ((l) => t('mountNew', l));
    armHint();
    draggable(btn, {
      icon: () => partPicture(job.part, true),
      onTap: () => { armHint(); sayPart(job.part); },
      onStart: armHint,
      onDrop: (x, y) => {
        armHint();
        const r = slot.getBoundingClientRect();
        const near = x > r.left - 50 && x < r.right + 50 && y > r.top - 70 && y < r.bottom + 50;
        if (!near) return;
        job.stage = 'mounted';
        Sound.play('pop');
        slot.remove();
        const fresh = svgEl('g', { class: 'newpart' });
        fresh.innerHTML = partPicture(job.part).replace(/^<svg[^>]*>|<\/svg>$/g, '');
        job.svg.appendChild(fresh);
        box.innerHTML = '<div class="tool">🔧</div>';
        later(boltsStage, 700);
      },
    });
  }

  function boltsStage() {
    job.stage = 'bolts';
    // a bolt on each big piece of the part (each wheel...), at least two
    const b = job.partBox;
    const pieces = [...job.svg.querySelectorAll('.newpart > *')].map((e) => e.getBBox())
      .filter((r) => r.width * r.height > b.width * b.height * 0.02).sort((p, q) => q.width * q.height - p.width * p.height);
    const spots = [];
    for (const r of pieces) {
      const c = { x: r.x + r.width / 2, y: r.y + r.height / 2 };
      if (spots.every((s) => Math.hypot(s.x - c.x, s.y - c.y) > 30)) spots.push(c);
      if (spots.length === 3) break;
    }
    if (spots.length < 2) {
      spots.length = 0;
      const cy = b.y + b.height / 2;
      spots.push({ x: b.x + b.width * 0.25, y: cy }, { x: b.x + b.width * 0.75, y: cy });
    }
    const size = Math.max(11, Math.min(18, Math.max(b.width, b.height) * 0.14));
    let left = spots.length;
    job.hint = () => { job.svg.querySelectorAll('.bolt:not(.tight)').forEach((x) => x.classList.add('pulse')); sayQ((l) => t('tighten', l)); };
    sayQ((l) => t('tighten', l));
    armHint();
    for (const s of spots) {
      const g = svgEl('g', { class: 'bolt', transform: `translate(${s.x} ${s.y})` });
      g.innerHTML = `<circle r="${size + 4}" fill="#fff" stroke="none"/><g class="head"><circle r="${size}" fill="#ff6b1a" stroke="#2b2b2b" stroke-width="3"/><path d="M${-size * 0.55} 0 H${size * 0.55} M0 ${-size * 0.55} V${size * 0.55}" stroke="#2b2b2b" stroke-width="3"/></g><circle r="${size * 2.4}" fill="${T}" stroke="none"/>`;
      g.onpointerdown = () => {
        if (g.classList.contains('tight')) return;
        g.classList.add('tight');
        g.classList.remove('pulse');
        Sound.play('clank');
        armHint();
        if (--left === 0) later(finish, 600);
      };
      job.svg.appendChild(g);
    }
  }

  start();
}

// ======================================================================
// YOUR VOICES — the grown-ups record the names; the child hears mum, dad or the grandparents
// ======================================================================
function voicesScreen(lang = S.lang) {
  const rows = [
    ...Object.entries(PHRASES).map(([k, icon]) => ({ id: 'say-' + k, pic: `<i>${icon}</i>`, text: phrase(k, lang) })),
    ...VEHICLES.map((v) => ({ id: v.id, pic: svgOf(v), text: cap(vName(v, lang)) })),
  ];
  const key = (id) => `${lang}.${id}`;
  app.className = 'screen voices';
  app.innerHTML = `${topbar(true, `<b class="title">🎙️ ${t('voices')}</b>`)}
    <div class="langs">${LANGS.map((l) => `<button class="flag ${l.id === lang ? 'on' : ''}" data-lang="${l.id}">${l.flag}</button>`).join('')}<b class="vcount"></b></div>
    <p class="vhint">${t('voicesHint')}</p>
    <div class="vrows">${rows.map((r) => `<div class="vrow" data-row="${r.id}"><span class="vpic">${r.pic}</span><b></b><span class="vbtns"></span></div>`).join('')}</div>`;
  bindBack(() => go(settings));
  app.querySelectorAll('[data-lang]').forEach((b) => (b.onclick = () => go(voicesScreen, b.dataset.lang)));
  const hint = app.querySelector('.vhint');
  const note = (k) => { hint.textContent = t(k); hint.classList.toggle('bad', k !== 'voicesHint'); };
  const here = () => app.contains(hint);

  const play = (text) => say(text, lang);
  function draw(r, live = false) {
    const row = app.querySelector(`[data-row="${r.id}"]`), box = row.querySelector('.vbtns');
    row.querySelector('b').textContent = r.text;
    row.classList.toggle('live', live);
    const have = Voices.has(key(r.id));
    box.innerHTML = live ? '<button class="btn rec" data-v="stop" aria-label="stop">⏹️</button>'
      : have ? '<button class="btn" data-v="play" aria-label="play">▶️</button><button class="btn" data-v="del" aria-label="delete">🗑️</button>'
      : '<button class="btn" data-v="rec" aria-label="record">🎙️</button>';
    box.querySelectorAll('[data-v]').forEach((b) => (b.onclick = () => acts[b.dataset.v](r, b)));
    app.querySelector('.vcount').textContent = `${rows.filter((x) => Voices.has(key(x.id))).length} / ${rows.length}`;
  }
  const acts = {
    async rec(r) {
      if (Voices.busy) return; // one at a time
      hush(); note('voicesHint');
      const result = await Voices.record(key(r.id), () => here() && draw(r, true));
      if (!here()) return;
      draw(r);
      if (result === 'ok') play(r.text);
      else if (result !== 'cancelled') note(result === 'denied' ? 'micDenied' : 'micQuiet');
    },
    stop: () => Voices.stop(),
    play: (r) => { if (!Voices.busy) play(r.text); },
    // touch twice, so that small fingers do not delete a voice
    async del(r, b) {
      if (!b.classList.contains('sure')) {
        b.classList.add('sure'); b.textContent = '🗑️?';
        setTimeout(() => { if (b.isConnected) { b.classList.remove('sure'); b.textContent = '🗑️'; } }, 2500);
        return;
      }
      hush();
      await Voices.remove(key(r.id)).catch(console.warn);
      if (here()) draw(r);
    },
  };
  rows.forEach((r) => draw(r));
}
document.addEventListener('visibilitychange', () => { if (document.hidden) Voices.cancel(); });

// ---------- start ----------
// re-layout the puzzle when the phone is rotated
let resizeTimer;
window.addEventListener('resize', () => {
  clearTimeout(resizeTimer);
  resizeTimer = setTimeout(() => { if (app.classList.contains('puzzle') && curPuzzle && !app.querySelector('.overlay')) puzzle(curPuzzle); }, 300);
});

if ('serviceWorker' in navigator && (location.protocol === 'https:' || location.hostname === 'localhost')) {
  navigator.serviceWorker.register('sw.js');
}
document.addEventListener('contextmenu', (e) => e.preventDefault());
home();
// greet the child (browsers that block speech before the first tap stay quiet; tapping the logo says it again)
setTimeout(() => Voices.ready.then(() => say(hello())), 600);
Play.check();
setInterval(() => Play.tick(), 1000);
