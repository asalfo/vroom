# Vroom! 🚜

A vehicle-learning game for young children, in Spanish (default), French and English.
Everything is spoken aloud, so the child does not need to read.

## Games
- **🔍 Descubrir:** browse the vehicles, hear their names in 3 languages, tap the parts, hear what each one does, play its sound.
- **🧩 Puzle:** rebuild a vehicle. Three levels: ⭐ Fácil (4 pieces, colour guide picture), ⭐⭐ Medio (6 pieces, faint grey guide), ⭐⭐⭐ Difícil (12 pieces, no guide).
- **❓ ¿Dónde está?:** "¿Dónde está la grúa?" Pick the right one out of 3.
- **👆 Las partes:** "¿Dónde está el gancho?" Tap the right part.

Stars are saved on the device. The voice comes from the phone's own text-to-speech
(Android: Settings → Text-to-speech; install the Spanish/French/English voices if a language sounds wrong).

## Run it on the computer
```bash
python3 -m http.server 8765
```
Then open http://localhost:8765

## Add a vehicle
1. Open `js/data.js`, copy one vehicle block in `VEHICLES` and change:
   `id`, `cat`, `sound`, `name` (es/fr with article, en without), `use` (one sentence per language) and the `svg` drawing (400 × 300).
2. Wrap each tappable part in `G('partKey', …)`. If the part is new, add it to `PARTS` with its 3 names.
3. In `sw.js`, bump `VERSION` (e.g. `vroom-v2`) so installed phones download the update.

All four games pick up the new vehicle automatically.

## Install on Android (PWA)
The game has to be served over **HTTPS** once; after that it works offline.
1. Put this folder online (GitHub Pages, Netlify, or any web server with HTTPS).
2. On the Android phone, open the address in **Chrome** → menu ⋮ → **Add to Home screen / Install app**.
3. The "Vroom!" icon appears and opens full screen, even without internet.

Later, the same code can be wrapped into a real APK with Capacitor (needs Android Studio).
