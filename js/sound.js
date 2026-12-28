/* Vroom! — vehicle sounds synthesised with the Web Audio API (no audio files). */
const Sound = (() => {
  let ctx;
  const ac = () => {
    if (!ctx) ctx = new (window.AudioContext || window.webkitAudioContext)();
    if (ctx.state === 'suspended') ctx.resume();
    return ctx;
  };

  function out(vol = 0.3) {
    const g = ac().createGain();
    g.gain.value = vol;
    g.connect(ctx.destination);
    return g;
  }
  function osc(type, freq, dest) {
    const o = ctx.createOscillator();
    o.type = type;
    o.frequency.value = freq;
    o.connect(dest);
    return o;
  }
  function noise(dest, secs) {
    const buf = ctx.createBuffer(1, ctx.sampleRate * secs, ctx.sampleRate);
    const d = buf.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    const s = ctx.createBufferSource();
    s.buffer = buf;
    s.connect(dest);
    return s;
  }
  function filter(type, freq, dest) {
    const f = ctx.createBiquadFilter();
    f.type = type;
    f.frequency.value = freq;
    f.connect(dest);
    return f;
  }
  function fade(g, t0, dur, vol) {
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.exponentialRampToValueAtTime(vol, t0 + 0.05);
    g.gain.setValueAtTime(vol, t0 + Math.max(0.05, dur - 0.2));
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
  }

  const sounds = {
    engine() { // rumbling diesel engine that revs up
      const t = ac().currentTime, d = 1.8, g = out(0);
      fade(g, t, d, 0.35);
      const lp = filter('lowpass', 420, g);
      const o = osc('sawtooth', 48, lp);
      o.frequency.linearRampToValueAtTime(75, t + 1.0);
      o.frequency.linearRampToValueAtTime(55, t + d);
      const lfoG = ctx.createGain(); lfoG.gain.value = 250; lfoG.connect(lp.frequency);
      const lfo = osc('square', 9, lfoG); // "putt-putt" wobble on the filter
      [o, lfo].forEach((x) => { x.start(t); x.stop(t + d); });
    },
    siren() { // hi-lo European siren
      const t = ac().currentTime, d = 2.4, g = out(0);
      fade(g, t, d, 0.2);
      const o = osc('triangle', 650, filter('lowpass', 2500, g));
      for (let i = 0; i < 6; i++) o.frequency.setValueAtTime(i % 2 ? 870 : 650, t + i * 0.4);
      o.start(t); o.stop(t + d);
    },
    police() { // wailing siren
      const t = ac().currentTime, d = 2.4, g = out(0);
      fade(g, t, d, 0.2);
      const o = osc('sine', 600, g);
      o.frequency.setValueAtTime(600, t);
      o.frequency.linearRampToValueAtTime(1300, t + 0.6);
      o.frequency.linearRampToValueAtTime(600, t + 1.2);
      o.frequency.linearRampToValueAtTime(1300, t + 1.8);
      o.frequency.linearRampToValueAtTime(600, t + 2.4);
      o.start(t); o.stop(t + d);
    },
    horn() { // beep beep
      const t = ac().currentTime;
      [0, 0.35].forEach((s) => {
        const g = out(0); fade(g, t + s, 0.28, 0.18);
        const lp = filter('lowpass', 1600, g);
        [350, 440].forEach((f) => { const o = osc('square', f, lp); o.start(t + s); o.stop(t + s + 0.28); });
      });
    },
    moto() { // vroooom
      const t = ac().currentTime, d = 1.6, g = out(0);
      fade(g, t, d, 0.3);
      const o = osc('sawtooth', 70, filter('lowpass', 900, g));
      o.frequency.exponentialRampToValueAtTime(240, t + 1.1);
      o.frequency.exponentialRampToValueAtTime(150, t + d);
      o.start(t); o.stop(t + d);
    },
    train() { // choo choo + whistle
      const t = ac().currentTime;
      [0, 0.3, 0.6, 0.9].forEach((s) => {
        const g = out(0); fade(g, t + s, 0.22, 0.4);
        const n = noise(filter('bandpass', 900, g), 0.25); n.start(t + s);
      });
      const g = out(0); fade(g, t + 1.25, 1.1, 0.15);
      [523, 659, 784].forEach((f) => { const o = osc('sine', f, g); o.start(t + 1.25); o.stop(t + 2.35); });
    },
    plane() { // jet whoosh
      const t = ac().currentTime, d = 2.4, g = out(0);
      fade(g, t, d, 0.5);
      const bp = filter('bandpass', 300, g); bp.Q.value = 0.8;
      bp.frequency.exponentialRampToValueAtTime(2200, t + 1.4);
      bp.frequency.exponentialRampToValueAtTime(500, t + d);
      noise(bp, d).start(t);
    },
    heli() { // chop chop chop
      const t = ac().currentTime, d = 2.0, g = out(0);
      fade(g, t, d, 0.6);
      const chop = ctx.createGain(); chop.gain.value = 0; chop.connect(g);
      for (let i = 0; i < d * 11; i++) {
        chop.gain.setValueAtTime(1, t + i / 11);
        chop.gain.setValueAtTime(0.05, t + i / 11 + 0.04);
      }
      noise(filter('lowpass', 500, chop), d).start(t);
    },
    boat() { // deep horn
      const t = ac().currentTime, d = 1.6, g = out(0);
      fade(g, t, d, 0.3);
      const lp = filter('lowpass', 500, g);
      [110, 165].forEach((f) => { const o = osc('sawtooth', f, lp); o.start(t); o.stop(t + d); });
    },
    beep() { // reversing beep-beep-beep
      const t = ac().currentTime;
      [0, 0.45, 0.9].forEach((s) => {
        const g = out(0); fade(g, t + s, 0.3, 0.15);
        const o = osc('square', 1050, filter('lowpass', 2500, g)); o.start(t + s); o.stop(t + s + 0.3);
      });
    },
    rocket() { // rumble that grows into a roar
      const t = ac().currentTime, d = 3.0, g = out(0);
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(0.7, t + 2.2);
      g.gain.exponentialRampToValueAtTime(0.0001, t + d);
      const lp = filter('lowpass', 150, g);
      lp.frequency.exponentialRampToValueAtTime(1800, t + 2.4);
      noise(lp, d).start(t);
      const o = osc('sawtooth', 40, filter('lowpass', 200, g)); o.start(t); o.stop(t + d);
    },
    bell() { // tram bell: ding ding
      const t = ac().currentTime;
      [0, 0.45].forEach((s) => {
        [1320, 2640, 3960].forEach((f, i) => {
          const g = out(0);
          g.gain.setValueAtTime(0.0001, t + s);
          g.gain.exponentialRampToValueAtTime(0.25 / (i + 1), t + s + 0.01);
          g.gain.exponentialRampToValueAtTime(0.0001, t + s + 0.9);
          const o = osc('sine', f, g); o.start(t + s); o.stop(t + s + 0.9);
        });
      });
    },
    music() { // ice cream truck jingle (original little tune)
      const t = ac().currentTime;
      [523, 659, 784, 659, 880, 784, 659, 784, 1047].forEach((f, i) => {
        const s = i * 0.2, d = i === 8 ? 0.5 : 0.18, g = out(0);
        fade(g, t + s, d, 0.12);
        const o = osc('square', f, filter('lowpass', 2200, g)); o.start(t + s); o.stop(t + s + d);
      });
    },
    sonar() { // submarine "ping"
      const t = ac().currentTime;
      [[0, 0.3], [1.3, 0.1]].forEach(([s, v]) => {
        const g = out(0);
        g.gain.setValueAtTime(0.0001, t + s);
        g.gain.exponentialRampToValueAtTime(v, t + s + 0.01);
        g.gain.exponentialRampToValueAtTime(0.0001, t + s + 1.2);
        const o = osc('sine', 1400, g); o.start(t + s); o.stop(t + s + 1.2);
      });
    },
    hum() { // cable car: electric hum with a gentle wobble
      const t = ac().currentTime, d = 2.0, g = out(0);
      fade(g, t, d, 0.25);
      const lp = filter('lowpass', 600, g);
      const o = osc('sawtooth', 110, lp);
      const lfoG = ctx.createGain(); lfoG.gain.value = 6; lfoG.connect(o.frequency);
      const lfo = osc('sine', 3, lfoG);
      [o, lfo].forEach((x) => { x.start(t); x.stop(t + d); });
    },
    burner() { // hot air balloon burner: whoooosh
      const t = ac().currentTime;
      [0, 1.1].forEach((s) => {
        const g = out(0); fade(g, t + s, 0.9, 0.5);
        const bp = filter('bandpass', 500, g); bp.Q.value = 0.6;
        noise(bp, 0.9).start(t + s);
      });
    },
    ring() { // bicycle bell: ring ring
      const t = ac().currentTime;
      [0, 0.5].forEach((s) => {
        const g = out(0);
        g.gain.setValueAtTime(0.0001, t + s);
        g.gain.exponentialRampToValueAtTime(0.2, t + s + 0.01);
        g.gain.exponentialRampToValueAtTime(0.0001, t + s + 0.45);
        const am = ctx.createGain(); am.gain.value = 0.5; am.connect(g);
        const lfoG = ctx.createGain(); lfoG.gain.value = 0.5; lfoG.connect(am.gain);
        const lfo = osc('square', 28, lfoG);
        const o1 = osc('sine', 2100, am), o2 = osc('sine', 2730, am);
        [lfo, o1, o2].forEach((x) => { x.start(t + s); x.stop(t + s + 0.45); });
      });
    },
    whoosh() { // kick scooter rolling past
      const t = ac().currentTime, d = 1.0, g = out(0);
      fade(g, t, d, 0.35);
      const bp = filter('bandpass', 700, g); bp.Q.value = 1.2;
      bp.frequency.exponentialRampToValueAtTime(2200, t + 0.5);
      bp.frequency.exponentialRampToValueAtTime(600, t + d);
      noise(bp, d).start(t);
    },
    monster() { // big engine: VROOM VROOM ROAAAR
      const t = ac().currentTime;
      [[0, 0.6], [0.7, 0.6], [1.4, 1.4]].forEach(([s, d]) => {
        const g = out(0); fade(g, t + s, d, 0.4);
        const lp = filter('lowpass', 700, g);
        const o = osc('sawtooth', 45, lp), o2 = osc('square', 46.5, lp);
        [o, o2].forEach((x) => {
          x.frequency.setValueAtTime(x === o ? 45 : 46.5, t + s);
          x.frequency.exponentialRampToValueAtTime(x === o ? 130 : 134, t + s + d * 0.7);
          x.frequency.exponentialRampToValueAtTime(x === o ? 70 : 72, t + s + d);
          x.start(t + s); x.stop(t + s + d);
        });
      });
    },
    pop() { // piece snaps in place
      const t = ac().currentTime, g = out(0); fade(g, t, 0.15, 0.3);
      const o = osc('sine', 500, g); o.frequency.exponentialRampToValueAtTime(1100, t + 0.12);
      o.start(t); o.stop(t + 0.15);
    },
    win() { // little fanfare
      const t = ac().currentTime;
      [523, 659, 784, 1047].forEach((f, i) => {
        const g = out(0); fade(g, t + i * 0.13, i === 3 ? 0.5 : 0.22, 0.2);
        const o = osc('triangle', f, g); o.start(t + i * 0.13); o.stop(t + i * 0.13 + (i === 3 ? 0.5 : 0.22));
      });
    },
    oops() { // gentle "nope"
      const t = ac().currentTime, g = out(0); fade(g, t, 0.35, 0.2);
      const o = osc('triangle', 330, g); o.frequency.linearRampToValueAtTime(220, t + 0.3);
      o.start(t); o.stop(t + 0.35);
    },
    breaker() { // rock breaker: TAKATAKATAKA, metal on stone
      const t = ac().currentTime;
      for (let i = 0; i < 17; i++) {
        const s = t + i * 0.105, g = out(0);
        g.gain.setValueAtTime(0.0001, s);
        g.gain.exponentialRampToValueAtTime(0.5, s + 0.004);
        g.gain.exponentialRampToValueAtTime(0.0001, s + 0.09);
        noise(filter('bandpass', 1500 + (i % 3) * 250, g), 0.09).start(s);
        const o = osc('square', 150, filter('lowpass', 900, g));
        o.frequency.exponentialRampToValueAtTime(55, s + 0.07);
        o.start(s); o.stop(s + 0.09);
      }
    },
    splash() { // a rock falls apart, then a fish jumps: crack… splash
      const t = ac().currentTime;
      const g = out(0); fade(g, t, 0.35, 0.5); noise(filter('lowpass', 700, g), 0.35).start(t);
      [[0.3, 0.45], [1.05, 0.6]].forEach(([s, d]) => {
        const w = out(0); fade(w, t + s, d, 0.3);
        const bp = filter('bandpass', 1000, w); bp.Q.value = 0.6;
        bp.frequency.setValueAtTime(700, t + s); bp.frequency.exponentialRampToValueAtTime(3200, t + s + d);
        noise(bp, d).start(t + s);
      });
    },
    // ---- workshop tools ----
    clank() { // wrench tightening a bolt: ratchet clicks, then a metal "clang"
      const t = ac().currentTime;
      for (let i = 0; i < 6; i++) {
        const g = out(0); fade(g, t + i * 0.11, 0.06, 0.25);
        noise(filter('bandpass', 3200, g), 0.06).start(t + i * 0.11);
      }
      [880, 1320, 2050].forEach((f) => {
        const g = out(0); g.gain.setValueAtTime(0.12, t + 0.75); g.gain.exponentialRampToValueAtTime(0.0001, t + 1.5);
        const o = osc('sine', f, g); o.start(t + 0.75); o.stop(t + 1.5);
      });
    },
    pump() { // air pump: three "pssht" strokes
      const t = ac().currentTime;
      [0, 0.45, 0.9].forEach((s) => {
        const g = out(0); fade(g, t + s, 0.35, 0.3);
        const f = filter('bandpass', 1800, g); f.Q.value = 0.7;
        f.frequency.setValueAtTime(1200, t + s); f.frequency.linearRampToValueAtTime(3500, t + s + 0.3);
        noise(f, 0.35).start(t + s);
      });
    },
    scrub() { // sponge rubbing: swishy noise going back and forth
      const t = ac().currentTime, d = 0.9, g = out(0); fade(g, t, d, 0.25);
      const f = filter('bandpass', 900, g); f.Q.value = 1.5;
      for (let i = 0; i < 6; i++) f.frequency.setValueAtTime(i % 2 ? 1500 : 800, t + i * 0.15);
      noise(f, d).start(t);
    },
    glug() { // fuel pouring: bubbly "glug glug"
      const t = ac().currentTime;
      for (let i = 0; i < 7; i++) {
        const s = t + i * 0.2, g = out(0); fade(g, s, 0.14, 0.28);
        const o = osc('sine', 180, g);
        o.frequency.setValueAtTime(160 + (i % 3) * 30, s); o.frequency.exponentialRampToValueAtTime(420, s + 0.12);
        o.start(s); o.stop(s + 0.14);
      }
    },
  };

  // a recorded voice: find where the talking starts and ends, and how much louder it should be
  async function decode(data) {
    const buffer = await ac().decodeAudioData(data.slice(0));
    const d = buffer.getChannelData(0), rate = buffer.sampleRate;
    let peak = 0;
    for (let i = 0; i < d.length; i++) peak = Math.max(peak, Math.abs(d[i]));
    const floor = peak * 0.08;
    let a = 0, b = d.length - 1;
    while (a < b && Math.abs(d[a]) < floor) a++;
    while (b > a && Math.abs(d[b]) < floor) b--;
    const from = Math.max(0, a / rate - 0.08), to = Math.min(buffer.duration, b / rate + 0.2);
    return { buffer, from, length: to - from, gain: peak ? Math.min(6, 0.9 / peak) : 1, quiet: peak < 0.005 || to - from < 0.3 };
  }
  // plays it; calls onEnd when finished; returns a function that stops it
  function clip({ buffer, from, length, gain }, onEnd) {
    const g = out(gain), s = ac().createBufferSource();
    s.buffer = buffer;
    s.connect(g);
    s.onended = onEnd;
    s.start(0, from, length);
    return () => { s.onended = null; try { s.stop(); } catch { /* already over */ } };
  }

  return { decode, clip, names: Object.keys(sounds), play: (name) => { try { (sounds[name] || sounds.engine)(); } catch (e) { console.warn(e); } } };
})();
