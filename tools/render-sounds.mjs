// Records every sound from js/sound.js into a WAV file for the Android app:
//   android/app/src/main/res/raw/snd_<name>.wav
// Uses headless Chrome (OfflineAudioContext), so the app sounds exactly like the website.
// Run after changing js/sound.js:  node tools/render-sounds.mjs   (or only some: … breaker splash)
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { chromium } from 'playwright-core';

const CHROME = process.env.CHROME_PATH || '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
const RATE = 22050, MAX_SECONDS = 4;
const soundJs = readFileSync('js/sound.js', 'utf8');
const outDir = 'android/app/src/main/res/raw';
mkdirSync(outDir, { recursive: true });

const browser = await chromium.launch({ executablePath: CHROME, headless: true });
const page = await browser.newPage();
await page.setContent('<html></html>');
const only = process.argv.slice(2);
const names = (await page.evaluate(`${soundJs}; Sound.names`)).filter((n) => !only.length || only.includes(n));

for (const name of names) {
  const b64 = await page.evaluate(async ({ src, name, RATE, MAX_SECONDS }) => {
    // fresh offline "speaker" for this sound; Sound keeps its own context, so reload the module
    window.AudioContext = class extends OfflineAudioContext {
      constructor() { super(1, RATE * MAX_SECONDS, RATE); }
      resume() { return Promise.resolve(); }
    };
    const Sound = new Function(`${src}; return Sound;`)();
    let ctx;
    const Orig = window.AudioContext;
    window.AudioContext = class extends Orig { constructor() { super(); ctx = this; } };
    Sound.play(name);
    const buf = await ctx.startRendering();
    const data = buf.getChannelData(0);
    // trim trailing silence
    let end = data.length;
    while (end > 0 && Math.abs(data[end - 1]) < 0.0005) end--;
    end = Math.min(data.length, end + Math.round(RATE * 0.05));
    // same loudness for every sound (phone speakers are small): peak at 75 %
    let peak = 0;
    for (let i = 0; i < end; i++) peak = Math.max(peak, Math.abs(data[i]));
    if (peak > 0) for (let i = 0; i < end; i++) data[i] *= 0.75 / peak;
    // 16-bit PCM WAV
    const bytes = new DataView(new ArrayBuffer(44 + end * 2));
    const str = (o, s) => [...s].forEach((c, i) => bytes.setUint8(o + i, c.charCodeAt(0)));
    str(0, 'RIFF'); bytes.setUint32(4, 36 + end * 2, true); str(8, 'WAVE');
    str(12, 'fmt '); bytes.setUint32(16, 16, true); bytes.setUint16(20, 1, true); bytes.setUint16(22, 1, true);
    bytes.setUint32(24, RATE, true); bytes.setUint32(28, RATE * 2, true); bytes.setUint16(32, 2, true); bytes.setUint16(34, 16, true);
    str(36, 'data'); bytes.setUint32(40, end * 2, true);
    for (let i = 0; i < end; i++) bytes.setInt16(44 + i * 2, Math.max(-1, Math.min(1, data[i])) * 0x7fff, true);
    let bin = ''; const u8 = new Uint8Array(bytes.buffer);
    for (let i = 0; i < u8.length; i += 0x8000) bin += String.fromCharCode(...u8.subarray(i, i + 0x8000));
    return btoa(bin);
  }, { src: soundJs, name, RATE, MAX_SECONDS });
  const buf = Buffer.from(b64, 'base64');
  writeFileSync(`${outDir}/snd_${name}.wav`, buf);
  console.log(`snd_${name}.wav  ${(buf.length / 1024).toFixed(0)} KB  ${((buf.length - 44) / 2 / RATE).toFixed(2)} s`);
}
await browser.close();
