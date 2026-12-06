/* Vroom! — the family's own voices: short recordings kept only in this browser (IndexedDB), never sent anywhere.
   A clip's key is "<lang>.<vehicle id>" or "<lang>.say-<phrase>", e.g. "es.tractor", "fr.say-bravo". */
const Voices = (() => {
  const MAX = 8000; // ms: a recording stops by itself
  const clips = new Map(); // key → { data: ArrayBuffer, type, audio?: decoded }
  const supported = !!(window.indexedDB && window.MediaRecorder && navigator.mediaDevices?.getUserMedia);

  const open = () => new Promise((ok, fail) => {
    const r = indexedDB.open('vroom-voices', 1);
    r.onupgradeneeded = () => r.result.createObjectStore('clips');
    r.onsuccess = () => ok(r.result);
    r.onerror = () => fail(r.error);
  });
  const store = async (mode, work) => {
    const db = await open();
    try {
      await new Promise((ok, fail) => {
        const tx = db.transaction('clips', mode);
        tx.oncomplete = ok;
        tx.onerror = tx.onabort = () => fail(tx.error);
        work(tx.objectStore('clips'));
      });
    } finally { db.close(); }
  };

  const ready = !window.indexedDB ? Promise.resolve() : store('readonly', (s) => {
    s.openCursor().onsuccess = (e) => {
      const c = e.target.result;
      if (c) { clips.set(c.key, c.value); c.continue(); }
    };
  }).catch(() => { /* private browsing: the phone's voice speaks instead */ });

  async function decoded(clip) {
    return (clip.audio ||= await Sound.decode(clip.data));
  }

  // ---------- recording ----------
  let rec = null; // { key, stopped } while the microphone is on (or being asked for)

  function cancel() {
    if (!rec) return;
    rec.dead = true;
    rec.finish?.();
    rec = null;
  }

  // Records until stop() (or 8 s). Resolves to 'ok', 'cancelled', 'denied', 'quiet' or 'error'.
  async function record(key, onStart) {
    cancel();
    const me = (rec = { key });
    let stream;
    try { stream = await navigator.mediaDevices.getUserMedia({ audio: true }); }
    catch (e) { if (rec === me) rec = null; return me.dead ? 'cancelled' : e.name === 'NotAllowedError' ? 'denied' : 'error'; }
    let data, type;
    try {
      if (me.dead) return 'cancelled';
      const mr = new MediaRecorder(stream), chunks = [];
      const end = new Promise((ok) => { mr.onstop = ok; mr.onerror = ok; });
      mr.ondataavailable = (e) => chunks.push(e.data);
      mr.start();
      const timer = setTimeout(() => me.finish(), MAX);
      me.finish = () => { clearTimeout(timer); if (mr.state !== 'inactive') mr.stop(); };
      onStart();
      await end;
      type = mr.mimeType;
      data = await new Blob(chunks, { type }).arrayBuffer();
    } catch (e) { console.warn(e); return 'error'; }
    finally {
      stream.getTracks().forEach((x) => x.stop());
      if (rec === me) rec = null;
    }
    if (me.dead) return 'cancelled';
    try {
      const clip = { data, type };
      if ((await decoded(clip)).quiet) return 'quiet';
      await store('readwrite', (s) => s.put({ data, type }, key));
      clips.set(key, clip);
      navigator.storage?.persist?.(); // ask the browser not to clear them by itself
      return 'ok';
    } catch (e) { console.warn(e); return 'error'; }
  }

  return {
    supported, ready, record, cancel,
    stop: () => rec?.finish?.(),
    get busy() { return rec?.key || null; },
    has: (key) => clips.has(key),
    get: (key) => clips.get(key),
    decoded,
    async remove(key) { await store('readwrite', (s) => s.delete(key)); clips.delete(key); },
  };
})();
