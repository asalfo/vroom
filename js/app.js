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
  cat: 'all',
};
const save = () => {
  localStorage.setItem('vroom.lang', S.lang);
  localStorage.setItem('vroom.stars', S.stars);
  localStorage.setItem('vroom.level', S.level);
};

// ---------- texts ----------
const TXT = {
  discover: { es: 'Descubrir', fr: 'Découvrir', en: 'Discover' },
  puzzle: { es: 'Puzle', fr: 'Puzzle', en: 'Puzzle' },
  quiz: { es: '¿Dónde está?', fr: 'Où est-il ?', en: 'Where is it?' },
  findPart: { es: 'Las partes', fr: 'Les parties', en: 'The parts' },
  where: { es: '¿Dónde está {n}?', fr: 'Où est {n} ?', en: 'Where is the {n}?' },
  wherePl: { es: '¿Dónde están {n}?', fr: 'Où sont {n} ?', en: 'Where are the {n}?' },
  bravo: { es: '¡Muy bien!', fr: 'Bravo !', en: 'Great job!' },
  again: { es: '¡Inténtalo otra vez!', fr: 'Essaie encore !', en: 'Try again!' },
  thatIs: { es: 'Esto es {n}.', fr: "Ça, c'est {n}.", en: 'That is the {n}.' },
  touchParts: { es: '¡Toca las partes!', fr: 'Touche les parties !', en: 'Touch the parts!' },
  hello: { es: '¡Hola! ¿A qué jugamos?', fr: 'Coucou ! On joue à quoi ?', en: 'Hello! What shall we play?' },
};
const t = (k, lang = S.lang) => TXT[k][lang];
const cap = (s) => s.charAt(0).toUpperCase() + s.slice(1);
const vName = (v, lang = S.lang) => v.name[lang];
const pName = (p, lang = S.lang) => PARTS[p][lang];
const whereText = (name, plural, lang = S.lang) => t(plural ? 'wherePl' : 'where', lang).replace('{n}', name);

// ---------- speech ----------
let voices = [];
if ('speechSynthesis' in window) {
  const load = () => (voices = speechSynthesis.getVoices());
  load();
  speechSynthesis.onvoiceschanged = load;
}
function say(text, lang = S.lang, queue = false) {
  if (!('speechSynthesis' in window)) return;
  const code = LANGS.find((l) => l.id === lang).code;
  const u = new SpeechSynthesisUtterance(text);
  u.lang = code;
  u.voice =
    voices.find((v) => v.lang.replace('_', '-') === code) ||
    voices.find((v) => v.lang.toLowerCase().startsWith(lang)) || null;
  u.rate = 0.85;
  u.pitch = 1.15;
  if (!queue) speechSynthesis.cancel();
  setTimeout(() => speechSynthesis.speak(u), queue ? 0 : 60);
}

// ---------- small UI helpers ----------
const svgOf = (v, cls = '', viewBox = '0 0 400 300') =>
  `<svg class="veh ${cls}" viewBox="${viewBox}" preserveAspectRatio="xMidYMid meet" stroke="#2b2b2b" stroke-width="4" stroke-linejoin="round" stroke-linecap="round">${v.svg}</svg>`;
const shuffle = (a) => { a = [...a]; for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
const pick = (a) => a[Math.floor(Math.random() * a.length)];
const byId = (id) => VEHICLES.find((v) => v.id === id);

function topbar(back, middle = '') {
  return `<header class="top">
    ${back ? '<button class="btn round back" data-back aria-label="back">◀</button>' : '<span></span>'}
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
const go = (fn, ...args) => { speechSynthesis?.cancel?.(); window.scrollTo(0, 0); fn(...args); };

// ======================================================================
// HOME
// ======================================================================
function home() {
  app.className = 'screen home';
  app.innerHTML = `
    ${topbar(false, `<div class="langs">${LANGS.map((l) => `<button class="flag ${l.id === S.lang ? 'on' : ''}" data-lang="${l.id}">${l.flag}</button>`).join('')}</div>`)}
    <h1 class="logo">Vroom!</h1>
    <div class="road"><div class="road-car">${svgOf(pick(VEHICLES))}</div></div>
    <nav class="games">
      <button class="game g1" data-go="discover"><span>🔍</span><b>${t('discover')}</b></button>
      <button class="game g2" data-go="puzzle"><span>🧩</span><b>${t('puzzle')}</b></button>
      <button class="game g3" data-go="quiz"><span>❓</span><b>${t('quiz')}</b></button>
      <button class="game g4" data-go="parts"><span>👆</span><b>${t('findPart')}</b></button>
    </nav>`;
  app.querySelectorAll('[data-lang]').forEach((b) => (b.onclick = () => {
    S.lang = b.dataset.lang; save(); home(); say(t('hello'));
  }));
  const screens = { discover: explore, puzzle: puzzlePick, quiz, parts: partsQuiz };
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

function vehicleGrid(onTap) {
  return `<div class="grid">${inCat().map((v) =>
    `<button class="card" data-id="${v.id}">${svgOf(v)}<b>${cap(vName(v))}</b></button>`).join('')}</div>`;
}

function explore() {
  app.className = 'screen explore';
  app.innerHTML = topbar(true, catChips()) + vehicleGrid();
  bindBack(() => go(home));
  bindChips(explore);
  app.querySelectorAll('.card').forEach((c) => (c.onclick = () => go(detail, c.dataset.id)));
}

function detail(id) {
  const v = byId(id);
  const list = inCat().length ? inCat() : VEHICLES;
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
      <button class="btn act" data-a="puzzle">🧩</button>
    </div>`;
  bindBack(() => go(explore));
  app.querySelectorAll('[data-say]').forEach((b) => (b.onclick = () => say(cap(vName(v, b.dataset.say)), b.dataset.say)));
  app.querySelector('.prev').onclick = () => go(detail, list[(idx - 1 + list.length) % list.length].id);
  app.querySelector('.next').onclick = () => go(detail, list[(idx + 1) % list.length].id);
  app.querySelector('[data-a=sound]').onclick = () => Sound.play(v.sound);
  app.querySelector('[data-a=use]').onclick = () => say(v.use[S.lang]);
  app.querySelector('[data-a=puzzle]').onclick = () => go(puzzle, v.id);

  const bubble = app.querySelector('.bubble');
  app.querySelectorAll('.big .part').forEach((g) => (g.onclick = (e) => {
    e.stopPropagation();
    const p = g.dataset.part;
    app.querySelectorAll('.big .part').forEach((x) => x.classList.toggle('hl', x === g));
    bubble.innerHTML = LANGS.map((l) =>
      `<button class="pname ${l.id === S.lang ? 'on' : ''}" data-lang="${l.id}"><span>${l.flag}</span>${cap(pName(p, l.id))}</button>`).join('');
    bubble.classList.remove('hidden');
    bubble.querySelectorAll('[data-lang]').forEach((b) => (b.onclick = (ev) => { ev.stopPropagation(); say(cap(pName(p, b.dataset.lang)), b.dataset.lang); }));
    say(cap(pName(p)));
  }));
  app.querySelector('.big').onclick = () => {
    bubble.classList.add('hidden');
    app.querySelectorAll('.big .part').forEach((x) => x.classList.remove('hl'));
  };
  say(cap(vName(v)));
}

// ======================================================================
// PUZZLE
// ======================================================================
// puzzle difficulty: grid size, how visible the guide picture is, how close a piece must be to snap
const LEVELS = {
  easy: { cols: 2, rows: 2, stars: '⭐', ghost: 'color', snap: 0.45, name: { es: 'Fácil', fr: 'Facile', en: 'Easy' } },
  medium: { cols: 3, rows: 2, stars: '⭐⭐', ghost: 'grey', snap: 0.35, name: { es: 'Medio', fr: 'Moyen', en: 'Medium' } },
  hard: { cols: 4, rows: 3, stars: '⭐⭐⭐', ghost: 'none', snap: 0.3, name: { es: 'Difícil', fr: 'Difficile', en: 'Hard' } },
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
    say(t('bravo')); say(cap(vName(v)), S.lang, true);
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
  const options = shuffle([target, ...shuffle(VEHICLES.filter((v) => v !== target)).slice(0, 2)]);
  const q = whereText(vName(target), false);
  app.className = 'screen quiz';
  app.innerHTML = `${topbar(true)}
    <button class="question" data-q>🔊 ${q}</button>
    <div class="choices">${options.map((v) => `<button class="card" data-id="${v.id}">${svgOf(v)}</button>`).join('')}</div>`;
  bindBack(() => go(home));
  app.querySelector('[data-q]').onclick = () => say(q);
  let done = false;
  app.querySelectorAll('.card').forEach((c) => (c.onclick = () => {
    if (done) return;
    if (c.dataset.id === target.id) {
      done = true;
      c.classList.add('right'); Sound.play('win'); confetti(25); addStar();
      say(t('bravo')); say(cap(vName(target)), S.lang, true);
      setTimeout(() => app.className.includes('quiz') && quiz(), 2600);
    } else {
      c.classList.remove('wrong'); void c.offsetWidth; c.classList.add('wrong');
      Sound.play('oops');
      say(t('thatIs').replace('{n}', vName(byId(c.dataset.id)))); say(t('again'), S.lang, true);
    }
  }));
  say(q);
}

// ======================================================================
// FIND THE PART
// ======================================================================
let lastPart = null;
function partsQuiz() {
  let v, part;
  do { v = pick(VEHICLES.filter((x) => x.parts.length >= 2)); part = pick(v.parts); } while (v.id + part === lastPart);
  lastPart = v.id + part;
  const q = whereText(pName(part), PARTS[part].pl);
  app.className = 'screen parts';
  app.innerHTML = `${topbar(true)}
    <button class="question" data-q>🔊 ${q}</button>
    <div class="big">${svgOf(v)}</div>`;
  bindBack(() => go(home));
  app.querySelector('[data-q]').onclick = () => say(q);
  let done = false;
  app.querySelectorAll('.big .part').forEach((g) => (g.onclick = () => {
    if (done) return;
    const p = g.dataset.part;
    if (p === part) {
      done = true;
      app.querySelectorAll(`.big .part[data-part="${p}"]`).forEach((x) => x.classList.add('right'));
      Sound.play('win'); confetti(25); addStar();
      say(t('bravo')); say(cap(pName(p)), S.lang, true);
      setTimeout(() => app.className.includes('parts') && partsQuiz(), 2600);
    } else {
      g.classList.remove('nope'); void g.getBoundingClientRect(); g.classList.add('nope');
      Sound.play('oops');
      say(t('thatIs').replace('{n}', pName(p))); say(t('again'), S.lang, true);
    }
  }));
  say(q);
}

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
