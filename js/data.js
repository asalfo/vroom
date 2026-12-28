/* Vroom! — vehicle data.
 *
 * HOW TO ADD A VEHICLE
 * --------------------
 * Add one object to the VEHICLES list at the bottom of this file:
 *   id     unique word, no spaces
 *   cat    'work' | 'rescue' | 'city' | 'travel'  (or add a new one in CATEGORIES)
 *   sound  'engine' | 'siren' | 'police' | 'horn' | 'moto' | 'train' | 'plane' | 'heli' | 'boat' | 'beep' | 'rocket' | 'bell' | 'music' | 'sonar' | 'hum' | 'burner' | 'ring' | 'whoosh' | 'monster'
 *   name   { es, fr, en }   es/fr WITH article ("el tractor"), en WITHOUT ("tractor")
 *   use    { es, fr, en }   one short sentence: what the vehicle does
 *   svg    the drawing, in a 400 x 300 box. Wrap each tappable part in
 *          G('partKey', ...) — partKey must exist in PARTS (add it there if new).
 *   fine   (optional) a very detailed drawing, from js/fine.js; then svg is only used for colouring.
 * The games (discover, puzzle, quiz, find-the-part) pick it up automatically.
 */

// ---------- drawing helpers ----------
const GLASS = '#bfe9ff';
const T = 'rgba(255,255,255,0.01)'; // "invisible but tappable" fill
const R = (x, y, w, h, f, rx = 6) => `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${rx}" fill="${f}"/>`;
const C = (cx, cy, r, f) => `<circle cx="${cx}" cy="${cy}" r="${r}" fill="${f}"/>`;
const E = (cx, cy, rx, ry, f, t = '') => `<ellipse cx="${cx}" cy="${cy}" rx="${rx}" ry="${ry}" fill="${f}"${t ? ` transform="${t}"` : ''}/>`;
const P = (d, f) => `<path d="${d}" fill="${f}"/>`;
const L = (d, w = 4, c = '#2b2b2b') => `<path d="${d}" fill="none" stroke="${c}" stroke-width="${w}"/>`;
const G = (part, inner) => `<g class="part" data-part="${part}">${inner}</g>`;
const W = (cx, cy, r, hub = '#c9c9c9') => C(cx, cy, r, '#2d2d2d') + C(cx, cy, r * 0.55, hub) + C(cx, cy, r * 0.18, '#777');
const cab = (x, color) =>
  P(`M${x} 120 L${x + 60} 120 L${x + 90} 170 L${x + 90} 230 L${x} 230 Z`, color) +
  P(`M${x + 12} 132 L${x + 55} 132 L${x + 75} 170 L${x + 12} 170 Z`, GLASS) +
  C(x + 82, 200, 6, '#ffe066');
const spokeWheel = (cx, cy, r) =>
  C(cx, cy, r, '#2d2d2d') + C(cx, cy, r - 8, '#f7f7f7') +
  L([0, 30, 60, 90, 120, 150].map((a) => {
    const dx = Math.cos((a * Math.PI) / 180) * (r - 8), dy = Math.sin((a * Math.PI) / 180) * (r - 8);
    return `M${(cx - dx).toFixed(1)} ${(cy - dy).toFixed(1)} L${(cx + dx).toFixed(1)} ${(cy + dy).toFixed(1)}`;
  }).join(' '), 2, '#999') + C(cx, cy, 7, '#777');
// a giant tyre with tread blocks all around, a ring, a blue rim and its bolts
const monsterWheel = (cx, cy, r) =>
  C(cx, cy, r, '#2d2d2d') +
  [...Array(18)].map((_, k) => {
    const a = (k * 20 * Math.PI) / 180, w = 0.09;
    const pt = (ang, rr) => `${(cx + Math.cos(ang) * rr).toFixed(1)} ${(cy + Math.sin(ang) * rr).toFixed(1)}`;
    return P(`M${pt(a - w, r - 2)} L${pt(a - w, r + 6)} L${pt(a + w, r + 6)} L${pt(a + w, r - 2)} Z`, '#2d2d2d');
  }).join('') +
  C(cx, cy, r * 0.8, '#3d3d3d') + C(cx, cy, r * 0.72, '#2d2d2d') +
  C(cx, cy, r * 0.5, '#3aa0e8') + C(cx, cy, r * 0.36, '#d9d9d9') +
  [0, 72, 144, 216, 288].map((d) => {
    const a = (d * Math.PI) / 180;
    return C((cx + Math.cos(a) * r * 0.25).toFixed(1), (cy + Math.sin(a) * r * 0.25).toFixed(1), 3, '#777');
  }).join('') + C(cx, cy, r * 0.1, '#777');
// a small tyre with chunky lugs and a chrome rim with 5 holes (toy forklift)
const lugWheel = (cx, cy, r) =>
  C(cx, cy, r, '#1f1f1f') +
  [...Array(14)].map((_, k) => {
    const a = (k * (360 / 14) * Math.PI) / 180, w = 0.11;
    const pt = (ang, rr) => `${(cx + Math.cos(ang) * rr).toFixed(1)} ${(cy + Math.sin(ang) * rr).toFixed(1)}`;
    return P(`M${pt(a - w, r - 2)} L${pt(a - w, r + 4)} L${pt(a + w, r + 4)} L${pt(a + w, r - 2)} Z`, '#1f1f1f');
  }).join('') +
  C(cx, cy, r * 0.62, '#dfe3e7') + C(cx, cy, r * 0.5, '#b4bac1') +
  [0, 72, 144, 216, 288].map((d) => {
    const a = ((d - 90) * Math.PI) / 180;
    return C((cx + Math.cos(a) * r * 0.3).toFixed(1), (cy + Math.sin(a) * r * 0.3).toFixed(1), r * 0.09, '#3a3a3a');
  }).join('') + C(cx, cy, r * 0.1, '#3a3a3a');
// a sports rim: dark tyre, silver rim with 5 twin spokes and a hub (toy sports car)
const sportWheel = (cx, cy, r) =>
  C(cx, cy, r, '#1f1f1f') + C(cx, cy, r * 0.68, '#c3c8cd') + C(cx, cy, r * 0.56, '#7d848b') +
  L([0, 72, 144, 216, 288].map((d) => [d - 9, d + 9]).flat().map((d) => {
    const a = ((d - 90) * Math.PI) / 180;
    return `M${cx} ${cy} L${(cx + Math.cos(a) * r * 0.6).toFixed(1)} ${(cy + Math.sin(a) * r * 0.6).toFixed(1)}`;
  }).join(' '), 3.5, '#dfe3e7') + C(cx, cy, r * 0.16, '#5a6066');
// a farm tyre: black, with chunky lugs all around, and a coloured rim (toy tractors)
const farmWheel = (cx, cy, r, rim) =>
  C(cx, cy, r, '#1f1f1f') +
  [...Array(18)].map((_, k) => {
    const a = (k * 20 * Math.PI) / 180, w = 0.08;
    const pt = (ang, rr) => `${(cx + Math.cos(ang) * rr).toFixed(1)} ${(cy + Math.sin(ang) * rr).toFixed(1)}`;
    return P(`M${pt(a - w, r - 2)} L${pt(a - w, r + 6)} L${pt(a + w, r + 6)} L${pt(a + w, r - 2)} Z`, '#1f1f1f');
  }).join('') +
  C(cx, cy, r * 0.82, '#2d2d2d') + C(cx, cy, r * 0.58, rim) + C(cx, cy, r * 0.42, rim) + C(cx, cy, r * 0.16, '#2b2b2b');
// a toy truck tyre: grey or black, with a plain rim and a hub
const toyWheel = (cx, cy, r, tyre = '#2d2d2d', rim = '#d0d4d8') =>
  C(cx, cy, r, tyre) + C(cx, cy, r * 0.62, rim) + C(cx, cy, r * 0.22, '#9aa0a6');
// a white fire monster truck, or a red one (two of the child's toys)
const fireMonster = (main, back, rim) =>
  G('hose', P('M120 96 L150 92 L116 32 L90 40 Z', '#9ea4ab') + P('M90 40 L116 32 L136 12 L120 8 Z', '#9ea4ab') + C(130, 92, 9, '#7d848b') + C(103, 36, 6, '#7d848b')) +
  G('suspension', R(96, 152, 40, 10, '#444', 4) + R(268, 152, 40, 10, '#444', 4) +
    L('M116 156 L104 150 L128 144 L104 138 L128 132 L116 126 M288 156 L276 150 L300 144 L276 138 L300 132 L288 126', 6, '#c9c9c9')) +
  G('body', P('M60 150 L60 96 Q60 86 70 86 L220 86 L220 150 Z', back) + R(76, 102, 30, 34, '#ffffff', 4) + R(84, 110, 14, 18, back, 3) +
    L('M120 104 L206 104 M120 118 L206 118 M120 132 L206 132', 4, '#8a1030') + R(52, 136, 300, 22, '#2b2b2b', 6) +
    P('M236 140 L330 140 L318 152 L248 152 Z', '#2b2b2b') + P('M250 142 L300 142 L292 150 L258 150 Z', '#ffffff')) +
  G('cabin', P('M214 150 L214 70 Q214 54 232 54 L316 54 Q334 54 342 70 L352 96 L352 150 Z', main) + R(334, 104, 18, 30, '#2b2b2b', 4) +
    L('M338 112 L350 112 M338 120 L350 120 M338 128 L350 128', 3, '#ffffff')) +
  G('window', P('M226 66 L294 66 L294 100 L226 100 Z', '#24323d') + P('M304 66 L328 66 L344 100 L304 100 Z', '#24323d') + L('M236 74 L250 92', 3, '#5b7384')) +
  G('headlight', E(350, 112, 5, 9, '#ffe066') + R(222, 46, 30, 9, '#3aa0ff', 4)) +
  G('wheel', monsterRim(110, 222, 66, rim) + monsterRim(298, 222, 66, rim));
const monsterRim = (cx, cy, r, rim) =>
  C(cx, cy, r, '#2d2d2d') +
  [...Array(16)].map((_, k) => {
    const a = (k * 22.5 * Math.PI) / 180, w = 0.1;
    const pt = (ang, rr) => `${(cx + Math.cos(ang) * rr).toFixed(1)} ${(cy + Math.sin(ang) * rr).toFixed(1)}`;
    return P(`M${pt(a - w, r - 2)} L${pt(a - w, r + 5)} L${pt(a + w, r + 5)} L${pt(a + w, r - 2)} Z`, '#2d2d2d');
  }).join('') +
  C(cx, cy, r * 0.78, '#3a3a3a') + C(cx, cy, r * 0.48, rim) + C(cx, cy, r * 0.3, '#c4c9ce') +
  [0, 72, 144, 216, 288].map((d) => {
    const a = ((d - 90) * Math.PI) / 180;
    return C((cx + Math.cos(a) * r * 0.2).toFixed(1), (cy + Math.sin(a) * r * 0.2).toFixed(1), r * 0.06, '#8a8a8a');
  }).join('');
const rollers = (xs, y) => xs.map((x) => C(x, y, 14, '#888')).join('');

// ---------- categories ----------
const CATEGORIES = [
  { id: 'all', icon: '⭐', name: { es: 'Todos', fr: 'Tous', en: 'All' } },
  { id: 'work', icon: '🚜', name: { es: 'Obras', fr: 'Chantier', en: 'Work' } },
  { id: 'rescue', icon: '🚒', name: { es: 'Rescate', fr: 'Secours', en: 'Rescue' } },
  { id: 'city', icon: '🚗', name: { es: 'Ciudad', fr: 'Ville', en: 'City' } },
  { id: 'travel', icon: '✈️', name: { es: 'Viajes', fr: 'Voyage', en: 'Travel' } },
];

// ---------- sounds that are alike ----------
// "What's that sound?" never offers two vehicles of the same family. A new vehicle sound must be added here.
const SOUND_FAMILIES = {
  engine: 'motor', moto: 'motor', monster: 'motor', hum: 'motor',
  siren: 'siren', police: 'siren',
  horn: 'horn', boat: 'horn',
  bell: 'bell', ring: 'bell',
  plane: 'wind', rocket: 'wind', burner: 'wind', whoosh: 'wind',
  heli: 'heli', train: 'train', beep: 'beep', music: 'music', sonar: 'sonar', breaker: 'breaker',
};

// ---------- colouring ----------
const PAINTS = [
  { hex: '#e53935', name: { es: 'rojo', fr: 'rouge', en: 'red' } },
  { hex: '#ff8a00', name: { es: 'naranja', fr: 'orange', en: 'orange' } },
  { hex: '#ffd400', name: { es: 'amarillo', fr: 'jaune', en: 'yellow' } },
  { hex: '#4bb543', name: { es: 'verde', fr: 'vert', en: 'green' } },
  { hex: '#6ec6ff', name: { es: 'azul claro', fr: 'bleu clair', en: 'light blue' } },
  { hex: '#1e63d0', name: { es: 'azul', fr: 'bleu', en: 'blue' } },
  { hex: '#7b4fd6', name: { es: 'morado', fr: 'violet', en: 'purple' } },
  { hex: '#ff7eb6', name: { es: 'rosa', fr: 'rose', en: 'pink' } },
  { hex: '#8d5a2b', name: { es: 'marrón', fr: 'marron', en: 'brown' } },
  { hex: '#9e9e9e', name: { es: 'gris', fr: 'gris', en: 'grey' } },
  { hex: '#333333', name: { es: 'negro', fr: 'noir', en: 'black' } },
  { hex: '#ffffff', name: { es: 'blanco', fr: 'blanc', en: 'white' } },
];

// ---------- numbers, from 1 ----------
const NUMBERS = [
  { es: 'uno', fr: 'un', en: 'one' },
  { es: 'dos', fr: 'deux', en: 'two' },
  { es: 'tres', fr: 'trois', en: 'three' },
  { es: 'cuatro', fr: 'quatre', en: 'four' },
  { es: 'cinco', fr: 'cinq', en: 'five' },
  { es: 'seis', fr: 'six', en: 'six' },
  { es: 'siete', fr: 'sept', en: 'seven' },
  { es: 'ocho', fr: 'huit', en: 'eight' },
  { es: 'nueve', fr: 'neuf', en: 'nine' },
  { es: 'diez', fr: 'dix', en: 'ten' },
];

// ---------- vehicles that look alike ----------
// The pairs game never uses two of the same group at once.
const LOOKALIKES = [
  ['brown4x4', 'black4x4'],
  ['tractor', 'oldtractor', 'tractortrailer', 'redtractor', 'greentractor'], ['forklift', 'forkliftk5'], ['monstertruck', 'colormonster', 'whitemonster', 'redmonster'], ['firetruck', 'woodfiretruck', 'firebrigade'], ['mixer', 'mymixer'], ['garbage', 'recycling', 'mygarbage'],
  ['excavator', 'backhoe', 'wheelloader', 'mybackhoe', 'catexcavator', 'whiteexcavator', 'fishbackhoe'], ['car', 'taxi', 'police', 'sportscar'], ['moto', 'scooter', 'quad'], ['snowplow', 'towtruck'], ['tram', 'bus', 'metro'],
  ['plane', 'fireplane'], ['boat', 'lifeboat'], ['icecream', 'camper'],
];

// ---------- jobs ("Let's work"), besides the forklift's ----------
// x = where the vehicle is, h = how high its moving part is (0..1). Each job is done 3 times;
// a step is [which one to move, to where, what the voice says].
const JOBS = [
  { id: 'tractortrailer', x: 0, h: 1, steps: [['x', 60, 'hay1'], ['h', 0, 'hay2'], ['x', 340, 'hay3']] },
  { id: 'dumptruck', x: 350, h: 0, steps: [['x', 110, 'tip1'], ['h', 1, 'tip2']] },
  { id: 'excavator', x: 0, h: 1, steps: [['h', 0, 'dig1'], ['h', 1, 'dig2'], ['x', 232, 'dig3']] },
  { id: 'fishbackhoe', x: 300, h: 1, steps: [['x', 109, 'rock1'], ['h', 0, 'rock2']], joints: FINE.joints },
  { id: 'combine', x: 0, h: 1, steps: [['h', 0, 'cut1'], ['x', 345, 'cut2']] },
];

// ---------- interface texts (shared by the website and the Android app) ----------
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
  easy: { es: 'Fácil', fr: 'Facile', en: 'Easy' },
  medium: { es: 'Medio', fr: 'Moyen', en: 'Medium' },
  hard: { es: 'Difícil', fr: 'Difficile', en: 'Hard' },
  hello: { es: '¡Hola! ¿A qué jugamos?', fr: 'Coucou ! On joue à quoi ?', en: 'Hello! What shall we play?' },
  // with the child's name (settings)
  helloName: { es: '¡Hola, {name}! ¿A qué jugamos?', fr: 'Coucou {name} ! On joue à quoi ?', en: 'Hello {name}! What shall we play?' },
  bravoName: { es: '¡Muy bien, {name}!', fr: 'Bravo {name} !', en: 'Great job, {name}!' },
  settings: { es: 'Ajustes', fr: 'Réglages', en: 'Settings' },
  playerName: { es: 'Nombre del niño', fr: "Prénom de l'enfant", en: "Child's name" },
  // names also said in a second language: Spanish → French, French and English → Spanish
  second: { es: 'Decir los nombres también en otro idioma', fr: 'Dire les noms aussi dans une autre langue', en: 'Also say the names in another language' },
  realistic: { es: 'Vehículos realistas', fr: 'Véhicules réalistes', en: 'Realistic vehicles' },
  // play time: when it is over, the vehicles rest for a while (by day) or go to sleep (by night)
  restSoon: { es: 'Los vehículos están un poco cansados. ¡Dentro de un minuto van a descansar!', fr: 'Les véhicules sont un peu fatigués. Dans une minute, ils vont se reposer !', en: 'The vehicles are a bit tired. In one minute they are going to rest!' },
  rest: { es: 'Los vehículos están cansados y quieren descansar. ¡Vuelve luego!', fr: 'Les véhicules sont fatigués et veulent se reposer. Reviens plus tard !', en: 'The vehicles are tired and want to rest. Come back later!' },
  restName: { es: 'Los vehículos están cansados y quieren descansar. ¡Vuelve luego, {name}!', fr: 'Les véhicules sont fatigués et veulent se reposer. Reviens plus tard, {name} !', en: 'The vehicles are tired and want to rest. Come back later, {name}!' },
  playTime: { es: 'Tiempo de juego', fr: 'Temps de jeu', en: 'Play time' },
  playRest: { es: 'Después, los vehículos descansan 30 minutos.', fr: 'Ensuite, les véhicules se reposent 30 minutes.', en: 'Then the vehicles rest for 30 minutes.' },
  sleepSoon: { es: 'Los vehículos tienen sueño. ¡Dentro de un minuto se van a dormir!', fr: 'Les véhicules ont sommeil. Dans une minute, ils vont dormir !', en: 'The vehicles are sleepy. In one minute they go to sleep!' },
  sleep: { es: 'Los vehículos están cansados y se van a dormir. ¡Buenas noches!', fr: 'Les véhicules sont fatigués et vont dormir. Bonne nuit !', en: 'The vehicles are tired and go to sleep. Good night!' },
  sleepName: { es: 'Los vehículos están cansados y se van a dormir. ¡Buenas noches, {name}!', fr: 'Les véhicules sont fatigués et vont dormir. Bonne nuit, {name} !', en: 'The vehicles are tired and go to sleep. Good night, {name}!' },
  grownUps: { es: 'Para los mayores', fr: 'Pour les grands', en: 'For grown-ups' },
  // the family records the names with their own voice
  voices: { es: 'Vuestras voces', fr: 'Vos voix', en: 'Your voices' },
  voicesHint: { es: 'Toca 🎙️, di el nombre y toca ⏹️.', fr: 'Touchez 🎙️, dites le nom et touchez ⏹️.', en: 'Touch 🎙️, say the name and touch ⏹️.' },
  micDenied: { es: 'Para grabar, permite el micrófono en los ajustes.', fr: 'Pour enregistrer, autorisez le micro dans les réglages.', en: 'To record, allow the microphone in the settings.' },
  micQuiet: { es: 'No se oye nada. Prueba otra vez.', fr: "On n'entend rien. Essayez encore.", en: 'Nothing was heard. Try again.' },
  // the child's own vehicles (mine: true)
  garage: { es: 'Mi garaje', fr: 'Mon garage', en: 'My garage' },
  // a vehicle made from a photo
  photoAdd: { es: 'Añadir un vehículo', fr: 'Ajouter un véhicule', en: 'Add a vehicle' },
  photoTake: { es: 'Saca una foto del vehículo, de lado y con buena luz.', fr: 'Prenez le véhicule en photo, de côté et avec une bonne lumière.', en: 'Take a photo of the vehicle from the side, in good light.' },
  photoCamera: { es: 'Cámara', fr: 'Appareil photo', en: 'Camera' },
  photoGallery: { es: 'Galería', fr: 'Galerie', en: 'Gallery' },
  photoPrivate: { es: 'La foto se queda en este dispositivo.', fr: 'La photo reste sur cet appareil.', en: 'The photo stays on this device.' },
  photoBad: { es: 'No se ha podido usar la foto. Prueba con otra.', fr: "Impossible d'utiliser la photo. Essayez-en une autre.", en: 'That photo could not be used. Try another one.' },
  photoTrace: { es: 'Rodea el vehículo con el dedo.', fr: 'Entourez le véhicule avec le doigt.', en: 'Draw around the vehicle with your finger.' },
  photoName: { es: 'Nombre (si tiene)', fr: "Nom (s'il en a un)", en: 'Name (if it has one)' },
  photoLike: { es: '¿A qué vehículo se parece?', fr: 'À quel véhicule ressemble-t-il ?', en: 'Which vehicle does it look like?' },
  photoDone: { es: '¡Ya está en tu garaje!', fr: 'Il est dans ton garage !', en: 'It is in your garage!' },
  // "Let's work": the forklift takes each box to the shelf of the same colour
  job: { es: 'A trabajar', fr: 'Au travail', en: "Let's work" },
  jobRed: { es: '¡Lleva la caja roja al estante rojo!', fr: "Porte la caisse rouge sur l'étagère rouge !", en: 'Take the red box to the red shelf!' },
  jobBlue: { es: '¡Lleva la caja azul al estante azul!', fr: "Porte la caisse bleue sur l'étagère bleue !", en: 'Take the blue box to the blue shelf!' },
  jobYellow: { es: '¡Lleva la caja amarilla al estante amarillo!', fr: "Porte la caisse jaune sur l'étagère jaune !", en: 'Take the yellow box to the yellow shelf!' },
  jobHigher: { es: '¡Más arriba!', fr: 'Plus haut !', en: 'Higher!' },
  jobLower: { es: '¡Más abajo!', fr: 'Plus bas !', en: 'Lower!' },
  jobDone: { es: '¡Buen trabajo! Todas las cajas están en su sitio.', fr: 'Beau travail ! Toutes les caisses sont à leur place.', en: 'Good work! All the boxes are in their place.' },
  workDone: { es: '¡Buen trabajo! ¡Has terminado!', fr: 'Beau travail ! Tu as fini !', en: 'Good work! You have finished!' },
  hay1: { es: '¡Pon el remolque debajo de la paja!', fr: 'Mets la remorque sous la paille !', en: 'Put the trailer under the straw!' },
  hay2: { es: '¡Baja la paja!', fr: 'Descends la paille !', en: 'Lower the straw!' },
  hay3: { es: '¡Lleva la paja a la granja!', fr: 'Porte la paille à la ferme !', en: 'Take the straw to the farm!' },
  tip1: { es: '¡Marcha atrás, hasta el agujero!', fr: "Marche arrière, jusqu'au trou !", en: 'Go backwards to the hole!' },
  tip2: { es: '¡Sube la caja y echa la arena!', fr: 'Lève la benne et verse le sable !', en: 'Lift the bed and tip out the sand!' },
  dig1: { es: '¡Baja la cuchara y coge la arena!', fr: 'Baisse le godet et prends le sable !', en: 'Lower the bucket and scoop the sand!' },
  dig2: { es: '¡Sube la cuchara!', fr: 'Lève le godet !', en: 'Lift the bucket!' },
  dig3: { es: '¡Lleva la arena al camión!', fr: 'Porte le sable au camion !', en: 'Take the sand to the truck!' },
  cut1: { es: '¡Baja el molinete!', fr: 'Baisse le rabatteur !', en: 'Lower the reel!' },
  cut2: { es: '¡Adelante, corta el trigo!', fr: 'En avant, coupe le blé !', en: 'Go ahead, cut the wheat!' },
  rock1: { es: '¡Marcha atrás, hasta la roca!', fr: "Marche arrière, jusqu'au rocher !", en: 'Go backwards to the rock!' },
  rock2: { es: '¡Baja el martillo y rompe la roca!', fr: 'Baisse le marteau et casse le rocher !', en: 'Lower the hammer and break the rock!' },
  // sound quiz
  listen: { es: '¿Qué suena?', fr: 'Quel est ce bruit ?', en: "What's that sound?" },
  // colouring
  paint: { es: 'Colorear', fr: 'Colorier', en: 'Colouring' },
  paintGo: { es: '¡Vamos a colorear {n}!', fr: 'On colorie {n} !', en: "Let's colour the {n}!" },
  paintDone: { es: '¡Qué bonito! Ya está en tu garaje.', fr: "Que c'est beau ! C'est dans ton garage.", en: 'So pretty! It is in your garage.' },
  // counting
  count: { es: 'Contar', fr: 'Compter', en: 'Count' },
  howMany: { es: '¿Cuántos vehículos hay?', fr: 'Combien de véhicules y a-t-il ?', en: 'How many vehicles are there?' },
  howManyWheels: { es: '¿Cuántas ruedas ves?', fr: 'Combien de roues vois-tu ?', en: 'How many wheels can you see?' },
  countAgain: { es: '¡Cuenta otra vez, tocando con el dedo!', fr: 'Compte encore, en touchant avec le doigt !', en: 'Count again, touching with your finger!' },
  // pairs (memory game)
  pairs: { es: 'Parejas', fr: 'Les paires', en: 'Pairs' },
  pairsGo: { es: '¡Busca las parejas!', fr: 'Trouve les paires !', en: 'Find the pairs!' },
  // workshop game
  workshop: { es: 'El taller', fr: "L'atelier", en: 'The workshop' },
  arrives: { es: '¡Hola! Aquí llega {n}.', fr: 'Bonjour ! Voici {n}.', en: 'Hello! Here comes the {n}.' },
  pFlat: { es: '¡Oh no! ¡Tiene las ruedas pinchadas!', fr: 'Oh non ! Les roues sont crevées !', en: 'Oh no! The tyres are flat!' },
  pDirty: { es: '¡Oh no! ¡Está muy sucio!', fr: 'Oh non ! Il est tout sale !', en: 'Oh no! It is very dirty!' },
  pSmoke: { es: '¡Oh no! ¡El motor echa humo!', fr: 'Oh non ! Le moteur fume !', en: 'Oh no! The engine is smoking!' },
  pFuel: { es: '¡Oh no! ¡No tiene gasolina!', fr: "Oh non ! Il n'a plus d'essence !", en: 'Oh no! It has no fuel!' },
  tPump: { es: 'la bomba de aire', fr: "la pompe à air", en: 'air pump' },
  tSponge: { es: 'la esponja', fr: "l'éponge", en: 'sponge' },
  tWrench: { es: 'la llave inglesa', fr: 'la clé à molette', en: 'wrench' },
  tFuel: { es: 'la gasolina', fr: "l'essence", en: 'fuel can' },
  useTool: { es: '¡Esa no! Usa {n}.', fr: 'Pas ça ! Prends {n}.', en: 'Not that one! Use the {n}.' },
  fixed: { es: '¡Arreglado! {N} ya funciona.', fr: 'Réparé ! {N} marche de nouveau !', en: 'All fixed! The {n} works again!' },
  // big repair: diagnose, pick the spare part, take the old one off, fit the new one, tighten the bolts
  broken: { es: '¡Algo no funciona! Busca el problema con la lupa.', fr: 'Quelque chose ne marche pas ! Cherche le problème avec la loupe.', en: 'Something is broken! Find the problem with the magnifying glass.' },
  tLens: { es: 'la lupa', fr: 'la loupe', en: 'magnifying glass' },
  found: { es: '¡Aquí está el problema: {n}!', fr: 'Voilà le problème : {n} !', en: 'Here is the problem: the {n}!' },
  mustChange: { es: 'Hay que cambiar {n}.', fr: 'Il faut changer {n}.', en: 'We need to change the {n}.' },
  pickSpare: { es: '¿Qué repuesto necesitamos?', fr: 'Quelle pièce faut-il ?', en: 'Which spare part do we need?' },
  needN: { es: 'Necesitamos {n}.', fr: 'Il nous faut {n}.', en: 'We need the {n}.' },
  thatsIt: { es: '¡Sí! ¡Eso es!', fr: "Oui ! C'est ça !", en: "Yes! That's it!" },
  removeOld: { es: 'Primero, quita la pieza rota. ¡Llévala a la basura!', fr: "D'abord, enlève la pièce cassée. Mets-la à la poubelle !", en: 'First, take off the broken part. Put it in the bin!' },
  mountNew: { es: 'Ahora pon la pieza nueva en su sitio.', fr: 'Maintenant, mets la pièce neuve à sa place.', en: 'Now put the new part in its place.' },
  tighten: { es: '¡Aprieta los tornillos con la llave!', fr: 'Serre les vis avec la clé !', en: 'Tighten the bolts with the wrench!' },
};

// ---------- parts dictionary ---------- (pl: plural → "where ARE the …")
const PARTS = {
  wheel: { es: 'las ruedas', fr: 'les roues', en: 'wheels', pl: true },
  cabin: { es: 'la cabina', fr: 'la cabine', en: 'cabin' },
  engine: { es: 'el motor', fr: 'le moteur', en: 'engine' },
  exhaust: { es: 'el tubo de escape', fr: "le pot d'échappement", en: 'exhaust pipe' },
  tracks: { es: 'las orugas', fr: 'les chenilles', en: 'tracks', pl: true },
  arm: { es: 'el brazo', fr: 'le bras', en: 'arm' },
  bucket: { es: 'la cuchara', fr: 'le godet', en: 'bucket' },
  blade: { es: 'la pala', fr: 'la lame', en: 'blade' },
  bed: { es: 'la caja', fr: 'la benne', en: 'dump bed' },
  drum: { es: 'el bombo', fr: 'la toupie', en: 'drum' },
  boom: { es: 'la pluma', fr: 'la flèche', en: 'boom' },
  hook: { es: 'el gancho', fr: 'le crochet', en: 'hook' },
  roller: { es: 'el rodillo', fr: 'le rouleau', en: 'roller' },
  ladder: { es: 'la escalera', fr: "l'échelle", en: 'ladder' },
  hose: { es: 'la manguera', fr: 'le tuyau', en: 'hose' },
  siren: { es: 'la sirena', fr: 'la sirène', en: 'siren' },
  window: { es: 'las ventanillas', fr: 'les vitres', en: 'windows', pl: true },
  door: { es: 'la puerta', fr: 'la porte', en: 'door' },
  headlight: { es: 'el faro', fr: 'le phare', en: 'headlight' },
  container: { es: 'el contenedor', fr: 'le caisson', en: 'container' },
  bin: { es: 'el cubo de basura', fr: 'la poubelle', en: 'trash bin' },
  seat: { es: 'el asiento', fr: 'la selle', en: 'seat' },
  handlebar: { es: 'el manillar', fr: 'le guidon', en: 'handlebar' },
  chimney: { es: 'la chimenea', fr: 'la cheminée', en: 'chimney' },
  rails: { es: 'las vías', fr: 'les rails', en: 'rails', pl: true },
  wing: { es: 'el ala', fr: "l'aile", en: 'wing' },
  tail: { es: 'la cola', fr: 'la queue', en: 'tail' },
  rotor: { es: 'la hélice', fr: "l'hélice", en: 'rotor' },
  skids: { es: 'los patines', fr: 'les patins', en: 'skids', pl: true },
  hull: { es: 'el casco', fr: 'la coque', en: 'hull' },
  forks: { es: 'las horquillas', fr: 'les fourches', en: 'forks', pl: true },
  mast: { es: 'el mástil', fr: 'le mât', en: 'mast' },
  nose: { es: 'la punta', fr: 'la pointe', en: 'nose' },
  fins: { es: 'las aletas', fr: 'les ailerons', en: 'fins', pl: true },
  flame: { es: 'las llamas', fr: 'les flammes', en: 'flames', pl: true },
  pantograph: { es: 'el pantógrafo', fr: 'le pantographe', en: 'pantograph' },
  reel: { es: 'el molinete', fr: 'le rabatteur', en: 'reel' },
  pipe: { es: 'el tubo', fr: 'le tube', en: 'pipe' },
  loader: { es: 'la pala cargadora', fr: 'le godet chargeur', en: 'front loader' },
  icecream: { es: 'el helado', fr: 'la glace', en: 'ice cream' },
  periscope: { es: 'el periscopio', fr: 'le périscope', en: 'periscope' },
  propeller: { es: 'la hélice', fr: "l'hélice", en: 'propeller' },
  cable: { es: 'el cable', fr: 'le câble', en: 'cable' },
  envelope: { es: 'el globo', fr: "l'enveloppe", en: 'balloon' },
  basket: { es: 'la cesta', fr: 'la nacelle', en: 'basket' },
  ropes: { es: 'las cuerdas', fr: 'les cordes', en: 'ropes', pl: true },
  sign: { es: 'el cartel', fr: "l'enseigne", en: 'taxi sign' },
  deck: { es: 'la plataforma', fr: 'le plateau', en: 'deck' },
  pedals: { es: 'los pedales', fr: 'les pédales', en: 'pedals', pl: true },
  body: { es: 'la carrocería', fr: 'la carrosserie', en: 'body' },
  trailer: { es: 'el remolque', fr: 'la remorque', en: 'trailer' },
  spoiler: { es: 'el alerón', fr: "l'aileron", en: 'spoiler' },
  lifebuoy: { es: 'el salvavidas', fr: 'la bouée', en: 'life ring' },
  water: { es: 'el agua', fr: "l'eau", en: 'water' },
  hay: { es: 'la paja', fr: 'la paille', en: 'straw' },
  sand: { es: 'la arena', fr: 'le sable', en: 'sand' },
  breaker: { es: 'el martillo', fr: 'le marteau', en: 'hammer' },
  legs: { es: 'las patas', fr: 'les pieds', en: 'legs', pl: true },
  suspension: { es: 'la suspensión', fr: 'la suspension', en: 'suspension' },
};

// ---------- vehicles ----------
// mine: true → a vehicle from the child's own toys, photos or drawings; it also shows in "My garage"
const VEHICLES = [
  {
    id: 'tractor', cat: 'work', sound: 'engine',
    name: { es: 'el tractor', fr: 'le tracteur', en: 'tractor' },
    use: {
      es: 'El tractor trabaja en la granja. Tira de cosas pesadas y ayuda a sembrar.',
      fr: 'Le tracteur travaille à la ferme. Il tire des choses lourdes et aide à planter.',
      en: 'The tractor works on the farm. It pulls heavy things and helps plant food.',
    },
    svg:
      G('cabin', R(70, 55, 105, 135, '#3a9d23', 10) + R(86, 70, 72, 62, GLASS)) +
      G('engine', R(165, 130, 140, 70, '#3a9d23', 12) + L('M185 152 L285 152 M185 166 L285 166 M185 180 L285 180', 3)) +
      G('exhaust', R(255, 75, 14, 58, '#555', 4) + R(251, 68, 22, 10, '#333', 3)) +
      G('wheel', W(120, 205, 65, '#f5c400') + W(275, 228, 42, '#f5c400')),
  },
  {
    id: 'oldtractor', cat: 'work', mine: true, sound: 'engine',
    name: { es: 'el tractor antiguo', fr: 'le vieux tracteur', en: 'old tractor' },
    use: {
      es: 'Este tractor es muy viejo, pero sigue trabajando en el campo. Tiene cabina con ventanas para no mojarse.',
      fr: 'Ce tracteur est très vieux, mais il travaille encore aux champs. Sa cabine a des fenêtres pour rester au sec.',
      en: 'This tractor is very old, but it still works in the fields. Its cab has windows to keep the driver dry.',
    },
    svg:
      G('cabin', R(70, 52, 112, 142, '#5a9a78', 8) + R(54, 38, 142, 18, '#3f7a5a', 7) + R(80, 140, 92, 34, '#2f4f40', 6)) +
      G('window', R(82, 66, 44, 64, GLASS, 4) + R(134, 66, 38, 64, GLASS, 4) + L('M94 76 L116 120', 2, '#ffffff')) +
      G('engine',
        P('M176 124 L318 124 Q346 124 346 152 L346 202 L176 202 Z', '#5a9a78') +
        R(178, 136, 150, 8, '#f5c400', 3) + E(236, 128, 16, 4, '#9a5a2e') +
        L('M332 156 L332 194 M322 156 L322 194', 3, '#3f7a5a') +
        R(334, 188, 44, 26, '#4c8a69', 5) + C(346, 201, 3.5, '#2f4f40') + C(366, 201, 3.5, '#2f4f40')) +
      G('headlight', R(340, 162, 14, 5, '#3f7a5a', 2) + C(360, 165, 11, '#5c5c5c') + C(360, 165, 8, '#e8f4ff')) +
      G('wheel', W(122, 210, 62, '#f2c200') + W(300, 236, 34, '#f2c200')),
  },
  {
    id: 'tractortrailer', cat: 'work', sound: 'engine',
    name: { es: 'el tractor con remolque', fr: 'le tracteur avec remorque', en: 'tractor with a trailer' },
    use: {
      es: 'El tractor tira del remolque y lleva la paja del campo a la granja.',
      fr: 'Le tracteur tire la remorque et porte la paille du champ à la ferme.',
      en: 'The tractor pulls the trailer and takes the straw from the field to the farm.',
    },
    svg:
      G('hay', R(38, 84, 62, 40, '#f2c84b', 8) + R(104, 84, 62, 40, '#f2c84b', 8) + R(70, 46, 64, 40, '#f2c84b', 8) +
      L('M58 84 L58 112 M80 84 L80 112 M124 84 L124 112 M146 84 L146 112 M90 46 L90 84 M112 46 L112 84', 3, '#b98a1c')) +
      R(170, 190, 60, 12, '#555', 4) +
      G('trailer', P('M14 112 L190 112 L178 204 L26 204 Z', '#d9432f') + R(10, 106, 184, 14, '#b5301f', 4) + L('M72 122 L74 202 M130 122 L128 202', 4, '#b5301f')) +
      G('cabin', R(212, 74, 78, 120, '#2f7fd6', 10) + R(224, 88, 54, 52, GLASS)) +
      G('engine', R(284, 136, 96, 66, '#2f7fd6', 12) + L('M304 156 L364 156 M304 169 L364 169 M304 182 L364 182', 3)) +
      G('exhaust', R(336, 88, 12, 52, '#555', 4) + R(332, 82, 20, 9, '#333', 3)) +
      G('wheel', W(96, 224, 38, '#f5c400') + W(246, 212, 50, '#f5c400') + W(350, 230, 32, '#f5c400')),
  },
  {
    id: 'excavator', cat: 'work', sound: 'engine',
    name: { es: 'la excavadora', fr: 'la pelleteuse', en: 'excavator' },
    use: {
      es: 'La excavadora cava agujeros grandes con su cuchara.',
      fr: 'La pelleteuse creuse de grands trous avec son godet.',
      en: 'The excavator digs big holes with its bucket.',
    },
    svg:
      G('tracks', R(35, 212, 240, 52, '#3d3d3d', 26) + rollers([65, 115, 165, 215, 248], 238)) +
      G('cabin', R(55, 165, 200, 50, '#f5b800', 8) + R(70, 95, 95, 75, '#f5b800', 10) + R(83, 108, 60, 48, GLASS)) +
      G('arm', L('M225 155 L292 78', 7, '#888') + P('M200 180 L228 168 L318 62 L296 46 Z', '#f5b800') + P('M296 46 L320 62 L352 150 L330 158 Z', '#f5b800') + C(308, 54, 8, '#555')) +
      G('bucket', P('M322 148 L378 150 L372 198 L342 208 L318 182 Z', '#7a7a7a')),
  },
  {
    id: 'backhoe', cat: 'work', sound: 'engine',
    name: { es: 'la retroexcavadora', fr: 'la tractopelle', en: 'digger loader' },
    use: {
      es: 'La retroexcavadora tiene dos palas: una delante para cargar y otra detrás para cavar.',
      fr: "La tractopelle a deux godets : un devant pour charger et un derrière pour creuser.",
      en: 'The digger loader has two buckets: one at the front to scoop and one at the back to dig.',
    },
    svg:
      G('arm', P('M100 172 L82 160 L30 82 L50 70 Z', '#f5b800') + P('M30 82 L50 70 L64 150 L44 154 Z', '#f5b800') + C(40, 76, 7, '#555')) +
      G('bucket', P('M28 150 L72 148 L66 186 L40 192 Z', '#777')) +
      R(85, 150, 195, 62, '#f5b800', 10) +
      G('cabin', R(145, 70, 92, 82, '#f5b800', 8) + R(157, 82, 68, 52, GLASS)) +
      G('loader', P('M250 160 L332 192 L326 206 L244 176 Z', '#f5b800') + P('M318 178 L382 178 L386 240 L332 240 Q314 224 318 178 Z', '#777')) +
      G('wheel', W(135, 222, 40) + W(262, 232, 30)),
  },
  {
    id: 'wheelloader', cat: 'work', sound: 'engine',
    name: { es: 'la pala cargadora', fr: 'la chargeuse', en: 'wheel loader' },
    use: {
      es: 'La pala cargadora recoge mucha tierra con su cuchara grande y la echa en el camión.',
      fr: 'La chargeuse ramasse beaucoup de terre avec son grand godet et la verse dans le camion.',
      en: 'The wheel loader scoops up lots of dirt with its big bucket and tips it into the truck.',
    },
    svg:
      R(195, 156, 72, 56, '#f5b800', 8) +
      G('engine', P('M22 152 Q22 132 44 132 L150 132 L150 212 L34 212 Q22 212 22 198 Z', '#f5b800') + L('M42 152 L100 152 M42 165 L100 165 M42 178 L70 178', 3)) +
      G('exhaust', R(70, 92, 12, 42, '#555', 4) + R(66, 86, 20, 9, '#333', 3)) +
      G('cabin', R(120, 54, 94, 158, '#f5b800', 10) + R(133, 68, 68, 66, GLASS) + R(112, 48, 110, 13, '#333', 5)) +
      G('wheel', W(86, 216, 47, '#f5c400') + W(242, 216, 47, '#f5c400')) +
      G('arm', P('M204 140 L222 126 L338 196 L330 218 Z', '#e09a00') + C(218, 141, 6, '#555')) +
      G('bucket', P('M312 168 L338 164 Q330 214 352 232 L394 246 L390 260 L334 260 Q298 238 312 168 Z', '#777')),
  },
  {
    id: 'mybackhoe', cat: 'work', mine: true, sound: 'engine',
    name: { es: 'la retroexcavadora amarilla', fr: 'la tractopelle jaune', en: 'yellow digger loader' },
    use: {
      es: 'La retroexcavadora amarilla tiene una pala grande delante y un brazo detrás para cavar. ¡Sus ruedas negras van por todas partes!',
      fr: 'La tractopelle jaune a un grand godet devant et un bras derrière pour creuser. Ses roues noires passent partout !',
      en: 'The yellow digger loader has a big bucket at the front and an arm at the back for digging. Its black wheels go everywhere!',
    },
    svg:
      G('arm', P('M104 168 L84 158 L34 70 L58 60 Z', '#f5b800') + P('M34 70 L58 60 L70 146 L46 150 Z', '#f5b800') +
        L('M88 150 L52 92', 7, '#2b2b2b') + R(46, 84, 14, 14, '#2b2b2b', 3) + C(46, 66, 7, '#555') + C(56, 148, 5, '#555')) +
      G('bucket', P('M24 146 L76 144 L70 186 L56 196 L48 190 L40 198 L32 190 Z', '#f5b800') + L('M30 150 L72 148', 4, '#d99a00')) +
      R(84, 150, 206, 62, '#f5b800', 10) + C(196, 184, 7, '#e53935') +
      G('cabin', R(128, 56, 108, 14, '#2b2b2b', 6) + R(134, 66, 10, 88, '#2b2b2b', 3) + R(222, 66, 10, 88, '#2b2b2b', 3) +
        R(150, 118, 34, 32, '#3d3d3d', 6) + R(146, 96, 12, 42, '#3d3d3d', 5)) +
      G('engine', R(234, 108, 64, 46, '#2b2b2b', 6) +
        [0, 1, 2].map((r) => [0, 1, 2, 3, 4].map((c) => C(246 + c * 10 + (r % 2) * 5, 120 + r * 10, 3, '#5a5a5a')).join('')).join('')) +
      G('exhaust', R(252, 72, 12, 38, '#2b2b2b', 4) + R(250, 68, 16, 8, '#1a1a1a', 3)) +
      G('loader', P('M262 158 L336 188 L330 204 L256 174 Z', '#f5b800') + C(262, 166, 6, '#555') +
        P('M316 162 L388 168 L392 246 L334 246 Q312 222 316 162 Z', '#9ea4ab') + P('M326 172 L380 176 L382 236 L340 236 Q324 218 326 172 Z', '#f5b800')) +
      G('wheel', W(138, 222, 44, '#333333') + W(272, 230, 36, '#333333')),
  },
  {
    id: 'fishbackhoe', cat: 'work', mine: true, sound: 'breaker', fine: FINE.fishbackhoe,
    name: { es: 'la retroexcavadora del pescado', fr: 'la tractopelle du poisson', en: 'fish harbour digger' },
    use: {
      es: 'La retroexcavadora del pescado trabaja en el puerto de Taliarte, en Gran Canaria. ¡Con su martillo rompe las rocas: taca, taca, taca!',
      fr: 'La tractopelle du poisson travaille au port de Taliarte, à Grande Canarie. Avec son marteau, elle casse les rochers : tac, tac, tac !',
      en: 'The fish harbour digger works in the port of Taliarte, in Gran Canaria. It breaks rocks with its hammer: tack, tack, tack!',
    },
    svg:
      G('exhaust', P(FINE.trace('M1186 190 L1226 190 L1222 420 L1190 420 Z'), '#8d5a44')) +
      G('engine', P(FINE.trace('M1160 395 L1240 404 L1335 442 L1430 580 L1430 670 L1232 672 L1130 562 Z'), '#fbb70f') + P(FINE.trace('M1205 470 L1334 548 L1332 575 L1206 496 Z'), '#e53935')) +
      G('body', P(FINE.trace('M560 500 L735 500 L860 480 L1130 560 L1238 592 L1228 706 L740 660 L560 630 Z'), '#3f4246')) +
      G('cabin', P(FINE.trace('M836 162 L1160 176 L1184 392 L1152 572 L1062 562 L1006 474 L752 500 L764 420 Z'), '#3f4246') + P(FINE.trace('M788 180 L806 146 L1130 154 L1174 190 L846 172 Z'), '#fbb70f')) +
      G('window', P(FINE.trace('M852 182 L950 184 L934 424 L780 432 Z'), GLASS) + P(FINE.trace('M994 190 L1134 200 L1152 402 L1122 526 L1062 530 L964 430 Z'), GLASS)) +
      G('cabin', P(FINE.trace('M1140 186 L1184 190 L1180 226 L1144 222 Z'), '#ffe066')) +
      G('loader', P(FINE.trace('M1706 636 L1748 634 L1794 852 L1640 852 L1586 812 L1690 660 Z'), '#9a7458') + P(FINE.trace('M1322 432 L1360 432 L1470 580 L1612 764 L1584 806 L1500 748 L1440 620 L1350 580 Z'), '#fbb70f')) +
      G('legs', P(FINE.trace('M690 660 L728 660 L722 776 L736 812 L662 812 L692 776 Z'), '#8f6a52')) +
      P(FINE.trace('M700 414 L760 414 L735 680 L686 680 Z'), '#fbb70f') +
      G('breaker', P(FINE.trace('M74 660 L108 660 L104 706 L89 746 L76 706 Z'), '#9ea4ab') + P(FINE.trace('M4 512 L96 470 L186 506 L170 546 L122 560 L106 678 L70 684 L38 644 Z'), '#7c6757')) +
      G('boom', P(FINE.trace('M330 150 L410 130 L446 196 L586 372 L596 424 L556 486 L588 610 L546 636 L506 610 L452 430 L362 236 Z'), '#fbb70f') + P(FINE.trace('M410 288 L456 266 L518 414 L472 442 Z'), '#ffffff')) +
      G('arm', P(FINE.trace('M334 34 L352 20 L438 60 L436 92 L402 178 L234 470 L186 526 L162 502 L172 462 L142 426 L108 474 L106 396 L152 386 L186 430 L262 190 Z'), '#fbb70f') + C(82, 126, 5, '#555')) +
      G('wheel', W(201.1, 234.5, 34.7, '#fbb70f') + W(305.1, 244.9, 24.9, '#fbb70f')),
  },
  {
    id: 'redtractor', cat: 'work', mine: true, sound: 'engine',
    name: { es: 'el tractor rojo', fr: 'le tracteur rouge', en: 'red tractor' },
    use: {
      es: 'El tractor rojo tiene una cabina con techo blanco y ruedas enormes con tacos para no resbalar en el barro.',
      fr: 'Le tracteur rouge a une cabine au toit blanc et des roues énormes à crampons pour ne pas glisser dans la boue.',
      en: 'The red tractor has a cab with a white roof and huge knobbly wheels so it does not slip in the mud.',
    },
    svg:
      G('exhaust', R(222, 54, 12, 84, '#2b2b2b', 4) + R(219, 50, 18, 8, '#1a1a1a', 3)) +
      G('cabin', R(94, 52, 116, 118, '#2b2b2b', 6) + R(80, 36, 142, 20, '#e4e4e4', 7) + L('M92 44 L214 44', 3, '#c4c4c4') +
        R(104, 128, 96, 48, '#e9e9e9', 6) + L('M238 66 L262 56 L264 88', 5, '#c4c4c4')) +
      G('window', R(104, 62, 46, 62, GLASS, 4) + R(158, 62, 42, 62, GLASS, 4) + L('M114 72 L132 110', 2, '#ffffff')) +
      G('engine', P('M206 132 L336 124 Q366 124 368 150 L370 200 L206 200 Z', '#e8323a') + P('M336 128 Q362 130 366 150 L368 196 L338 196 Z', '#2b2b2b') +
        L('M246 140 L246 166 M254 140 L254 166 M262 140 L262 166 M270 140 L270 166 M278 140 L278 166', 3, '#2b2b2b') +
        R(212, 138, 28, 14, '#ffffff', 3) + P('M296 150 L326 140 L326 178 L304 178 Z', '#2b2b2b')) +
      R(196, 172, 22, 50, '#2b2b2b', 4) + L('M200 186 L214 186 M200 200 L214 200', 3, '#555') +
      G('body', P('M40 196 Q42 124 120 120 Q196 122 204 186 L190 188 Q182 140 120 138 Q60 140 56 198 Z', '#e8323a')) +
      G('wheel', farmWheel(120, 212, 60, '#e8323a') + farmWheel(304, 234, 40, '#e8323a')),
  },
  {
    id: 'greentractor', cat: 'work', mine: true, sound: 'engine',
    name: { es: 'el tractor verde', fr: 'le tracteur vert', en: 'green tractor' },
    use: {
      es: 'El tractor verde no tiene ventanas: el conductor se sienta al aire libre. ¡Sus ruedas son de color rosa!',
      fr: "Le tracteur vert n'a pas de vitres : le conducteur est assis en plein air. Ses roues sont roses !",
      en: 'The green tractor has no windows: the driver sits in the open air. Its wheels are pink!',
    },
    svg:
      G('exhaust', R(214, 68, 10, 66, '#2b2b2b', 4) + R(211, 64, 16, 8, '#1a1a1a', 3)) +
      G('seat', P('M112 140 L112 96 Q112 84 124 84 L140 84 Q150 84 150 96 L150 140 Z', '#f4f4f4') + R(104, 134, 70, 16, '#f4f4f4', 5) + L('M196 116 L182 96 M176 92 L190 100', 5, '#2b2b2b')) +
      G('cabin', L('M88 162 L94 50 L192 50 L206 132', 9, '#a8d84a') + L('M88 50 L198 50', 12, '#a8d84a') + L('M140 50 L142 80', 6, '#a8d84a') +
        L('M98 58 L188 58', 3, '#8cbc32')) +
      G('engine', P('M200 132 L332 130 Q366 132 368 158 L368 204 L200 204 Z', '#a8d84a') + P('M336 132 Q364 136 366 158 L368 200 L340 200 Z', '#2b2b2b') +
        L('M226 150 L320 146', 3, '#8cbc32') + R(178, 168, 26, 56, '#a8d84a', 4) + L('M182 182 L200 182 M182 196 L200 196 M182 210 L200 210', 3, '#8cbc32')) +
      R(328, 206, 46, 18, '#2b2b2b', 4) +
      G('body', P('M42 200 Q44 128 120 124 Q194 126 200 190 L186 192 Q180 144 120 142 Q62 144 58 202 Z', '#a8d84a')) +
      G('wheel', farmWheel(120, 214, 56, '#e0306a') + farmWheel(306, 236, 38, '#e0306a')),
  },
  {
    id: 'catexcavator', cat: 'work', mine: true, sound: 'engine',
    name: { es: 'la excavadora amarilla', fr: 'la pelleteuse jaune', en: 'yellow excavator' },
    use: {
      es: 'La excavadora amarilla tiene ruedas en vez de orugas, así puede ir por la carretera. ¡Su brazo largo cava muy hondo!',
      fr: 'La pelleteuse jaune a des roues au lieu de chenilles, alors elle peut rouler sur la route. Son long bras creuse très profond !',
      en: 'The yellow excavator has wheels instead of tracks, so it can drive on the road. Its long arm digs really deep!',
    },
    svg:
      R(96, 196, 196, 26, '#f2c200', 6) + L('M110 208 L280 208', 3, '#d9a800') +
      G('engine', R(70, 138, 150, 60, '#f2c200', 8) + R(70, 174, 150, 24, '#2b2b2b', 6) + L('M86 150 L86 166 M96 150 L96 166 M106 150 L106 166', 3, '#d9a800')) +
      G('cabin', R(150, 78, 86, 120, '#f2c200', 10) + R(144, 72, 98, 12, '#2b2b2b', 5)) +
      G('window', R(164, 92, 58, 52, '#2b2b2b', 6) + R(170, 98, 46, 40, GLASS, 4) + L('M178 104 L190 130', 2, '#ffffff')) +
      G('arm', P('M226 160 L250 150 L318 46 L296 36 Z', '#f2c200') + L('M244 148 L300 60', 6, '#2b2b2b') + R(300, 20, 30, 22, '#f2c200', 8) +
        P('M300 40 L322 46 L344 150 L322 156 Z', '#f2c200') + C(234, 156, 8, '#555') + C(308, 42, 8, '#555') + C(334, 150, 6, '#555')) +
      G('bucket', P('M314 146 L382 150 L388 214 L350 222 L318 196 Z', '#f2c200') + L('M320 160 L380 162', 4, '#d9a800')) +
      G('wheel', toyWheel(130, 232, 34, '#1f1f1f', '#f2c200') + toyWheel(262, 232, 34, '#1f1f1f', '#f2c200')),
  },
  {
    id: 'whiteexcavator', cat: 'work', mine: true, sound: 'engine',
    name: { es: 'la excavadora blanca', fr: 'la pelleteuse blanche', en: 'white excavator' },
    use: {
      es: 'La excavadora blanca es muy grande. Tiene un brazo amarillo que sube muy alto, una cuchara negra y una pala delante para no volcar.',
      fr: 'La pelleteuse blanche est très grande. Elle a un bras jaune qui monte très haut, un godet noir et une lame devant pour ne pas tomber.',
      en: 'The white excavator is very big. It has a yellow arm that reaches up high, a black bucket and a blade at the front so it does not tip over.',
    },
    svg:
      R(60, 196, 244, 28, '#2b2b2b', 6) +
      G('blade', R(296, 200, 40, 12, '#555', 4) + P('M330 186 L346 186 L352 252 L320 252 Z', '#3d3d3d')) +
      G('engine', R(44, 130, 200, 70, '#f6f6f6', 10) + R(44, 176, 200, 24, '#2b2b2b', 6) + R(44, 168, 200, 10, '#f2b800', 0) + R(60, 140, 50, 26, '#2b2b2b', 6)) +
      G('cabin', R(150, 70, 90, 130, '#2b2b2b', 8) + R(144, 62, 100, 14, '#f6f6f6', 6) + R(150, 178, 90, 18, '#f2b800', 4)) +
      G('window', R(160, 82, 32, 92, '#d6e4ec', 4) + R(200, 82, 32, 92, '#d6e4ec', 4) + L('M168 92 L186 130', 2, '#ffffff')) +
      G('arm', P('M222 132 L246 124 L300 16 L276 6 Z', '#f2b800') + L('M240 120 L290 26', 6, '#9ea4ab') + C(232, 130, 8, '#555') + C(288, 12, 8, '#555') +
        P('M280 8 L300 18 L360 104 L340 116 Z', '#f2b800') + L('M296 26 L350 100', 5, '#9ea4ab') + C(350, 110, 6, '#555')) +
      G('bucket', P('M330 106 L390 116 Q394 160 360 176 L322 166 Q312 136 330 106 Z', '#3d3d3d') + L('M334 118 L384 126', 3, '#555')) +
      G('wheel', toyWheel(102, 236, 38, '#1f1f1f', '#2b2b2b') + toyWheel(256, 236, 38, '#1f1f1f', '#2b2b2b')),
  },
  {
    id: 'mymixer', cat: 'work', mine: true, sound: 'engine',
    name: { es: 'la hormigonera plateada', fr: 'le camion toupie argenté', en: 'silver cement mixer' },
    use: {
      es: 'La hormigonera plateada hace girar su bombo brillante para que el hormigón no se ponga duro antes de llegar a la obra.',
      fr: "Le camion toupie argenté fait tourner sa toupie brillante pour que le béton ne durcisse pas avant d'arriver au chantier.",
      en: 'The silver cement mixer spins its shiny drum so the concrete does not go hard before it reaches the building site.',
    },
    svg:
      R(30, 206, 340, 20, '#2b2b2b', 4) +
      G('pipe', P('M20 120 Q20 98 44 98 L62 98 L62 112 L44 112 Q34 112 34 122 L34 140 L20 140 Z', '#c9a05a') + P('M10 100 L54 100 L48 86 L16 86 Z', '#c9a05a')) +
      P('M40 206 L60 132 L100 132 L100 206 Z', '#c9a05a') + L('M54 190 L92 150', 6, '#2b2b2b') + L('M54 190 L92 150', 3, '#f2c200') +
      G('drum', P('M66 128 L120 80 Q190 52 250 86 L262 160 Q196 196 120 182 Z', '#c8ccd1') + L('M120 82 L120 182 M190 64 L196 186 M240 82 L252 164', 4, '#9aa0a6') +
        P('M250 86 L278 100 L280 146 L262 160 Z', '#9aa0a6')) +
      R(100, 176, 196, 30, '#c9a05a', 4) + R(132, 186, 44, 10, '#d9dde1', 3) + R(206, 184, 44, 20, '#d9dde1', 6) +
      G('cabin', P('M286 96 L344 96 Q360 96 366 112 L378 150 L378 214 L286 214 Z', '#e8b830') + L('M300 168 L312 160 L324 168 L336 160 L348 168', 4, '#2b2b2b')) +
      G('window', P('M300 108 L340 108 L360 148 L300 148 Z', GLASS) + L('M310 116 L320 140', 2, '#ffffff')) +
      G('headlight', R(368, 172, 10, 16, '#ffe066', 3)) +
      G('wheel', toyWheel(110, 236, 26) + toyWheel(170, 236, 26) + toyWheel(330, 236, 26)),
  },
  {
    id: 'bulldozer', cat: 'work', sound: 'engine',
    name: { es: 'el bulldozer', fr: 'le bulldozer', en: 'bulldozer' },
    use: {
      es: 'El bulldozer empuja tierra y piedras con su gran pala.',
      fr: 'Le bulldozer pousse la terre et les cailloux avec sa grande lame.',
      en: 'The bulldozer pushes dirt and rocks with its big blade.',
    },
    svg:
      G('tracks', R(60, 212, 220, 52, '#3d3d3d', 26) + rollers([90, 140, 190, 248], 238)) +
      G('cabin', R(80, 150, 180, 64, '#f5b800', 8) + R(105, 78, 95, 74, '#f5b800', 10) + R(118, 90, 68, 46, GLASS) + R(225, 105, 12, 46, '#555', 3)) +
      G('blade', R(255, 188, 55, 14, '#555', 4) + P('M300 130 Q338 198 300 266 L332 266 Q362 198 332 130 Z', '#e09a00')),
  },
  {
    id: 'dumptruck', cat: 'work', sound: 'engine',
    name: { es: 'el camión volquete', fr: 'le camion-benne', en: 'dump truck' },
    use: {
      es: 'El camión volquete lleva arena y piedras, y luego las vacía.',
      fr: 'Le camion-benne transporte du sable et des cailloux, puis il les vide.',
      en: 'The dump truck carries sand and stones, then tips them out. Whoosh!',
    },
    svg:
      R(38, 210, 330, 20, '#555', 4) +
      G('sand', P('M60 100 Q150 45 245 100 Z', '#c8a165')) + G('bed', P('M38 100 L262 100 L250 212 L52 212 Z', '#f5b800') + L('M62 135 L250 135 M60 170 L252 170', 3)) +
      G('cabin', cab(268, '#e63b2e')) +
      G('wheel', W(95, 238, 32) + W(170, 238, 32) + W(318, 238, 32)),
  },
  {
    id: 'mixer', cat: 'work', sound: 'engine',
    name: { es: 'la hormigonera', fr: 'le camion toupie', en: 'cement mixer' },
    use: {
      es: 'La hormigonera gira y gira su bombo para hacer hormigón para los edificios.',
      fr: 'Le camion toupie tourne et tourne sa toupie pour faire du béton pour les maisons.',
      en: 'The cement mixer turns and turns its drum to make concrete for buildings.',
    },
    svg:
      R(38, 210, 330, 20, '#555', 4) +
      G('drum', E(150, 150, 112, 62, '#f08a24', 'rotate(-12 150 150)') + L('M80 118 Q118 160 108 202 M135 100 Q172 148 162 204 M192 92 Q226 138 220 192', 6, '#fff')) +
      G('cabin', cab(268, '#2f7fd6')) +
      G('wheel', W(95, 238, 32) + W(170, 238, 32) + W(318, 238, 32)),
  },
  {
    id: 'crane', cat: 'work', sound: 'engine',
    name: { es: 'la grúa', fr: 'la grue', en: 'crane' },
    use: {
      es: 'La grúa levanta cosas muy pesadas, muy alto, con su gancho.',
      fr: 'La grue soulève des choses très lourdes, très haut, avec son crochet.',
      en: 'The crane lifts very heavy things up high with its hook.',
    },
    svg:
      R(30, 188, 330, 40, '#f5b800', 6) +
      P('M285 188 L285 148 L328 148 L352 188 Z', '#f5b800') + P('M294 156 L322 156 L338 182 L294 182 Z', GLASS) +
      G('boom', L('M150 190 L215 128', 9, '#888') + P('M105 192 L138 192 L348 42 L330 24 Z', '#f5b800')) +
      G('hook', L('M340 36 L340 128', 3) + R(328, 126, 24, 16, '#e0241b', 4) + L('M340 142 L340 155 Q340 172 326 170 Q316 168 318 158', 6)) +
      G('cabin', R(55, 140, 70, 50, '#f5b800', 8) + R(67, 150, 46, 30, GLASS, 5)) +
      G('wheel', W(80, 240, 28) + W(150, 240, 28) + W(240, 240, 28) + W(310, 240, 28)),
  },
  {
    id: 'roller', cat: 'work', sound: 'engine',
    name: { es: 'la apisonadora', fr: 'le rouleau compresseur', en: 'road roller' },
    use: {
      es: 'La apisonadora aplasta la carretera para dejarla lisa y plana.',
      fr: 'Le rouleau compresseur écrase la route pour la rendre plate et lisse.',
      en: 'The road roller squashes the road to make it flat and smooth.',
    },
    svg:
      G('roller', C(305, 215, 52, '#8a8a8a') + C(305, 215, 14, '#555')) +
      P('M255 158 L330 158 L330 215 L316 215 L316 172 L255 172 Z', '#555') +
      G('engine', R(80, 150, 185, 62, '#f5b800', 10)) +
      G('cabin', R(118, 62, 105, 12, '#f5b800', 4) + R(124, 74, 9, 78, '#555', 2) + R(208, 74, 9, 78, '#555', 2) + R(150, 118, 40, 32, '#333', 6)) +
      G('wheel', W(115, 222, 45)),
  },
  {
    id: 'lowloader', cat: 'work', sound: 'horn',
    name: { es: 'el camión góndola', fr: 'le porte-engins', en: 'low loader' },
    use: {
      es: 'El camión góndola lleva encima las máquinas pesadas, como la excavadora, de una obra a otra.',
      fr: "Le porte-engins transporte les grosses machines, comme la pelleteuse, d'un chantier à l'autre.",
      en: 'The low loader carries heavy machines, like the digger, from one building site to another.',
    },
    svg:
      R(58, 178, 124, 28, '#3d3d3d', 14) + R(76, 186, 88, 12, '#888', 6) +
      P('M172 138 L160 124 L212 72 L224 84 Z', '#f5b800') + P('M206 78 L224 72 L238 134 L222 138 Z', '#f5b800') + P('M216 134 L244 132 L242 158 L220 162 Z', '#777') +
      R(70, 128, 112, 50, '#f5b800', 10) + R(86, 82, 66, 50, '#f5b800', 8) + R(96, 92, 46, 32, GLASS, 5) +
      R(266, 196, 110, 30, '#444', 6) +
      G('deck', P('M10 206 L230 206 L252 168 L306 168 L306 186 L264 186 L242 228 L10 228 Z', '#c0392b') + R(10, 206, 14, 22, '#ffe066', 0) + R(38, 206, 14, 22, '#ffe066', 0)) +
      G('cabin', cab(302, '#2f7fd6')) +
      G('wheel', W(48, 236, 24) + W(106, 236, 24) + W(282, 236, 24) + W(352, 236, 24)),
  },
  {
    id: 'combine', cat: 'work', sound: 'engine',
    name: { es: 'la cosechadora', fr: 'la moissonneuse-batteuse', en: 'combine harvester' },
    use: {
      es: 'La cosechadora corta el trigo en el campo y guarda los granos para hacer pan.',
      fr: 'La moissonneuse-batteuse coupe le blé dans les champs et garde les grains pour faire du pain.',
      en: 'The combine harvester cuts the wheat in the field and keeps the grain to make bread.',
    },
    svg:
      G('pipe', P('M88 110 L20 64 L30 50 L100 96 Z', '#3a9d23') + R(8, 46, 24, 18, '#555', 3)) +
      R(290, 192, 40, 14, '#555', 3) +
      R(55, 95, 250, 125, '#3a9d23', 12) + R(55, 150, 250, 10, '#f5c400', 0) +
      G('cabin', R(205, 40, 85, 58, '#3a9d23', 8) + R(215, 50, 65, 40, GLASS)) +
      G('reel', R(320, 205, 72, 36, '#f5c400', 6) + C(356, 172, 30, '#f5c400') + L('M356 142 L356 202 M326 172 L386 172 M335 151 L377 193 M377 151 L335 193', 4) + C(356, 172, 6, '#555')) +
      G('wheel', W(95, 235, 32) + W(245, 218, 50)),
  },
  {
    id: 'snowplow', cat: 'work', sound: 'engine',
    name: { es: 'la quitanieves', fr: 'le chasse-neige', en: 'snowplow' },
    use: {
      es: 'La quitanieves empuja la nieve con su pala para que los coches puedan pasar.',
      fr: 'Le chasse-neige pousse la neige avec sa lame pour que les voitures puissent passer.',
      en: 'The snowplow pushes the snow away with its blade so the cars can drive.',
    },
    svg:
      `<rect width="400" height="300" fill="#d6ecff" stroke="none"/>` +
      [[40, 40], [120, 70], [210, 30], [300, 60], [370, 100], [70, 110]].map(([x, y]) => C(x, y, 5, '#fff')).join('') +
      R(35, 210, 300, 18, '#555', 4) +
      R(40, 130, 200, 85, '#ff8a00', 8) + L('M60 150 L220 150 M60 170 L220 170', 3) +
      G('cabin', cab(240, '#ff8a00')) +
      G('siren', R(254, 104, 40, 15, '#ffcc00', 5)) +
      G('blade', R(322, 196, 30, 12, '#555', 4) + P('M345 148 Q382 200 345 252 L374 252 Q400 200 374 148 Z', '#f5c400') + L('M352 165 L376 165 M356 200 L388 200 M352 235 L376 235', 3)) +
      G('wheel', W(90, 238, 30) + W(165, 238, 30) + W(290, 238, 30)) +
      P('M0 258 Q100 246 200 258 T400 258 L400 300 L0 300 Z', '#fff'),
  },
  {
    id: 'forklift', cat: 'work', sound: 'beep',
    name: { es: 'la carretilla elevadora', fr: 'le chariot élévateur', en: 'forklift' },
    use: {
      es: 'La carretilla elevadora levanta cajas pesadas con sus horquillas.',
      fr: 'Le chariot élévateur soulève des caisses lourdes avec ses fourches.',
      en: 'The forklift lifts heavy boxes with its forks. Beep beep!',
    },
    svg:
      R(250, 180, 24, 14, '#555', 3) +
      G('mast', R(270, 40, 14, 200, '#777', 3) + R(292, 40, 14, 200, '#777', 3) + R(270, 70, 36, 8, '#777', 2)) +
      R(322, 180, 66, 48, '#c8a165', 4) + L('M322 204 L388 204 M355 180 L355 228', 3) +
      G('forks', R(306, 150, 14, 90, '#555', 3) + R(306, 228, 88, 12, '#555', 3)) +
      R(45, 160, 30, 65, '#555', 6) +
      G('engine', R(60, 150, 195, 75, '#f5b800', 10)) +
      G('cabin', R(100, 60, 9, 92, '#333', 2) + R(215, 60, 9, 92, '#333', 2) + R(92, 52, 140, 12, '#333', 4) + R(130, 114, 42, 36, '#333', 6)) +
      G('wheel', W(110, 232, 34) + W(232, 238, 28)),
  },
  {
    id: 'forkliftk5', cat: 'work', mine: true, sound: 'beep',
    name: { es: 'la carretilla K5', fr: 'le chariot K5', en: 'K5 forklift' },
    use: {
      es: 'La carretilla K5 es amarilla. El conductor se sienta bajo el techo, y las horquillas suben y bajan para llevar cajas. ¡Pi, pi!',
      fr: 'Le chariot K5 est jaune. Le conducteur s’assoit sous le toit, et les fourches montent et descendent pour porter des caisses. Bip bip !',
      en: 'The K5 forklift is yellow. The driver sits under the roof, and the forks go up and down to carry boxes. Beep beep!',
    },
    svg:
      G('mast', R(288, 44, 22, 196, '#b8bec5', 4) + R(310, 44, 14, 196, '#9ea4ab', 3) + R(288, 96, 36, 8, '#8a9097', 2) + R(288, 168, 36, 8, '#8a9097', 2)) +
      G('forks', R(324, 140, 14, 96, '#5f646a', 3) + R(330, 226, 66, 11, '#1e1e1e', 4)) +
      G('seat', P('M160 86 Q160 80 166 80 L182 80 Q188 80 189 88 L194 150 L162 150 Z', '#c7ccd2') + R(156, 140, 50, 12, '#aeb4bb', 5)) +
      L('M236 150 L222 112', 6, '#9aa0a6') + R(208, 104, 28, 8, '#9aa0a6', 3) +
      G('engine',
        P('M56 150 L56 140 Q56 120 80 120 L150 120 L150 152 L240 152 L240 132 L286 132 L286 232 L56 232 Z', '#d9a035') +
        R(64, 124, 74, 10, '#b9852a', 4) +
        R(92, 176, 62, 22, '#2b2b2b', 4) +
        L('M112 181 L112 193 M112 187 L119 181 M112 187 L119 193 M135 181 L127 181 L126 187 Q134 185 134 190 Q134 195 126 194', 2.5, '#ffffff') +
        C(105, 232, 41, '#3a3a3a') + C(245, 232, 41, '#3a3a3a')) +
      G('body', P('M48 150 Q48 140 58 140 L74 140 L74 222 L58 222 Q48 222 48 212 Z', '#4d5258') + R(52, 156, 8, 26, '#8a9097', 3)) +
      G('cabin',
        R(148, 62, 10, 90, '#55595e', 3) + P('M238 62 L250 62 L262 140 L250 140 Z', '#55595e') +
        R(138, 50, 124, 16, '#55595e', 5) + L('M184 55 L184 63 M196 55 L196 63 M208 55 L208 63 M220 55 L220 63', 3, '#7a7f85')) +
      G('siren', R(186, 38, 20, 12, '#ff9800', 5)) +
      G('wheel', lugWheel(105, 232, 34) + lugWheel(245, 232, 34)),
  },
  {
    id: 'towtruck', cat: 'work', sound: 'engine',
    name: { es: 'la grúa remolque', fr: 'la dépanneuse', en: 'tow truck' },
    use: {
      es: 'La grúa remolque engancha los coches averiados y se los lleva al taller.',
      fr: 'La dépanneuse accroche les voitures en panne et les emmène au garage.',
      en: 'The tow truck hooks broken cars and pulls them to the garage.',
    },
    svg:
      R(30, 210, 330, 18, '#555', 4) +
      R(40, 175, 230, 38, '#ff8a00', 6) +
      G('arm', P('M168 178 L196 172 L86 70 L64 86 Z', '#555') + C(185, 175, 8, '#333')) +
      G('hook', L('M70 82 L70 150', 3) + L('M70 150 L70 160 Q70 176 56 174 Q46 172 48 162', 6)) +
      G('cabin', cab(268, '#ff8a00')) +
      G('siren', R(282, 105, 44, 15, '#ffcc00', 5)) +
      G('wheel', W(90, 235, 30) + W(170, 235, 30) + W(318, 235, 30)),
  },
  {
    id: 'firetruck', cat: 'rescue', sound: 'siren',
    name: { es: 'el camión de bomberos', fr: 'le camion de pompiers', en: 'fire truck' },
    use: {
      es: 'Los bomberos usan el camión de bomberos para apagar el fuego con agua.',
      fr: "Les pompiers utilisent le camion de pompiers pour éteindre le feu avec de l'eau.",
      en: 'Firefighters drive the fire truck to put out fires with water.',
    },
    svg:
      R(35, 130, 255, 100, '#e0241b', 8) + R(35, 198, 255, 10, '#fff', 0) +
      G('cabin', P('M290 105 L338 105 L370 160 L370 230 L290 230 Z', '#e0241b') + P('M302 117 L332 117 L355 160 L302 160 Z', GLASS)) +
      G('ladder', R(45, 92, 250, 10, '#d9d9d9', 3) + R(45, 115, 250, 10, '#d9d9d9', 3) + [65, 95, 125, 155, 185, 215, 245, 275].map((x) => R(x, 100, 8, 17, '#d9d9d9', 2)).join('')) +
      G('siren', R(300, 90, 36, 15, '#3aa0ff', 5)) +
      G('hose', C(110, 165, 26, '#f3d04a') + C(110, 165, 16, '#f3d04a') + C(110, 165, 7, '#555')) +
      G('wheel', W(90, 235, 30) + W(170, 235, 30) + W(325, 235, 30)),
  },
  {
    id: 'woodfiretruck', cat: 'rescue', mine: true, sound: 'siren',
    name: { es: 'el camión de bomberos de madera', fr: 'le camion de pompiers en bois', en: 'wooden fire truck' },
    use: {
      es: 'Este camión de bomberos es de madera. Su escalera blanca gira para llegar arriba del todo.',
      fr: 'Ce camion de pompiers est en bois. Son échelle blanche tourne pour monter tout en haut.',
      en: 'This fire truck is made of wood. Its white ladder turns round to reach right to the top.',
    },
    svg:
      G('ladder', P('M100 128 L128 118 L196 20 L172 8 Z', '#efe6dc') + L('M118 108 L178 24', 2, '#d8ccbd')) +
      G('body', R(36, 150, 330, 92, '#c9493a', 16) + R(86, 112, 52, 46, '#b33d30', 10) +
        P('M64 236 Q72 190 118 190 Q164 190 172 236 Z', '#9c3328') + P('M234 236 Q242 190 288 190 Q334 190 342 236 Z', '#9c3328') +
        [[52, 166], [52, 222], [200, 222], [350, 222], [350, 166], [240, 92]].map(([x, y]) => C(x, y, 7, '#a7b0b6')).join('')) +
      G('cabin', R(226, 80, 140, 100, '#c9493a', 16) + L('M240 200 L280 200 M240 210 L280 210', 4, '#9c3328')) +
      G('window', R(258, 98, 80, 52, '#7a2a22', 8) + R(266, 106, 64, 36, '#5c1f19', 6)) +
      G('hose', C(150, 172, 17, '#f1eef6') + C(150, 172, 12, '#b9a9d9') + C(150, 172, 8, '#f1eef6') + C(150, 172, 3, '#b9a9d9') + R(164, 182, 8, 16, '#e8b830', 2)) +
      P('M 194 196 Q 184 178 196 164 Q 198 176 204 172 Q 202 160 212 152 Q 214 172 220 176 Q 226 168 224 160 Q 236 176 226 196 Z', '#f3a25a') +
      G('wheel', toyWheel(118, 246, 34, '#6b6b6b', '#f2efe8') + toyWheel(288, 246, 34, '#6b6b6b', '#f2efe8')),
  },
  {
    id: 'firebrigade', cat: 'rescue', mine: true, sound: 'siren',
    name: { es: 'el furgón de bomberos', fr: 'le fourgon de pompiers', en: 'fire brigade truck' },
    use: {
      es: 'El furgón de bomberos lleva escaleras en el techo y mangueras y herramientas dentro de sus cajones.',
      fr: 'Le fourgon de pompiers porte des échelles sur le toit et des tuyaux et des outils dans ses coffres.',
      en: 'The fire brigade truck carries ladders on the roof, and hoses and tools in its lockers.',
    },
    svg:
      R(36, 200, 330, 16, '#2b2b2b', 4) +
      G('ladder', R(40, 70, 220, 8, '#9ea4ab', 3) + R(40, 86, 220, 8, '#9ea4ab', 3) + [56, 84, 112, 140, 168, 196, 224, 250].map((x) => R(x, 74, 6, 14, '#9ea4ab', 2)).join('')) +
      G('body', R(36, 96, 228, 112, '#d9272e', 8) + L('M60 186 L252 186', 4, '#ffffff') + R(240, 172, 22, 30, '#d9dde1', 6)) +
      G('door', R(54, 112, 64, 66, '#c8ccd1', 4) + L('M58 122 L114 122 M58 132 L114 132 M58 142 L114 142 M58 152 L114 152 M58 162 L114 162', 3, '#9aa0a6') +
        R(128, 112, 54, 66, '#9aa0a6', 4) + R(190, 112, 54, 66, '#9aa0a6', 4) + C(216, 136, 12, '#d9dde1') + C(216, 156, 12, '#d9dde1') + L('M140 122 L170 168 M170 122 L140 168', 3, '#d9dde1')) +
      G('cabin', P('M262 92 L340 92 Q356 92 360 108 L372 148 L372 212 L262 212 Z', '#d9272e') + R(266, 190, 106, 22, '#2b2b2b', 6) +
        R(280, 160, 50, 12, '#ffffff', 3) + L('M340 168 L364 168', 4, '#ffffff')) +
      G('window', P('M276 104 L336 104 L354 146 L276 146 Z', '#24323d') + L('M286 112 L298 138', 3, '#5b7384')) +
      G('siren', R(276, 78, 50, 14, '#2b2b2b', 5) + C(372, 182, 7, '#3aa0ff') + C(372, 200, 7, '#3aa0ff')) +
      G('wheel', toyWheel(110, 228, 32, '#1f1f1f', '#b4bac1') + toyWheel(316, 228, 32, '#1f1f1f', '#b4bac1')),
  },
  {
    id: 'whitemonster', cat: 'rescue', mine: true, sound: 'siren',
    name: { es: 'el camión monstruo de bomberos blanco', fr: 'le monster truck pompier blanc', en: 'white fire monster truck' },
    use: {
      es: 'Este camión monstruo es de los bomberos. Es blanco y rosa, salta con sus muelles ¡y apaga el fuego con su cañón de agua!',
      fr: "Ce monster truck est celui des pompiers. Il est blanc et rose, il saute sur ses ressorts et il éteint le feu avec son canon à eau !",
      en: 'This monster truck belongs to the firefighters. It is white and pink, it bounces on its springs and puts out fires with its water cannon!',
    },
    svg: fireMonster('#f6f6f6', '#d81b60', '#f6f6f6'),
  },
  {
    id: 'redmonster', cat: 'rescue', mine: true, sound: 'siren',
    name: { es: 'el camión monstruo de bomberos rojo', fr: 'le monster truck pompier rouge', en: 'red fire monster truck' },
    use: {
      es: 'El camión monstruo rojo también es de los bomberos. ¡Con sus ruedas gigantes llega al fuego aunque haya piedras!',
      fr: 'Le monster truck rouge est aussi celui des pompiers. Avec ses roues géantes, il arrive au feu même sur les cailloux !',
      en: 'The red monster truck belongs to the firefighters too. With its giant wheels it gets to the fire even over rocks!',
    },
    svg: fireMonster('#e0243a', '#c4182c', '#9ea4ab'),
  },
  {
    id: 'police', cat: 'rescue', sound: 'police',
    name: { es: 'el coche de policía', fr: 'la voiture de police', en: 'police car' },
    use: {
      es: 'Los policías usan el coche de policía para ayudar y proteger a la gente.',
      fr: 'Les policiers utilisent la voiture de police pour aider et protéger les gens.',
      en: 'Police officers drive the police car to help people and keep them safe.',
    },
    svg:
      P('M28 225 L28 182 Q30 160 70 157 L135 150 L170 108 L268 108 L305 150 L355 158 Q380 165 380 190 L380 225 Z', '#fff') +
      R(30, 182, 348, 16, '#2350c4', 0) +
      G('window', P('M176 118 L214 118 L214 150 L146 150 Z', GLASS) + P('M224 118 L262 118 L292 150 L224 150 Z', GLASS)) +
      G('door', R(150, 152, 72, 68, T, 4) + R(200, 165, 14, 5, '#555', 2)) +
      G('siren', R(195, 90, 26, 18, '#e0241b', 4) + R(221, 90, 26, 18, '#2350c4', 4)) +
      G('headlight', E(368, 176, 10, 7, '#ffe066')) +
      G('wheel', W(100, 225, 32) + W(300, 225, 32)),
  },
  {
    id: 'ambulance', cat: 'rescue', sound: 'siren',
    name: { es: 'la ambulancia', fr: "l'ambulance", en: 'ambulance' },
    use: {
      es: 'La ambulancia lleva a las personas enfermas o heridas al hospital, muy rápido.',
      fr: "L'ambulance emmène les personnes malades ou blessées à l'hôpital, très vite.",
      en: 'The ambulance takes sick or hurt people to the hospital, very fast.',
    },
    svg:
      R(38, 88, 225, 137, '#fff', 10) +
      P('M262 120 L318 120 L360 172 L360 225 L262 225 Z', '#fff') +
      R(40, 184, 318, 14, '#e0241b', 0) +
      P('M135 100 h30 v25 h25 v30 h-25 v25 h-30 v-25 h-25 v-30 h25 Z', '#e0241b') +
      G('window', P('M274 132 L314 132 L342 170 L274 170 Z', GLASS)) +
      G('door', R(46, 96, 62, 120, T, 6) + R(92, 150, 10, 5, '#555', 2)) +
      G('siren', R(278, 104, 40, 16, '#3aa0ff', 5)) +
      G('wheel', W(95, 228, 30) + W(315, 228, 30)),
  },
  {
    id: 'lifeboat', cat: 'rescue', sound: 'siren',
    name: { es: 'la lancha de salvamento', fr: 'la vedette de sauvetage', en: 'lifeboat' },
    use: {
      es: 'La lancha de salvamento va muy rápido por el mar para ayudar a las personas en peligro.',
      fr: 'La vedette de sauvetage file sur la mer pour aider les personnes en danger.',
      en: 'The lifeboat speeds across the sea to help people in danger.',
    },
    svg:
      G('mast', R(146, 40, 9, 62, '#777', 3) + R(122, 54, 57, 8, '#777', 3)) +
      G('siren', R(140, 22, 21, 22, '#2f6fff', 8)) +
      G('cabin', P('M86 184 L98 98 L222 98 L276 184 Z', '#fff') + P('M112 112 L154 112 L154 146 L107 146 Z', GLASS) + P('M164 112 L214 112 L236 146 L164 146 Z', GLASS)) +
      L('M290 184 L290 150 L366 150 L374 184 M328 150 L328 184', 5, '#777') +
      G('hull', P('M18 182 L390 178 Q366 232 316 256 L52 256 Q24 226 18 182 Z', '#f26a1b') + P('M18 182 L390 178 Q386 190 380 198 L20 200 Z', '#1f3f8f')) +
      G('lifebuoy', C(170, 220, 22, '#e0241b') + L('M170 198 L170 242 M148 220 L192 220', 9, '#fff') + C(170, 220, 10, '#f26a1b')) +
      P('M0 250 Q25 238 50 250 T100 250 T150 250 T200 250 T250 250 T300 250 T350 250 T400 250 L400 300 L0 300 Z', '#4aa3df'),
  },
  {
    id: 'fireplane', cat: 'rescue', sound: 'plane',
    name: { es: 'el avión apagafuegos', fr: "l'avion bombardier d'eau", en: 'firefighting plane' },
    use: {
      es: 'El avión apagafuegos echa mucha agua desde el cielo para apagar el fuego del bosque.',
      fr: "L'avion bombardier d'eau lâche beaucoup d'eau du ciel pour éteindre le feu de forêt.",
      en: 'The firefighting plane drops lots of water from the sky to put out forest fires.',
    },
    svg:
      G('water', P('M170 168 L250 168 Q246 220 204 272 Q190 286 176 274 Q160 286 144 272 Q128 284 112 268 Q158 222 170 168 Z', '#4aa3df') + L('M196 182 Q188 222 156 258 M222 182 Q214 226 184 262', 5, '#bfe9ff')) +
      G('tail', P('M52 108 L18 22 L66 22 L122 100 Z', '#e0241b') + P('M8 40 L84 40 L90 54 L14 54 Z', '#e0241b')) +
      P('M30 112 Q60 92 120 90 L318 90 Q374 98 388 128 Q384 150 350 156 L300 170 L150 170 Q70 150 30 112 Z', '#f5c400') +
      P('M62 132 L386 132 Q380 146 350 154 L338 157 L112 157 Q84 146 62 132 Z', '#e0241b') +
      G('window', P('M312 98 Q352 102 368 124 L312 124 Z', GLASS) + [126, 160, 194, 228].map((x) => C(x, 115, 8, GLASS)).join('')) +
      G('wing', P('M112 70 L280 70 Q296 80 280 92 L100 92 Q94 78 112 70 Z', '#e0241b')) +
      G('engine', R(196, 64, 84, 40, '#f5c400', 18)) +
      G('propeller', E(290, 84, 6, 46, '#555') + C(290, 84, 9, '#333')),
  },
  {
    id: 'garbage', cat: 'city', sound: 'engine',
    name: { es: 'el camión de la basura', fr: 'le camion poubelle', en: 'garbage truck' },
    use: {
      es: 'El camión de la basura recoge la basura y mantiene limpia la ciudad.',
      fr: 'Le camion poubelle ramasse les déchets et garde la ville propre.',
      en: 'The garbage truck picks up the trash and keeps the city clean.',
    },
    svg:
      R(40, 215, 330, 14, '#555', 4) +
      G('container', R(58, 85, 210, 137, '#4bb543', 8) + L('M100 100 L100 208 M142 100 L142 208 M184 100 L184 208 M226 100 L226 208', 4)) +
      G('bin', R(12, 135, 40, 58, '#2f7fd6', 5) + R(8, 126, 48, 12, '#1f5fa8', 4) + L('M52 155 L60 155', 6)) +
      G('cabin', cab(268, '#3a9d23')) +
      G('wheel', W(100, 236, 30) + W(180, 236, 30) + W(318, 236, 30)),
  },
  {
    id: 'recycling', cat: 'city', sound: 'engine',
    name: { es: 'el camión de reciclaje', fr: 'le camion de recyclage', en: 'recycling truck' },
    use: {
      es: 'El camión de reciclaje separa el plástico, el papel y el vidrio para hacer cosas nuevas.',
      fr: 'Le camion de recyclage trie le plastique, le papier et le verre pour fabriquer de nouvelles choses.',
      en: 'The recycling truck sorts plastic, paper and glass so they can be made into new things.',
    },
    svg:
      R(40, 215, 330, 14, '#555', 4) +
      G('container', R(58, 85, 210, 137, '#f2f2f2', 8) + R(72, 100, 56, 105, '#ffd400', 6) + R(135, 100, 56, 105, '#2f7fd6', 6) + R(198, 100, 56, 105, '#4bb543', 6)) +
      G('bin', R(12, 135, 40, 58, '#ffd400', 5) + R(8, 126, 48, 12, '#d9b400', 4) + L('M52 155 L60 155', 6)) +
      G('cabin', cab(268, '#2f7fd6')) +
      G('wheel', W(100, 236, 30) + W(180, 236, 30) + W(318, 236, 30)),
  },
  {
    id: 'mygarbage', cat: 'city', mine: true, sound: 'engine',
    name: { es: 'el camión de la basura blanco y verde', fr: 'le camion poubelle blanc et vert', en: 'white and green garbage truck' },
    use: {
      es: 'El camión de la basura blanco y verde recoge la basura y la aplasta dentro de su caja para que quepa mucha más.',
      fr: "Le camion poubelle blanc et vert ramasse les déchets et les écrase dans sa benne pour en mettre beaucoup plus.",
      en: 'The white and green garbage truck picks up the rubbish and squashes it inside its box so lots more fits in.',
    },
    svg:
      R(50, 188, 300, 22, '#b4bac1', 4) + R(150, 186, 60, 18, '#9aa0a6', 4) +
      G('bin', P('M20 84 L46 72 L58 186 L30 192 Q16 140 20 84 Z', '#2fa865') + C(40, 86, 9, '#23864f')) +
      G('container', P('M44 74 L232 64 L236 190 L48 190 Z', '#3cc47a') + L('M96 72 L98 188 M148 68 L150 188 M196 66 L198 188', 4, '#2fa865') +
        P('M210 92 L218 108 L214 108 L222 124 L216 124 L224 140 L196 140 L204 124 L198 124 L206 108 L202 108 Z', '#ffffff') +
        P('M164 100 L178 100 L176 130 L166 130 Z', 'none') + L('M164 100 L178 100 L176 130 L166 130 Z M162 96 L180 96', 3, '#ffffff') +
        L('M110 104 L124 98 L138 106 M110 126 L124 132 L138 124', 3, '#ffffff')) +
      G('cabin', P('M234 70 L312 70 Q330 70 334 88 L346 140 L350 196 L234 196 Z', '#f6f6f6') + R(246, 52, 26, 18, '#3cc47a', 4) +
        R(272, 154, 54, 16, '#2b2b2b', 4) + P('M286 150 L298 140 L310 150 Z', '#e53935') + R(340, 150, 26, 42, '#b4bac1', 6)) +
      G('window', P('M252 86 L312 86 L326 132 L252 132 Z', '#d6e4ec') + R(262, 96, 30, 30, '#b4bac1', 4)) +
      G('wheel', toyWheel(98, 228, 38, '#1f1f1f', '#eceff1') + C(98, 228, 19, '#1f1f1f') + toyWheel(300, 228, 38, '#1f1f1f', '#eceff1') + C(300, 228, 19, '#1f1f1f')),
  },
  {
    id: 'taxi', cat: 'city', sound: 'horn',
    name: { es: 'el taxi', fr: 'le taxi', en: 'taxi' },
    use: {
      es: 'El taxi lleva a la gente a donde quiere ir. ¡Solo hay que levantar la mano!',
      fr: 'Le taxi emmène les gens là où ils veulent aller. Il suffit de lever la main !',
      en: 'The taxi takes people wherever they want to go. Just raise your hand!',
    },
    svg:
      P('M28 222 L28 205 Q28 162 80 156 L132 110 L262 110 L318 156 Q376 162 376 205 L376 222 Z', '#f5c400') +
      [44, 92, 140, 188, 236, 284, 332].map((x) => R(x, 196, 14, 12, '#2b2b2b', 0)).join('') +
      G('sign', R(165, 88, 64, 22, '#fff', 5) + `<text x="197" y="105" font-size="16" font-weight="bold" text-anchor="middle" fill="#2b2b2b" stroke="none" font-family="Arial, sans-serif">TAXI</text>`) +
      G('window', P('M142 120 L196 120 L196 154 L106 154 Z', GLASS) + P('M206 120 L256 120 L298 154 L206 154 Z', GLASS)) +
      G('door', R(150, 158, 90, 58, T, 5) + R(212, 170, 16, 5, '#555', 2)) +
      G('headlight', E(364, 180, 9, 7, '#ffe066')) +
      G('wheel', W(100, 222, 33) + W(300, 222, 33)),
  },
  {
    id: 'bus', cat: 'city', sound: 'horn',
    name: { es: 'el autobús escolar', fr: 'le bus scolaire', en: 'school bus' },
    use: {
      es: 'El autobús escolar lleva a los niños al colegio y de vuelta a casa.',
      fr: "Le bus scolaire emmène les enfants à l'école et les ramène à la maison.",
      en: 'The school bus takes children to school and back home.',
    },
    svg:
      P('M20 88 L330 88 Q372 90 376 135 L380 225 L20 225 Z', '#f5c400') +
      R(20, 165, 292, 8, '#333', 0) +
      G('window', [38, 93, 148, 203, 258].map((x) => R(x, 103, 45, 42, GLASS, 5)).join('')) +
      G('door', R(318, 103, 42, 110, GLASS, 5) + L('M339 103 L339 213', 3)) +
      G('headlight', C(368, 196, 8, '#ffe066')) +
      G('wheel', W(80, 228, 30) + W(270, 228, 30)),
  },
  {
    id: 'car', cat: 'city', sound: 'horn',
    name: { es: 'el coche', fr: 'la voiture', en: 'car' },
    use: {
      es: 'El coche lleva a la familia a todas partes. ¡Ponte el cinturón!',
      fr: 'La voiture emmène la famille partout. Attache ta ceinture !',
      en: 'The car takes the family everywhere. Buckle up!',
    },
    svg:
      P('M28 222 L28 205 Q28 162 80 156 L132 110 L262 110 L318 156 Q376 162 376 205 L376 222 Z', '#e63b2e') +
      G('window', P('M142 120 L196 120 L196 154 L106 154 Z', GLASS) + P('M206 120 L256 120 L298 154 L206 154 Z', GLASS)) +
      G('door', R(150, 158, 90, 58, T, 5) + R(212, 170, 16, 5, '#555', 2)) +
      G('headlight', E(364, 180, 9, 7, '#ffe066')) +
      G('wheel', W(100, 222, 33) + W(300, 222, 33)),
  },
  {
    id: 'brown4x4', cat: 'city', mine: true, sound: 'engine', fine: FINE.brown4x4,
    name: { es: 'el todoterreno marrón del abuelo', fr: 'le quatre-quatre marron de papi', en: 'brown off-road car' },
    use: {
      es: 'Este es el todoterreno marrón del abuelo. Es viejo y muy fuerte: tiene rayas blancas y sube por los caminos de piedras.',
      fr: "C'est le quatre-quatre marron de papi. Il est vieux et très costaud : il a des rayures blanches et il grimpe sur les chemins de cailloux.",
      en: "This is grandpa's brown off-road car. It is old and very strong: it has white stripes and climbs up stony tracks.",
    },
    svg:
      G('body', P('M30 152 Q13 152 13 168 L13 196 Q13 212 30 212 Z', '#8c6764') +
        P('M33 217 L30 128 Q31 106 48 105 L222 104 Q235 104 241 112 L271 158 L365 165 Q378 167 378 176 L380 217 Z', '#6f564b') +
        P('M32 180 L377 178 L380 217 L33 217 Z', '#cbbfa8') + R(34, 190, 342, 9, '#ffffff', 2) + R(140, 218, 146, 12, '#a2917a', 4) +
        R(20, 208, 46, 15, '#9c9c9a', 5) + R(352, 204, 40, 17, '#c9c8c5', 6)) +
      G('window', P('M42 117 L103 116 L99 165 L37 166 L37 122 Z', GLASS) + P('M116 116 L195 116 L195 166 L112 166 Z', GLASS) + P('M203 116 L226 116 L262 165 L203 166 Z', GLASS)) +
      G('door', P('M112 172 L197 172 L197 216 L150 216 Q142 188 112 184 Z', '#cbbfa8') + P('M201 172 L274 172 L274 200 L268 216 L201 216 Z', '#cbbfa8') + R(120, 178, 18, 6, '#ffffff', 2) + R(208, 178, 18, 6, '#ffffff', 2)) +
      G('headlight', R(354, 180, 22, 18, '#ffe066', 4)) +
      G('wheel', W(108, 227, 31) + W(322, 227, 31)),
  },
  {
    id: 'black4x4', cat: 'city', mine: true, sound: 'engine', fine: FINE.black4x4,
    name: { es: 'el todoterreno negro del abuelo', fr: 'le quatre-quatre noir de papi', en: 'black off-road car' },
    use: {
      es: 'Este es el todoterreno negro del abuelo. Brilla mucho y lleva la rueda de repuesto detrás, por si se pincha una.',
      fr: "C'est le quatre-quatre noir de papi. Il brille beaucoup et porte la roue de secours derrière, au cas où un pneu crève.",
      en: "This is grandpa's black off-road car. It is very shiny and carries a spare wheel on the back, in case a tyre goes flat.",
    },
    svg:
      R(80, 92, 134, 10, '#555', 5) +
      G('body', P('M36 143 Q15 143 15 160 L14 196 Q14 212 36 213 Z', '#c8ccd1') +
        P('M36 222 L30 196 Q31 172 37 150 L46 116 Q49 107 60 105 Q120 99 176 100 Q214 101 232 110 Q256 124 287 154 Q334 158 360 170 Q386 182 390 212 L384 226 Z', '#3a3e44') +
        P('M40 148 Q62 152 62 194 L33 194 Q34 168 40 148 Z', '#e53935') + R(152, 221, 134, 11, '#5a5e64', 4)) +
      G('window', P('M72 112 Q116 108 170 109 L176 158 L94 161 L58 150 L60 121 Z', GLASS) + P('M184 110 Q212 110 228 117 L272 156 L190 158 Z', GLASS)) +
      G('door', P('M188 166 L278 164 L274 218 L186 218 Z', '#3a3e44') + R(194, 170, 20, 6, '#c8ccd1', 3)) +
      G('headlight', P('M348 171 Q372 176 382 196 L364 196 Z', '#ffe066')) +
      G('wheel', W(110, 225, 33) + W(321, 225, 33)),
  },
  {
    id: 'racecar', cat: 'city', sound: 'moto',
    name: { es: 'el coche de carreras', fr: 'la voiture de course', en: 'race car' },
    use: {
      es: 'El coche de carreras es bajito y rapidísimo. ¡Da vueltas al circuito para ganar la copa!',
      fr: 'La voiture de course est basse et très rapide. Elle fait des tours de piste pour gagner la coupe !',
      en: 'The race car is low and super fast. It zooms around the track to win the cup!',
    },
    svg:
      R(44, 146, 12, 50, '#333', 3) + C(206, 140, 26, '#f5c400') + P('M208 130 L232 132 Q234 144 228 150 L206 148 Z', '#2d2d2d') +
      G('spoiler', P('M14 120 L86 128 L86 148 L14 148 Z', '#1f3f8f') + P('M330 238 L396 238 L396 252 L322 252 Z', '#1f3f8f') + R(8, 112, 12, 46, '#1f3f8f', 3)) +
      G('body', P('M40 190 Q96 152 152 118 Q166 112 172 130 L182 158 L246 158 L286 182 L378 220 Q390 230 384 242 L60 242 Q36 232 40 190 Z', '#e0241b') + P('M60 224 L384 224 L384 242 L60 242 Z', '#fff')) +
      C(200, 196, 24, '#fff') + L('M204 180 L190 202 L212 202 M206 190 L206 212', 5, '#1a1a1a') +
      G('wheel', W(94, 222, 42, '#f5c400') + W(304, 226, 38, '#f5c400')),
  },
  {
    id: 'sportscar', cat: 'city', mine: true, sound: 'moto',
    name: { es: 'el coche deportivo', fr: 'la voiture de sport', en: 'sports car' },
    use: {
      es: 'El coche deportivo es azul y naranja, y lleva el número 77. ¡Es bajito y corre muchísimo!',
      fr: 'La voiture de sport est bleue et orange, avec le numéro 77. Elle est basse et elle va très vite !',
      en: 'The sports car is blue and orange, with the number 77. It is low and goes really fast!',
    },
    svg:
      G('spoiler', P('M24 142 L62 134 L64 146 L28 152 Z', '#1c7fb8')) +
      G('body',
        P('M28 214 L28 172 Q28 152 50 148 L122 138 Q162 98 202 92 L262 92 Q292 94 320 132 L362 146 Q384 152 384 178 L384 214 Z', '#2fa8e0') +
        P('M30 206 L384 206 L376 236 L40 236 Z', '#ff7a1a') +
        C(95, 224, 44, '#16658f') + C(300, 224, 44, '#16658f') + R(30, 160, 10, 12, '#e53935', 3)) +
      G('window', P('M136 136 Q166 108 198 102 L202 136 Z', '#24323d') + P('M212 102 L258 102 Q282 106 302 136 L212 136 Z', '#24323d') +
        L('M226 108 L242 130 M150 128 L164 116', 3, '#5b7384')) +
      G('door', P('M206 138 L304 138 L294 204 L206 204 Z', '#2fa8e0') + R(214, 146, 18, 5, '#1c7fb8', 2)) +
      G('body', L('M150 188 L330 168 M160 196 L334 178', 4, '#ffffff') + L('M156 192 L332 173', 3, '#1f4fa8') +
        L('M174 160 L198 160 L184 190 M206 160 L230 160 L216 190', 11, '#1f4fa8') +
        L('M174 160 L198 160 L184 190 M206 160 L230 160 L216 190', 6, '#eaf6ff')) +
      G('headlight', P('M362 152 L384 160 L384 176 L360 170 Z', '#ff8a00')) +
      G('wheel', sportWheel(95, 224, 38) + sportWheel(300, 224, 38)),
  },
  {
    id: 'moto', cat: 'city', sound: 'moto',
    name: { es: 'la moto', fr: 'la moto', en: 'motorcycle' },
    use: {
      es: 'La moto tiene dos ruedas y va rápido. ¡Ponte el casco!',
      fr: 'La moto a deux roues et va vite. Mets ton casque !',
      en: 'The motorcycle has two wheels and goes fast. Wear a helmet!',
    },
    svg:
      G('wheel', W(85, 220, 46) + W(312, 220, 46)) +
      L('M85 220 L170 165 L265 160 L312 220', 9, '#555') +
      G('engine', R(165, 170, 75, 40, '#8a8a8a', 8)) +
      P('M165 160 Q205 118 258 135 L262 165 L172 170 Z', '#e63b2e') +
      G('seat', P('M100 148 Q140 135 178 142 L176 158 Q138 156 104 162 Z', '#333')) +
      G('handlebar', L('M262 160 L288 100 L318 92', 9, '#333')) +
      G('headlight', C(300, 126, 11, '#ffe066')),
  },
  {
    id: 'bicycle', cat: 'city', sound: 'ring',
    name: { es: 'la bicicleta', fr: 'le vélo', en: 'bicycle' },
    use: {
      es: 'La bicicleta anda cuando pedaleas con los pies. ¡Ring, ring!',
      fr: 'Le vélo avance quand tu pédales avec tes pieds. Dring dring !',
      en: 'The bicycle moves when you push the pedals with your feet. Ring ring!',
    },
    svg:
      G('wheel', spokeWheel(100, 205, 62) + spokeWheel(300, 205, 62)) +
      L('M100 205 L200 205 L163 115 Z M163 115 L268 115 L200 205 M268 115 L300 205', 8, '#2f7fd6') +
      G('seat', L('M163 115 L160 100', 7, '#555') + P('M136 92 L184 90 L180 104 L142 104 Z', '#333')) +
      G('handlebar', L('M268 115 L274 82 L300 78', 8, '#333')) +
      G('pedals', C(200, 205, 14, '#888') + L('M200 205 L214 236', 6) + R(202, 232, 26, 8, '#333', 3)),
  },
  {
    id: 'kickscooter', cat: 'city', sound: 'whoosh',
    name: { es: 'el patinete', fr: 'la trottinette', en: 'kick scooter' },
    use: {
      es: 'El patinete anda cuando empujas el suelo con un pie. ¡Agárrate fuerte!',
      fr: 'La trottinette avance quand tu pousses le sol avec un pied. Tiens bien le guidon !',
      en: 'The kick scooter moves when you push the ground with one foot. Hold on tight!',
    },
    svg:
      G('handlebar', L('M320 238 L296 80', 10, '#555') + L('M268 74 L324 84', 11, '#333')) +
      G('deck', R(70, 212, 220, 18, '#e63b2e', 8) + L('M288 221 L316 221', 8, '#555')) +
      G('wheel', W(84, 240, 24) + W(320, 240, 24)),
  },
  {
    id: 'scooter', cat: 'city', sound: 'moto',
    name: { es: 'el escúter', fr: 'le scooter', en: 'scooter' },
    use: {
      es: 'El escúter es una moto pequeña para ir por la ciudad. ¡Ponte el casco!',
      fr: 'Le scooter est une petite moto pour rouler en ville. Mets ton casque !',
      en: 'The scooter is a little motorbike for riding around the city. Wear a helmet!',
    },
    svg:
      G('wheel', W(95, 230, 32) + W(300, 230, 32)) +
      L('M288 200 L300 230', 9, '#555') +
      P('M58 206 Q58 146 130 140 L215 140 L226 200 Z', '#7fd1c7') +
      R(200, 194, 84, 14, '#7fd1c7', 6) +
      P('M264 206 L278 100 L300 100 L298 206 Z', '#7fd1c7') +
      G('seat', P('M95 140 Q140 122 206 132 L206 142 L95 146 Z', '#333')) +
      G('handlebar', L('M286 100 L286 78 L262 72 M286 78 L310 72', 8, '#333')) +
      G('headlight', C(291, 116, 10, '#ffe066')),
  },
  {
    id: 'icecream', cat: 'city', sound: 'music',
    name: { es: 'el camión de los helados', fr: 'le camion de glaces', en: 'ice cream truck' },
    use: {
      es: 'El camión de los helados pone música y vende helados ricos en verano. ¡Mmm!',
      fr: "Le camion de glaces joue de la musique et vend de bonnes glaces en été. Miam !",
      en: 'The ice cream truck plays music and sells yummy ice cream in summer. Yum!',
    },
    svg:
      G('icecream', P('M135 46 L175 46 L155 74 Z', '#d9a066') + C(145, 40, 13, '#ff8fb8') + C(165, 40, 13, '#8b5a2b') + C(155, 25, 13, '#fff2a8')) +
      P('M20 225 L20 90 Q20 75 35 75 L272 75 L272 225 Z', '#ffc2da') +
      P('M270 110 L320 110 L365 165 L365 225 L270 225 Z', '#ffc2da') + R(22, 182, 341, 12, '#fff', 0) +
      G('cabin', P('M282 122 L316 122 L346 162 L282 162 Z', GLASS)) +
      G('window', R(70, 108, 150, 58, GLASS, 6) + P('M58 96 L232 96 L244 116 L46 116 Z', '#e63b2e') + L('M90 96 L86 116 M125 96 L123 116 M160 96 L160 116 M195 96 L197 116', 3)) +
      G('wheel', W(80, 228, 30) + W(310, 228, 30)),
  },
  {
    id: 'monstertruck', cat: 'city', sound: 'monster',
    name: { es: 'el camión monstruo', fr: 'le monster truck', en: 'monster truck' },
    use: {
      es: 'El camión monstruo tiene ruedas gigantes. ¡Salta muy alto y pasa por encima de los coches!',
      fr: 'Le monster truck a des roues géantes. Il saute très haut et passe par-dessus les voitures !',
      en: 'The monster truck has giant wheels. It jumps really high and drives over cars!',
    },
    svg:
      G('exhaust', R(168, 14, 11, 50, '#bbb', 4) + R(184, 20, 11, 44, '#bbb', 4)) +
      G('suspension', R(80, 140, 50, 12, '#555', 4) + R(275, 140, 50, 12, '#555', 4) +
        L('M105 142 L93 132 L117 122 L93 112 L117 102 L105 96 M300 142 L288 132 L312 122 L288 112 L312 102 L300 96', 6, '#ff8a00')) +
      G('body', P('M40 108 L40 76 L150 74 L186 30 L266 30 L296 70 L364 78 Q380 80 380 96 L380 108 Z', '#7b3fd1') +
        P('M46 104 L70 86 L80 99 L104 82 L114 99 L140 86 L152 104 Z', '#ff8a00') + E(373, 90, 6, 5, '#ffe066')) +
      G('window', P('M196 40 L258 40 L282 70 L196 70 Z', GLASS)) +
      G('wheel', W(105, 220, 72, '#e0e0e0') + W(300, 220, 72, '#e0e0e0')),
  },
  {
    id: 'colormonster', cat: 'city', mine: true, sound: 'monster',
    name: { es: 'el camión monstruo de colores', fr: 'le monster truck multicolore', en: 'colourful monster truck' },
    use: {
      es: '¡Este camión monstruo lo dibujó un niño! Tiene rayas naranjas, verdes y azules, y ruedas enormes para saltar.',
      fr: "Ce monster truck, c'est un enfant qui l'a dessiné ! Il a des rayures orange, vertes et bleues, et des roues énormes pour sauter.",
      en: 'A kid drew this monster truck! It has orange, green and blue stripes, and huge wheels for jumping.',
    },
    svg:
      G('exhaust', R(126, 18, 10, 46, '#c8c8c8', 4) + R(140, 26, 10, 38, '#c8c8c8', 4) + R(124, 14, 14, 8, '#999', 3) + R(138, 22, 14, 8, '#999', 3)) +
      G('suspension', R(70, 142, 60, 12, '#444', 4) + R(275, 142, 60, 12, '#444', 4) +
        L('M100 146 L88 140 L112 134 L88 128 L112 122 L100 116 M305 146 L293 140 L317 134 L293 128 L317 122 L305 116', 6, '#3aa0e8') +
        R(122, 118, 8, 30, '#ff8a00', 3) + R(327, 118, 8, 30, '#ff8a00', 3)) +
      G('body', P('M24 126 L24 74 Q24 62 36 62 L156 62 L326 62 L370 68 Q386 70 386 86 L386 126 Z', '#f6f8fa') +
        L('M36 82 L62 72 L88 86 L114 72 L140 86 L166 72 L192 86 L218 72 L244 86 L270 72 L296 86 L322 72 L348 86 L374 76', 7, '#ff8a00') +
        L('M36 100 L62 90 L88 104 L114 90 L140 104 L166 90 L192 104 L218 90 L244 104 L270 90 L296 104 L322 90 L348 104 L374 94', 7, '#7ccf3a') +
        L('M36 118 L62 108 L88 122 L114 108 L140 122 L166 108 L192 122 L218 108 L244 122 L270 108 L296 122 L322 108 L348 122 L374 112', 7, '#3aa0e8') +
        L('M156 62 L36 62 Q24 62 24 74 L24 126 L386 126 L386 86 Q386 70 370 68 L326 62', 4, '#2b2b2b') +
        R(378, 74, 18, 56, '#2b2b2b', 6) + P('M396 80 L400 85 L396 90 Z M396 98 L400 103 L396 108 Z M396 116 L400 121 L396 126 Z', '#2b2b2b') +
        P('M24 76 Q14 76 14 86 Q14 96 24 96 Z', '#e53935')) +
      G('cabin', P('M156 62 L176 16 Q178 10 186 10 L284 10 Q292 10 295 16 L326 62 Z', '#2b2b2b')) +
      G('window', P('M180 54 L194 20 L232 20 L232 54 Z', GLASS) + P('M242 54 L242 20 L280 20 L304 54 Z', GLASS) +
        L('M200 26 L190 48 M252 26 L246 40', 3, '#ffffff')) +
      G('headlight', E(372, 80, 8, 6, '#ffe066') + C(214, 9, 5, '#ffe066') + C(235, 9, 5, '#ffe066') + C(256, 9, 5, '#ffe066')) +
      G('wheel', monsterWheel(100, 222, 72) + monsterWheel(305, 222, 72)),
  },
  {
    id: 'quad', cat: 'city', sound: 'moto',
    name: { es: 'el quad', fr: 'le quad', en: 'quad bike' },
    use: {
      es: 'El quad tiene cuatro ruedas grandes y va por el barro y la arena. ¡Ponte el casco!',
      fr: 'Le quad a quatre grosses roues et roule dans la boue et le sable. Mets ton casque !',
      en: 'The quad bike has four big wheels and drives through mud and sand. Wear a helmet!',
    },
    svg:
      G('engine', R(160, 160, 80, 36, '#8a8a8a', 8)) +
      G('wheel', W(95, 215, 48) + W(305, 215, 48)) +
      P('M38 192 Q48 140 110 138 L170 138 L178 160 L222 160 L232 138 L300 138 Q356 140 364 192 L330 192 Q320 160 305 160 Q285 160 278 192 L125 192 Q118 160 95 160 Q72 160 68 192 Z', '#e63b2e') +
      G('seat', P('M150 128 Q192 114 240 124 L238 140 L152 140 Z', '#333')) +
      G('handlebar', L('M262 138 L276 94 L304 90', 9, '#333')) +
      G('headlight', C(346, 158, 10, '#ffe066')),
  },
  {
    id: 'tram', cat: 'city', sound: 'bell',
    name: { es: 'el tranvía', fr: 'le tramway', en: 'tram' },
    use: {
      es: 'El tranvía va por las vías de la ciudad y funciona con electricidad. ¡Tilín, tilín!',
      fr: "Le tramway roule sur des rails dans la ville et marche à l'électricité. Ding ding !",
      en: 'The tram rides on rails through the city and runs on electricity. Ding ding!',
    },
    svg:
      L('M0 38 L400 38', 2, '#555') +
      G('pantograph', L('M170 92 L200 58 L230 92 M200 58 L200 44', 5) + R(172, 38, 56, 7, '#333', 2)) +
      G('rails', [12, 57, 102, 147, 192, 237, 282, 327, 372].map((x) => R(x - 11, 262, 22, 12, '#5a3b1f', 2)).join('') + R(0, 254, 400, 9, '#7a5230', 2)) +
      G('wheel', W(70, 234, 19) + W(115, 234, 19) + W(285, 234, 19) + W(330, 234, 19)) +
      P('M15 218 L15 112 Q15 92 38 92 L330 92 Q386 98 388 160 L388 218 Z', '#2fa84f') + R(15, 180, 373, 12, '#fff', 0) +
      G('window', [32, 90, 222, 280].map((x) => R(x, 108, 48, 46, GLASS, 5)).join('') + P('M340 108 Q376 114 378 158 L340 158 Z', GLASS)) +
      G('door', R(152, 106, 54, 108, GLASS, 5) + L('M179 106 L179 214', 3)),
  },
  {
    id: 'metro', cat: 'city', sound: 'train',
    name: { es: 'el metro', fr: 'le métro', en: 'subway train' },
    use: {
      es: 'El metro es un tren que va por túneles, debajo de la ciudad, y lleva a mucha gente.',
      fr: 'Le métro est un train qui roule dans des tunnels, sous la ville, et transporte beaucoup de gens.',
      en: 'The subway is a train that runs in tunnels under the city and carries lots of people.',
    },
    svg:
      G('rails', [12, 57, 102, 147, 192, 237, 282, 327, 372].map((x) => R(x - 11, 264, 22, 12, '#777', 2)).join('') + R(0, 256, 400, 9, '#555', 2)) +
      G('wheel', W(58, 236, 20) + W(106, 236, 20) + W(290, 236, 20) + W(338, 236, 20)) +
      P('M8 222 L8 88 Q8 74 24 74 L352 74 Q372 76 378 96 L392 190 L392 222 Z', '#d5dbe3') + P('M8 180 L390 180 L392 202 L8 202 Z', '#1f5fd0') + R(8, 62, 340, 14, '#8a93a0', 6) +
      G('window', R(22, 98, 46, 54, GLASS, 6) + R(142, 98, 84, 54, GLASS, 6) + P('M312 96 L360 96 L372 154 L312 154 Z', GLASS)) +
      G('door', R(80, 92, 52, 124, '#f5c400', 5) + R(87, 102, 17, 58, GLASS, 4) + R(108, 102, 17, 58, GLASS, 4) + L('M106 92 L106 216', 3) +
        R(238, 92, 52, 124, '#f5c400', 5) + R(245, 102, 17, 58, GLASS, 4) + R(266, 102, 17, 58, GLASS, 4) + L('M264 92 L264 216', 3)) +
      P('M184 156 L222 186 L184 216 L146 186 Z', '#e0241b') + L('M170 197 L170 176 L184 190 L198 176 L198 197', 6, '#fff') +
      G('headlight', E(380, 190, 8, 10, '#ffe066')),
  },
  {
    id: 'train', cat: 'travel', sound: 'train',
    name: { es: 'el tren', fr: 'le train', en: 'train' },
    use: {
      es: 'El tren va por las vías y lleva a mucha gente muy lejos. ¡Chu chu!',
      fr: 'Le train roule sur les rails et emmène beaucoup de gens très loin. Tchou tchou !',
      en: 'The train runs on rails and carries lots of people far away. Choo choo!',
    },
    svg:
      C(318, 38, 13, '#eee') + C(345, 22, 9, '#eee') +
      G('rails', [12, 57, 102, 147, 192, 237, 282, 327, 372].map((x) => R(x - 11, 262, 22, 12, '#5a3b1f', 2)).join('') + R(0, 254, 400, 9, '#7a5230', 2)) +
      R(160, 130, 170, 90, '#2350c4', 30) + L('M215 132 L215 218 M270 132 L270 218', 4) +
      G('chimney', R(275, 72, 30, 62, '#333', 4) + R(266, 60, 48, 16, '#333', 5)) +
      P('M325 205 L372 250 L325 250 Z', '#e0241b') +
      G('cabin', R(55, 80, 110, 145, '#e0241b', 8) + R(70, 95, 80, 55, GLASS) + R(45, 70, 130, 16, '#333', 4)) +
      G('wheel', W(100, 226, 28) + W(190, 226, 28) + W(275, 226, 28)),
  },
  {
    id: 'camper', cat: 'travel', sound: 'horn',
    name: { es: 'la autocaravana', fr: 'le camping-car', en: 'camper van' },
    use: {
      es: 'La autocaravana es una casa con ruedas: tiene cama, cocina y mesa para ir de vacaciones.',
      fr: 'Le camping-car est une maison sur roues : il a un lit, une cuisine et une table pour partir en vacances.',
      en: 'The camper van is a house on wheels: it has a bed, a kitchen and a table for going on vacation.',
    },
    svg:
      R(110, 46, 70, 16, '#8a93a0', 6) +
      P('M22 226 L22 74 Q22 58 40 58 L316 58 Q346 62 344 92 Q342 108 318 112 L318 226 Z', '#fff6e0') +
      P('M276 116 L316 116 L346 164 Q380 168 382 196 L382 226 L276 226 Z', '#fff6e0') +
      P('M22 178 L276 178 L346 172 Q378 174 381 190 L22 198 Z', '#2fa88f') + P('M22 202 L382 196 L382 206 L22 212 Z', '#f28c28') +
      G('ladder', L('M8 80 L8 206 M22 80 L22 206 M8 98 L22 98 M8 122 L22 122 M8 146 L22 146 M8 170 L22 170 M8 194 L22 194', 4, '#777')) +
      G('window', R(52, 96, 84, 52, GLASS, 8) + R(250, 74, 56, 26, GLASS, 8)) +
      P('M40 82 L148 82 L158 98 L30 98 Z', '#f28c28') +
      G('door', R(176, 92, 56, 128, '#ffe9b8', 6) + R(186, 102, 36, 40, GLASS, 5) + R(220, 160, 6, 16, '#555', 2)) +
      G('cabin', P('M286 122 L314 122 L340 164 L286 164 Z', GLASS)) +
      G('headlight', E(372, 188, 8, 9, '#ffe066')) +
      G('wheel', W(98, 228, 32) + W(318, 228, 32)),
  },
  {
    id: 'plane', cat: 'travel', sound: 'plane',
    name: { es: 'el avión', fr: "l'avion", en: 'airplane' },
    use: {
      es: 'El avión vuela alto en el cielo, por encima de las nubes.',
      fr: "L'avion vole haut dans le ciel, au-dessus des nuages.",
      en: 'The airplane flies high in the sky, above the clouds.',
    },
    svg:
      G('tail', P('M48 128 L22 48 L72 48 L118 128 Z', '#2f7fd6')) +
      P('M30 152 Q30 122 82 122 L318 122 Q382 128 388 152 Q382 176 318 182 L82 182 Q30 182 30 152 Z', '#fff') +
      R(60, 160, 290, 6, '#2f7fd6', 0) +
      G('window', [120, 150, 180, 210, 240, 270, 300].map((x) => C(x, 143, 8, GLASS)).join('') + P('M335 132 L360 134 Q372 140 374 148 L340 148 Z', GLASS)) +
      G('wing', P('M168 162 L242 162 L192 245 L150 245 Z', '#2f7fd6')) +
      G('engine', E(205, 205, 32, 13, '#b0b0b0') + C(237, 205, 6, '#555')),
  },
  {
    id: 'heli', cat: 'travel', sound: 'heli',
    name: { es: 'el helicóptero', fr: "l'hélicoptère", en: 'helicopter' },
    use: {
      es: 'El helicóptero gira su hélice. Puede subir recto y quedarse quieto en el aire.',
      fr: "L'hélicoptère fait tourner son hélice. Il peut monter tout droit et rester immobile dans le ciel.",
      en: 'The helicopter spins its rotor. It can fly straight up and stay still in the air.',
    },
    svg:
      G('skids', L('M180 215 L170 238 M280 215 L290 238', 6) + L('M140 238 L320 238 Q335 238 338 228', 7)) +
      G('tail', P('M140 150 L30 140 L30 162 L140 178 Z', '#e63b2e') + C(32, 150, 22, T) + L('M32 128 L32 172 M10 150 L54 150', 5)) +
      E(225, 160, 100, 62, '#e63b2e') +
      G('cabin', P('M250 110 Q318 112 322 160 L250 160 Z', GLASS)) +
      G('rotor', R(218, 86, 14, 16, '#333', 2) + R(60, 76, 330, 10, '#333', 5)),
  },
  {
    id: 'rocket', cat: 'travel', sound: 'rocket',
    name: { es: 'el cohete', fr: 'la fusée', en: 'rocket' },
    use: {
      es: 'El cohete vuela muy, muy alto, hasta el espacio y las estrellas. ¡Tres, dos, uno, despegue!',
      fr: "La fusée vole très, très haut, jusque dans l'espace et les étoiles. Trois, deux, un, décollage !",
      en: 'The rocket flies very, very high, all the way to space and the stars. Three, two, one, blast off!',
    },
    svg:
      C(40, 40, 5, '#ffd400') + C(330, 250, 6, '#ffd400') + C(370, 30, 4, '#ffd400') + C(90, 120, 3, '#ffd400') +
      `<g transform="rotate(-30 200 150)">` +
      G('flame', P('M70 126 Q30 134 8 150 Q30 166 70 174 Z', '#ff8a00') + P('M70 138 Q46 143 32 150 Q46 157 70 162 Z', '#ffe066')) +
      R(55, 130, 18, 40, '#555', 3) +
      G('fins', P('M92 120 L60 78 L118 78 L150 120 Z', '#e0241b') + P('M92 180 L60 222 L118 222 L150 180 Z', '#e0241b')) +
      P('M70 120 L282 120 L282 180 L70 180 Z', '#f2f2f2') +
      G('window', C(230, 150, 18, '#888') + C(230, 150, 12, GLASS)) +
      G('nose', P('M280 120 Q330 124 362 150 Q330 176 280 180 Z', '#e0241b')) +
      `</g>`,
  },
  {
    id: 'cablecar', cat: 'travel', sound: 'hum',
    name: { es: 'el teleférico', fr: 'le téléphérique', en: 'cable car' },
    use: {
      es: 'El teleférico cuelga de un cable y sube a la gente hasta lo alto de la montaña.',
      fr: 'Le téléphérique est accroché à un câble et monte les gens tout en haut de la montagne.',
      en: 'The cable car hangs from a cable and carries people up to the top of the mountain.',
    },
    svg:
      P('M0 300 L90 172 L160 238 L262 128 L400 300 Z', '#9ed38a') +
      P('M262 128 L238 158 L251 153 L262 165 L274 151 L286 158 Z', '#fff') +
      G('cable', L('M0 72 L400 30', 5) + `<path d="M0 72 L400 30" fill="none" stroke="rgba(255,255,255,0.01)" stroke-width="30"/>` +
        L('M201 52 L201 108', 6) + C(189, 52, 9, '#555') + C(213, 50, 9, '#555')) +
      G('cabin', R(150, 102, 102, 12, '#333', 4) + R(140, 110, 122, 112, '#e0241b', 18) + R(140, 190, 122, 10, '#fff', 0)) +
      G('window', R(154, 124, 42, 50, GLASS, 6) + R(206, 124, 42, 50, GLASS, 6)),
  },
  {
    id: 'balloon', cat: 'travel', sound: 'burner',
    name: { es: 'el globo aerostático', fr: 'la montgolfière', en: 'hot air balloon' },
    use: {
      es: 'El globo aerostático sube al cielo con aire caliente y flota con el viento.',
      fr: "La montgolfière monte dans le ciel avec de l'air chaud et flotte avec le vent.",
      en: 'The hot air balloon rises into the sky with hot air and floats with the wind.',
    },
    svg:
      C(60, 90, 22, '#fff') + C(85, 82, 26, '#fff') + C(108, 92, 20, '#fff') +
      C(300, 220, 18, '#fff') + C(322, 212, 22, '#fff') + C(344, 222, 16, '#fff') +
      G('envelope', P('M200 18 C104 18 104 140 170 186 L230 186 C296 140 296 18 200 18 Z', '#e63b2e') +
        P('M200 18 C164 18 158 140 184 186 L216 186 C242 140 236 18 200 18 Z', '#ffd400')) +
      G('ropes', L('M172 186 L180 236 M228 186 L220 236 M192 186 L194 236 M208 186 L206 236', 3)) +
      G('flame', P('M190 214 Q200 186 210 214 Q200 224 190 214 Z', '#ff8a00')) +
      G('basket', R(170, 234, 60, 42, '#b5763a', 6) + L('M170 248 L230 248 M170 262 L230 262 M190 234 L190 276 M210 234 L210 276', 3)),
  },
  {
    id: 'submarine', cat: 'travel', sound: 'sonar',
    name: { es: 'el submarino', fr: 'le sous-marin', en: 'submarine' },
    use: {
      es: 'El submarino nada debajo del agua, muy al fondo del mar, con los peces.',
      fr: 'Le sous-marin nage sous l\'eau, tout au fond de la mer, avec les poissons.',
      en: 'The submarine swims under the water, deep down in the sea, with the fish.',
    },
    svg:
      `<rect width="400" height="300" fill="#cdeeff" stroke="none"/>` +
      C(330, 60, 8, '#fff') + C(350, 35, 5, '#fff') + C(60, 60, 6, '#fff') +
      G('periscope', L('M226 88 L226 44 L254 44', 9, '#555')) +
      G('propeller', R(44, 162, 18, 16, '#555', 3) + E(42, 170, 9, 36, '#9a9a9a') + C(42, 170, 5, '#555')) +
      G('hull', R(168, 82, 84, 52, '#f5c400', 12) + E(205, 172, 150, 56, '#f5c400')) +
      G('window', [130, 180, 230, 280].map((x) => C(x, 170, 15, '#888') + C(x, 170, 10, GLASS)).join('')),
  },
  {
    id: 'boat', cat: 'travel', sound: 'boat',
    name: { es: 'el barco', fr: 'le bateau', en: 'boat' },
    use: {
      es: 'El barco flota en el agua y navega por el mar.',
      fr: "Le bateau flotte sur l'eau et navigue sur la mer.",
      en: 'The boat floats on the water and sails across the sea.',
    },
    svg:
      G('chimney', R(285, 92, 36, 90, '#f5b800', 4) + R(285, 92, 36, 16, '#333', 4)) +
      G('cabin', R(150, 112, 120, 70, '#fff', 8) + R(165, 125, 26, 22, GLASS, 4) + R(201, 125, 26, 22, GLASS, 4) + R(237, 125, 22, 22, GLASS, 4)) +
      G('hull', P('M25 180 L375 180 L335 248 L62 248 Z', '#e0241b') + R(27, 182, 346, 10, '#fff', 0) + C(100, 212, 14, '#fff') + C(100, 212, 7, '#e0241b')) +
      P('M0 245 Q25 233 50 245 T100 245 T150 245 T200 245 T250 245 T300 245 T350 245 T400 245 L400 300 L0 300 Z', '#4aa3df'),
  },
];

// derive the list of parts of each vehicle from its drawing
for (const v of VEHICLES) {
  v.parts = [...new Set([...v.svg.matchAll(/data-part="(\w+)"/g)].map((m) => m[1]))];
  for (const p of v.parts) if (!PARTS[p]) console.warn(`Vehicle ${v.id}: part "${p}" missing in PARTS`);
}

// the wheels you can see in each drawing, [cx, cy, r], for the counting game
// (none for the roller and the combine: their drum and reel look like one more wheel)
for (const v of VEHICLES) {
  const inside = [...v.svg.matchAll(/<g class="part" data-part="wheel">([\s\S]*?)<\/g>/g)].map((m) => m[1]).join('');
  const circles = [...inside.matchAll(/<circle cx="([\d.]+)" cy="([\d.]+)" r="([\d.]+)"/g)].map((m) => m.slice(1).map(Number));
  v.wheels = [];
  if (['roller', 'combine'].includes(v.id)) continue;
  for (const c of circles.sort((a, b) => b[2] - a[2])) {
    if (!v.wheels.some((w) => Math.hypot(w[0] - c[0], w[1] - c[1]) < w[2])) v.wheels.push(c); // not the hub of a bigger one
  }
}
