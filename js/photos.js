/* Vroom! — vehicles made from a photo: take a picture, draw around the vehicle with a finger, say what it is.
   The pictures stay in this browser (IndexedDB); they are never sent anywhere. */
const Photos = (() => {
  const W = 800, H = 600; // twice the size of the drawings
  const supported = !!window.indexedDB;

  const open = () => new Promise((ok, fail) => {
    const r = indexedDB.open('vroom-photos', 1);
    r.onupgradeneeded = () => r.result.createObjectStore('vehicles', { keyPath: 'id' });
    r.onsuccess = () => ok(r.result);
    r.onerror = () => fail(r.error);
  });
  const store = async (mode, work) => {
    const db = await open();
    try {
      return await new Promise((ok, fail) => {
        const tx = db.transaction('vehicles', mode);
        const r = work(tx.objectStore('vehicles'));
        tx.oncomplete = () => ok(r.result);
        tx.onerror = tx.onabort = () => fail(tx.error);
      });
    } finally { db.close(); }
  };

  // "el coche" → "mi coche", "la voiture" → "ma voiture", "car" → "my car"
  const my = {
    es: (n) => n.replace(/^(el|la) /, 'mi ').replace(/^(los|las) /, 'mis '),
    fr: (n) => n.replace(/^(le |l['’])/, 'mon ').replace(/^la /, 'ma ').replace(/^les /, 'mes '),
    en: (n) => 'my ' + n,
  };
  // everything but the picture and the name comes from the vehicle it looks like
  function build({ id, like, name, data }) {
    const model = VEHICLES.find((v) => v.id === like) || VEHICLES.find((v) => v.id === 'car');
    const names = {};
    for (const l of ['es', 'fr', 'en']) {
      const base = name || my[l](model.name[l]);
      let n = 1;
      const text = () => (n > 1 ? `${base} ${n}` : base);
      while (VEHICLES.some((v) => v.name[l].toLowerCase() === text().toLowerCase())) n++;
      names[l] = text();
    }
    const url = URL.createObjectURL(new Blob([data], { type: 'image/png' }));
    return {
      id, like: model.id, photo: url, mine: true, cat: model.cat, sound: model.sound, use: model.use, name: names, parts: [], wheels: [],
      svg: `<image href="${url}" x="0" y="0" width="400" height="300"/>`,
    };
  }

  const ready = !supported ? Promise.resolve() : store('readonly', (s) => s.getAll())
    .then((all) => all.forEach((p) => VEHICLES.push(build(p)))).catch(() => { /* private browsing: no photos */ });

  // a closed line through the middle of every two points, so that a shaky finger looks smooth
  function trace(ctx, pts) {
    const mid = (a, b) => [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
    ctx.beginPath();
    ctx.moveTo(...mid(pts[pts.length - 1], pts[0]));
    pts.forEach((p, i) => ctx.quadraticCurveTo(...p, ...mid(p, pts[(i + 1) % pts.length])));
    ctx.closePath();
  }
  // the piece of the photo inside the line (the middle of it, if there is no line), like a sticker with a white edge
  function cut(img, pts) {
    const c = document.createElement('canvas');
    c.width = W; c.height = H;
    const ctx = c.getContext('2d');
    let b;
    if (pts) {
      const xs = pts.map((p) => p[0]), ys = pts.map((p) => p[1]);
      b = [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)];
    } else {
      const w = Math.min(img.width, (img.height * 4) / 3), h = (w * 3) / 4;
      b = [(img.width - w) / 2, (img.height - h) / 2, (img.width + w) / 2, (img.height + h) / 2];
    }
    const bw = b[2] - b[0], bh = b[3] - b[1], k = Math.min((W - 40) / bw, (H - 40) / bh);
    ctx.translate((W - bw * k) / 2, 20 + (H - 40 - bh * k) * 0.6); // near the ground, and no empty row in the puzzle
    ctx.scale(k, k);
    ctx.translate(-b[0], -b[1]);
    if (pts) trace(ctx, pts); else { ctx.beginPath(); ctx.rect(b[0], b[1], bw, bh); }
    ctx.lineJoin = 'round';
    ctx.strokeStyle = '#fff';
    ctx.lineWidth = 20 / k;
    ctx.stroke();
    ctx.clip();
    ctx.drawImage(img, 0, 0);
    return c;
  }
  // the photo, not too big and the right way up
  async function load(file) {
    const url = URL.createObjectURL(file);
    try {
      const img = new Image();
      img.src = url;
      await img.decode();
      const k = Math.min(1, 1600 / Math.max(img.naturalWidth, img.naturalHeight));
      const c = document.createElement('canvas');
      c.width = Math.round(img.naturalWidth * k); c.height = Math.round(img.naturalHeight * k);
      c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
      return c;
    } finally { URL.revokeObjectURL(url); }
  }

  return {
    supported, ready, load, cut, trace,
    async add(canvas, like, name) {
      const blob = await new Promise((ok) => canvas.toBlob(ok, 'image/png'));
      const p = { id: 'photo' + Date.now(), like, name: name.replace(/[<>&"]/g, '').trim(), data: await blob.arrayBuffer() };
      await store('readwrite', (s) => s.put(p));
      navigator.storage?.persist?.(); // ask the browser not to clear them by itself
      const v = build(p);
      VEHICLES.push(v);
      return v;
    },
    async remove(id) {
      await store('readwrite', (s) => s.delete(id));
      const i = VEHICLES.findIndex((v) => v.id === id);
      if (i >= 0) URL.revokeObjectURL(VEHICLES.splice(i, 1)[0].photo);
      for (const l of ['es', 'fr', 'en']) if (Voices.has(`${l}.${id}`)) await Voices.remove(`${l}.${id}`);
    },
  };
})();

// ======================================================================
// ADD A VEHICLE — for the grown-ups: 1. the photo, 2. the line around the vehicle, 3. what it is
// ======================================================================
function photoScreen() {
  app.className = 'screen photo';
  app.innerHTML = `${topbar(true, `<b class="title">📷 ${t('photoAdd')}</b>`)}<div class="pstep"></div>`;
  bindBack(() => go(garage));
  const box = app.querySelector('.pstep');
  const here = () => box.isConnected;

  function choose(bad) {
    box.innerHTML = `<p class="vhint ${bad ? 'bad' : ''}">${t(bad ? 'photoBad' : 'photoTake')}</p>
      <div class="pbig">
        <label class="btn"><span>📷</span><b>${t('photoCamera')}</b><input type="file" accept="image/*" capture="environment"></label>
        <label class="btn"><span>🖼️</span><b>${t('photoGallery')}</b><input type="file" accept="image/*"></label>
      </div>
      <p class="pnote">🔒 ${t('photoPrivate')}</p>`;
    box.querySelectorAll('input').forEach((i) => (i.onchange = async () => {
      if (!i.files[0]) return;
      try {
        const img = await Photos.load(i.files[0]);
        if (here()) outline(img);
      } catch (e) { console.warn(e); if (here()) choose(true); }
    }));
  }

  function outline(img) {
    box.innerHTML = `<p class="vhint">${t('photoTrace')}</p><canvas class="ptrace"></canvas>
      <div class="row"><button class="btn act" data-a="again">📷</button><button class="btn act" data-a="undo">↩️</button><button class="btn act" data-a="ok">✅</button></div>`;
    say(t('photoTrace'));
    const cv = box.querySelector('canvas'), ctx = cv.getContext('2d');
    let pts = [], finger = null, k = 1;
    const draw = () => {
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.drawImage(img, 0, 0, cv.width, cv.height);
      if (pts.length < 2) return;
      ctx.scale(k, k);
      const line = () => {
        if (finger === null) return Photos.trace(ctx, pts);
        ctx.beginPath();
        pts.forEach((p) => ctx.lineTo(...p));
      };
      if (finger === null) { // what will be cut away turns dark
        Photos.trace(ctx, pts);
        ctx.rect(0, 0, img.width, img.height);
        ctx.fillStyle = '#000a';
        ctx.fill('evenodd');
      }
      ctx.lineJoin = ctx.lineCap = 'round';
      for (const [w, color] of [[10, '#fff'], [5, '#ff8a00']]) {
        line();
        ctx.lineWidth = (w * devicePixelRatio) / k; ctx.strokeStyle = color;
        ctx.stroke();
      }
    };
    const size = () => {
      if (!here() || !cv.isConnected) return removeEventListener('resize', size);
      cv.style.width = cv.style.height = '0';
      const w = box.clientWidth, h = Math.max(200, box.clientHeight - [...box.children].reduce((sum, e) => sum + (e === cv ? 0 : e.offsetHeight + 12), 0));
      const s = Math.min(w / img.width, h / img.height);
      cv.style.width = img.width * s + 'px'; cv.style.height = img.height * s + 'px';
      cv.width = img.width * s * devicePixelRatio; cv.height = img.height * s * devicePixelRatio;
      k = cv.width / img.width;
      draw();
    };
    addEventListener('resize', size);
    size();
    const at = (e) => {
      const r = cv.getBoundingClientRect(), s = img.width / r.width;
      return [Math.max(0, Math.min(img.width, (e.clientX - r.left) * s)), Math.max(0, Math.min(img.height, (e.clientY - r.top) * s))];
    };
    cv.onpointerdown = (e) => { if (finger !== null) return; finger = e.pointerId; cv.setPointerCapture(finger); pts = [at(e)]; draw(); };
    cv.onpointermove = (e) => {
      if (e.pointerId !== finger) return;
      const p = at(e), q = pts[pts.length - 1];
      if (Math.hypot(p[0] - q[0], p[1] - q[1]) > img.width / 120) { pts.push(p); draw(); }
    };
    cv.onpointerup = cv.onpointercancel = (e) => {
      if (e.pointerId !== finger) return;
      finger = null;
      const xs = pts.map((p) => p[0]), ys = pts.map((p) => p[1]);
      const big = pts.length > 7 && Math.max(...xs) - Math.min(...xs) > img.width / 10 && Math.max(...ys) - Math.min(...ys) > img.height / 20;
      if (big) Sound.play('pop'); else pts = [];
      draw();
    };
    const act = (a, fn) => (box.querySelector(`[data-a=${a}]`).onclick = fn);
    act('again', () => choose());
    act('undo', () => { pts = []; draw(); });
    act('ok', () => what(Photos.cut(img, pts.length ? pts : null), () => outline(img)));
  }

  function what(pic, back) {
    let like = null;
    box.innerHTML = `<div class="pform"><span class="pcut"></span><div>
        <label for="pname">${t('photoName')}</label><input id="pname" type="text" maxlength="24" autocomplete="off" autocapitalize="words">
        <div class="row"><button class="btn act" data-a="back">✂️</button><button class="btn act" data-a="ok" disabled>✔</button></div></div></div>
      <p class="vhint">${t('photoLike')}</p>
      <div class="grid">${VEHICLES.filter((v) => !v.photo).map((v) => `<button class="card" data-id="${v.id}">${svgOf(v)}<b>${cap(vName(v))}</b></button>`).join('')}</div>`;
    box.querySelector('.pcut').append(pic);
    say(t('photoLike'));
    const ok = box.querySelector('[data-a=ok]'), input = box.querySelector('input');
    box.querySelectorAll('.card').forEach((c) => (c.onclick = () => {
      like = c.dataset.id;
      box.querySelectorAll('.card').forEach((x) => x.classList.toggle('right', x === c));
      say(c.querySelector('b').textContent);
      ok.disabled = false;
      setTimeout(() => here() && scrollTo({ top: 0, behavior: 'smooth' }), 500); // back to the ✔
    }));
    input.onkeydown = (e) => { if (e.key === 'Enter') input.blur(); };
    box.querySelector('[data-a=back]').onclick = back;
    ok.onclick = async () => {
      ok.disabled = true;
      try {
        const v = await Photos.add(pic, like, input.value);
        if (!here()) return;
        go(garage, v.id);
        Sound.play('win'); confetti();
        say(t('photoDone')); say(cap(vName(v)), S.lang, true);
      } catch (e) { console.warn(e); if (here()) choose(true); }
    };
  }
  choose();
}
