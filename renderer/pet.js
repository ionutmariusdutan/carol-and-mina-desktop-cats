// Carol & Mina - behaviour engine + renderer.
// Cat behaviours are small generator "scripts" (yield = wait one frame), so transitions
// (sit -> crouch -> leap -> land -> sit) read naturally and can be interrupted at any time.
(() => {
'use strict';
const api = window.deskpet || {
  onInit() {}, onLayout() {}, onCursor() {}, onSettings() {}, onCmd() {}, setInteractive() {}, contextMenu() {}, quit() {}, setSettings() {}, setFocusable() {}, log() {}, openSettings() {}, onSettingsSection() {},
};
const META = window.PET_META;
const canvas = document.getElementById('c');
const ctx = canvas.getContext('2d');

let APP_VERSION = '';
let L = { w: innerWidth, h: innerHeight, wa: { x: 0, y: 0, w: innerWidth, h: innerHeight }, dpr: 1 };
let S = { cats: ['carol', 'mina'], profiles: [{ uid: 'carol', breed: 'carol', name: 'Carol', enabled: true }, { uid: 'mina', breed: 'mina', name: 'Mina', enabled: true }], size: 1, chase: 'sometimes', battery: true, sound: 'quiet', lang: 'en', quiet: 'off', accessory: 'none', names: { carol: 'Carol', mina: 'Mina' }, phrases: [] };
const cursor = { x: -9999, y: -9999, px: -9999, py: -9999, speed: 0, still: 0, inside: false };

const rnd = (a, b) => a + Math.random() * (b - a);
const pick = a => a[Math.floor(Math.random() * a.length)];
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const sgn = v => (v < 0 ? -1 : 1);

// ---------------- assets ----------------
const SPR = {}; // SPR[cat][anim][i] = {img, mask}
function decodeMask(b64) { const s = atob(b64); const u = new Uint8Array(s.length); for (let i = 0; i < s.length; i++) u[i] = s.charCodeAt(i); return u; }
let loaded = 0, toLoad = 0, ready = false;
for (const cat of Object.keys(META)) {
  SPR[cat] = {};
  for (const [an, n] of Object.entries(META[cat].frames)) {
    SPR[cat][an] = [];
    for (let i = 0; i < n; i++) {
      toLoad++;
      const img = new Image();
      img.onload = () => { if (++loaded === toLoad) ready = true; };
      img.src = `../assets/${cat}/${an}_${i}.png`;
      SPR[cat][an].push({ img, mask: decodeMask(META[cat].masks[an][i]) });
    }
  }
}

// ---------------- world ----------------
const world = { cats: [], ball: null, particles: [], bowl: null, bowl2: null, treats: [], laser: null, feather: null, water: null, water2: null, box: null, scratch: null, game: null };
const bowlsOf = kind => (kind === 'water' ? [world.water, world.water2] : [world.bowl, world.bowl2]).filter(Boolean);
const BREEDS = Array.isArray(window.PET_BREEDS) ? window.PET_BREEDS : [];
const DEFAULT_TRAITS = { energy: 1, vocal: 1, social: 1, size: 1 };
function normaliseTraits(traits) {
  const out = { ...DEFAULT_TRAITS };
  for (const k of Object.keys(DEFAULT_TRAITS)) {
    const v = Number(traits && traits[k]);
    if (Number.isFinite(v) && v > 0) out[k] = clamp(v, 0.5, 1.5);
  }
  return out;
}
// v4 custom cats: sprites are PNG dataURLs stored on the profile.
const customLoaded = new Set();
function maskFromImage(img, cw, ch) {
  const mask = new Uint8Array(Math.ceil(cw * ch / 8));
  try {
    const c = document.createElement('canvas'); c.width = cw; c.height = ch;
    const g = c.getContext('2d'); g.drawImage(img, 0, 0, cw, ch);
    const d = g.getImageData(0, 0, cw, ch).data;
    for (let p = 0; p < cw * ch; p++) if (d[p * 4 + 3] > 40) mask[p >> 3] |= 0x80 >> (p & 7);
  } catch (e) { /* zero-mask fallback: hit() simply misses */ }
  return mask;
}
function ensureCustomSprites(profile) {
  if (!profile || !profile.custom || !profile.custom.sprites || customLoaded.has(profile.breed)) return;
  const base = META['russian-blue'] || META.carol;
  const nF = profile.custom.sprites.idle_7 ? 8 : 4;
  META[profile.breed] = { frames: Object.fromEntries(Object.keys(base.frames).map(a => [a, nF])), facing: { ...base.facing }, remap: base.remap, k: base.k, cw: 200, ch: 160, masks: {} };
  SPR[profile.breed] = {};
  for (const an of Object.keys(base.frames)) {
    SPR[profile.breed][an] = [];
    for (let i = 0; i < base.frames[an]; i++) {
      const img = new Image();
      const entry = { img, mask: new Uint8Array(Math.ceil(200 * 160 / 8)) };
      img.onload = () => { entry.mask = maskFromImage(img, 200, 160); };
      img.src = profile.custom.sprites[an + '_' + i] || '';
      SPR[profile.breed][an].push(entry);
    }
  }
  customLoaded.add(profile.breed);
}
function breedOf(breedId) {
  const found = BREEDS.find(b => b && b.id === breedId);
  if (found) return { ...found, traits: normaliseTraits(found.traits) };
  const profile = profilesList().find(p => p.breed === breedId && p.custom);
  if (profile) return {
    id: breedId, nameEn: profile.name, nameRo: profile.name,
    traits: normaliseTraits(profile.custom.traits),
    favToyEn: 'everything', favToyRo: 'totul',
    bioEn: profile.name + ' — a custom cat created from photos by her owner.',
    bioRo: profile.name + ' — pisică personalizată, creată din poze de stăpânul ei.',
  };
  return { id: breedId || 'carol', nameEn: breedId || 'Carol', nameRo: breedId || 'Carol', traits: { ...DEFAULT_TRAITS } };
}
function profilesList() {
  if (Array.isArray(S.profiles) && S.profiles.length) {
    return S.profiles.filter(p => p && p.uid).map(p => ({ ...p, breed: p.breed || p.uid, enabled: p.enabled !== false }));
  }
  const legacy = Array.isArray(S.cats) && S.cats.length ? S.cats : ['carol', 'mina'];
  return legacy.map(id => ({ uid: id, breed: id, name: S.names && S.names[id], enabled: true }));
}
const profileOf = uid => profilesList().find(p => p.uid === uid) || null;
function id2name(uid) {
  const profile = profileOf(uid);
  if (profile && typeof profile.name === 'string' && profile.name.trim()) return profile.name.trim();
  if (S.names && S.names[uid]) return S.names[uid];
  const breed = breedOf(profile ? profile.breed : uid);
  return breed.nameEn || uid;
}
const floorY = () => L.wa.y + L.wa.h;
const objY = o => (o && o.y != null ? o.y : floorY()); // fixed objects can sit on their own line, not only the floor
const minX = () => L.wa.x + 30 * S.size;
const maxX = () => L.wa.x + L.wa.w - 30 * S.size;
const G = 2200; // px/s^2 (scaled by size below)
// quiet hours: night 22:00-08:00, work 09:00-17:00 (local time)
function quietNow() {
  const h = new Date().getHours();
  if (S.quiet === 'night') return h >= 22 || h < 8;
  if (S.quiet === 'work') return h >= 9 && h < 17;
  return false;
}
// which accessory is actually drawn ('holiday' resolves by date)
function accessoryNow() {
  const a = S.accessory || 'none';
  if (a !== 'holiday') return a;
  const d = new Date(), m = d.getMonth(), day = d.getDate();
  if (m === 11) return 'santa';                 // December: Santa hat
  if (m === 9 && day === 31) return 'witch';    // 31 Oct: witch hat
  return 'bow';
}

// pixel art bits
const HEART = ['.##.##.', '#######', '#######', '.#####.', '..###..', '...#...'];
const BALL = ['..aaaa..', '.abbbba.', 'abbccbba', 'abcccdba', 'abccddba', 'abbddbba', '.abbbba.', '..aaaa..'];
const BALLPAL = { a: '#8a2d2d', b: '#e5533d', c: '#ff9a7a', d: '#c43c2c' };
function drawBits(rows, pal, x, y, px, alpha = 1) {
  ctx.globalAlpha = alpha;
  for (let r = 0; r < rows.length; r++) for (let c = 0; c < rows[r].length; c++) {
    const ch = rows[r][c]; if (ch === '.') continue;
    ctx.fillStyle = pal[ch] || pal; ctx.fillRect(x + c * px, y + r * px, px, px);
  }
  ctx.globalAlpha = 1;
}

// ---------------- language (English / Română) ----------------
// Text is written in English in the code; tr() swaps in the Romanian when the menu says so.
const RO = {
  // status lines
  'wheee, put me down!': 'uiii, lasă-mă jos!', 'sleeping... zzz': 'doarme... zzz', 'is hungry': 'îi e foame', 'is thirsty': 'îi e sete',
  'is sleepy': 'îi e somn', 'wants attention': 'vrea atenție', 'enjoying the view': 'admiră priveliștea', 'purring': 'toarce',
  'chilling': 'se relaxează', 'thinking about fish': 'se gândește la pește', 'watching you work': 'te privește cum lucrezi', 'wagging her tail': 'dă din coadă',
  'going for the treat': 'merge după recompensă', 'has the zoomies!': 'are fuga nebună!', 'high five!': 'bate palma!', 'is a bit annoyed': 'e puțin supărată',
  'loves you': 'te iubește', 'nom nom': 'ham ham', 'playing with the ball': 'se joacă cu mingea', 'running around': 'aleargă de colo-colo',
  'following you': 'te urmează', 'watching your cursor': 'se uită la cursor', 'hunting your cursor': 'vânează cursorul', 'after the feather': 'după pană',
  'hunting the toy mouse': 'vânează șoricelul', 'hunting the red dot': 'vânează punctul roșu', 'grooming': 'se spală',
  'going for a drink': 'merge să bea apă', 'running to dinner': 'fuge la masă', 'lapping water': 'bea apă', 'munching': 'mănâncă',
  // speech bubbles
  'tag!': 'te-am prins!', 'got you!': 'te-am prins!', 'gotcha!': 'gata!', "tag! you're it!": 'pe tine! tu ești!', 'slurp': 'lip-lip',
  'water!': 'apă!', 'dinner!': 'masa!', 'hey!': 'hei!', 'ENOUGH': 'AJUNGE', 'pet me?': 'mă mângâi?', 'feed me!': 'dă-mi de mâncare!',
  'mew? (food)': 'miau? (mâncare)', 'mew? (water)': 'miau? (apă)', 'thirsty...': 'mi-e sete...', 'MRRROW! (food!)': 'MRRRIAU! (mâncare!)',
  'too sleepy...': 'prea somnoroasă...', '*yawn*': '*căscat*', 'zzz later?': 'zzz mai târziu?', 'en garde!': 'în gardă!',
  'meow': 'miau', 'meow!': 'miau!', 'MEOW': 'MIAU', 'meow...': 'miau...', 'mew': 'mieu', 'mew!': 'mieu!', 'nyoom': 'zbang', 'zoom!': 'fuuu!',
  // care card
  'Play': 'Joacă', 'Food': 'Mâncare', 'Tricks': 'Trucuri', 'Me': 'Eu', 'food': 'mâncare', 'water': 'apă', 'happy': 'fericire', 'energy': 'energie',
  'Throw ball': 'Aruncă mingea', 'Toy mouse': 'Șoricel', 'Laser dot': 'Punct laser', 'Feather wand': 'Undiță cu pană', 'Zoomies!': 'Fuga nebună!',
  'Play-fight': 'Luptă în joacă', 'Play tag': 'De-a prinselea', 'Put toys away': 'Strânge jucăriile',
  'Dinner': 'Masa', 'Water': 'Apă', 'Treat for her': 'Recompensă pentru ea', 'Treat (drop at cursor)': 'Recompensă (la cursor)',
  'Jump': 'Sari', 'High five': 'Bate palma', 'Follow me': 'Urmează-mă', 'Stretch': 'Întinde-te', 'Groom': 'Spală-te', 'Nap (recharge ⚡)': 'Somn (reîncarcă ⚡)',
  'Groom each other': 'Spălat reciproc', 'Cuddle nap together': 'Somn îmbrățișate', 'Meow!': 'Miau!', 'Purr': 'Toarce', 'Chirp / trill': 'Ciripit / tril', 'Yowl': 'Urlet',
  'Close': 'Închide',
  'Cardboard box': 'Cutie de carton', 'Scratching post': 'Stâlp de zgâriat', 'Treat game (30s)': 'Joc delicii (30s)',
  'in the box': 'în cutie', 'scratching': 'își ascute ghearele', 'playing the treat game': 'joacă jocul deliciilor',
  'quiet hours': 'ore de liniște', 'Today': 'Azi', 'Version': 'Versiunea', 'zoomies': 'fugi nebune', 'naps': 'somnuri', 'pets': 'mângâieri',
  'treats caught': 'delicii prinse', 'games': 'jocuri', 'best score': 'scor maxim',
  'Name': 'Nume', 'Save name': 'Salvează numele', 'Remove this cat': 'Scoate această pisică', 'Breed': 'Rasă', 'Energy': 'Energie', 'Vocal': 'Vocalitate', 'Social': 'Sociabilitate', 'Size': 'Mărime', 'Your phrase': 'Fraza ta', 'Add phrase': 'Adaugă fraza', 'Clear phrases': 'Șterge frazele',
  'Favourite toy': 'Jucăria preferată', 'Living on your desktop for': 'Locuiește pe desktopul tău de', 'day': 'zi', 'days': 'zile',
  'Score': 'Scor',
};
const RO_PAT = [
  [/^getting groomed by (.+)$/, 'e spălată de $1'], [/^grooming (.+)$/, 'o spală pe $1'], [/^play-fighting with (.+)$/, 'se luptă în joacă cu $1'],
  [/^playing tag with (.+)$/, 'se joacă de-a prinselea cu $1'], [/^snuggling up to (.+)$/, 'se cuibărește lângă $1'], [/^visiting (.+)$/, 'o vizitează pe $1'],
];
const ES = {
  'wheee, put me down!': '¡bájame!', 'sleeping... zzz': 'durmiendo... zzz', 'is hungry': 'tiene hambre', 'is thirsty': 'tiene sed',
  'is sleepy': 'tiene sueño', 'wants attention': 'quiere atención', 'enjoying the view': 'disfrutando la vista', 'purring': 'ronroneando',
  'chilling': 'relajándose', 'thinking about fish': 'pensando en peces', 'watching you work': 'mirándote trabajar', 'wagging her tail': 'moviendo la cola',
  'going for the treat': 'a por el premio', 'has the zoomies!': '¡tiene el correteo!', 'high five!': '¡choca la pata!', 'is a bit annoyed': 'está molesta',
  'loves you': 'te quiere', 'nom nom': 'ñam ñam', 'playing with the ball': 'jugando con la pelota', 'running around': 'corriendo por ahí',
  'following you': 'siguiéndote', 'watching your cursor': 'mirando tu cursor', 'hunting your cursor': 'cazando tu cursor', 'after the feather': 'tras la pluma',
  'hunting the toy mouse': 'cazando el ratón', 'hunting the red dot': 'cazando el punto rojo', 'grooming': 'acicalándose',
  'going for a drink': 'a beber agua', 'running to dinner': 'corriendo a cenar', 'lapping water': 'bebiendo agua', 'munching': 'comiendo',
  'in the box': 'en la caja', 'scratching': 'rascándose las uñas', 'playing the treat game': 'jugando a los premios', 'quiet hours': 'horas de silencio',
  'tag!': '¡pillada!', 'got you!': '¡te pillé!', 'gotcha!': '¡ya!', "tag! you're it!": '¡tú la llevas!', 'slurp': 'glup',
  'water!': '¡agua!', 'dinner!': '¡a cenar!', 'hey!': '¡oye!', 'ENOUGH': 'BASTA', 'pet me?': '¿me acaricias?', 'feed me!': '¡dame de comer!',
  'mew? (food)': 'miau? (comida)', 'mew? (water)': 'miau? (agua)', 'thirsty...': 'tengo sed...', 'MRRROW! (food!)': '¡MRRRIAU! (¡comida!)',
  'too sleepy...': 'mucho sueño...', '*yawn*': '*bostezo*', 'zzz later?': '¿zzz luego?', 'en garde!': '¡en guardia!',
  'meow': 'miau', 'meow!': '¡miau!', 'MEOW': 'MIAU', 'meow...': 'miau...', 'mew': 'miau', 'mew!': '¡miau!', 'nyoom': '¡fiuuu!', 'zoom!': '¡fiu!',
  'Play': 'Jugar', 'Food': 'Comida', 'Tricks': 'Trucos', 'Me': 'Yo', 'food': 'comida', 'water': 'agua', 'happy': 'felicidad', 'energy': 'energía',
  'Throw ball': 'Lanzar pelota', 'Toy mouse': 'Ratón', 'Laser dot': 'Punto láser', 'Feather wand': 'Varita de plumas', 'Zoomies!': '¡Correteo!',
  'Play-fight': 'Lucha juguetona', 'Play tag': 'Pilla-pilla', 'Put toys away': 'Guardar juguetes',
  'Cardboard box': 'Caja de cartón', 'Scratching post': 'Rascador', 'Treat game (30s)': 'Juego premios (30s)',
  'Dinner': 'Cena', 'Water': 'Agua', 'Treat for her': 'Premio para ella', 'Treat (drop at cursor)': 'Premio (en el cursor)',
  'Jump': 'Salta', 'High five': 'Choca la pata', 'Follow me': 'Sígueme', 'Stretch': 'Estírate', 'Groom': 'Acicálate', 'Nap (recharge ⚡)': 'Siesta (recarga ⚡)',
  'Groom each other': 'Acicalarse', 'Cuddle nap together': 'Siesta abrazadas', 'Meow!': '¡Miau!', 'Purr': 'Ronronea', 'Chirp / trill': 'Trino', 'Yowl': 'Aullido',
  'Close': 'Cerrar', 'Today': 'Hoy', 'zoomies': 'correos', 'naps': 'siestas', 'pets': 'caricias', 'treats caught': 'premios cazados',
  'games': 'juegos', 'best score': 'mejor puntuación', 'Name': 'Nombre', 'Save name': 'Guardar nombre', 'Remove this cat': 'Quitar esta gata', 'Your phrase': 'Tu frase',
  'Add phrase': 'Añadir frase', 'Clear phrases': 'Borrar frases', 'Favourite toy': 'Juguete favorito',
  'Living on your desktop for': 'Viviendo en tu escritorio desde hace', 'day': 'día', 'days': 'días', 'Score': 'Puntuación',
};
const FR = {
  'wheee, put me down!': 'pose-moi !', 'sleeping... zzz': 'elle dort... zzz', 'is hungry': 'elle a faim', 'is thirsty': 'elle a soif',
  'is sleepy': 'elle a sommeil', 'wants attention': "veut de l'attention", 'enjoying the view': 'admire la vue', 'purring': 'elle ronronne',
  'chilling': 'elle se détend', 'thinking about fish': 'pense aux poissons', 'watching you work': 'te regarde travailler', 'wagging her tail': 'remue la queue',
  'going for the treat': 'vers la friandise', 'has the zoomies!': 'course folle !', 'high five!': 'tape-m’en cinq !', 'is a bit annoyed': 'un peu agacée',
  'loves you': "elle t'aime", 'nom nom': 'miam miam', 'playing with the ball': 'joue avec la balle', 'running around': 'court partout',
  'following you': 'elle te suit', 'watching your cursor': 'regarde ton curseur', 'hunting your cursor': 'chasse ton curseur', 'after the feather': 'après la plume',
  'hunting the toy mouse': 'chasse la souris', 'hunting the red dot': 'chasse le point rouge', 'grooming': 'elle se toilette',
  'going for a drink': 'va boire', 'running to dinner': 'court dîner', 'lapping water': "boit de l'eau", 'munching': 'elle mange',
  'in the box': 'dans le carton', 'scratching': 'elle fait ses griffes', 'playing the treat game': 'jeu des friandises', 'quiet hours': 'heures calmes',
  'tag!': 'touchée !', 'got you!': 'je t’ai eue !', 'gotcha!': 'ça y est !', "tag! you're it!": "à toi !", 'slurp': 'lap-lap',
  'water!': "de l'eau !", 'dinner!': 'à table !', 'hey!': 'hé !', 'ENOUGH': 'ASSEZ', 'pet me?': 'une caresse ?', 'feed me!': 'nourris-moi !',
  'mew? (food)': 'miaou ? (nourriture)', 'mew? (water)': 'miaou ? (eau)', 'thirsty...': "j'ai soif...", 'MRRROW! (food!)': 'MRRRIAOU ! (à manger !)',
  'too sleepy...': 'trop sommeil...', '*yawn*': '*bâillement*', 'zzz later?': 'zzz plus tard ?', 'en garde!': 'en garde !',
  'meow': 'miaou', 'meow!': 'miaou !', 'MEOW': 'MIAOU', 'meow...': 'miaou...', 'mew': 'miou', 'mew!': 'miou !', 'nyoom': 'fiooou', 'zoom!': 'fioou !',
  'Play': 'Jouer', 'Food': 'Nourriture', 'Tricks': 'Tours', 'Me': 'Moi', 'food': 'nourriture', 'water': 'eau', 'happy': 'bonheur', 'energy': 'énergie',
  'Throw ball': 'Lancer la balle', 'Toy mouse': 'Souris', 'Laser dot': 'Point laser', 'Feather wand': 'Baguette à plumes', 'Zoomies!': 'Course folle !',
  'Play-fight': 'Bagarre pour rire', 'Play tag': 'Chat perché', 'Put toys away': 'Ranger les jouets',
  'Cardboard box': 'Carton', 'Scratching post': 'Griffoir', 'Treat game (30s)': 'Jeu friandises (30s)',
  'Dinner': 'Dîner', 'Water': 'Eau', 'Treat for her': 'Friandise pour elle', 'Treat (drop at cursor)': 'Friandise (au curseur)',
  'Jump': 'Saute', 'High five': 'Tape-m’en cinq', 'Follow me': 'Suis-moi', 'Stretch': 'Étire-toi', 'Groom': 'Toilette', 'Nap (recharge ⚡)': 'Sieste (recharge ⚡)',
  'Groom each other': 'Toilette mutuelle', 'Cuddle nap together': 'Sieste câlin', 'Meow!': 'Miaou !', 'Purr': 'Ronronne', 'Chirp / trill': 'Trille', 'Yowl': 'Miaulement',
  'Close': 'Fermer', 'Today': "Aujourd'hui", 'zoomies': 'courses folles', 'naps': 'siestes', 'pets': 'caresses', 'treats caught': 'friandises attrapées',
  'games': 'jeux', 'best score': 'meilleur score', 'Name': 'Nom', 'Save name': 'Enregistrer le nom', 'Remove this cat': 'Retirer cette chatte', 'Your phrase': 'Ta phrase',
  'Add phrase': 'Ajouter la phrase', 'Clear phrases': 'Effacer les phrases', 'Favourite toy': 'Jouet préféré',
  'Living on your desktop for': 'Sur ton bureau depuis', 'day': 'jour', 'days': 'jours', 'Score': 'Score',
};
const DE = {
  'wheee, put me down!': 'lass mich runter!', 'sleeping... zzz': 'schläft... zzz', 'is hungry': 'hat Hunger', 'is thirsty': 'hat Durst',
  'is sleepy': 'ist müde', 'wants attention': 'will Aufmerksamkeit', 'enjoying the view': 'genießt die Aussicht', 'purring': 'schnurrt',
  'chilling': 'entspannt sich', 'thinking about fish': 'denkt an Fisch', 'watching you work': 'schaut dir beim Arbeiten zu', 'wagging her tail': 'wedelt mit dem Schwanz',
  'going for the treat': 'auf dem Weg zum Leckerli', 'has the zoomies!': 'hat die Zoomies!', 'high five!': 'High five!', 'is a bit annoyed': 'ist etwas genervt',
  'loves you': 'liebt dich', 'nom nom': 'mampf mampf', 'playing with the ball': 'spielt mit dem Ball', 'running around': 'rennt herum',
  'following you': 'folgt dir', 'watching your cursor': 'beobachtet deinen Cursor', 'hunting your cursor': 'jagt deinen Cursor', 'after the feather': 'hinter der Feder her',
  'hunting the toy mouse': 'jagt die Spielmaus', 'hunting the red dot': 'jagt den roten Punkt', 'grooming': 'putzt sich',
  'going for a drink': 'geht trinken', 'running to dinner': 'rennt zum Essen', 'lapping water': 'trinkt Wasser', 'munching': 'frisst',
  'in the box': 'im Karton', 'scratching': 'wetzt die Krallen', 'playing the treat game': 'spielt das Leckerli-Spiel', 'quiet hours': 'Ruhezeiten',
  'tag!': 'gefangen!', 'got you!': 'hab dich!', 'gotcha!': 'erwischt!', "tag! you're it!": 'du bist dran!', 'slurp': 'schlürf',
  'water!': 'Wasser!', 'dinner!': 'Essen!', 'hey!': 'hey!', 'ENOUGH': 'GENUG', 'pet me?': 'streicheln?', 'feed me!': 'fütter mich!',
  'mew? (food)': 'miau? (Futter)', 'mew? (water)': 'miau? (Wasser)', 'thirsty...': 'Durst...', 'MRRROW! (food!)': 'MRRRIAU! (Futter!)',
  'too sleepy...': 'zu müde...', '*yawn*': '*gähn*', 'zzz later?': 'zzz später?', 'en garde!': 'en garde!',
  'meow': 'miau', 'meow!': 'miau!', 'MEOW': 'MIAU', 'meow...': 'miau...', 'mew': 'miau', 'mew!': 'miau!', 'nyoom': 'wusch', 'zoom!': 'wusch!',
  'Play': 'Spielen', 'Food': 'Futter', 'Tricks': 'Tricks', 'Me': 'Ich', 'food': 'Futter', 'water': 'Wasser', 'happy': 'Glück', 'energy': 'Energie',
  'Throw ball': 'Ball werfen', 'Toy mouse': 'Spielmaus', 'Laser dot': 'Laserpunkt', 'Feather wand': 'Federwedel', 'Zoomies!': 'Zoomies!',
  'Play-fight': 'Spielkampf', 'Play tag': 'Fangen', 'Put toys away': 'Spielzeug wegräumen',
  'Cardboard box': 'Pappkarton', 'Scratching post': 'Kratzbaum', 'Treat game (30s)': 'Leckerli-Spiel (30s)',
  'Dinner': 'Essen', 'Water': 'Wasser', 'Treat for her': 'Leckerli für sie', 'Treat (drop at cursor)': 'Leckerli (am Cursor)',
  'Jump': 'Spring', 'High five': 'High five', 'Follow me': 'Folge mir', 'Stretch': 'Streck dich', 'Groom': 'Putzen', 'Nap (recharge ⚡)': 'Schlaf (aufladen ⚡)',
  'Groom each other': 'Gegenseitig putzen', 'Cuddle nap together': 'Kuschelschlaf', 'Meow!': 'Miau!', 'Purr': 'Schnurren', 'Chirp / trill': 'Zwitschern', 'Yowl': 'Jaulen',
  'Close': 'Schließen', 'Today': 'Heute', 'zoomies': 'Zoomies', 'naps': 'Nickerchen', 'pets': 'Streicheleinheiten', 'treats caught': 'Leckerlis gefangen',
  'games': 'Spiele', 'best score': 'Bestleistung', 'Name': 'Name', 'Save name': 'Name speichern', 'Remove this cat': 'Diese Katze entfernen', 'Your phrase': 'Dein Spruch',
  'Add phrase': 'Spruch hinzufügen', 'Clear phrases': 'Sprüche löschen', 'Favourite toy': 'Lieblingsspielzeug',
  'Living on your desktop for': 'Lebt auf deinem Desktop seit', 'day': 'Tag', 'days': 'Tagen', 'Score': 'Punkte',
};
const I18N = { ro: RO, es: ES, fr: FR, de: DE };
const I18N_PAT = {
  ro: RO_PAT,
  es: [[/^getting groomed by (.+)$/, '$1 la acicala'], [/^grooming (.+)$/, 'acicalando a $1'], [/^play-fighting with (.+)$/, 'luchando con $1'],
    [/^playing tag with (.+)$/, 'pilla-pilla con $1'], [/^snuggling up to (.+)$/, 'acurrucándose con $1'], [/^visiting (.+)$/, 'visitando a $1']],
  fr: [[/^getting groomed by (.+)$/, '$1 la toilette'], [/^grooming (.+)$/, 'toilette $1'], [/^play-fighting with (.+)$/, 'bagarre avec $1'],
    [/^playing tag with (.+)$/, 'chat perché avec $1'], [/^snuggling up to (.+)$/, 'se blottit contre $1'], [/^visiting (.+)$/, 'rend visite à $1']],
  de: [[/^getting groomed by (.+)$/, 'wird von $1 geputzt'], [/^grooming (.+)$/, 'putzt $1'], [/^play-fighting with (.+)$/, 'Spielkampf mit $1'],
    [/^playing tag with (.+)$/, 'Fangen mit $1'], [/^snuggling up to (.+)$/, 'kuschelt sich an $1'], [/^visiting (.+)$/, 'besucht $1']],
};
function tr(t) {
  const dict = I18N[S.lang];
  if (!dict || !t) return t;
  if (dict[t]) return dict[t];
  for (const [re, out] of I18N_PAT[S.lang] || []) if (re.test(t)) return t.replace(re, out);
  return t;
}

// ---------------- care stats (saved between runs) ----------------
// food / happy / energy are 0..100. They drift slowly, so the cats ask for attention now and then.
const STORE_KEY = 'deskpet-care-v1';
let store = {};
try { store = JSON.parse(localStorage.getItem(STORE_KEY) || '{}') || {}; } catch (e) { store = {}; }
function careFor(id) {
  if (!store[id]) store[id] = { food: 80, happy: 80, energy: 90, pets: 0, treats: 0, meals: 0, hunts: 0, since: Date.now() };
  if (store[id].water == null) store[id].water = 85;
  return store[id];
}
let saveT = 0;
function saveStore(force) {
  if (!force && performance.now() - saveT < 5000) return;
  saveT = performance.now();
  try { localStorage.setItem(STORE_KEY, JSON.stringify(store)); } catch (e) { /* ignore */ }
}
// ---------------- daily journal (localStorage, resets each day) ----------------
const JOURNAL_KEY = 'deskpet-journal-v1';
const todayKey = () => { const d = new Date(); return d.getFullYear() + '-' + (d.getMonth() + 1) + '-' + d.getDate(); };
let journal = { day: todayKey(), zoomies: 0, naps: 0, pets: 0, treats: 0, games: 0, best: 0 };
try { const j = JSON.parse(localStorage.getItem(JOURNAL_KEY) || 'null'); if (j && j.day === todayKey()) journal = { ...journal, ...j }; } catch (e) { /* ignore */ }
function journalBump(k, v = 1) {
  if (journal.day !== todayKey()) journal = { day: todayKey(), zoomies: 0, naps: 0, pets: 0, treats: 0, games: 0, best: 0 };
  journal[k] = (journal[k] || 0) + v;
  try { localStorage.setItem(JOURNAL_KEY, JSON.stringify(journal)); } catch (e) { /* ignore */ }
}
const FAV = { carol: 'the laser dot', mina: 'the feather wand' };
const FAV_RO = { carol: 'punctul laser', mina: 'undița cu pană' };
const BIO_RO = {
  carol: 'Tigrată pufoasă, zgardă roșie. Somnoroasă de profesie, campioană la fuga nebună.',
  mina: 'Blăniță aurie, zgardă roz. Îți urmează cursorul oriunde pentru o recompensă.',
};
const BIO = {
  carol: 'Fluffy tabby, red collar. Professional napper, part-time zoomies champion.',
  mina: 'Golden floof, pink collar. Will follow your cursor anywhere for a treat.',
};
const BIO_I18N = {
  ro: BIO_RO,
  es: { carol: 'Atigrada esponjosa, collar rojo. Dormilona profesional, campeona del correteo.', mina: 'Pelaje dorado, collar rosa. Seguirá tu cursor a cualquier parte por un premio.' },
  fr: { carol: 'Tigrée duveteuse, collier rouge. Dormeuse professionnelle, championne de la course folle.', mina: 'Pelage doré, collier rose. Suivra ton curseur partout pour une friandise.' },
  de: { carol: 'Flauschige Tigerkatze, rotes Halsband. Profi-Schläferin, Zoomies-Championin.', mina: 'Goldenes Fell, rosa Halsband. Folgt deinem Cursor überallhin für ein Leckerli.' },
};
const FAV_I18N = {
  ro: FAV_RO,
  es: { carol: 'el punto láser', mina: 'la varita de plumas' },
  fr: { carol: 'le point laser', mina: 'la baguette à plumes' },
  de: { carol: 'der Laserpunkt', mina: 'der Federwedel' },
};

// ---------------- Cat ----------------
class Cat {
  constructor(profile, i) {
    if (typeof profile === 'string') profile = { uid: profile, breed: profile, enabled: true };
    this.profile = profile || { uid: 'carol', breed: 'carol', enabled: true };
    this.id = this.profile.uid;
    this.breed = this.profile.breed || this.id;
    this.breedData = breedOf(this.breed);
    this.traits = this.breedData.traits;
    this.meta = META[this.breed] || META.carol;
    this.i = i;
    this.x = 0; this.y = 0; this.vx = 0; this.vy = 0; this.dir = 1; this.lift = 0;
    this.cur = { name: 'idle', seq: [0], fps: 1, t: 0, loop: true };
    this.angle = 0; this.angV = 0; this.held = false; this.perched = false; this.sleeping = false;
    this.prio = 0; this.dt = 0.016; this.clicks = []; this.hover = 0; this.flip = false;
    this.next = null; this.lastSleep = performance.now(); this.hoverHeart = 0;
    this.scale = this.s;
    this.st = careFor(this.id); this.act = ''; this.mewT = rnd(20, 60) / this.traits.vocal;
  }
  get name() { return id2name(this.id); }
  bump(k, v) { this.st[k] = clamp(this.st[k] + v, 0, 100); saveStore(); }
  status() {
    const st = this.st;
    if (this.held) return 'wheee, put me down!';
    if (this.sleeping) return 'sleeping... zzz';
    if (this.act) return this.act;
    if (st.food < 25) return 'is hungry';
    if (st.water < 25) return 'is thirsty';
    if (st.energy < 20) return 'is sleepy';
    if (st.happy < 30) return 'wants attention';
    if (this.perched) return 'enjoying the view';
    if (st.happy > 80) return 'purring';
    if (!this.idleLine || performance.now() - this.idleT > 20000) { this.idleT = performance.now(); this.idleLine = pick(['chilling', 'thinking about fish', 'watching you work', 'wagging her tail']); }
    return this.idleLine;
  }
  tickCare(dt) {
    const st = this.st; const busy = this.cur.name === 'run' || this.cur.name === 'jump';
    st.food = clamp(st.food - dt * 100 / 5400, 0, 100);                   // empty in ~1.5 h
    st.water = clamp(st.water - dt * 100 / (busy ? 1800 : 4200), 0, 100);  // ~1 h, faster when running
    st.happy = clamp(st.happy - dt * 100 / 7200, 0, 100);                 // ~2 h
    if (this.sleeping) st.energy = clamp(st.energy + dt * 100 / 240, 0, 100); // a 4 min nap = full
    else st.energy = clamp(st.energy - dt * (busy ? 100 / 900 : 100 / 5400), 0, 100);
    // hungry or lonely cats say so now and then
    this.mewT -= dt;
    if (this.mewT < 0 && !this.sleeping && !this.held) {
      this.mewT = rnd(45, 110) / this.traits.vocal;
      if (st.food < 10) say(this, pick(['MRRROW! (food!)', 'maowww...']));
      else if (st.food < 25) say(this, pick(['mew? (food)', 'feed me!', 'meow...']));
      else if (st.water < 25) say(this, pick(['mew? (water)', 'thirsty...']));
      else if (st.happy < 30) say(this, pick(['mrrp?', 'pet me?', 'meow!']));
      else if (S.phrases && S.phrases.length && Math.random() < 0.25) say(this, pick(S.phrases)); // the user's own lines
      else if (Math.random() < clamp(0.3 * this.traits.vocal, 0.05, 0.75)) say(this, pick(['meow', 'mew', 'mrrp?', 'meow!']));
    }
    saveStore();
  }
  get s() { return clamp(Number(S.size) || 1, 0.25, 3) * this.traits.size; }
  get k() { return this.meta.k || 1; } // artwork px -> screen px at size 1
  get w() { return this.meta.cw * this.s * this.k; }
  get h() { return this.meta.ch * this.s * this.k; }
  setAnim(name, seq, fps, loop = true) {
    // behaviours are written for 5-frame animations; the artwork has 4, so translate the frame numbers
    const rm = this.meta.remap && this.meta.remap[name];
    const nFrames = (this.meta.frames && this.meta.frames[name]) || 4;
    if (nFrames >= 8 && loop && (seq.join() === '0,1,2,3,4' || seq.join() === '0,1,2,3')) { seq = [0, 1, 2, 3, 4, 5, 6, 7]; fps = fps * 2; }
    else if (rm) seq = loop && seq.length === 5 && seq.join() === '0,1,2,3,4' ? [0, 1, 2, 3] : seq.map(i => rm[i] ?? i);
    const c = this.cur;
    if (c.name === name && c.loop === loop && c.fps === fps && c.seq.join() === seq.join()) return;
    this.cur = { name, seq, fps, t: 0, loop };
  }
  animDone() { const c = this.cur; return !c.loop && c.t >= c.seq.length / c.fps; }
  frameIndex() {
    const c = this.cur; let i = Math.floor(c.t * c.fps);
    i = c.loop ? i % c.seq.length : Math.min(i, c.seq.length - 1);
    return c.seq[i];
  }
  facingOf(an, f) { return this.meta.facing[an][f] || 'F'; }
  isFlipped() {
    const f = this.frameIndex(); const nat = this.facingOf(this.cur.name, f);
    if (nat === 'R') return this.dir < 0;
    if (nat === 'L') return this.dir > 0;
    return this.flip;
  }
  setDir(d) { this.dir = d; this.flip = d < 0; }
  // Face another cat for play: the front-facing play sprites raise the paw on
  // the side opposite the facing direction, so mirror them the other way round
  // or the pair looks back-to-back with paws pointing outwards.
  faceForPlay(o) { this.dir = sgn(o.x - this.x); this.flip = this.dir > 0; }
  // ---- script runner ----
  run(gen, prio = 1) { this.endScript(); this.script = gen; this.prio = prio; this.grounded = false; this.act = ''; }
  endScript() { // close the old script so its cleanup (finally) runs, e.g. to free a borrowed buddy
    const old = this.script; this.script = null;
    if (old) try { old.return(); } catch (e) { /* it was the running one */ }
    for (const c of world.cats) if (c.puppetOf === this) { c.puppetOf = null; }
    this.puppetOf = null; // a borrowed cat doing something else is no longer borrowed
  }
  interrupt(genFn, prio = 1) {
    this.dip = 0;
    if (this.held && prio < 3) return false;
    if (prio < this.prio) return false;
    this.run(genFn.call(this), prio); return true;
  }
  update(dt) {
    this.dt = dt; this.cur.t += dt;
    if (this.held) { /* being carried: no autonomy */ } else {
    if (this.script) { let r; try { r = this.script.next(); } catch (e) { console.error(e); r = { done: true }; } if (r.done) { this.script = null; this.prio = 0; this.act = ''; } }
    if (!this.script) this.run(this.think(), 0);
    }
    // held swing (pendulum) / settle angle
    const target = this.held ? clamp(-this.vx * 0.0012, -0.5, 0.5) : 0;
    this.angV += (target - this.angle) * 90 * dt; this.angV *= Math.pow(0.02, dt); this.angle += this.angV * dt;
    if (this.hover > 0) this.hoverHeart -= dt;
    this.tickCare(dt);
  }
  // ---- helpers (generators) ----
  *wait(sec) { let t = 0; while (t < sec) { yield; t += this.dt; } }
  *playOnce(name, seq, fps) { this.setAnim(name, seq, fps, false); this.cur.t = 0; while (!this.animDone()) yield; }
  *moveTo(tx, speed, anim, fps, seq) {
    this.setDir(sgn(tx - this.x));
    this.setAnim(anim, seq || [0, 1, 2, 3, 4], fps, true);
    while (Math.abs(tx - this.x) > 3) {
      const step = speed * this.s * this.dt; const d = tx - this.x;
      this.x += Math.abs(d) < step ? d : sgn(d) * step; this.setDir(sgn(d));
      this.x = clamp(this.x, minX(), maxX());
      if (this.x <= minX() || this.x >= maxX()) break;
      yield;
    }
  }
  *walkTo(tx) { yield* this.turnToSit(sgn(tx - this.x)); yield* this.moveTo(tx, rnd(48, 62), 'walk', 8); this.vx = 0; }
  *runTo(tx, speed = 250) {
    this.setDir(sgn(tx - this.x));
    if (this.cur.name !== 'run') { this.setAnim('jump', [0], 1, true); yield* this.wait(0.12); }
    yield* this.moveTo(tx, speed, 'run', 13);
  }
  *stopRun() { this.setAnim('walk', [0, 1, 2, 3, 4], 8, true); const d = this.dir; const t0 = this.x + d * 34 * this.s; let tt = 0; while (tt < 0.35) { this.x = clamp(this.x + d * 60 * this.s * this.dt * (1 - tt / 0.35), minX(), maxX()); tt += this.dt; yield; } }
  *turnToSit(newDir) {
    if (newDir) this.setDir(newDir);
    // a short "gather up" pose before walking off, makes starts feel less robotic
    const sit = this.meta.facing.sit; const f = sit.indexOf('R') >= 0 || sit.indexOf('L') >= 0 ? sit.search(/[RL]/) : 0;
    this.setAnim('sit', [f], 1, true); yield* this.wait(0.16);
  }
  *sitIdle(sec) {
    this.setAnim('idle', [0], 1, true);
    let t = 0;
    while (t < sec) {
      // slow random blink pattern from the idle row
      yield* this.wait(rnd(1.2, 3.2)); t += 2;
      if (Math.random() < 0.7) yield* this.playOnce('idle', [1, 2, 3, 4, 0], 6);
      this.setAnim('idle', [0], 1, true);
    }
  }
  *look() { this.setAnim('sit', [2, 3, 4, 3, 2], 2.2, false); yield* this.wait(2.3); }
  *groom() { this.act = this.act || 'grooming'; yield* this.playOnce('play', [0, 1, 2, 3, 4, 3, 2, 4, 3, 2, 1, 0], 4.5); }
  *stretch() {
    this.setAnim('stretch', [0, 1, 2, 3, 4], 2.6, false); yield* this.wait(5 / 2.6);
    this.setAnim('stretch', [4], 1, true); yield* this.wait(0.5);
  }
  // ballistic hop/jump to (tx, ty feet) with apex height ap (px above higher endpoint)
  *jumpTo(tx, ty, ap, opts = {}) {
    const s = this.s; ap = ap * s;
    const dx = tx - this.x; if (Math.abs(dx) > 2) this.setDir(sgn(dx));
    this.setAnim('jump', [0], 1, true); yield* this.wait(opts.crouch ?? 0.2);
    const x0 = this.x, y0 = this.y; const top = Math.min(y0, ty) - ap;
    const g = 2400 * s; const tUp = Math.sqrt(2 * (y0 - top) / g), tDown = Math.sqrt(2 * Math.max(1, ty - top) / g); const T = tUp + tDown;
    let t = 0;
    while (t < T) {
      t += this.dt; const u = Math.min(1, t / T);
      this.x = x0 + dx * u;
      this.y = t < tUp ? y0 - (y0 - top) * (1 - Math.pow(1 - t / tUp, 2)) : top + (ty - top) * Math.pow((t - tUp) / tDown, 2);
      const fr = t < tUp * 0.55 ? 1 : (t < tUp * 1.15 ? 2 : 3);
      this.setAnim('jump', [fr], 1, true); if (opts.onAir) opts.onAir(u);
      yield;
    }
    this.x = tx; this.y = ty;
    if (!opts.noLand) { this.setAnim('jump', [4], 1, true); yield* this.wait(0.22); }
  }
  *fall() { // physics fall to floor or until grabbed
    const s = this.s; this.setAnim('jump', [2], 1, true);
    while (true) {
      this.vy += 2600 * s * this.dt; this.x += this.vx * this.dt; this.y += this.vy * this.dt; this.angle = 0;
      if (this.x < minX() || this.x > maxX()) { this.x = clamp(this.x, minX(), maxX()); this.vx *= -0.5; }
      if (this.vy > 0) this.setAnim('jump', [3], 1, true);
      if (this.y >= floorY()) { this.y = floorY(); break; }
      yield;
    }
    this.vx = 0; this.vy = 0; this.setAnim('jump', [4], 1, true); yield* this.wait(0.3);
    spawnDust(this.x, this.y, this.s);
  }
  *comeDown() {
    if (this.y < floorY() - 4) {
      const tx = clamp(this.x + rnd(-120, 120) * this.s, minX(), maxX());
      yield* this.jumpTo(tx, floorY(), 40, { crouch: 0.3 });
    }
    this.perched = false; this.y = floorY();
  }
  // Run to (tx, ty): if the target is on a higher line (e.g. a bowl/box/post the
  // user dragged up), run underneath first, then jump up onto that line.
  *goToLine(tx, ty, speed = 300) {
    tx = clamp(tx, minX(), maxX());
    if (Math.abs(this.y - ty) < 4) { yield* this.runTo(tx, speed); yield* this.stopRun(); this.y = ty; return; }
    if (this.y < floorY() - 4) yield* this.comeDown();
    if (ty >= floorY() - 4) { yield* this.runTo(tx, speed); yield* this.stopRun(); this.y = floorY(); this.perched = false; return; }
    const side = this.x <= tx ? -1 : 1;
    yield* this.runTo(clamp(tx + side * 90 * this.s, minX(), maxX()), speed); yield* this.stopRun();
    this.setDir(-side);
    yield* this.jumpTo(tx, ty, 55, { crouch: 0.18 });
    this.perched = true;
  }
  *perch(sec) {
    this.perched = true; const end = sec;
    let t = 0;
    while (t < end) {
      this.setAnim('idle', [0], 1, true); yield* this.wait(rnd(2, 5)); t += 4;
      const r = Math.random();
      if (r < 0.3) yield* this.groom(); else if (r < 0.5) yield* this.look(); else if (r < 0.62) yield* this.stretch();
      else if (r < 0.75 && t > 12) { yield* this.sleepOn(rnd(15, 30)); }
    }
    yield* this.comeDown();
  }
  *sleepOn(sec) {
    // Never sleep on top of another sleeping cat: shuffle to a free spot.
    const other = world.cats.find(c => c !== this && c.sleeping && Math.abs(c.y - this.y) < 40 && Math.abs(c.x - this.x) < 115 * this.s);
    if (other && !this.held) {
      const side = this.x <= other.x ? -1 : 1;
      const tx = clamp(other.x + side * 125 * this.s, minX(), maxX());
      if (Math.abs(tx - this.x) > 8) { yield* this.walkTo(tx, 90); yield* this.stopRun(); }
    }
    journalBump('naps');
    this.sleeping = true;
    this.setAnim('idle', [1], 1, true); yield* this.wait(1.4); // eyes droop
    this.setAnim('sleep', [0, 1, 2, 3, 4, 3, 2, 1], 2, true);
    let t = 0, z = 0;
    while (t < sec) { yield; t += this.dt; z -= this.dt; if (z < 0) { addParticle('z', this.x + this.dir * 38 * this.s, this.y - this.h * 0.55); z = 1.6; } }
    this.sleeping = false; this.lastSleep = performance.now();
    yield* this.wakeUp();
  }
  *wakeUp() {
    this.sleeping = false; this.setAnim('idle', [0], 1, true); yield* this.wait(0.25);
    yield* this.stretch();
  }
  *pet() { // happy reaction
    this.act = 'loves you'; this.bump('happy', 8); this.st.pets++; journalBump('pets'); sound(this, Math.random() < 0.6 ? 'purr' : 'mrrp');
    heartsBurst(this.x, this.y - this.h * 0.8, this.s, 8);
    yield* this.jumpTo(this.x, this.y, 26, { crouch: 0.12 });
    yield* this.playOnce('play', [0, 1, 2, 3, 2, 3, 4, 3], 5);
  }
  *annoyed() {
    this.act = 'is a bit annoyed'; this.bump('happy', -6); say(this, pick(['hss!', 'mrrow!', 'ENOUGH']));
    const away = this.x < (minX() + maxX()) / 2 ? 1 : -1;
    const tx = clamp(this.x + away * rnd(300, 500) * this.s, minX(), maxX());
    yield* this.runTo(tx, 320); yield* this.stopRun();
    this.setDir(-away); yield* this.look(); yield* this.groom();
  }
  *chase(maxSec = 12, label) {
    if (yield* this.tooTired()) return;
    this.act = label || 'hunting your cursor'; if (Math.random() < 0.5) sound(this, 'chatter'); let t = 0, swats = 0, lastCursorMove = 0;
    while (t < maxSec) {
      yield; t += this.dt;
      if (!cursor.inside) break;
      if (cursor.still > 3.5 && t > 4) break; // cursor idle -> cat gets bored
      const dx = cursor.x - this.x;
      const cursorHigh = floorY() - cursor.y;
      if (Math.abs(dx) > 120 * this.s) {
        const sp = Math.abs(dx) > 400 * this.s ? 340 : 240;
        this.setDir(sgn(dx));
        if (this.cur.name !== 'run') { this.setAnim('jump', [0], 1, true); yield* this.wait(0.1); }
        this.setAnim('run', [0, 1, 2, 3, 4], 13, true);
        this.x = clamp(this.x + sgn(dx) * sp * this.s * this.dt, minX(), maxX());
      } else {
        // close: stalk, then pounce at the pointer
        this.setDir(sgn(dx) || this.dir);
        yield* this.stopRun();
        this.setAnim('jump', [0], 1, true); yield* this.wait(0.25);
        const reach = clamp(cursorHigh, 0, 230 * this.s);
        const tx = clamp(cursor.x - this.dir * 30 * this.s, minX(), maxX());
        yield* this.jumpTo(tx, floorY(), reach / this.s + 20, { crouch: 0.1, noLand: true });
        yield* this.playOnce('play', [1, 2, 3, 2, 1], 8);
        swats++; this.bump('happy', 3);
        if (swats >= 3 && Math.random() < 0.6) break;
      }
    }
    yield* this.stopRun();
    yield* this.groom();
  }
  *chaseBall(ball) {
    if (yield* this.tooTired()) return;
    this.act = 'playing with the ball'; let t = 0;
    while (world.ball === ball && t < 20) {
      yield; t += this.dt;
      const dx = ball.x - this.x; const close = Math.abs(dx) < 70 * this.s;
      if (!close) {
        this.setDir(sgn(dx));
        if (this.cur.name !== 'run') { this.setAnim('jump', [0], 1, true); yield* this.wait(0.08); }
        this.setAnim('run', [0, 1, 2, 3, 4], 13, true);
        this.x = clamp(this.x + sgn(dx) * 300 * this.s * this.dt, minX(), maxX());
      } else {
        this.setDir(sgn(dx) || this.dir);
        yield* this.stopRun();
        yield* this.jumpTo(this.x + this.dir * 10 * this.s, floorY(), 34, {
          crouch: 0.08, noLand: true, onAir: u => { if (u > 0.45 && !this.batted && world.ball === ball) { this.batted = true; ball.vx = this.dir * rnd(250, 520) * this.s; ball.vy = -rnd(350, 650) * this.s; ball.hits++; this.bump('happy', 3); this.st.hunts++; addParticle('heart', ball.x, ball.y - 14 * this.s); } },
        });
        this.batted = false; this.setAnim('jump', [4], 1, true); yield* this.wait(0.15);
        if (ball.hits > 14) world.ball = null;
      }
    }
    yield* this.stopRun();
  }
  *visitBuddy(other) {
    this.act = 'visiting ' + other.name;
    const dx = other.x - this.x; const stop = other.x - sgn(dx) * 85 * this.s;
    yield* this.runTo(stop, 280); yield* this.stopRun();
    this.setDir(sgn(other.x - this.x));
    yield* this.jumpTo(this.x + this.dir * 20 * this.s, floorY(), 26, { crouch: 0.12 });
    other.interrupt(other.reactToBuddy.bind(other, this), 1);
    yield* this.playOnce('play', [1, 2, 3, 2, 1], 7);
    yield* this.groom();
  }
  *reactToBuddy(from) {
    if (this.sleeping) { this.sleeping = false; }
    this.setDir(sgn(from.x - this.x)); yield* this.look();
    if (Math.random() < clamp(0.55 * this.traits.energy, 0.1, 0.9)) { // tag - you're it
      const tx = clamp(this.x - sgn(from.x - this.x) * rnd(300, 500) * this.s, minX(), maxX());
      yield* this.runTo(tx, 290); yield* this.stopRun();
      this.setDir(sgn(from.x - this.x)); yield* this.look();
    } else { yield* this.groom(); }
  }

  // ---- cardboard box & scratching post ----
  *useBox(box) {
    this.act = 'in the box';
    yield* this.goToLine(box.x, objY(box));
    if (world.box !== box) { if (this.y < floorY() - 4) yield* this.comeDown(); return; }
    this.x = box.x; this.y = objY(box); this.setDir(1); box.cat = this;
    say(this, pick(['prrr', 'mrrp?']));
    let t = 0;
    while (world.box === box && performance.now() < box.until && t < 25) {
      this.x = box.x; this.y = objY(box); // rides along if the user moves the box
      this.setAnim('sit', [0, 1, 2, 3], 1.4, true); // head poking out, looking around
      yield; t += this.dt;
      if (Math.random() < 0.004) addParticle('heart', this.x + rnd(-14, 14) * this.s, this.y - this.h * 0.75);
    }
    if (box.cat === this) box.cat = null;
    if (world.box === box) world.box = null;
    this.bump('happy', 8);
    this.perched = false;
    yield* this.jumpTo(clamp(this.x + rnd(-90, 90) * this.s, minX(), maxX()), floorY(), 45, { crouch: 0.1 });
    yield* this.groom();
  }
  *useScratch(post) {
    this.act = 'scratching';
    const side = this.x < post.x ? -1 : 1;
    yield* this.goToLine(post.x + side * 40 * this.s, objY(post));
    if (world.scratch !== post) { if (this.y < floorY() - 4) yield* this.comeDown(); return; }
    let t = 0;
    while (world.scratch === post && performance.now() < post.until && t < 18) {
      // Stand close, facing the post, paws up on it (play sprites mirrored so
      // the raised paw points at the post, not away from it), then a stretch.
      this.x = clamp(post.x + side * 40 * this.s, minX(), maxX()); this.y = objY(post);
      this.faceForPlay(post);
      this.setAnim('play', [1, 2, 3, 4, 3, 2], 8, true);
      let u = 0;
      while (u < 1.8 && world.scratch === post) {
        this.x = clamp(post.x + side * 40 * this.s, minX(), maxX()); this.y = objY(post); this.faceForPlay(post);
        if (Math.random() < 0.25) spawnDust(post.x, objY(post) - rnd(35, 75) * this.s, this.s * 0.6); // sisal bits
        yield; u += this.dt; t += this.dt;
      }
      if (world.scratch !== post) break;
      this.setDir(-side); // stretch bow toward the post
      yield* this.playOnce('stretch', [1, 2, 3, 4, 3, 2], 5);
      t += 1.2;
    }
    if (world.scratch === post) world.scratch = null;
    this.bump('happy', 6);
    if (this.y < floorY() - 4) yield* this.comeDown();
    yield* this.groom();
  }
  // ---- new behaviours: roaming, zoomies, cursor watching, toys, food ----
  *tooTired() { // with an empty battery she just wants to sleep it off
    if (this.st.energy >= 12) return false;
    say(this, pick(['too sleepy...', '*yawn*', 'zzz later?'])); yield* this.wait(1.2);
    yield* this.sleepOn(30 + (100 - this.st.energy) * 2.4); return true;
  }
  *roam() { // a long run across the screen, with the odd hop on the way
    this.act = 'running around';
    const far = this.x < (minX() + maxX()) / 2 ? rnd(maxX() - 300 * this.s, maxX()) : rnd(minX(), minX() + 300 * this.s);
    yield* this.runTo(clamp(far, minX(), maxX()), rnd(260, 340));
    if (Math.random() < 0.4) yield* this.jumpTo(clamp(this.x + this.dir * 70 * this.s, minX(), maxX()), floorY(), rnd(35, 60), { crouch: 0.05 });
    yield* this.stopRun();
  }
  *zoomies(sec = rnd(6, 11), leader = null) {
    if (yield* this.tooTired()) return;
    this.act = 'has the zoomies!'; if (!leader) journalBump('zoomies');
    let t0 = performance.now();
    if (!leader && Math.random() < 0.5) say(this, pick(['!!!', 'nyoom', 'zoom!', 'wheee!']));
    while ((performance.now() - t0) / 1000 < sec) {
      let tx;
      if (leader && world.cats.includes(leader)) tx = clamp(leader.x - leader.dir * rnd(70, 140) * this.s, minX(), maxX()); // chase the leader
      else tx = this.x < (minX() + maxX()) / 2 ? rnd(maxX() - 200 * this.s, maxX()) : rnd(minX(), minX() + 200 * this.s);
      this.setDir(sgn(tx - this.x));
      if (this.cur.name !== 'run') { this.setAnim('jump', [0], 1, true); yield* this.wait(0.08); }
      this.setAnim('run', [0, 1, 2, 3, 4], 15, true);
      let hopAt = Math.random() < 0.5 ? rnd(0.3, 0.8) : 9, tt = 0;
      while (Math.abs(tx - this.x) > 6 && (performance.now() - t0) / 1000 < sec) {
        const step = 380 * this.s * this.dt; this.setDir(sgn(tx - this.x)); this.x = clamp(this.x + sgn(tx - this.x) * step, minX(), maxX());
        if (this.x <= minX() || this.x >= maxX()) break;
        tt += this.dt;
        if (tt > hopAt) { hopAt = 9; if (Math.random() < 0.45 && performance.now() - (this.wheeT || 0) > 9000) { this.wheeT = performance.now(); say(this, 'wheee!'); } yield* this.jumpTo(clamp(this.x + this.dir * 90 * this.s, minX(), maxX()), floorY(), rnd(40, 80), { crouch: 0.03, noLand: true }); this.setAnim('run', [0, 1, 2, 3, 4], 15, true); }
        if (leader) tx = clamp(leader.x - leader.dir * 100 * this.s, minX(), maxX());
        yield;
      }
      if (Math.random() < 0.3) spawnDust(this.x, this.y, this.s);
    }
    yield* this.stopRun();
    this.bump('happy', 5);
    yield* this.sitIdle(rnd(1, 2));
  }
  // Pickle-style: come and sit under the cursor and look up at it, following it when it moves
  *watchCursor(sec = rnd(10, 22), follow = false) {
    this.act = follow ? 'following you' : 'watching your cursor';
    let t = 0, spark = 0;
    while (t < sec && cursor.inside) {
      const gap = (this.i % 2 ? -1 : 1) * 55 * this.s;
      const tx = clamp(cursor.x + gap, minX(), maxX());
      if (Math.abs(tx - this.x) > 130 * this.s) {
        if (Math.abs(tx - this.x) > 450 * this.s) yield* this.runTo(tx, 300); else yield* this.moveTo(tx, 80, 'walk', 9);
        yield* this.stopRun();
        t += 0.5;
      }
      this.setDir(sgn(cursor.x - this.x) || this.dir);
      const high = floorY() - cursor.y > 60 * this.s;
      if (high) this.setAnim('sit', [2, 3, 4, 3], 1.6, true); else this.setAnim('idle', [0, 1, 0, 2], 1.2, true);
      spark -= this.dt; if (spark < 0 && high) { addParticle('spark', cursor.x + rnd(-16, 16), cursor.y + rnd(8, 30)); spark = rnd(0.5, 1.1); }
      // the cursor coming within reach gets a swat
      if (high && floorY() - cursor.y < 170 * this.s && Math.abs(cursor.x - this.x) < 90 * this.s && cursor.speed > 200 && Math.random() < 0.05) {
        yield* this.jumpTo(clamp(cursor.x, minX(), maxX()), floorY(), clamp(floorY() - cursor.y, 0, 200 * this.s) / this.s + 10, { crouch: 0.12, noLand: true });
        yield* this.playOnce('play', [1, 2, 3, 2, 1], 8);
      }
      if (!follow && cursor.still > 12) break; // you went quiet; she gets bored
      yield; t += this.dt;
    }
    if (follow) say(this, 'mrrp');
  }
  *highFive() {
    this.act = 'high five!'; this.setDir(sgn(cursor.x - this.x) || this.dir);
    yield* this.playOnce('play', [0, 1, 2, 3], 6); this.setAnim('play', [3], 1, true);
    addParticle('spark', this.x + this.dir * 30 * this.s, this.y - this.h * 0.8);
    yield* this.wait(0.6); this.bump('happy', 4); yield* this.playOnce('play', [3, 2, 1, 0], 6);
  }
  *eatFrom(bowl) {
    const water = bowl.kind === 'water', key = water ? 'water' : 'bowl', stat = water ? 'water' : 'food';
    this.act = water ? 'going for a drink' : 'running to dinner';
    const side = bowl.users.indexOf(this) === 1 ? 1 : -1;
    const tx = clamp(bowl.x + side * 50 * this.s, minX(), maxX());
    yield* this.goToLine(tx, objY(bowl));
    this.setDir(sgn(bowl.x - this.x) || this.dir);
    this.act = water ? 'lapping water' : 'munching';
    let t = 0, phase = 0, pauseT = rnd(3, 5);
    while (bowlsOf(bowl.kind).includes(bowl) && bowl.food > 0 && (this.st[stat] < 99 || t < 6) && t < 14) { // at least ~6s at the bowl, even if not very hungry/thirsty
      this.x = clamp(bowl.x + side * 50 * this.s, minX(), maxX()); this.y = objY(bowl); // follows if the bowl is moved
      this.setDir(sgn(bowl.x - this.x) || this.dir);
      pauseT -= this.dt;
      if (pauseT <= 0) { // lift the head, look around, swallow — then back down
        this.dip = 0; this.setAnim('idle', [2, 3, 4, 3], 2.5, true);
        if (water && Math.random() < 0.7) addParticle('drop', bowl.x - side * 18 * this.s, objY(bowl) - 26 * this.s);
        yield* this.wait(rnd(0.7, 1.2)); pauseT = rnd(3, 5.5); phase = 0; continue;
      }
      // head dips to the bowl and bobs: fast little laps for water, slower chews for food
      phase += this.dt * (water ? 3.2 : 1.7);
      const bob = Math.abs(Math.sin(phase * Math.PI));
      this.dip = (this.dip || 0) + ((0.74 + 0.26 * bob) - (this.dip || 0)) * Math.min(1, this.dt * 10);
      this.setAnim('stretch', water ? [2, 3, 2, 3] : [1, 2, 3, 2], water ? 7 : 4, true);
      const bite = this.dt * 9 * (0.4 + 0.6 * bob); bowl.food -= bite; this.bump(stat, bite * 1.4); t += this.dt;
      if (water && Math.random() < 0.05) addParticle('drop', bowl.x + rnd(-14, 14) * this.s, objY(bowl) - 16 * this.s);
      if (!water && Math.random() < 0.04) addParticle('crumb', bowl.x + rnd(-10, 10) * this.s, objY(bowl) - 12 * this.s);
      yield;
    }
    this.dip = 0;
    bowl.users = bowl.users.filter(c => c !== this); if (!water) this.st.meals++;
    this.bump('happy', 6); addParticle('heart', this.x, this.y - this.h * 0.8);
    if (bowl.food <= 0) bowl.emptyT = 0;
    if (this.y < floorY() - 4) yield* this.comeDown();
    yield* this.groom();
  }
  *getTreat(tr) {
    this.act = 'going for the treat';
    while (world.treats.includes(tr) && !tr.landed) { // wait under it, looking up
      this.setDir(sgn(tr.x - this.x) || this.dir);
      if (Math.abs(tr.x - this.x) > 50 * this.s) { this.setAnim('run', [0, 1, 2, 3, 4], 13, true); this.x = clamp(this.x + sgn(tr.x - this.x) * 320 * this.s * this.dt, minX(), maxX()); }
      else this.setAnim('sit', [2, 3, 4], 2, true);
      yield;
    }
    if (!world.treats.includes(tr)) return;
    yield* this.runTo(clamp(tr.x - this.dir * 30 * this.s, minX(), maxX()), 320); yield* this.stopRun();
    if (!world.treats.includes(tr) || tr.by && tr.by !== this) { say(this, pick(['hey!', 'mrr...'])); return; }
    tr.by = this; this.setDir(sgn(tr.x - this.x) || this.dir); this.act = 'nom nom';
    yield* this.playOnce('stretch', [1, 2, 1, 2], 5);
    world.treats = world.treats.filter(x => x !== tr);
    this.bump('food', 12); this.bump('happy', 8); this.st.treats++; journalBump('treats');
    if (tr.game && world.game) world.game.score++;
    for (let i = 0; i < 2; i++) addParticle('heart', this.x + rnd(-15, 15) * this.s, this.y - this.h * 0.8);
    yield* this.playOnce('idle', [1, 2, 3, 4, 0], 6);
  }
  *chaseLaser(laser) {
    if (yield* this.tooTired()) return;
    this.act = laser.kind === 'mouse' ? 'hunting the toy mouse' : 'hunting the red dot';
    if (Math.random() < 0.7) say(this, 'ek-ek-ek');
    while (world.laser === laser) {
      yield;
      const dx = laser.x - this.x; const close = Math.abs(dx) < 60 * this.s;
      if (!close) {
        this.setDir(sgn(dx));
        if (this.cur.name !== 'run') { this.setAnim('jump', [0], 1, true); yield* this.wait(0.06); }
        this.setAnim('run', [0, 1, 2, 3, 4], 15, true);
        this.x = clamp(this.x + sgn(dx) * 360 * this.s * this.dt, minX(), maxX());
      } else {
        this.setDir(sgn(dx) || this.dir);
        this.setAnim('jump', [0], 1, true); yield* this.wait(rnd(0.1, 0.35)); // wiggle...
        const reach = clamp(floorY() - laser.y, 0, 260 * this.s);
        yield* this.jumpTo(clamp(laser.x, minX(), maxX()), floorY(), reach / this.s + 15, { crouch: 0.02, noLand: true, onAir: u => { if (u > 0.4) laser.flee = true; } });
        this.setAnim('jump', [4], 1, true); yield* this.wait(0.12);
        this.bump('happy', 2); this.st.hunts++;
      }
    }
    yield* this.stopRun(); this.setDir(-this.dir); yield* this.look(); // where did it go?
  }

  // ---- playing together ----
  // The cat that starts a game "borrows" her buddy for it: the buddy runs a passive script and the
  // leader moves both, so they stay in sync. Grabbing either cat ends the game straight away.
  canPlayWith(o) { return o && o !== this && world.cats.includes(o) && !o.held && o.prio <= 1 && o.y >= floorY() - 4; }
  borrow(o) {
    const me = this;
    o.run((function* () { while (o.puppetOf === me) yield; })(), 2); o.puppetOf = me;
    if (o.sleeping) { o.sleeping = false; o.lastSleep = performance.now(); }
  }
  freeBuddy(o) { if (o && o.puppetOf === this) { o.puppetOf = null; if (o.script) { o.script = null; o.prio = 0; } } }
  stillMine(o) { return o.puppetOf === this && !o.held && world.cats.includes(o); }
  stepToward(c, tx, speed, anim = 'run', fps = 14) {
    const d = tx - c.x; if (Math.abs(d) < 3) return true;
    c.setDir(sgn(d)); c.setAnim(anim, [0, 1, 2, 3, 4], fps, true);
    c.x = clamp(c.x + sgn(d) * Math.min(Math.abs(d), speed * c.s * this.dt), minX(), maxX());
    return Math.abs(tx - c.x) < 3 || c.x <= minX() || c.x >= maxX();
  }
  *approach(o, gap) {
    const side = sgn(this.x - o.x) || 1; const tx = clamp(o.x + side * gap * this.s, minX(), maxX());
    if (Math.abs(tx - this.x) > 200 * this.s) { yield* this.runTo(tx, 300); yield* this.stopRun(); } else yield* this.moveTo(tx, 70, 'walk', 9);
    this.setDir(sgn(o.x - this.x) || this.dir);
  }
  *playFight(o) {
    if (!this.canPlayWith(o)) return; this.act = 'play-fighting with ' + o.name;
    yield* this.approach(o, 95); if (!this.canPlayWith(o)) return;
    this.borrow(o); o.act = 'play-fighting with ' + this.name; this.faceForPlay(o); o.faceForPlay(this);
    say(this, pick(['rawr!', 'grrr', 'en garde!'])); if (Math.random() < 0.5) setTimeout(() => sound(o, 'growl'), 900);
    try {
      for (let round = 0, n = 3 + Math.floor(rnd(0, 3)); round < n && this.stillMine(o); round++) {
        const [a, b] = round % 2 ? [o, this] : [this, o]; // take turns pouncing
        a.faceForPlay(b); b.faceForPlay(a);
        a.setAnim('jump', [0], 1, true); b.setAnim('play', [1, 2, 3, 2], 9, true);
        let t = 0; while (t < 0.35) { yield; t += this.dt; if (!this.stillMine(o)) return; }
        // pounce: arc onto the other cat and bounce back
        const x0 = a.x, mid = b.x - a.dir * 55 * a.s; let u = 0;
        while (u < 1) { u += this.dt / 0.45; const k = Math.min(1, u); a.x = x0 + (mid - x0) * Math.sin(k * Math.PI / 2); a.y = floorY() - Math.sin(k * Math.PI) * 55 * a.s; a.setAnim('jump', [k < 0.5 ? 1 : 2], 1, true); yield; if (!this.stillMine(o)) { a.y = floorY(); return; } }
        a.y = floorY(); spawnDust((a.x + b.x) / 2, floorY(), a.s);
        // tussle: both swat for a moment
        a.setAnim('play', [1, 2, 3, 4, 3, 2], 10, true); b.setAnim('play', [2, 3, 1, 4, 2, 3], 10, true);
        t = 0; while (t < 0.9) { a.faceForPlay(b); b.faceForPlay(a); yield; t += this.dt; if (!this.stillMine(o)) return; if (Math.random() < 0.08) addParticle('spark', (a.x + b.x) / 2 + rnd(-20, 20), floorY() - rnd(30, 70) * a.s); }
        // hop apart
        const back = clamp(a.x - a.dir * 70 * a.s, minX(), maxX()); u = 0; const xs = a.x;
        while (u < 1) { u += this.dt / 0.3; const k = Math.min(1, u); a.x = xs + (back - xs) * k; a.y = floorY() - Math.sin(k * Math.PI) * 25 * a.s; a.setAnim('jump', [3], 1, true); yield; }
        a.y = floorY(); a.setDir(sgn(b.x - a.x) || a.dir); a.setAnim('jump', [4], 1, true);
        this.bump('energy', -2); o.bump('energy', -2);
      }
      if (this.stillMine(o)) {
        for (const c of [this, o]) { c.bump('happy', 10); addParticle('heart', c.x, c.y - c.h * 0.8); }
        this.setAnim('idle', [0], 1, true); o.setAnim('idle', [0], 1, true); yield* this.wait(0.6);
      }
    } finally { if (!this.held) this.y = floorY(); if (!o.held) o.y = floorY(); this.freeBuddy(o); }
    this.act = ''; yield* this.groom();
  }
  *tagGame(o) {
    if (!this.canPlayWith(o)) return; this.act = 'playing tag with ' + o.name;
    yield* this.approach(o, 80); if (!this.canPlayWith(o)) return;
    this.borrow(o); o.act = 'playing tag with ' + this.name;
    say(this, 'tag! you\'re it!'); addParticle('spark', o.x, o.y - o.h);
    let it = o, runner = this; // the buddy is "it" first
    try {
      for (let round = 0, n = 3 + Math.floor(rnd(0, 3)); round < n && this.stillMine(o); round++) {
        const away = runner.x < (minX() + maxX()) / 2 ? 1 : -1;
        let goal = clamp(runner.x + away * rnd(350, 650) * runner.s, minX(), maxX());
        let t = 0, caught = false;
        while (t < 7 && this.stillMine(o)) {
          yield; t += this.dt;
          if (this.stepToward(runner, goal, 300)) goal = clamp(runner.x - away * rnd(300, 600) * runner.s, minX(), maxX()); // cornered: double back
          if (t > 0.4) this.stepToward(it, runner.x, 330); else { it.setDir(sgn(runner.x - it.x)); it.setAnim('jump', [0], 1, true); }
          if (t > 0.6 && Math.abs(it.x - runner.x) < 45 * it.s) { caught = true; break; }
        }
        if (!this.stillMine(o)) break;
        if (caught) {
          // the catcher pounces, roles swap
          const xs = it.x; let u = 0; const tx = clamp(runner.x, minX(), maxX()); it.setDir(sgn(tx - xs) || it.dir);
          while (u < 1) { u += this.dt / 0.35; const k = Math.min(1, u); it.x = xs + (tx - xs) * k; it.y = floorY() - Math.sin(k * Math.PI) * 40 * it.s; it.setAnim('jump', [k < 0.5 ? 1 : 2], 1, true); runner.setAnim('jump', [0], 1, true); yield; }
          it.y = floorY(); say(it, pick(['tag!', 'got you!', 'gotcha!'])); spawnDust(it.x, floorY(), it.s);
          [it, runner] = [runner, it];
          it.setAnim('play', [1, 2, 3], 6, true); runner.setAnim('jump', [4], 1, true);
          let w = 0; while (w < 0.6) { yield; w += this.dt; }
        }
        this.bump('energy', -3); o.bump('energy', -3);
      }
      if (this.stillMine(o)) for (const c of [this, o]) { c.bump('happy', 10); addParticle('heart', c.x, c.y - c.h * 0.8); c.setAnim('idle', [0], 1, true); }
    } finally { if (!this.held) this.y = floorY(); if (!o.held) o.y = floorY(); this.freeBuddy(o); }
    this.act = ''; yield* this.sitIdle(rnd(1, 2));
  }
  *groomBuddy(o) {
    if (!this.canPlayWith(o)) return; this.act = 'grooming ' + o.name;
    yield* this.approach(o, 62); if (!this.canPlayWith(o)) return;
    this.borrow(o); o.act = 'getting groomed by ' + this.name; this.faceForPlay(o); o.faceForPlay(this);
    try {
      o.setAnim('idle', [0, 1, 2, 1], 1.5, true);
      let t = 0, h = 0;
      while (t < rnd(4, 6) && this.stillMine(o)) {
        this.setAnim('play', [0, 1, 2, 3, 2, 1], 5, true); yield; t += this.dt; h -= this.dt;
        if (h < 0) { addParticle('heart', o.x + rnd(-10, 10) * o.s, o.y - o.h * 0.85); h = 1.2; }
      }
      if (this.stillMine(o)) { o.bump('happy', 12); this.bump('happy', 6); say(o, 'prrrr'); }
    } finally { this.freeBuddy(o); }
    this.act = ''; yield* this.sitIdle(rnd(1, 3));
  }
  *cuddleNap(o) {
    if (!this.canPlayWith(o)) return; this.act = 'snuggling up to ' + o.name;
    yield* this.approach(o, 118); if (!this.canPlayWith(o)) return; // side by side, not on top
    const me = this; const dur = 40 + (100 - Math.min(this.st.energy, o.st.energy)) * 2.2;
    o.interrupt(function* () { this.setDir(sgn(me.x - this.x) || this.dir); yield* this.sleepOn(dur + rnd(-5, 5)); }, 1);
    this.setDir(sgn(o.x - this.x) || this.dir); addParticle('heart', (this.x + o.x) / 2, this.y - this.h * 0.7);
    yield* this.sleepOn(dur);
  }
  // ---- autonomy ----
  *think() {
    this.y = this.y || floorY();
    if (this.perched || this.y < floorY() - 4) { yield* this.perch(rnd(40, 100)); return; }
    this.y = floorY(); this.perched = false;
    const awake = (performance.now() - this.lastSleep) / 1000;
    const buddyCandidates = world.cats.filter(c => c !== this && !c.held);
    let buddy = null;
    if (buddyCandidates.length) { // prefer sociable buddies when several cats are around
      let totalSocial = 0; for (const c of buddyCandidates) totalSocial += c.traits.social;
      let pickAt = Math.random() * totalSocial;
      buddy = buddyCandidates.find(c => (pickAt -= c.traits.social) <= 0) || buddyCandidates[0];
    }
    const ball = world.ball;
    const st = this.st, bowl = world.bowl;
    const lively = st.energy > 60 ? 1.6 : st.energy < 25 ? 0.3 : 1;
    const energyTrait = this.traits.energy, socialTrait = this.traits.social;
    const w = {
      idle: 14, walk: 20, run: 16 * lively * energyTrait, roam: 12 * lively * energyTrait, zoom: 3 * lively * energyTrait, look: 6, groom: 9, stretch: 5, hop: 6 * lively * energyTrait,
      sleep: ((awake > 90 ? 18 : 3) + (st.energy < 25 ? 40 : 0)) / energyTrait, chase: S.chase === 'often' ? 14 : S.chase === 'sometimes' ? 4 : 0,
      watch: cursor.inside ? (st.happy < 40 ? 14 : 7) : 0,
      buddy: buddy ? 6 * socialTrait : 0, ball: ball ? 60 : 0,
      social: buddy && !buddy.sleeping && buddy.prio === 0 && buddy.y >= floorY() - 4 ? 16 * socialTrait : 0,
      eat: bowlsOf('food').some(b => b.food > 0) && st.food < 85 ? 70 : 0,
      drink: bowlsOf('water').some(b => b.food > 0) && st.water < 85 ? 70 : 0,
    };
    if (!cursor.inside) w.chase = 0;
    if (quietNow()) { // quiet hours: mostly sleep, no zoomies/chasing/social games
      for (const k in w) w[k] = 0;
      w.sleep = 90; w.idle = 6; w.groom = 2; w.eat = bowl && bowl.food > 0 && st.food < 60 ? 25 : 0;
      w.drink = bowlsOf('water').some(b => b.food > 0) && st.water < 60 ? 25 : 0;
    }
    let tot = 0; for (const k in w) tot += w[k];
    let r = Math.random() * tot, choice = 'idle';
    for (const k in w) { r -= w[k]; if (r <= 0) { choice = k; break; } }
    const rx = () => rnd(minX(), maxX()); const self = this;
    switch (choice) {
      case 'idle': yield* this.sitIdle(rnd(3, 9)); break;
      case 'walk': yield* this.walkTo(rx()); break;
      case 'run': {
        this.act = 'running around'; const tx = rx();
        // a running cat is contagious: the other one may give chase
        if (buddy && !buddy.sleeping && buddy.prio === 0 && Math.random() < clamp(0.35 * buddy.traits.energy, 0.05, 0.8)) buddy.interrupt(function* () { yield* this.zoomies(rnd(3, 5), self); }, 1);
        yield* this.runTo(tx, rnd(240, 320)); yield* this.stopRun(); break;
      }
      case 'roam': yield* this.roam(); break;
      case 'zoom':
        if (buddy && !buddy.sleeping && buddy.prio === 0 && Math.random() < clamp(0.8 * buddy.traits.energy, 0.1, 0.95)) buddy.interrupt(function* () { yield* this.wait(0.4); yield* this.zoomies(rnd(5, 9), self); }, 1);
        yield* this.zoomies(); break;
      case 'watch': yield* this.watchCursor(); break;
      case 'eat': { const b = bowlsOf('food').sort((a, c) => a.users.length - c.users.length)[0]; if (b) { if (!b.users.includes(this)) b.users.push(this); yield* this.eatFrom(b); } break; }
      case 'drink': { const wb = bowlsOf('water').sort((a, c) => a.users.length - c.users.length)[0]; if (wb) { if (!wb.users.includes(this)) wb.users.push(this); yield* this.eatFrom(wb); } break; }
      case 'look': yield* this.look(); break;
      case 'groom': yield* this.groom(); break;
      case 'stretch': yield* this.stretch(); break;
      case 'hop': yield* this.jumpTo(clamp(this.x + rnd(-120, 120) * this.s, minX(), maxX()), floorY(), rnd(30, 55)); break;
      case 'sleep': yield* this.sleepOn(rnd(25, 60) + (100 - st.energy) * 1.6); break;
      case 'chase': yield* this.chase(rnd(8, 16)); break;
      case 'buddy': yield* this.visitBuddy(buddy); break;
      case 'social': {
        const tired = st.energy < 45 && buddy.st.energy < 60;
        const games = tired ? ['cuddle', 'cuddle', 'groom'] : ['fight', 'fight', 'tag', 'tag', 'groom'];
        if (!tired && energyTrait > 1.1) games.push('fight', 'tag');
        if (socialTrait > 1.15) games.push('groom', 'cuddle');
        const g = pick(games);
        if (g === 'fight') yield* this.playFight(buddy); else if (g === 'tag') yield* this.tagGame(buddy);
        else if (g === 'groom') yield* this.groomBuddy(buddy); else yield* this.cuddleNap(buddy);
        break;
      }
      case 'ball': yield* this.chaseBall(ball); break;
    }
  }
  // ---- picking things up ----
  grab(px, py) {
    this.held = true; this.endScript(); this.puppetOf = null; this.perched = false; this.sleeping = false; this.prio = 3;
    this.gox = this.x - px; this.goy = this.y - py; this.hist = [];
    this.setAnim('jump', [2], 1, true); this.vx = 0; this.vy = 0;
    this.grabLift = 0;
  }
  dragTo(px, py, now) {
    const nx = px + this.gox, ny = py + this.goy;
    this.hist.push({ x: nx, y: ny, t: now }); while (this.hist.length > 2 && now - this.hist[0].t > 120) this.hist.shift();
    const h = this.hist, a = h[0], b = h[h.length - 1]; const dt = Math.max(0.016, (b.t - a.t) / 1000);
    this.vx = (b.x - a.x) / dt; this.vy = (b.y - a.y) / dt;
    this.x = clamp(nx, 10, L.w - 10); this.y = clamp(ny, this.h, floorY() + 6 * this.s);
  }
  release() {
    this.held = false; this.prio = 0;
    const speed = Math.hypot(this.vx, this.vy); const above = floorY() - this.y;
    this.x = clamp(this.x, L.wa.x + 10, L.wa.x + L.wa.w - 10);
    if (above < 26 * this.s) { this.y = floorY(); this.vx = 0; this.vy = 0; this.run(this.landSoft(), 1); }
    else if (speed > 520) { this.vx = clamp(this.vx, -1400, 1400); this.vy = clamp(this.vy, -1400, 900); this.run(this.fall(), 1); }
    else { // gently placed: stay there, like sitting on an icon or window edge
      this.vx = 0; this.vy = 0; this.perched = true; this.setDir(this.dir);
      this.run(this.placed(), 1);
    }
  }
  *landSoft() { this.setAnim('jump', [4], 1, true); yield* this.wait(0.3); }
  *placed() { this.setAnim('jump', [4], 1, true); yield* this.wait(0.35); yield* this.perch(rnd(60, 140)); }
  // hit test in screen coords
  hit(px, py) {
    const f = this.frameIndex(); const fr = (SPR[this.breed] || SPR.carol)[this.cur.name][f]; if (!fr) return false;
    const cw = this.meta.cw, ch = this.meta.ch;
    const sk = this.s * this.k;
    let lx = (px - (this.x - this.w / 2)) / sk, ly = (py - (this.y - this.h + 2 * this.s)) / sk;
    if (this.held) return true;
    if (this.isFlipped()) lx = cw - lx;
    for (let dy = -4; dy <= 4; dy += 4) for (let dx = -4; dx <= 4; dx += 4) {
      const X = Math.round(lx + dx), Y = Math.round(ly + dy);
      if (X < 0 || Y < 0 || X >= cw || Y >= ch) continue;
      const bit = Y * cw + X; if (fr.mask[bit >> 3] & (0x80 >> (bit & 7))) return true;
    }
    return false;
  }
  draw() {
    const f = this.frameIndex(); const fr = (SPR[this.breed] || SPR.carol)[this.cur.name][f]; if (!fr || !fr.img.complete) return null;
    const s = this.s, dpr = L.dpr; const w = this.w, h = this.h;
    const gx = this.x, gy = this.y;
    // soft shadow on the ground line
    const air = Math.max(0, floorY() - gy);
    if (air < 400) {
      ctx.fillStyle = `rgba(0,0,0,${0.16 * (1 - air / 400)})`;
      ctx.beginPath(); ctx.ellipse(gx, floorY() + 1, (w * 0.3) * (1 - air / 900), 5 * s * (1 - air / 900), 0, 0, Math.PI * 2); ctx.fill();
    }
    ctx.save();
    const px = Math.round(gx * dpr) / dpr, py = Math.round((gy + 2 * s) * dpr) / dpr;
    if (this.held || Math.abs(this.angle) > 0.002) { // pivot at scruff while carried
      ctx.translate(px, py - h * 0.85); ctx.rotate(this.angle); ctx.translate(0, h * 0.85);
    } else ctx.translate(px, py);
    if (this.dip) { ctx.translate(this.dir * this.dip * 7 * s, this.dip * 5 * s); ctx.rotate(this.dir * this.dip * 0.07); } // head dips toward the bowl while eating/drinking
    if (this.isFlipped()) ctx.scale(-1, 1);
    if (this.cur.name === 'sleep') { const b = Math.sin(performance.now() / 1000 * 2.2); ctx.scale(1 + 0.006 * b, 1 + 0.022 * b); } // slow breathing: the body stays put, only the chest rises and falls
    ctx.imageSmoothingEnabled = true; ctx.imageSmoothingQuality = 'high'; // painted artwork: smooth scaling, no blocky pixels
    ctx.drawImage(fr.img, -w / 2, -h, w, h);
    ctx.restore();
    drawAccessory(this);
    const R = Math.max(w, h) * 0.75 + 24;
    if (S.battery !== false && !this.held) { // energy battery in the cat's top corner
      const k = Math.max(0.8, Math.min(1.4, s));
      const sleepy = this.cur.name === 'sleep';
      drawBattery(gx + (sleepy ? w * 0.22 : w * 0.24), gy - h * (sleepy ? 0.62 : 0.92) - 6 * k, this.st.energy, this.sleeping, k);
    }
    if (S.badges) drawBadge(this, gx, gy - h - 14 * Math.max(0.8, s)); // name + happiness pill (Settings toggle)
    return { x: gx - R, y: gy - R * 1.1 - 20, w: R * 2, h: R * 1.4 + 20 };
  }
}

function drawBadge(cat, cx, cy) { // small name + happiness pill above the cat (S.badges, default off)
  const k = Math.max(0.8, Math.min(1.3, cat.s));
  const label = cat.name + '  ♥ ' + Math.round(clamp(cat.st.happy, 0, 100)) + '%';
  ctx.save();
  ctx.font = `bold ${Math.round(11 * k)}px ui-monospace, Menlo, Consolas, monospace`;
  const tw = ctx.measureText(label).width, pad = 8 * k, bh = 19 * k;
  const bx = Math.round(cx - tw / 2 - pad), by = Math.round(cy - bh);
  ctx.fillStyle = 'rgba(0,0,0,.16)'; ctx.beginPath(); ctx.roundRect(bx + 1, by + 2, tw + pad * 2, bh, bh / 2); ctx.fill();
  ctx.fillStyle = 'rgba(255,250,240,.94)'; ctx.strokeStyle = '#4a3a2a'; ctx.lineWidth = 1.6;
  ctx.beginPath(); ctx.roundRect(bx, by, tw + pad * 2, bh, bh / 2); ctx.fill(); ctx.stroke();
  ctx.fillStyle = '#4a3a2a'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.fillText(label, cx, by + bh / 2 + 0.5);
  ctx.restore();
}

// ---------------- particles & ball ----------------
function heartsBurst(x, y, s, n = 7) { // a little fountain of hearts, each with its own sway phase
  for (let i = 0; i < n; i++) world.particles.push({ type: 'heart', x: x + rnd(-26, 26) * s, y: y + rnd(-6, 10) * s,
    vx: rnd(-18, 18), vy: -rnd(42, 78), life: -i * 0.07, max: rnd(1.3, 2.1), ph: rnd(0, 6.28) });
}
function sparklesAt(x, y, s) { // click sparkles around the cursor
  for (let i = 0; i < 8; i++) { const a = i / 8 * Math.PI * 2 + rnd(-0.2, 0.2);
    world.particles.push({ type: 'spark', x, y, vx: Math.cos(a) * rnd(30, 70) * s, vy: Math.sin(a) * rnd(30, 70) * s - 14, life: 0, max: rnd(0.45, 0.8) }); }
}
function addParticle(type, x, y) {
  const p = { type, x, y, vx: rnd(-14, 14), vy: -rnd(38, 60), life: 0, max: type === 'z' ? 2.6 : 1.5 };
  if (type === 'spark') { p.vx = rnd(-8, 8); p.vy = -rnd(6, 18); p.max = 0.9; }
  if (type === 'crumb') { p.vx = rnd(-30, 30); p.vy = -rnd(30, 60); p.max = 0.5; }
  if (type === 'drop') { p.vx = rnd(-6, 6); p.vy = rnd(5, 25); p.max = 0.45; }
  world.particles.push(p);
}
function say(cat, text, life, sticky) {
  if (quietNow()) return; // quiet hours: no bubbles, no sounds
  // A sticky bubble (update notice) is never overwritten by play chatter.
  if (!sticky && world.particles.some(p => p.type === 'say' && p.sticky && p.cat === cat)) return;
  if (sticky) world.particles = world.particles.filter(p => !(p.type === 'say' && p.cat === cat));
  sound(cat, soundForText(text));
  const shown = (S.phrases && S.phrases.includes(text)) ? text : tr(text);
  world.particles.push({ type: 'say', text: shown, cat, sticky: !!sticky, x: cat.x, y: cat.y - cat.h - 6 * cat.s, vx: 0, vy: sticky ? 0 : -6, life: 0, max: life || 2.4 });
}
function spawnDust(x, y, s) { for (let i = 0; i < 4; i++) world.particles.push({ type: 'dust', x: x + rnd(-20, 20) * s, y: y - 2, vx: rnd(-40, 40), vy: -rnd(8, 24), life: 0, max: 0.45 }); }
function updateParticles(dt) {
  for (const p of world.particles) { p.life += dt; if (p.sticky && p.cat) { p.x = p.cat.x; p.y = p.cat.y - p.cat.h - 6 * p.cat.s; } else { p.x += p.vx * dt; p.y += p.vy * dt; } if (p.type === 'crumb' || p.type === 'drop') p.vy += 300 * dt; if (p.type === 'heart' || p.type === 'z') p.vx += Math.sin(p.life * 6 + (p.ph || 0)) * 26 * dt; }
  world.particles = world.particles.filter(p => p.life < p.max);
}
function drawParticles(dirty) {
  const s = S.size; const px = Math.max(2, Math.round(2.4 * s));
  for (const p of world.particles) {
    const a = clamp(1 - Math.pow(p.life / p.max, 2), 0, 1);
    if (p.type === 'heart') { if (p.life >= 0) drawBits(HEART, p.ph > 4.5 ? '#ff8fab' : '#ff5d7a', Math.round(p.x), Math.round(p.y), px, a); }
    else if (p.type === 'z') {
      ctx.globalAlpha = a; ctx.font = `bold ${Math.round((14 + p.life * 4) * s)}px monospace`; ctx.lineWidth = 3; ctx.strokeStyle = 'rgba(30,40,80,.8)'; ctx.fillStyle = '#d9e6ff';
      ctx.strokeText('z', p.x, p.y); ctx.fillText('z', p.x, p.y); ctx.globalAlpha = 1;
    } else if (p.type === 'spark') {
      ctx.globalAlpha = a; ctx.fillStyle = '#fff6c8'; const q = Math.max(2, Math.round(2 * s)); const X = Math.round(p.x), Y = Math.round(p.y);
      ctx.fillRect(X - q / 2, Y - q * 2.5, q, q * 5); ctx.fillRect(X - q * 2.5, Y - q / 2, q * 5, q); ctx.globalAlpha = 1;
    } else if (p.type === 'say') {
      if (p.cat) p.x = p.cat.x;
      ctx.globalAlpha = a; ctx.font = `bold ${Math.round(13 * Math.max(0.85, s))}px ui-monospace, Menlo, Consolas, monospace`;
      const tw = ctx.measureText(p.text).width, pad = 7, bh = 22 * Math.max(0.85, s), bx = Math.round(p.x - tw / 2 - pad), by = Math.round(p.y - bh);
      ctx.fillStyle = '#fffaf0'; ctx.strokeStyle = '#4a3a2a'; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.roundRect(bx, by, tw + pad * 2, bh, 6); ctx.fill(); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(p.x - 5, by + bh - 1); ctx.lineTo(p.x, by + bh + 7); ctx.lineTo(p.x + 5, by + bh - 1); ctx.fill();
      ctx.fillStyle = '#4a3a2a'; ctx.textBaseline = 'middle'; ctx.fillText(p.text, bx + pad, by + bh / 2 + 1); ctx.textBaseline = 'alphabetic'; ctx.globalAlpha = 1;
      dirty.push({ x: bx - 6, y: by - 12, w: tw + pad * 2 + 12, h: bh + 30 }); continue;
    } else if (p.type === 'drop') { ctx.globalAlpha = a; ctx.fillStyle = '#7fc4e8'; ctx.beginPath(); ctx.ellipse(Math.round(p.x), Math.round(p.y), 2, 3.2, 0, 0, Math.PI * 2); ctx.fill(); ctx.globalAlpha = 1;
    } else if (p.type === 'crumb') { ctx.globalAlpha = a; ctx.fillStyle = '#b07a3a'; ctx.fillRect(Math.round(p.x), Math.round(p.y), 3, 3); ctx.globalAlpha = 1;
    } else { ctx.globalAlpha = a * 0.5; ctx.fillStyle = '#e8e2d6'; ctx.fillRect(Math.round(p.x), Math.round(p.y), 4, 4); ctx.globalAlpha = 1; }
    dirty.push({ x: p.x - 30, y: p.y - 40, w: 80, h: 80 });
  }
}
function spawnBall() {
  const x = cursor.inside ? cursor.x : L.wa.x + L.wa.w / 2;
  const y = cursor.inside ? Math.min(cursor.y, floorY() - 120) : floorY() - 300;
  world.ball = { x, y, vx: rnd(-200, 200), vy: -rnd(100, 300), hits: 0, born: performance.now(), age: 0, rot: 0 };
}
function updateBall(dt) {
  const b = world.ball; if (!b) return; const s = S.size; b.age += dt; b.rot = (b.rot || 0) + b.vx * dt / Math.max(6, 9 * s);
  b.vy += 2000 * s * dt; b.x += b.vx * dt; b.y += b.vy * dt;
  const r = 9 * s;
  if (b.y > floorY() - r) { b.y = floorY() - r; if (Math.abs(b.vy) > 140) b.vy *= -0.62; else b.vy = 0; b.vx *= 0.88; }
  if (b.x < L.wa.x + r) { b.x = L.wa.x + r; b.vx *= -0.7; }
  if (b.x > L.wa.x + L.wa.w - r) { b.x = L.wa.x + L.wa.w - r; b.vx *= -0.7; }
  if (b.y >= floorY() - r - 0.5) b.vx *= Math.pow(0.55, dt);
  if (b.age > 45) world.ball = null;
}
function drawBall(dirty) { // a ball of yarn: wound strands + a loose tail string
  const b = world.ball; if (!b) return; const s = S.size; const r = 10 * s;
  const alpha = clamp((45 - b.age) / 2, 0, 1);
  ctx.save(); ctx.globalAlpha = alpha;
  ctx.fillStyle = 'rgba(0,0,0,.15)'; ctx.beginPath(); ctx.ellipse(b.x, floorY() + 1, 9 * s, 3 * s, 0, 0, 7); ctx.fill();
  // loose tail string trailing behind the roll direction
  const tailDir = b.vx >= 0 ? -1 : 1, wag = Math.sin(performance.now() / 160) * 3 * s;
  ctx.strokeStyle = '#c94f6d'; ctx.lineWidth = Math.max(1.4, 1.8 * s); ctx.lineCap = 'round';
  ctx.beginPath(); ctx.moveTo(b.x + tailDir * r * 0.7, b.y + r * 0.55);
  ctx.quadraticCurveTo(b.x + tailDir * r * 1.9, b.y + r * 0.9 + wag, b.x + tailDir * r * 2.7, Math.min(floorY() - 1, b.y + r * 1.15) + wag * 0.5); ctx.stroke();
  ctx.translate(b.x, b.y); ctx.rotate(b.rot || 0);
  const grad = ctx.createRadialGradient(-r * 0.35, -r * 0.4, r * 0.15, 0, 0, r);
  grad.addColorStop(0, '#ff9db4'); grad.addColorStop(0.6, '#e86a8a'); grad.addColorStop(1, '#c94f6d');
  ctx.fillStyle = grad; ctx.beginPath(); ctx.arc(0, 0, r, 0, 7); ctx.fill();
  ctx.save(); ctx.beginPath(); ctx.arc(0, 0, r, 0, 7); ctx.clip(); // wound strands
  ctx.lineWidth = Math.max(1.1, 1.5 * s);
  for (let i = -3; i <= 3; i++) {
    ctx.strokeStyle = i % 2 ? 'rgba(160,45,75,.55)' : 'rgba(255,205,218,.65)';
    ctx.beginPath(); ctx.ellipse(0, i * r * 0.3, r * 1.05, r * 0.42, i * 0.22, 0, 7); ctx.stroke();
    ctx.beginPath(); ctx.ellipse(i * r * 0.3, 0, r * 0.42, r * 1.05, -i * 0.18, 0, 7); ctx.stroke();
  }
  ctx.restore();
  ctx.strokeStyle = 'rgba(120,30,55,.7)'; ctx.lineWidth = Math.max(1, 1.3 * s);
  ctx.beginPath(); ctx.arc(0, 0, r - 0.5, 0, 7); ctx.stroke();
  ctx.restore();
  dirty.push({ x: b.x - 46 * s, y: b.y - 30 * s, w: 92 * s, h: 70 * s });
  dirty.push({ x: b.x - 46 * s, y: floorY() - 12, w: 92 * s, h: 24 });
}


// ---------------- energy battery (iPhone style) ----------------
function battColor(v) { return v <= 20 ? '#ff5b5b' : v <= 50 ? '#ffc94a' : v <= 80 ? '#e9e9ec' : '#36c75a'; }
function drawBattery(cx, cy, v, charging, k) { // cx,cy = centre of the body
  v = Math.round(clamp(v, 0, 100));
  const w = 38 * k, h = 18 * k, r = 5 * k, x = Math.round(cx - w / 2), y = Math.round(cy - h / 2), b = Math.max(1.5, 2 * k);
  ctx.save();
  ctx.fillStyle = 'rgba(0,0,0,.18)'; ctx.beginPath(); ctx.roundRect(x + 1, y + 2, w, h, r); ctx.fill(); // soft drop shadow
  ctx.fillStyle = '#a3a3a8'; ctx.beginPath(); ctx.roundRect(x, y, w, h, r); ctx.fill();               // outer rim
  ctx.fillStyle = '#a3a3a8'; ctx.beginPath(); ctx.roundRect(x + w + 1 * k, y + h * 0.3, 3 * k, h * 0.4, 1.5 * k); ctx.fill(); // nub
  const ix = x + b, iy = y + b, iw = w - 2 * b, ih = h - 2 * b;
  ctx.fillStyle = '#bdbdc2'; ctx.beginPath(); ctx.roundRect(ix, iy, iw, ih, r - b / 2); ctx.fill();   // empty part
  ctx.save(); ctx.beginPath(); ctx.roundRect(ix, iy, iw, ih, r - b / 2); ctx.clip();
  ctx.fillStyle = battColor(v); ctx.fillRect(ix, iy, Math.max(v > 0 ? 2 : 0, iw * v / 100), ih); ctx.restore();
  ctx.fillStyle = '#1f1f22'; ctx.font = `600 ${Math.round(11 * k)}px -apple-system, "Segoe UI", Helvetica, Arial, sans-serif`;
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText(v + '%', x + w / 2, y + h / 2 + 0.5 * k);
  if (charging) { // little lightning bolt on the left while she sleeps
    const bx = x - 7 * k, by = y + h / 2; ctx.fillStyle = '#ffd60a'; ctx.strokeStyle = '#5a4a00'; ctx.lineWidth = 1;
    ctx.beginPath(); ctx.moveTo(bx + 1.5 * k, by - 7 * k); ctx.lineTo(bx - 3 * k, by + 1 * k); ctx.lineTo(bx, by + 1 * k); ctx.lineTo(bx - 1.5 * k, by + 7 * k);
    ctx.lineTo(bx + 3 * k, by - 1 * k); ctx.lineTo(bx, by - 1 * k); ctx.closePath(); ctx.fill(); ctx.stroke();
  }
  ctx.restore();
  return { x: x - 14 * k, y: y - 4, w: w + 24 * k, h: h + 10 };
}
function battHTML(v, charging) {
  v = Math.round(clamp(v, 0, 100));
  return `<span class="batt">${charging ? '<span class="bolt">⚡</span>' : ''}<span class="bb"><span class="bf" style="width:${v}%;background:${battColor(v)}"></span><span class="bt">${v}%</span></span><span class="bn"></span></span>`;
}


// ---------------- sounds (synthesised with Web Audio, no sound files) ----------------
// A meow is a buzzy voice whose pitch rises then falls, shaped by two moving "mouth" formants: mi-a-ow.
const voiceRate = cat => clamp(0.9 + 0.2 * ((cat && cat.traits && cat.traits.vocal) || 1), 0.8, 1.25); // chattier breeds sound a little higher
let AC = null, master = null;
function audioOn() {
  const vol = (S.sound === 'off' || quietNow()) ? 0 : S.sound === 'normal' ? 0.7 : 0.35;
  if (!vol) return false;
  if (!AC) { try { AC = new AudioContext(); master = AC.createGain(); master.connect(AC.destination); } catch (e) { return false; } }
  if (AC.state === 'suspended' && !(AC instanceof OfflineAudioContext)) AC.resume().catch(() => {});
  master.gain.value = vol; if (typeof loadClips === 'function') loadClips(); return true;
}
let noiseBuf = null;
function noise() {
  if (!noiseBuf) { noiseBuf = AC.createBuffer(1, AC.sampleRate * 2, AC.sampleRate); const d = noiseBuf.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1; }
  const n = AC.createBufferSource(); n.buffer = noiseBuf; n.loop = true; return n;
}
function pan(x) { const p = AC.createStereoPanner ? AC.createStereoPanner() : null; if (p) { p.pan.value = clamp((x / Math.max(1, L.w)) * 2 - 1, -0.8, 0.8); p.connect(master); } return p || master; }
function vocal(cat, { dur = 0.6, f = [520, 760, 430], f1 = [500, 950, 520], f2 = [1900, 1500, 1050], trill = 0, gain = 0.5, at = 0, vibDepth = 9 }) {
  const t0 = AC.currentTime + 0.01 + at, k = voiceRate(cat), out = pan(cat.x);
  const src = AC.createOscillator(); src.type = 'sawtooth';
  const vib = AC.createOscillator(); vib.frequency.value = 6 + Math.random() * 2; const vg = AC.createGain(); vg.gain.value = vibDepth * k; vib.connect(vg); vg.connect(src.frequency);
  const pts = (param, arr, mul = 1) => { param.setValueAtTime(arr[0] * mul, t0); param.linearRampToValueAtTime(arr[1] * mul, t0 + dur * 0.35); param.linearRampToValueAtTime(arr[2] * mul, t0 + dur); };
  const jit = 0.92 + Math.random() * 0.16; pts(src.frequency, f, k * jit);
  const env = AC.createGain(); env.gain.setValueAtTime(0.0001, t0); env.gain.exponentialRampToValueAtTime(gain, t0 + 0.05); env.gain.setValueAtTime(gain, t0 + dur * 0.7); env.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
  const mix = AC.createGain(); mix.gain.value = 3;
  for (const [arr, q, g] of [[f1, 6, 1], [f2, 9, 0.55]]) { const bp = AC.createBiquadFilter(); bp.type = 'bandpass'; bp.Q.value = q; pts(bp.frequency, arr, Math.sqrt(k)); const gg = AC.createGain(); gg.gain.value = g; src.connect(bp); bp.connect(gg); gg.connect(mix); }
  let am = null;
  if (trill) { am = AC.createOscillator(); am.frequency.value = trill; const ag = AC.createGain(); ag.gain.value = 0.5; const base = AC.createGain(); base.gain.value = 0.5; am.connect(ag); ag.connect(base.gain); mix.connect(base); base.connect(env); }
  else mix.connect(env);
  env.connect(out);
  src.start(t0); vib.start(t0); if (am) am.start(t0); const end = t0 + dur + 0.05; src.stop(end); vib.stop(end); if (am) am.stop(end);
}
function purrSound(cat, dur = 2) {
  const t0 = AC.currentTime + 0.01, out = pan(cat.x);
  const n = noise(); const lp = AC.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 380;
  const env = AC.createGain(); env.gain.value = 0;
  const lfo = AC.createOscillator(); lfo.frequency.value = 24 + (voiceRate(cat)) * 2; const lg = AC.createGain(); lg.gain.value = 0.35; lfo.connect(lg); lg.connect(env.gain);
  const fade = AC.createGain(); fade.gain.setValueAtTime(0.0001, t0); fade.gain.exponentialRampToValueAtTime(1, t0 + 0.3); fade.gain.setValueAtTime(1, t0 + dur - 0.4); fade.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
  const boost = AC.createGain(); boost.gain.value = 4; n.connect(lp); lp.connect(boost); boost.connect(env); env.connect(fade); fade.connect(out);
  n.start(t0); lfo.start(t0); n.stop(t0 + dur + 0.05); lfo.stop(t0 + dur + 0.05);
}
function chatterSound(cat) { // the "ek-ek-ek" cats make at birds (or red dots)
  const k = voiceRate(cat), n = 4 + Math.floor(Math.random() * 4);
  for (let i = 0; i < n; i++) { vocal(cat, { dur: 0.07, f: [900, 1000, 850], f1: [900, 1200, 900], f2: [2400, 2500, 2300], gain: 0.3, at: i * rnd(0.085, 0.11) }); }
}
function growlSound(cat) {
  const t0 = AC.currentTime + 0.01, out = pan(cat.x), dur = 0.9, k = voiceRate(cat);
  const o = AC.createOscillator(); o.type = 'sawtooth'; o.frequency.setValueAtTime(110 * k, t0); o.frequency.linearRampToValueAtTime(140 * k, t0 + dur);
  const am = AC.createOscillator(); am.frequency.value = 32; const ag = AC.createGain(); ag.gain.value = 0.4;
  const lp = AC.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 700;
  const env = AC.createGain(); env.gain.setValueAtTime(0.0001, t0); env.gain.exponentialRampToValueAtTime(0.45, t0 + 0.08); env.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
  const g = AC.createGain(); g.gain.value = 0.6; am.connect(ag); ag.connect(g.gain);
  o.connect(lp); lp.connect(g); g.connect(env); env.connect(out); o.start(t0); am.start(t0); o.stop(t0 + dur + 0.05); am.stop(t0 + dur + 0.05);
}
function hissSound(cat) {
  const t0 = AC.currentTime + 0.01, out = pan(cat.x), dur = 0.75;
  const n = noise(); const hp = AC.createBiquadFilter(); hp.type = 'highpass'; hp.frequency.value = 2600;
  const env = AC.createGain(); env.gain.setValueAtTime(0.0001, t0); env.gain.exponentialRampToValueAtTime(0.35, t0 + 0.04); env.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
  n.connect(hp); hp.connect(env); env.connect(out); n.start(t0); n.stop(t0 + dur + 0.05);
}
// Real recordings (Wikimedia Commons, see assets/sounds/CREDITS.md). Each kind has a few takes so it never sounds
// like the same clip on repeat; Mina plays them a little higher (she's the smaller voice). Anything without a recording,
// or a clip that hasn't loaded yet, falls back to the synthesised voice below. Playback pitch follows the breed's vocal trait.
const CLIPS = {
  meow: ['meow1', 'meow2', 'meow3', 'meow4', 'meow5', 'meow6', 'meow7', 'meow8', 'meow9', 'meow10', 'meow11', 'meow12'],
  mew: ['mew1', 'mew2', 'mew3', 'mew4', 'meow12', 'meow4'],
  mrrp: ['mrrp1'], chirp: ['mrrp1', 'mew1', 'mew3'],
  feed: ['feed2', 'meow8', 'meow3', 'meow5'], yowl: ['yowl1', 'yowl2', 'yowl5', 'feed2'],
  purr: ['purr1', 'purr4', 'purr5'], hiss: ['hiss1'],
};
const CLIP_GAIN = { purr: 0.75, hiss: 0.8, yowl: 0.85 };
const clipBuf = {}; let clipsAsked = false; const lastClip = {};
function loadClips() {
  if (clipsAsked || !AC || AC instanceof OfflineAudioContext) return; clipsAsked = true;
  for (const name of new Set(Object.values(CLIPS).flat())) {
    const x = new XMLHttpRequest(); x.open('GET', `../assets/sounds/${name}.ogg`); x.responseType = 'arraybuffer';
    x.onload = () => { if (x.response && x.response.byteLength) AC.decodeAudioData(x.response).then(b => { clipBuf[name] = b; }).catch(e => console.warn('clip decode', name, e && e.message)); };
    x.onerror = () => console.warn('clip load failed', name); x.send();
  }
}
function playClip(cat, kind, opts = {}) {
  const list = (CLIPS[kind] || []).filter(n => clipBuf[n]); if (!list.length) return false;
  let name = pick(list); if (list.length > 1 && name === lastClip[kind]) name = pick(list.filter(n => n !== lastClip[kind])); lastClip[kind] = name;
  const buf = clipBuf[name], t0 = AC.currentTime + 0.01 + (opts.at || 0);
  const src = AC.createBufferSource(); src.buffer = buf;
  src.playbackRate.value = voiceRate(cat) * rnd(0.95, 1.05) * (opts.rate || 1); // breed voice + small natural variation
  const g = AC.createGain(); const vol = (CLIP_GAIN[kind] || 1) * (opts.gain || 1); g.gain.value = vol;
  src.connect(g); g.connect(pan(cat.x));
  if (opts.dur && opts.dur < buf.duration) { g.gain.setValueAtTime(vol, t0 + opts.dur - 0.35); g.gain.linearRampToValueAtTime(0.0001, t0 + opts.dur); src.start(t0, 0, opts.dur + 0.05); }
  else src.start(t0);
  return true;
}
const lastSound = new Map();
function sound(cat, kind) {
  if (!cat || !audioOn()) return;
  const now = performance.now(); if (now - (lastSound.get(cat) || 0) < (kind === 'purr' ? 2500 : 700)) return; lastSound.set(cat, now);
  try {
    loadClips();
    if (kind === 'purr' ? playClip(cat, 'purr', { dur: rnd(1.8, 3.2) }) : kind === 'chirp' ? playClip(cat, 'chirp', { rate: 1.15, gain: 0.8 }) : playClip(cat, kind)) return;
    if (kind === 'meow') vocal(cat, { dur: rnd(0.5, 0.75) });
    else if (kind === 'mew') vocal(cat, { dur: rnd(0.22, 0.32), f: [700, 880, 640], f1: [700, 1000, 800], f2: [2100, 1900, 1700], gain: 0.4 });
    else if (kind === 'mrrp') vocal(cat, { dur: 0.32, f: [380, 560, 600], f1: [450, 700, 800], f2: [1500, 1700, 1800], trill: 28, gain: 0.45 });
    else if (kind === 'chirp') vocal(cat, { dur: 0.16, f: [800, 1100, 950], f1: [800, 1100, 900], f2: [2200, 2300, 2100], gain: 0.35 });
    else if (kind === 'yawn') vocal(cat, { dur: 1.0, f: [420, 520, 300], f1: [600, 900, 400], f2: [1600, 1300, 900], gain: 0.3 });
    else if (kind === 'feed') vocal(cat, { dur: 0.9, f: [480, 820, 420], f1: [450, 1000, 500], f2: [2000, 1500, 1000], gain: 0.55 }); // the long, demanding one
    else if (kind === 'yowl') vocal(cat, { dur: rnd(1.4, 1.9), f: [330, 640, 360], f1: [400, 1000, 450], f2: [1500, 1300, 900], gain: 0.45, vibDepth: 28 });
    else if (kind === 'chatter') chatterSound(cat);
    else if (kind === 'growl') growlSound(cat);
    else if (kind === 'purr') purrSound(cat, rnd(1.6, 2.6));
    else if (kind === 'hiss') hissSound(cat);
  } catch (e) { console.warn("sound failed", kind, e && e.message); } // audio is a nice-to-have
}
function soundForText(t) {
  t = t.toLowerCase();
  if (/hss|enough/.test(t)) return 'hiss';
  if (/rawr|grr/.test(t)) return 'growl';
  if (/ek-ek/.test(t)) return 'chatter';
  if (/mrrrow|maoww|yowl/.test(t)) return 'yowl';
  if (/prr/.test(t)) return 'purr';
  if (/mrr|hey/.test(t)) return 'mrrp';
  if (/yawn|sleepy|zzz/.test(t)) return 'yawn';
  if (/feed|food|water|thirsty|dinner/.test(t)) return 'feed';
  if (/!!!|nyoom|zoom|slurp/.test(t)) return 'chirp';
  if (/tag|got|en garde/.test(t)) return 'mew';
  return Math.random() < 0.6 ? 'meow' : 'mew';
}

// ---------------- toys & food ----------------
const BOWL = ['..cccccccccc..', '.cddddddddddc.', 'aaaaaaaaaaaaaa', 'abbbbbbbbbbbba', '.abbbbbbbbbba.', '..aaaaaaaaaa..'];
const BOWLPAL = { a: '#3d5fa8', b: '#6f93d9', c: '#9a6234', d: '#c98a4c' };
const FISH = ['..a....aa.', '.aba..abba', 'abbbaabbca', 'abbbbbbbba', 'abbbaabbca', '.aba..abba', '..a....aa.'];
const FISHPAL = { a: '#5a4030', b: '#f0a060', c: '#ffffff' };
const MOUSE = ['.......bb...', '......bppb..', '...aaaaaabb.', '..aaaaaaaaae', 'caaaaaaaaaa.', '.c.d...d....'];
const MOUSEPAL = { a: '#9a9aa6', b: '#c7c7d1', p: '#f2a7b8', c: '#d58a9a', d: '#55555f', e: '#222' };
const WATERPAL = { a: '#3d5fa8', b: '#6f93d9', c: '#7fd0ff', d: '#c2ecff' };
const FEATHER = ['....a', '...ab', '..abb', '.abbc', 'abbc.', 'abc..', 'ac...', 'c....'];
const FEATHERPAL = { a: '#5b3f8c', b: '#a77be0', c: '#e9d8ff' };

function spawnBowl(kind = 'food') {
  // Up to two bowls of each kind, so cats can each have their own.
  const keys = kind === 'water' ? ['water', 'water2'] : ['bowl', 'bowl2'];
  const key = keys.find(k => !world[k]) || keys[0];
  const others = [world.bowl, world.bowl2, world.water, world.water2].filter(Boolean);
  const c = world.cats[0];
  const x = cursor.inside ? clamp(cursor.x, minX() + 60, maxX() - 60) : (c ? clamp(c.x + 160 * S.size, minX() + 60, maxX() - 60) : L.wa.x + L.wa.w / 2);
  let bx = x;
  for (const o of others) if (Math.abs(o.x - bx) < 150 * S.size) bx = clamp(o.x + (o.x > (minX() + maxX()) / 2 ? -1 : 1) * 170 * S.size, minX() + 60, maxX() - 60);
  const b = world[key] = { kind, x: bx, y: floorY(), food: 100, users: [], emptyT: -1 };
  const all = bowlsOf(kind);
  world.cats.forEach((cat, i) => {
    if (cat.held) return;
    const mine = all[i % all.length];
    if (!mine.users.includes(cat)) mine.users.push(cat);
    cat.interrupt(function* () { if (this.y < floorY() - 4) yield* this.comeDown(); if (this.sleeping) yield* this.wakeUp(); say(this, kind === 'water' ? (i ? 'slurp' : 'water!') : (i ? 'mew!' : 'dinner!')); if (i) yield* this.wait(0.4); yield* this.eatFrom(mine); }, 2);
  });
}
function dropTreat(forCat) {
  const c = forCat || pick(world.cats);
  const x = cursor.inside && !forCat ? clamp(cursor.x, minX(), maxX()) : clamp((c ? c.x : L.wa.x + L.wa.w / 2) + rnd(-120, 120) * S.size, minX(), maxX());
  const y = cursor.inside && !forCat ? Math.min(cursor.y, floorY() - 60) : floorY() - rnd(260, 380) * S.size;
  const tr = { x, y, vy: 0, landed: false, age: 0, by: null, shape: pick(['fish', 'fish', 'star', 'heart']), col: pick(TREAT_COLS), rot: rnd(-0.5, 0.5), vr: rnd(-2.2, 2.2) };
  world.treats.push(tr);
  // the closest awake cat wants it most, the other one comes too
  const cats = [...world.cats].filter(k => !k.held).sort((a, b) => Math.abs(a.x - x) - Math.abs(b.x - x));
  cats.forEach((k, i) => { if (forCat && k !== forCat) return; k.interrupt(function* () { if (this.y < floorY() - 4) yield* this.comeDown(); if (this.sleeping) yield* this.wakeUp(); if (i) yield* this.wait(0.3); yield* this.getTreat(tr); }, 2); });
}
function startLaser(kind = 'laser') {
  const x = cursor.inside ? clamp(cursor.x, minX(), maxX()) : L.wa.x + L.wa.w / 2;
  world.laser = { kind, x, y: kind === 'mouse' ? floorY() - 2 : floorY() - 40, tx: x, ty: floorY() - 10, pause: 0.6, until: performance.now() + (kind === 'mouse' ? 30000 : 22000), flee: false, dir: 1, trail: [] };
  world.cats.forEach(c => c.interrupt(function* () { if (this.y < floorY() - 4) yield* this.comeDown(); if (this.sleeping) yield* this.wakeUp(); yield* this.chaseLaser(world.laser); }, 2));
}
function startFeather() {
  world.feather = { until: performance.now() + 25000 };
  world.cats.forEach((c, i) => c.interrupt(function* () { if (this.y < floorY() - 4) yield* this.comeDown(); if (this.sleeping) yield* this.wakeUp(); yield* this.wait(i * 0.5); yield* this.chase(24, 'after the feather'); }, 2));
}
function updateToys(dt) {
  const s = S.size, now = performance.now();
  for (const tr of world.treats) {
    tr.age += dt;
    if (!tr.landed) { tr.vy += 1600 * s * dt; tr.y += tr.vy * dt; tr.rot = (tr.rot || 0) + (tr.vr || 0) * dt; if (tr.y >= floorY() - 6 * s) { tr.y = floorY() - 6 * s; tr.landed = true; tr.rot = Math.round(tr.rot / Math.PI) * Math.PI + rnd(-0.15, 0.15); spawnDust(tr.x, floorY(), s * 0.6); } }
  }
  world.treats = world.treats.filter(t => t.age < 40);
  for (const key of ['bowl', 'bowl2', 'water', 'water2']) { const b = world[key]; if (b && b.food <= 0) { b.emptyT = (b.emptyT < 0 ? 0 : b.emptyT) + dt; if (b.emptyT > 8) world[key] = null; } }
  const lz = world.laser;
  if (lz) {
    if (now > lz.until) { world.laser = null; }
    else {
      const d = Math.hypot(lz.tx - lz.x, lz.ty - lz.y);
      const ground = lz.kind === 'mouse'; const hi = () => ground ? 2 : (Math.random() < 0.3 ? rnd(60, 220) * s : rnd(2, 20));
      if (lz.flee) { lz.flee = false; lz.pause = 0; lz.tx = clamp(lz.x + pick([-1, 1]) * rnd(220, 500) * s, minX(), maxX()); lz.ty = floorY() - hi(); }
      if (d < 4) { lz.pause -= dt; if (lz.pause <= 0) { lz.pause = rnd(0.2, 1.4); lz.tx = clamp(lz.x + rnd(-450, 450) * s, minX(), maxX()); lz.ty = floorY() - hi(); } }
      else { if (Math.abs(lz.tx - lz.x) > 1) lz.dir = sgn(lz.tx - lz.x); const sp = Math.min(d, (ground ? (d > 200 ? 520 : 380) : (d > 200 ? 1300 : 700)) * s * dt); lz.x += (lz.tx - lz.x) / d * sp; lz.y += (lz.ty - lz.y) / d * sp; }
      if (lz.kind !== 'mouse') { // fading trail behind the glowing dot
        lz.trail = lz.trail || []; lz.trail.push({ x: lz.x, y: lz.y, t: now });
        while (lz.trail.length && now - lz.trail[0].t > 260) lz.trail.shift();
        if (lz.trail.length > 28) lz.trail.splice(0, lz.trail.length - 28);
      }
    }
  }
  if (world.feather && now > world.feather.until) world.feather = null;
  if (world.box && now > world.box.until && !world.box.cat) world.box = null;
  if (world.scratch && now > world.scratch.until) world.scratch = null;
  updateGame(dt);
}
// Food: a cream, speckled ceramic bowl with cat ears, tilted forward on a little pedestal (like Marius's photo).
// Water: a small pet fountain - white base, frosted blue tank, steel top and a spout with running water.
// Both are drawn with paths so they scale smoothly; the food heap / water level follow how much is left.
function seeded(b, n) { if (!b.seed || b.seed.length < n) { b.seed = []; for (let i = 0; i < n; i++) b.seed.push([Math.random(), Math.random(), Math.random()]); } return b.seed; }
function speckle(b, x, y, w, h, n, s, col) {
  const sd = seeded(b, 140); ctx.fillStyle = col;
  for (let i = 0; i < n; i++) { const [a, c, d] = sd[(i + 60) % sd.length]; ctx.globalAlpha *= 1; ctx.beginPath(); ctx.arc(x + a * w, y + c * h, (0.35 + d * 0.45) * s, 0, Math.PI * 2); ctx.fill(); }
}
function drawBowl(b, s) {
  const alpha = b.emptyT > 5 ? clamp((8 - b.emptyT) / 3, 0, 1) : 1;
  ctx.save(); ctx.globalAlpha = alpha;
  const r = b.kind === 'water' ? drawFountain(b, s) : drawFoodBowl(b, s);
  ctx.restore(); return r;
}
function drawFoodBowl(b, s) {
  const cx = b.x, bot = objY(b) + 1, lvl = clamp(b.food / 100, 0, 1);
  const pT = bot - 11 * s, oy = bot - 36 * s, rx = 31 * s, ry = 10.5 * s; // pedestal top, opening centre, opening radii
  ctx.fillStyle = 'rgba(0,0,0,.2)'; ctx.beginPath(); ctx.ellipse(cx, bot - 1, 24 * s, 3.6 * s, 0, 0, Math.PI * 2); ctx.fill(); // shadow
  const cream = (x0, x1) => { const g = ctx.createLinearGradient(x0, 0, x1, 0); g.addColorStop(0, '#d9cfbf'); g.addColorStop(0.3, '#f6f1e8'); g.addColorStop(0.55, '#efe8dc'); g.addColorStop(1, '#cfc4b2'); return g; };
  // pedestal
  const ped = () => { ctx.beginPath(); ctx.moveTo(cx - 13 * s, pT); ctx.bezierCurveTo(cx - 15 * s, bot - 6 * s, cx - 20 * s, bot - 3 * s, cx - 20 * s, bot - 1.5 * s); ctx.ellipse(cx, bot - 1.5 * s, 20 * s, 2.2 * s, 0, Math.PI, 0, true); ctx.bezierCurveTo(cx + 20 * s, bot - 3 * s, cx + 15 * s, bot - 6 * s, cx + 13 * s, pT); ctx.closePath(); };
  ctx.fillStyle = cream(cx - 20 * s, cx + 20 * s); ped(); ctx.fill(); ctx.strokeStyle = 'rgba(90,75,55,.28)'; ctx.lineWidth = 0.8; ctx.stroke();
  ctx.save(); ped(); ctx.clip(); speckle(b, cx - 20 * s, pT, 40 * s, 11 * s, 18, s, 'rgba(150,130,105,.35)'); ctx.restore();
  // inside of the bowl: back wall with two ears, seen through the tilted opening
  const back = () => {
    ctx.beginPath(); ctx.moveTo(cx - rx, oy);
    ctx.bezierCurveTo(cx - rx, oy - 7 * s, cx - 29 * s, oy - 13 * s, cx - 26 * s, oy - 17 * s); // left cheek up to the ear
    ctx.quadraticCurveTo(cx - 24 * s, oy - 25 * s, cx - 20 * s, oy - 27 * s); // ear tip
    ctx.quadraticCurveTo(cx - 15 * s, oy - 22 * s, cx - 11 * s, oy - 19.5 * s);
    ctx.quadraticCurveTo(cx, oy - 22.5 * s, cx + 11 * s, oy - 19.5 * s); // top of the head
    ctx.quadraticCurveTo(cx + 15 * s, oy - 22 * s, cx + 20 * s, oy - 27 * s);
    ctx.quadraticCurveTo(cx + 24 * s, oy - 25 * s, cx + 26 * s, oy - 17 * s);
    ctx.bezierCurveTo(cx + 29 * s, oy - 13 * s, cx + rx, oy - 7 * s, cx + rx, oy);
    ctx.ellipse(cx, oy, rx, ry, 0, 0, Math.PI, false); ctx.closePath();
  };
  const ig = ctx.createLinearGradient(0, oy - 27 * s, 0, oy + ry); ig.addColorStop(0, '#fbf8f2'); ig.addColorStop(0.55, '#e9e1d4'); ig.addColorStop(1, '#d2c7b5');
  ctx.fillStyle = ig; back(); ctx.fill(); ctx.strokeStyle = 'rgba(90,75,55,.3)'; ctx.lineWidth = 0.9; ctx.stroke();
  ctx.save(); back(); ctx.clip();
  speckle(b, cx - rx, oy - 27 * s, rx * 2, 27 * s + ry, 40, s, 'rgba(150,130,105,.28)');
  ctx.fillStyle = 'rgba(120,100,75,.16)'; ctx.beginPath(); ctx.ellipse(cx, oy + 3 * s, 22 * s, 7 * s, 0, 0, Math.PI * 2); ctx.fill(); // shadowed bottom
  if (lvl > 0) { // kibble: little brown hearts heaped at the front of the tilted bowl
    const sd = seeded(b, 140), n = Math.round(34 * lvl), cols = ['#7a4a22', '#8e5a2c', '#6a3e1c', '#9c6633', '#a8723c'];
    for (let i = 0; i < n; i++) {
      const [a, c, d] = sd[i]; const ang = a * Math.PI * 2, rr = Math.sqrt(c);
      const kx = cx + Math.cos(ang) * 17 * s * rr, ky = oy + 3 * s + Math.sin(ang) * 5 * s * rr - (1 - rr) * 4 * s * lvl;
      ctx.save(); ctx.translate(kx, ky); ctx.rotate((d - 0.5) * 1.6); ctx.fillStyle = cols[Math.floor(d * cols.length)];
      const k = 2.1 * s; ctx.beginPath(); ctx.moveTo(0, k * 0.9); ctx.bezierCurveTo(-k * 1.3, 0, -k * 0.8, -k * 1.1, 0, -k * 0.45); ctx.bezierCurveTo(k * 0.8, -k * 1.1, k * 1.3, 0, 0, k * 0.9); ctx.fill();
      ctx.fillStyle = 'rgba(255,225,180,.35)'; ctx.beginPath(); ctx.arc(-k * 0.35, -k * 0.35, k * 0.28, 0, Math.PI * 2); ctx.fill(); ctx.restore();
    }
  }
  ctx.restore();
  // outside of the bowl, below the front rim
  const front = () => { ctx.beginPath(); ctx.moveTo(cx - rx, oy); ctx.ellipse(cx, oy, rx, ry, 0, Math.PI, 0, true); ctx.bezierCurveTo(cx + rx, oy + 18 * s, cx + 17 * s, pT - 1 * s, cx + 12 * s, pT + 0.5 * s); ctx.lineTo(cx - 12 * s, pT + 0.5 * s); ctx.bezierCurveTo(cx - 17 * s, pT - 1 * s, cx - rx, oy + 18 * s, cx - rx, oy); ctx.closePath(); };
  ctx.fillStyle = cream(cx - rx, cx + rx); front(); ctx.fill(); ctx.strokeStyle = 'rgba(90,75,55,.3)'; ctx.stroke();
  ctx.save(); front(); ctx.clip(); speckle(b, cx - rx, oy, rx * 2, pT - oy, 34, s, 'rgba(150,130,105,.32)');
  ctx.fillStyle = 'rgba(255,255,255,.35)'; ctx.beginPath(); ctx.ellipse(cx - 13 * s, oy + 9 * s, 7 * s, 3 * s, -0.3, 0, Math.PI * 2); ctx.fill(); ctx.restore(); // glaze shine
  ctx.strokeStyle = 'rgba(255,255,255,.9)'; ctx.lineWidth = 1.4 * s; ctx.beginPath(); ctx.ellipse(cx, oy, rx - 0.8 * s, ry - 0.8 * s, 0, Math.PI * 0.08, Math.PI * 0.92); ctx.stroke(); // rounded rim
  return { x: cx - rx - 8, y: oy - 30 * s, w: rx * 2 + 16, h: bot - oy + 34 * s };
}
function drawFountain(b, s) {
  const cx = b.x, bot = objY(b) + 1, lvl = clamp(b.food / 100, 0, 1), t = performance.now() / 1000;
  const W = 34 * s, top = bot - 34 * s, ry = 6 * s, baseH = 8 * s, rad = 9 * s;
  ctx.fillStyle = 'rgba(0,0,0,.2)'; ctx.beginPath(); ctx.ellipse(cx, bot - 1, W * 1.02, 4 * s, 0, 0, Math.PI * 2); ctx.fill();
  const body = () => { ctx.beginPath(); ctx.moveTo(cx - W, top); ctx.lineTo(cx - W, bot - rad); ctx.quadraticCurveTo(cx - W, bot - 1, cx - W + rad, bot - 1); ctx.lineTo(cx + W - rad, bot - 1); ctx.quadraticCurveTo(cx + W, bot - 1, cx + W, bot - rad); ctx.lineTo(cx + W, top); ctx.ellipse(cx, top, W, ry, 0, 0, Math.PI, false); ctx.closePath(); };
  // frosted blue tank
  const tg = ctx.createLinearGradient(cx - W, 0, cx + W, 0); tg.addColorStop(0, '#9fb9c4'); tg.addColorStop(0.3, '#dbe8ec'); tg.addColorStop(0.6, '#c3d7de'); tg.addColorStop(1, '#8eaab6');
  ctx.fillStyle = tg; body(); ctx.fill();
  ctx.save(); body(); ctx.clip();
  const wl = (bot - baseH) - (bot - baseH - top - ry) * (0.15 + 0.75 * lvl); // water line inside the tank
  ctx.fillStyle = 'rgba(70,140,175,.22)'; ctx.fillRect(cx - W, wl, W * 2, bot - wl);
  ctx.fillStyle = 'rgba(255,255,255,.5)'; ctx.fillRect(cx - W * 0.62, top + ry, 4 * s, bot - top - baseH - ry - 2 * s); // glossy streak
  // white base
  const bg = ctx.createLinearGradient(cx - W, 0, cx + W, 0); bg.addColorStop(0, '#d8dadb'); bg.addColorStop(0.35, '#fbfbfa'); bg.addColorStop(1, '#cfd2d3');
  ctx.fillStyle = bg; ctx.beginPath(); ctx.moveTo(cx - W, bot - baseH); ctx.quadraticCurveTo(cx, bot - baseH + 3.5 * s, cx + W, bot - baseH); ctx.lineTo(cx + W, bot); ctx.lineTo(cx - W, bot); ctx.fill();
  ctx.restore();
  ctx.strokeStyle = 'rgba(40,60,70,.3)'; ctx.lineWidth = 0.9; body(); ctx.stroke();
  ctx.strokeStyle = '#3fa7a6'; ctx.lineWidth = 1.1 * s; ctx.beginPath(); ctx.ellipse(cx, top + 2.4 * s, W - 0.3 * s, ry, 0, 0.05, Math.PI - 0.05); ctx.stroke(); // thin teal band under the lid
  // steel lid with water on it
  const sg = ctx.createLinearGradient(cx - W, 0, cx + W, 0); sg.addColorStop(0, '#8d949a'); sg.addColorStop(0.3, '#eef1f3'); sg.addColorStop(0.55, '#b9c0c6'); sg.addColorStop(1, '#7d858c');
  ctx.fillStyle = sg; ctx.beginPath(); ctx.ellipse(cx, top, W, ry, 0, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = 'rgba(60,70,80,.45)'; ctx.lineWidth = 0.9; ctx.stroke();
  const iw = W - 3 * s, ih = ry - 1.6 * s;
  const wg = ctx.createLinearGradient(0, top - ih, 0, top + ih); wg.addColorStop(0, lvl > 0 ? '#b8d4df' : '#9aa3aa'); wg.addColorStop(1, lvl > 0 ? '#7fa9bd' : '#6f787f');
  ctx.fillStyle = wg; ctx.beginPath(); ctx.ellipse(cx, top + 0.4 * s, iw, ih, 0, 0, Math.PI * 2); ctx.fill();
  const spX = cx - 13 * s, spTop = top - 22 * s, landX = spX + 9 * s, landY = top + 0.5 * s;
  if (lvl > 0) { // ripples where the stream lands
    for (let i = 0; i < 2; i++) { const rp = (t * 0.9 + i * 0.5) % 1; ctx.strokeStyle = `rgba(255,255,255,${0.7 * (1 - rp)})`; ctx.lineWidth = 0.9; ctx.beginPath(); ctx.ellipse(landX, landY, (2 + 9 * rp) * s, (0.8 + 2.6 * rp) * s, 0, 0, Math.PI * 2); ctx.stroke(); }
    ctx.strokeStyle = 'rgba(255,255,255,.7)'; ctx.lineWidth = 1; ctx.beginPath(); ctx.ellipse(cx + 8 * s, top - 0.4 * s, iw * 0.4, ih * 0.45, 0, Math.PI * 1.1, Math.PI * 1.7); ctx.stroke();
  }
  // white spout column with a flat cap
  const cg = ctx.createLinearGradient(spX - 4 * s, 0, spX + 4 * s, 0); cg.addColorStop(0, '#d9dcdd'); cg.addColorStop(0.45, '#ffffff'); cg.addColorStop(1, '#c9cdcf');
  ctx.fillStyle = cg; ctx.beginPath(); ctx.moveTo(spX - 5 * s, top + 1 * s); ctx.quadraticCurveTo(spX - 3.2 * s, top - 4 * s, spX - 3.2 * s, spTop + 3 * s); ctx.lineTo(spX + 3.2 * s, spTop + 3 * s); ctx.quadraticCurveTo(spX + 3.2 * s, top - 4 * s, spX + 5 * s, top + 1 * s); ctx.closePath(); ctx.fill();
  ctx.strokeStyle = 'rgba(60,70,80,.3)'; ctx.stroke();
  ctx.fillStyle = '#fbfbfb'; ctx.beginPath(); ctx.moveTo(spX - 9 * s, spTop + 1.5 * s); ctx.lineTo(spX + 8 * s, spTop - 1.2 * s); ctx.quadraticCurveTo(spX + 10 * s, spTop, spX + 8 * s, spTop + 2 * s); ctx.lineTo(spX - 8 * s, spTop + 4.6 * s); ctx.quadraticCurveTo(spX - 10.5 * s, spTop + 3.5 * s, spX - 9 * s, spTop + 1.5 * s); ctx.fill(); ctx.stroke();
  if (lvl > 0) { // the running stream: a curved ribbon with moving glints
    const sx = spX + 6.5 * s, sy = spTop + 2.2 * s, p = (u) => [sx + (landX - sx) * u + 2.5 * s * Math.sin(u * Math.PI), sy + (landY - sy) * u * u];
    ctx.strokeStyle = 'rgba(190,225,240,.85)'; ctx.lineWidth = 1.8 * s; ctx.lineCap = 'round'; ctx.beginPath(); for (let u = 0; u <= 1.001; u += 0.1) { const [x, y] = p(u); u ? ctx.lineTo(x, y) : ctx.moveTo(x, y); } ctx.stroke();
    ctx.strokeStyle = 'rgba(255,255,255,.95)'; ctx.lineWidth = 0.9 * s;
    for (let i = 0; i < 3; i++) { const u0 = (t * 1.6 + i / 3) % 1, u1 = Math.min(1, u0 + 0.12); const [x0, y0] = p(u0), [x1, y1] = p(u1); ctx.beginPath(); ctx.moveTo(x0, y0); ctx.lineTo(x1, y1); ctx.stroke(); }
    ctx.lineCap = 'butt';
  }
  return { x: cx - W - 8, y: spTop - 8 * s, w: W * 2 + 16, h: bot - spTop + 14 * s };
}
// A little brown field mouse (side view, facing right): soft fur, cream belly, big pink ears, long tail.
// Its legs scurry while it moves and it sits still in the pauses.
function drawMouse(lz, s) {
  const x = lz.x, gy = floorY() + 1, moving = Math.hypot(lz.tx - lz.x, lz.ty - lz.y) > 4, t = performance.now() / 1000;
  const k = s * 1.05, bob = moving ? Math.abs(Math.sin(t * 22)) * 1.6 * k : 0, by = gy - 9.5 * k - bob;
  ctx.save(); ctx.translate(x, 0); if (lz.dir < 0) ctx.scale(-1, 1);
  ctx.fillStyle = 'rgba(0,0,0,.18)'; ctx.beginPath(); ctx.ellipse(0, gy - 0.5, 15 * k, 2 * k, 0, 0, Math.PI * 2); ctx.fill();
  // tail
  const wag = Math.sin(t * (moving ? 9 : 2)) * 3 * k;
  ctx.strokeStyle = '#c9958a'; ctx.lineCap = 'round'; ctx.lineWidth = 1.5 * k; ctx.beginPath(); ctx.moveTo(-12 * k, by + 1 * k);
  ctx.bezierCurveTo(-22 * k, by + 4 * k + wag, -30 * k, by - 6 * k - wag, -38 * k, by - 12 * k + wag); ctx.stroke(); ctx.lineWidth = 0.8 * k; ctx.stroke();
  // legs (pink feet)
  const ph = moving ? t * 22 : 0;
  ctx.strokeStyle = '#d99a9a'; ctx.lineWidth = 1.4 * k;
  for (const [lx, o] of [[-8, 0], [-5, Math.PI], [7, Math.PI * 0.5], [9, Math.PI * 1.5]]) {
    const sw = moving ? Math.sin(ph + o) * 3.2 * k : 0; ctx.beginPath(); ctx.moveTo(lx * k, by + 3 * k); ctx.lineTo(lx * k + sw, gy - 0.6 * k); ctx.lineTo(lx * k + sw + 2 * k, gy - 0.6 * k); ctx.stroke();
  }
  // body
  const g = ctx.createLinearGradient(0, by - 9 * k, 0, by + 6 * k); g.addColorStop(0, '#6e4a2c'); g.addColorStop(0.45, '#9a6c43'); g.addColorStop(0.8, '#b58a5f'); g.addColorStop(1, '#efe0c8');
  ctx.fillStyle = g; ctx.beginPath(); ctx.ellipse(-1 * k, by - 1 * k, 14 * k, 8.2 * k, -0.05, 0, Math.PI * 2); ctx.fill();
  // head
  ctx.beginPath(); ctx.moveTo(8 * k, by - 7 * k); ctx.quadraticCurveTo(15 * k, by - 7 * k, 22 * k, by - 0.8 * k); ctx.quadraticCurveTo(22.6 * k, by + 1 * k, 20 * k, by + 1.4 * k); ctx.quadraticCurveTo(13 * k, by + 4 * k, 7 * k, by + 4 * k); ctx.closePath(); ctx.fill();
  ctx.fillStyle = 'rgba(240,226,204,.9)'; ctx.beginPath(); ctx.ellipse(3 * k, by + 5 * k, 9 * k, 2.4 * k, 0, 0, Math.PI * 2); ctx.fill(); // cream belly
  // fur strokes
  const sd = seeded(lz, 40); ctx.lineWidth = 0.6 * k;
  for (let i = 0; i < 26; i++) { const [a, c, d] = sd[i]; const fx = (-13 + a * 24) * k, fy = by + (-7 + c * 9) * k; ctx.strokeStyle = d < 0.5 ? 'rgba(60,38,20,.45)' : 'rgba(210,170,120,.4)'; ctx.beginPath(); ctx.moveTo(fx, fy); ctx.lineTo(fx - 2.2 * k, fy + 0.6 * k); ctx.stroke(); }
  // ear
  ctx.fillStyle = '#8a5f3a'; ctx.beginPath(); ctx.ellipse(10 * k, by - 9.5 * k, 5.2 * k, 5.8 * k, -0.25, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#e9a6a2'; ctx.beginPath(); ctx.ellipse(10.6 * k, by - 9.2 * k, 3.6 * k, 4.3 * k, -0.25, 0, Math.PI * 2); ctx.fill();
  // eye, nose, whiskers
  ctx.fillStyle = '#111'; ctx.beginPath(); ctx.arc(15 * k, by - 3.2 * k, 1.6 * k, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.arc(15.5 * k, by - 3.7 * k, 0.5 * k, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#e07b86'; ctx.beginPath(); ctx.arc(22 * k, by - 0.2 * k, 1 * k, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = 'rgba(240,240,240,.75)'; ctx.lineWidth = 0.45 * k;
  for (const [dx, dy] of [[8, -3], [9, 0], [8, 2.5]]) { ctx.beginPath(); ctx.moveTo(20 * k, by); ctx.lineTo((20 + dx) * k, by + dy * k); ctx.stroke(); }
  ctx.lineCap = 'butt'; ctx.restore();
  return { x: x - 45 * k, y: by - 20 * k, w: 90 * k, h: gy - by + 26 * k };
}

// ---------------- accessories (drawn over the head) ----------------
function drawAccessory(c) {
  const a = accessoryNow();
  if (a === 'none' || c.cur.name === 'sleep') return;
  const s = c.s, hx = c.x + c.dir * c.w * 0.06, hy = c.y - c.h * 0.80; // approx head centre
  ctx.save();
  if (a === 'bow') {
    const bx = hx + c.dir * 11 * s, by = hy - 7 * s;
    ctx.fillStyle = '#e5537a'; ctx.strokeStyle = '#8e2440'; ctx.lineWidth = 1.4 * s;
    for (const d of [-1, 1]) {
      ctx.beginPath(); ctx.moveTo(bx, by);
      ctx.quadraticCurveTo(bx + d * 17 * s, by - 11 * s, bx + d * 18 * s, by);
      ctx.quadraticCurveTo(bx + d * 17 * s, by + 11 * s, bx, by); ctx.closePath(); ctx.fill(); ctx.stroke();
    }
    ctx.fillStyle = '#ff8fab'; ctx.beginPath(); ctx.arc(bx, by, 5 * s, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
  } else if (a === 'collar') {
    const cy = c.y - c.h * 0.60;
    const COLLARS = { carol: '#c0392b', mina: '#e5537a', 'russian-blue': '#2e6f8e', abyssinian: '#b85c1e', 'american-shorthair': '#38618c', birman: '#6d4c9f', bombay: '#d4a017', 'british-longhair': '#7a4a6b', 'british-shorthair': '#315c7a', burmese: '#8a4b2a' };
    let collar = COLLARS[c.breed];
    if (!collar) { let hash = 0; for (const ch of String(c.breed || c.id)) hash = (hash * 31 + ch.charCodeAt(0)) >>> 0; collar = `hsl(${hash % 360} 55% 42%)`; }
    ctx.strokeStyle = collar; ctx.lineWidth = 5 * s; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.ellipse(hx - c.dir * 4 * s, cy, 20 * s, 9 * s, 0, Math.PI * 0.08, Math.PI * 0.92); ctx.stroke();
    ctx.fillStyle = '#f6c94b'; ctx.strokeStyle = '#9a7414'; ctx.lineWidth = 1.2 * s;
    ctx.beginPath(); ctx.arc(hx + c.dir * 6 * s, cy + 10 * s, 5.5 * s, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    ctx.fillStyle = '#9a7414'; ctx.beginPath(); ctx.arc(hx + c.dir * 6 * s, cy + 12 * s, 1.6 * s, 0, Math.PI * 2); ctx.fill();
    ctx.lineCap = 'butt';
  } else if (a === 'hat' || a === 'witch' || a === 'santa') {
    const bx = hx, by = hy - 9 * s;
    if (a === 'santa') {
      ctx.fillStyle = '#c0392b'; ctx.strokeStyle = '#7e241a'; ctx.lineWidth = 1.4 * s;
      ctx.beginPath(); ctx.moveTo(bx - 19 * s, by); ctx.quadraticCurveTo(bx - 6 * s, by - 34 * s, bx + 16 * s, by - 38 * s);
      ctx.quadraticCurveTo(bx + 26 * s, by - 30 * s, bx + 20 * s, by - 18 * s); ctx.lineTo(bx + 19 * s, by); ctx.closePath(); ctx.fill(); ctx.stroke();
      ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.ellipse(bx, by, 21 * s, 6 * s, 0, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
      ctx.beginPath(); ctx.arc(bx + 21 * s, by - 17 * s, 6.5 * s, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    } else {
      ctx.fillStyle = a === 'witch' ? '#3a2e5e' : '#2e6f8e'; ctx.strokeStyle = 'rgba(0,0,0,.45)'; ctx.lineWidth = 1.4 * s;
      ctx.beginPath(); ctx.ellipse(bx, by, 26 * s, 6.5 * s, -0.06 * c.dir, 0, Math.PI * 2); ctx.fill(); ctx.stroke(); // brim
      ctx.beginPath(); ctx.moveTo(bx - 15 * s, by - 2 * s);
      ctx.quadraticCurveTo(bx - 10 * s, by - 30 * s, bx + (a === 'witch' ? 14 : 2) * s, by - 42 * s);
      ctx.quadraticCurveTo(bx + 13 * s, by - 26 * s, bx + 15 * s, by - 2 * s); ctx.closePath(); ctx.fill(); ctx.stroke();
      ctx.fillStyle = a === 'witch' ? '#e67e22' : '#f6c94b';
      ctx.fillRect(bx - 14 * s, by - 10 * s, 28 * s, 5 * s); // band
    }
  }
  ctx.restore();
}

// ---------------- cardboard box, scratching post, treat game ----------------
function spawnBox() {
  const x = cursor.inside ? clamp(cursor.x, minX() + 70, maxX() - 70) : clamp(L.wa.x + L.wa.w / 2 + rnd(-200, 200), minX() + 70, maxX() - 70);
  const box = world.box = { x, y: floorY(), until: performance.now() + 30000, cat: null };
  const c = [...world.cats].filter(k => !k.held).sort((a, b) => Math.abs(a.x - x) - Math.abs(b.x - x))[0];
  if (c) c.interrupt(function* () { if (this.y < floorY() - 4) yield* this.comeDown(); if (this.sleeping) yield* this.wakeUp(); yield* this.useBox(box); }, 2);
}
function spawnScratch() {
  const x = cursor.inside ? clamp(cursor.x, minX() + 70, maxX() - 70) : clamp(L.wa.x + L.wa.w / 2 + rnd(-200, 200), minX() + 70, maxX() - 70);
  const post = world.scratch = { x, y: floorY(), until: performance.now() + 25000 };
  const c = [...world.cats].filter(k => !k.held).sort((a, b) => Math.abs(a.x - x) - Math.abs(b.x - x))[0];
  if (c) c.interrupt(function* () { if (this.y < floorY() - 4) yield* this.comeDown(); if (this.sleeping) yield* this.wakeUp(); yield* this.useScratch(post); }, 2);
}
function startGame() {
  if (world.game) return;
  world.game = { until: performance.now() + 30000, score: 0, next: 0 };
  for (const c of world.cats) if (!c.held && c.sleeping) c.interrupt(c.wakeUp, 2);
}
function updateGame(dt) {
  const g = world.game; if (!g) return;
  const now = performance.now();
  if (now >= g.until) {
    const score = g.score; world.game = null;
    world.treats = world.treats.filter(t => !t.game);
    journalBump('games'); if (score > journal.best) { journal.best = score; try { localStorage.setItem(JOURNAL_KEY, JSON.stringify(journal)); } catch (e) { /* ignore */ } }
    const c = world.cats[0];
    if (c) { c.act = ''; say(c, tr('Score') + ': ' + score + '!'); for (let i = 0; i < Math.min(6, score); i++) addParticle('heart', c.x + rnd(-30, 30) * c.s, c.y - c.h * 0.8); }
    return;
  }
  g.next -= dt;
  if (g.next <= 0) {
    g.next = 1.2;
    const trt = { x: rnd(minX() + 40, maxX() - 40), y: floorY() - rnd(280, 420) * S.size, vy: 0, landed: false, age: 0, by: null, game: true, shape: pick(['fish', 'fish', 'star', 'heart']), col: pick(TREAT_COLS), rot: rnd(-0.5, 0.5), vr: rnd(-2.2, 2.2) };
    world.treats.push(trt);
    const cats = [...world.cats].filter(k => !k.held && !k.sleeping).sort((a, b) => Math.abs(a.x - trt.x) - Math.abs(b.x - trt.x));
    const c = cats.find(k => k.prio <= 2 && !k.gameTarget) || cats[0];
    if (c) { c.gameTarget = trt; c.interrupt(function* () { this.act = 'playing the treat game'; try { yield* this.getTreat(trt); } finally { if (this.gameTarget === trt) this.gameTarget = null; } }, 2); }
  }
}
function drawBoxBack(dirty) { // box body behind the cat
  const b = world.box; if (!b) return;
  const s = S.size, w = 104 * s, h = 52 * s, x = b.x - w / 2, y = objY(b) - h;
  ctx.fillStyle = 'rgba(0,0,0,.18)'; ctx.beginPath(); ctx.ellipse(b.x, objY(b) + 1, w * 0.52, 4 * s, 0, 0, Math.PI * 2); ctx.fill();
  const g = ctx.createLinearGradient(x, 0, x + w, 0); g.addColorStop(0, '#a97c50'); g.addColorStop(0.5, '#c79a67'); g.addColorStop(1, '#9a6f45');
  ctx.fillStyle = g; ctx.fillRect(x, y, w, h);
  ctx.fillStyle = '#8a6238'; ctx.fillRect(x, y, w, 7 * s); // dark inside rim
  ctx.strokeStyle = 'rgba(90,60,30,.55)'; ctx.lineWidth = 1.4 * s; ctx.strokeRect(x, y, w, h);
  // open flaps
  ctx.fillStyle = '#b98a58';
  ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x - 26 * s, y - 16 * s); ctx.lineTo(x + 8 * s, y - 20 * s); ctx.lineTo(x + 22 * s, y); ctx.closePath(); ctx.fill(); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(x + w, y); ctx.lineTo(x + w + 26 * s, y - 16 * s); ctx.lineTo(x + w - 8 * s, y - 20 * s); ctx.lineTo(x + w - 22 * s, y); ctx.closePath(); ctx.fill(); ctx.stroke();
  dirty.push({ x: x - 34 * s, y: y - 28 * s, w: w + 68 * s, h: h + 36 * s });
}
function drawBoxFront(dirty) { // front panel over the cat's lower body: she sits IN the box
  const b = world.box; if (!b) return;
  const s = S.size, w = 104 * s, h = 40 * s, x = b.x - w / 2, y = objY(b) - h;
  const g = ctx.createLinearGradient(x, 0, x + w, 0); g.addColorStop(0, '#b98a58'); g.addColorStop(0.5, '#d2a874'); g.addColorStop(1, '#a97c50');
  ctx.fillStyle = g; ctx.fillRect(x, y, w, h);
  ctx.strokeStyle = 'rgba(90,60,30,.55)'; ctx.lineWidth = 1.4 * s; ctx.strokeRect(x, y, w, h);
  ctx.strokeStyle = 'rgba(90,60,30,.35)'; ctx.lineWidth = 1 * s;
  ctx.beginPath(); ctx.moveTo(x, y + 12 * s); ctx.lineTo(x + w, y + 12 * s); ctx.stroke(); // tape line
  ctx.fillStyle = 'rgba(90,60,30,.5)'; ctx.font = `bold ${Math.round(11 * s)}px monospace`; ctx.textAlign = 'center';
  ctx.fillText('FRAGILE', b.x, y + 28 * s); ctx.textAlign = 'left';
  dirty.push({ x: x - 6, y: y - 6, w: w + 12, h: h + 12 });
}
function drawScratch(dirty) {
  const p = world.scratch; if (!p) return;
  const s = S.size, gy = objY(p);
  ctx.fillStyle = 'rgba(0,0,0,.18)'; ctx.beginPath(); ctx.ellipse(p.x, gy + 1, 34 * s, 4 * s, 0, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#7a5a3a'; ctx.beginPath(); ctx.ellipse(p.x, gy - 3 * s, 32 * s, 7 * s, 0, 0, Math.PI * 2); ctx.fill(); // base
  const top = gy - 96 * s;
  const g = ctx.createLinearGradient(p.x - 13 * s, 0, p.x + 13 * s, 0); g.addColorStop(0, '#a97c50'); g.addColorStop(0.5, '#d8b98a'); g.addColorStop(1, '#9a6f45');
  ctx.fillStyle = g; ctx.fillRect(p.x - 13 * s, top, 26 * s, gy - 6 * s - top);
  ctx.strokeStyle = 'rgba(110,80,45,.6)'; ctx.lineWidth = 1.6 * s; // sisal rope wraps
  for (let y = top + 5 * s; y < gy - 8 * s; y += 6 * s) { ctx.beginPath(); ctx.moveTo(p.x - 13 * s, y); ctx.lineTo(p.x + 13 * s, y + 3 * s); ctx.stroke(); }
  ctx.fillStyle = '#e5537a'; ctx.beginPath(); ctx.ellipse(p.x, top, 17 * s, 6 * s, 0, 0, Math.PI * 2); ctx.fill(); // perch cap
  ctx.strokeStyle = 'rgba(90,60,30,.5)'; ctx.lineWidth = 1.2 * s; ctx.strokeRect(p.x - 13 * s, top, 26 * s, gy - 6 * s - top);
  dirty.push({ x: p.x - 42 * s, y: top - 14 * s, w: 84 * s, h: gy - top + 22 * s });
}
function drawGameHUD(dirty) {
  const g = world.game; if (!g) return;
  const left = Math.max(0, Math.ceil((g.until - performance.now()) / 1000));
  const txt = '🐟 ' + tr('Score') + ': ' + g.score + '   ⏱ ' + left + 's';
  ctx.save(); ctx.font = 'bold 16px ui-monospace, Menlo, Consolas, monospace';
  const tw = ctx.measureText(txt).width, x = L.wa.x + L.wa.w / 2 - tw / 2 - 12, y = L.wa.y + 14;
  ctx.fillStyle = 'rgba(255,250,240,.92)'; ctx.strokeStyle = '#4a3a2a'; ctx.lineWidth = 2;
  ctx.beginPath(); ctx.roundRect(x, y, tw + 24, 30, 8); ctx.fill(); ctx.stroke();
  ctx.fillStyle = '#4a3a2a'; ctx.textBaseline = 'middle'; ctx.fillText(txt, x + 12, y + 16); ctx.restore();
  dirty.push({ x: x - 6, y: y - 6, w: tw + 36, h: 42 });
}

const TREAT_COLS = [ ['#e8912d', '#b96a1c'], ['#f0b84a', '#c78f2c'], ['#d97b2f', '#a85a1e'], ['#e8c877', '#bd9a4a'] ];
function drawTreat(tr, s) { // baked biscuit: fish, star or heart, like real cat treats
  const [fill, edge] = tr.col || TREAT_COLS[0];
  const u = 13 * s; // half-width
  ctx.save();
  ctx.globalAlpha = clamp((40 - tr.age) / 2, 0, 1);
  ctx.translate(tr.x, tr.y); ctx.rotate(tr.rot || 0);
  ctx.fillStyle = 'rgba(0,0,0,.15)'; ctx.beginPath(); ctx.ellipse(0, u * 0.72, u * 0.95, u * 0.22, 0, 0, Math.PI * 2); ctx.fill();
  ctx.lineWidth = Math.max(1.2, 1.6 * s); ctx.strokeStyle = edge; ctx.fillStyle = fill; ctx.lineJoin = 'round';
  const shape = tr.shape || 'fish';
  ctx.beginPath();
  if (shape === 'star') {
    for (let i = 0; i < 10; i++) { const r = i % 2 ? u * 0.52 : u * 0.98, a = -Math.PI / 2 + i * Math.PI / 5; const X = Math.cos(a) * r, Y = Math.sin(a) * r * 0.92; i ? ctx.lineTo(X, Y) : ctx.moveTo(X, Y); }
    ctx.closePath();
  } else if (shape === 'heart') {
    ctx.moveTo(0, u * 0.85);
    ctx.bezierCurveTo(-u * 1.25, u * 0.05, -u * 0.72, -u * 0.95, 0, -u * 0.32);
    ctx.bezierCurveTo(u * 0.72, -u * 0.95, u * 1.25, u * 0.05, 0, u * 0.85);
  } else { // fish, head left, tail right
    ctx.moveTo(-u, 0);
    ctx.quadraticCurveTo(-u * 0.35, -u * 0.78, u * 0.42, -u * 0.42);
    ctx.lineTo(u * 1.02, -u * 0.78); ctx.quadraticCurveTo(u * 0.82, 0, u * 1.02, u * 0.78);
    ctx.lineTo(u * 0.42, u * 0.42);
    ctx.quadraticCurveTo(-u * 0.35, u * 0.78, -u, 0);
  }
  ctx.fill(); ctx.stroke();
  // baked shading + details
  ctx.globalAlpha *= 0.35; ctx.fillStyle = '#fff3d6';
  ctx.beginPath(); ctx.ellipse(-u * 0.3, -u * 0.34, u * 0.5, u * 0.2, -0.4, 0, Math.PI * 2); ctx.fill();
  ctx.globalAlpha /= 0.35;
  ctx.strokeStyle = edge; ctx.lineWidth = Math.max(1, 1.2 * s);
  if (shape === 'fish') {
    ctx.beginPath(); ctx.arc(-u * 0.38, 0, u * 0.34, -1.1, 1.1); ctx.stroke(); // gill
    for (const dx of [-0.02, 0.26]) { ctx.beginPath(); ctx.arc(u * dx, 0, u * 0.3, -1.2, 1.2); ctx.stroke(); } // scales
    ctx.fillStyle = edge; ctx.beginPath(); ctx.arc(-u * 0.68, -u * 0.16, Math.max(1.1, 1.5 * s), 0, Math.PI * 2); ctx.fill(); // eye
  } else if (shape === 'star') {
    ctx.fillStyle = edge;
    for (const [dx, dy] of [[0, -0.45], [-0.42, 0.18], [0.42, 0.18], [0, 0.42]]) { ctx.beginPath(); ctx.arc(u * dx, u * dy, Math.max(0.9, 1.2 * s), 0, Math.PI * 2); ctx.fill(); }
  }
  ctx.restore();
}
function drawToys(dirty) {
  const s = S.size; const px = Math.max(3, Math.round(3.6 * s)), spx = Math.max(2, Math.round(3 * s));
  for (const b of [world.bowl, world.bowl2, world.water, world.water2]) { if (b) dirty.push(drawBowl(b, s)); }
  for (const tr of world.treats) {
    drawTreat(tr, s);
    dirty.push({ x: tr.x - 24 * s, y: tr.y - 40 * s, w: 48 * s, h: 80 * s });
  }
  const lz = world.laser;
  if (lz && lz.kind === 'mouse') {
    dirty.push(drawMouse(lz, s));
  } else if (lz) {
    if (lz.trail && lz.trail.length > 1) { // glowing fading trail
      const nowT = performance.now();
      ctx.save(); ctx.lineCap = 'round';
      for (let i = 1; i < lz.trail.length; i++) {
        const a = clamp(1 - (nowT - lz.trail[i].t) / 260, 0, 1) * 0.55;
        ctx.strokeStyle = `rgba(255,45,45,${a.toFixed(3)})`; ctx.lineWidth = 1 + 5 * (i / lz.trail.length);
        ctx.beginPath(); ctx.moveTo(lz.trail[i - 1].x, lz.trail[i - 1].y); ctx.lineTo(lz.trail[i].x, lz.trail[i].y); ctx.stroke();
      }
      ctx.restore();
      const t0 = lz.trail[0]; dirty.push({ x: Math.min(t0.x, lz.x) - 20, y: Math.min(t0.y, lz.y) - 20, w: Math.abs(lz.x - t0.x) + 40, h: Math.abs(lz.y - t0.y) + 40 });
    }
    const pulse = 12 + Math.sin(performance.now() / 90) * 2;
    const g = ctx.createRadialGradient(lz.x, lz.y, 0, lz.x, lz.y, pulse);
    g.addColorStop(0, 'rgba(255,40,40,1)'); g.addColorStop(0.35, 'rgba(255,30,30,0.8)'); g.addColorStop(1, 'rgba(255,0,0,0)');
    ctx.fillStyle = g; ctx.beginPath(); ctx.arc(lz.x, lz.y, pulse, 0, 7); ctx.fill();
    ctx.fillStyle = '#fff0f0'; ctx.beginPath(); ctx.arc(lz.x, lz.y, 2, 0, 7); ctx.fill();
    dirty.push({ x: lz.x - 16, y: lz.y - 16, w: 32, h: 32 });
  }
  if (world.feather && cursor.inside) {
    const fx = Math.round(cursor.x), fy = Math.round(cursor.y);
    ctx.strokeStyle = 'rgba(80,60,40,.7)'; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.moveTo(fx + 0.5, 0); ctx.lineTo(fx + 0.5, fy + 2); ctx.stroke();
    drawBits(FEATHER, FEATHERPAL, fx - 2 * spx, fy + 2, spx);
    dirty.push({ x: fx - 8, y: -2, w: 16, h: fy + 4 }); dirty.push({ x: fx - 3 * px, y: fy - 4, w: 8 * px, h: 10 * px });
  }
}

// ---------------- cats management ----------------
function syncCats() {
  profilesList().forEach(ensureCustomSprites);
  const want = profilesList().filter(p => p.enabled);
  const wantByUid = new Map(want.map((p, i) => [p.uid, { profile: p, i }]));
  world.cats = world.cats.filter(c => {
    const keep = wantByUid.has(c.id);
    if (!keep) c.endScript();
    return keep;
  });
  want.forEach((profile, i) => {
    const existingIndex = world.cats.findIndex(c => c.id === profile.uid);
    if (existingIndex >= 0) {
      const existing = world.cats[existingIndex];
      if (existing.breed === profile.breed) {
        existing.profile = profile; existing.i = i;
        existing.breedData = breedOf(profile.breed); existing.traits = existing.breedData.traits;
        existing.meta = META[profile.breed] || existing.meta;
        return;
      }
      // Breed changed: recreate the cat in place, keeping its spot and care stats.
      const replacement = new Cat(profile, i);
      replacement.x = existing.x; replacement.y = existing.y;
      replacement.setDir(existing.dir); replacement.flip = existing.flip;
      replacement.perched = existing.perched; replacement.sleeping = existing.sleeping;
      replacement.lastSleep = existing.lastSleep;
      existing.endScript();
      world.cats[existingIndex] = replacement;
      if (card.cat === existing) card.cat = replacement;
      return;
    }
    const c = new Cat(profile, i);
    const fromLeft = i % 2 === 0;
    c.x = fromLeft ? L.wa.x - 80 : L.wa.x + L.wa.w + 80; c.y = floorY(); c.setDir(fromLeft ? 1 : -1);
    c.run((function* () { yield* c.wait(i * 1.2); yield* c.moveTo(fromLeft ? L.wa.x + rnd(150, 400) : L.wa.x + L.wa.w - rnd(150, 400), 70, 'walk', 8); })(), 1);
    world.cats.push(c);
  });
  const order = new Map(want.map((p, i) => [p.uid, i]));
  world.cats.sort((a, b) => order.get(a.id) - order.get(b.id));
  for (const c of world.cats) c.i = order.get(c.id);
}
function targets(which) { return which === 'all' ? world.cats : world.cats.filter(c => c.id === which); }
function doAction(cat, action) {
  const list = targets(cat); if (action === 'ball') { spawnBall(); world.cats.forEach(c => c.interrupt(function* () { yield* this.chaseBall(world.ball); }, 1)); return; }
  if (action === 'removeball') { world.ball = null; world.laser = null; world.feather = null; world.treats = []; world.box = null; world.scratch = null; world.game = null; return; }
  if (action === 'box') { spawnBox(); return; }
  if (action === 'scratch') { spawnScratch(); return; }
  if (action === 'game') { startGame(); return; }
  if (action === 'laser') { startLaser(); return; }
  if (action === 'feather') { startFeather(); return; }
  if (action === 'dinner') { spawnBowl('food'); return; }
  if (action === 'water') { spawnBowl('water'); return; }
  if (['together', 'wrestle', 'tag', 'groombuddy', 'cuddle'].includes(action)) {
    const a = cat === 'all' ? world.cats[0] : list[0]; const b = world.cats.find(c => c !== a);
    if (!a || !b) return;
    for (const c of [a, b]) { if (c.held) return; }
    const g = action === 'together' ? pick(['wrestle', 'tag', 'groombuddy']) : action;
    a.interrupt(function* () {
      for (const c of [this, b]) { if (c.y < floorY() - 4) { if (c === this) yield* this.comeDown(); else { c.y = floorY(); c.perched = false; } } }
      if (this.sleeping) yield* this.wakeUp();
      if (b.prio > 1 && !b.puppetOf) { b.script = null; b.prio = 0; }
      if (g === 'wrestle') yield* this.playFight(b); else if (g === 'tag') yield* this.tagGame(b);
      else if (g === 'groombuddy') yield* this.groomBuddy(b); else yield* this.cuddleNap(b);
    }, 2);
    return;
  }
  if (action === 'mouse') { startLaser('mouse'); return; }
  if (action === 'treat') { dropTreat(cat === 'all' ? null : list[0]); return; }
  if (action === 'card') { openCard(list[0] || world.cats[0]); return; }
  if (action === 'zoomies') { list.forEach((c, i) => c.interrupt(function* () { if (this.y < floorY() - 4) yield* this.comeDown(); if (this.sleeping) yield* this.wakeUp(); yield* this.zoomies(rnd(7, 11), i ? list[0] : null); }, 2)); return; }
  list.forEach((c, i) => {
    const P = 2;
    switch (action) {
      case 'pet': c.interrupt(c.pet, P); break;
      case 'hop': c.interrupt(function* () { yield* this.jumpTo(this.x + this.dir * 60 * this.s, floorY(), 60); }, P); break;
      case 'stretch': c.interrupt(function* () { yield* this.wakeUp(); }, P); break;
      case 'groom': c.interrupt(c.groom, P); break;
      case 'nap': c.interrupt(function* () { if (this.y < floorY() - 4) yield* this.comeDown(); const tx = clamp(this.x, minX(), maxX()); yield* this.walkTo(tx); yield* this.sleepOn(30 + (100 - this.st.energy) * 2.4); }, P); break;
      case 'wake': if (c.sleeping) c.interrupt(c.wakeUp, P); break;
      case 'comedown': c.interrupt(c.comeDown, P); break;
      case 'follow': c.interrupt(function* () { if (this.y < floorY() - 4) yield* this.comeDown(); if (this.sleeping) yield* this.wakeUp(); yield* this.watchCursor(30, true); }, P); break;
      case 'meow': c.interrupt(function* () { if (this.sleeping) yield* this.wakeUp(); this.setDir(sgn(cursor.x - this.x) || this.dir); this.setAnim('sit', [2, 3, 4], 3, true); say(this, pick(['meow!', 'meow', 'MEOW', 'mew'])); yield* this.wait(1.2); }, P); break;
      case 'purr': c.interrupt(function* () { this.act = 'purring'; sound(this, 'purr'); for (let i = 0; i < 3; i++) addParticle('heart', this.x + rnd(-15, 15) * this.s, this.y - this.h * 0.8); this.setAnim('idle', [0, 1, 2, 1], 1.4, true); yield* this.wait(2.4); }, P); break;
      case 'chirp': c.interrupt(function* () { if (this.sleeping) yield* this.wakeUp(); say(this, pick(['mrrp!', 'mrrt?'])); this.setAnim('sit', [2, 3, 4], 3, true); yield* this.wait(0.8); }, P); break;
      case 'yowl': c.interrupt(function* () { if (this.sleeping) yield* this.wakeUp(); this.setAnim('sit', [2, 3, 4, 3], 2, true); say(this, 'MRRROWWW'); yield* this.wait(1.8); }, P); break;
      case 'highfive': c.interrupt(function* () { if (this.sleeping) yield* this.wakeUp(); yield* this.highFive(); }, P); break;
      case 'chase': c.interrupt(function* () { yield* this.chase(14); }, P); break;
      case 'callover': c.interrupt(function* () { if (this.y < floorY() - 4) yield* this.comeDown(); yield* this.runTo(clamp(cursor.x, minX(), maxX()) + (i ? 90 * this.s : 0), 300); yield* this.stopRun(); yield* this.look(); }, P); break;
    }
  });
}


// ---------------- care card (click-to-open menu) ----------------
const cardEl = document.getElementById('card');
const card = { cat: null, tab: 'play', t: 0 };
const TABS = {
  play: [['🎾', 'Throw ball', 'ball'], ['🐭', 'Toy mouse', 'mouse'], ['🔴', 'Laser dot', 'laser'], ['🪶', 'Feather wand', 'feather'], ['💨', 'Zoomies!', 'zoomies-all'], ['📦', 'Cardboard box', 'box'], ['🪵', 'Scratching post', 'scratch'], ['🐟', 'Treat game (30s)', 'game'], ['🤼', 'Play-fight', 'wrestle'], ['🏃', 'Play tag', 'tag'], ['🧺', 'Put toys away', 'removeball']],
  food: [['🍲', 'Dinner', 'dinner'], ['💧', 'Water', 'water'], ['🐟', 'Treat for her', 'treat-one'], ['🐠', 'Treat (drop at cursor)', 'treat']],
  tricks: [['⬆️', 'Jump', 'hop'], ['🖐️', 'High five', 'highfive'], ['👣', 'Follow me', 'follow'], ['🙆', 'Stretch', 'stretch'], ['🧼', 'Groom', 'groom'], ['💤', 'Nap (recharge ⚡)', 'nap'], ['💞', 'Groom each other', 'groombuddy'], ['😴', 'Cuddle nap together', 'cuddle'], ['🗣️', 'Meow!', 'meow'], ['😺', 'Purr', 'purr'], ['🐦', 'Chirp / trill', 'chirp'], ['😾', 'Yowl', 'yowl']],
};
const STATS = [['food', '🍗', 'food'], ['water', '💧', 'water'], ['happy', '❤️', 'happy'], ['energy', '⚡', 'energy']];
function paws(v) { let h = `<span class="pct">${Math.round(v)}%</span>`; for (let i = 0; i < 5; i++) h += `<span class="paw${v > i * 20 + 4 ? '' : ' off'}">🐾</span>`; return h; }
function esc(t) { return String(t).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]); }
function renderCard() {
  const c = card.cat; if (!c) return;
  const st = c.st; const days = Math.max(1, Math.round((Date.now() - st.since) / 864e5));
  let body;
  if (card.tab === 'me') {
    const breed = c.breedData || breedOf(c.breed);
    const bio = S.lang === 'ro' ? (breed.bioRo || breed.bioEn || BIO_RO[c.breed] || '')
      : ((BIO_I18N[S.lang] || {})[c.breed] || breed.bioEn || BIO[c.breed] || '');
    const fav = S.lang === 'ro' ? (breed.favToyRo || breed.favToyEn || FAV_RO[c.breed] || 'totul')
      : ((FAV_I18N[S.lang] || {})[c.breed] || breed.favToyEn || FAV[c.breed] || 'everything');
    const breedName = S.lang === 'ro' ? (breed.nameRo || breed.nameEn || c.breed) : (breed.nameEn || c.breed);
    const traitLine = [['Energy', c.traits.energy], ['Vocal', c.traits.vocal], ['Social', c.traits.social], ['Size', c.traits.size]]
      .map(([label, v]) => { const pawsOn = clamp(Math.round((v - 0.6) / 0.7 * 5), 1, 5); return `${esc(tr(label))} ${'🐾'.repeat(pawsOn)}${'·'.repeat(5 - pawsOn)} ${Math.round(v * 100)}%`; }).join(' · ');
    const j = journal;
    body = `<div class="me"><p>${esc(bio)}</p>
      <p>${esc(tr('Breed'))}: <b>${esc(breedName)}</b></p>
      <p>${traitLine}</p>
      <p>${esc(tr('Favourite toy'))}: <b>${esc(fav)}</b></p>
      <p>Pets: <b>${st.pets}</b> · Treats: <b>${st.treats}</b> · Meals: <b>${st.meals}</b> · Pounces: <b>${st.hunts}</b></p>
      <p>${esc(tr('Living on your desktop for'))} <b>${days}</b> ${esc(tr(days > 1 ? 'days' : 'day'))}.</p>
      <p class="jr">📓 ${esc(tr('Today'))}: ${j.zoomies} ${esc(tr('zoomies'))} · ${j.naps} ${esc(tr('naps'))} · ${j.pets} ${esc(tr('pets'))} · ${j.treats} ${esc(tr('treats caught'))} · ${j.games} ${esc(tr('games'))} (${esc(tr('best score'))}: ${j.best})</p>
      <div class="frm"><label>${esc(tr('Name'))}</label><input id="nm-in" maxlength="16" value="${esc(c.name)}"><button data-a="save-name">${esc(tr('Save name'))}</button></div>
      <div class="frm"><label>${esc(tr('Your phrase'))}</label><input id="ph-in" maxlength="40" placeholder="mrrp!"><button data-a="add-phrase">${esc(tr('Add phrase'))}</button></div>
      ${(S.phrases && S.phrases.length) ? `<p class="phl">${S.phrases.map(x => '“' + esc(x) + '”').join(' · ')}</p><button data-a="clear-phrases" class="clr">${esc(tr('Clear phrases'))}</button>` : ''}
      ${profilesList().length > 1 ? `<button data-a="remove-cat" class="clr">🗑 ${esc(tr('Remove this cat'))}</button>` : ''}
      ${APP_VERSION ? `<p class="ver">Carol &amp; Mina v${esc(APP_VERSION)}</p>` : ''}
      </div>`;
  } else {
    body = '<div class="grid">' + TABS[card.tab].map(([ic, l, a]) => `<button data-a="${a}"><span class="ic">${ic}</span>${esc(tr(l))}</button>`).join('') + '</div>';
  }
  const others = world.cats.length > 1;
  cardEl.innerHTML = `
    <div class="roof"><span class="tag"></span><span class="rb" id="cbatt">${battHTML(st.energy, c.sleeping)}</span></div>
    <button class="x" data-a="close" title="${tr('Close')}">×</button>
    <div class="banner">${others ? '<button class="sw" data-a="prev">‹</button>' : ''}<div><div class="nm">${esc(c.name.toUpperCase())}</div><div class="stt" id="cstt">${esc(tr(c.status()))}</div></div>${others ? '<button class="sw" data-a="next">›</button>' : ''}</div>
    <div class="stats">${STATS.map(([k, ic, l]) => `<div class="st"><div class="lb">${ic} ${tr(l)}</div><div class="pw" id="cs-${k}">${k === 'energy' ? battHTML(st[k], c.sleeping) : paws(st[k])}</div></div>`).join('')}</div>
    <div class="tabs">${['play', 'food', 'tricks', 'me'].map(t => `<button data-tab="${t}" class="${card.tab === t ? 'on' : ''}">${tr(t[0].toUpperCase() + t.slice(1))}</button>`).join('')}</div>
    ${body}
    <div class="cardfoot">
      <button data-a="open-settings">⚙ ${S.lang === 'ro' ? 'Setări' : 'Settings'}</button>
      ${(L.displays && L.displays.length > 1) ? L.displays.map((d, i) =>
        `<button data-a="move-display" data-i="${i}">🖥 ${S.lang === 'ro' ? 'Mută pe' : 'Move to'} ${d.label}</button>`).join('') : ''}
    </div>`;
}
function refreshCard() { // cheap live update of status + paws
  const c = card.cat; if (!c) return;
  const cb = document.getElementById('cbatt'); if (cb) { const h = battHTML(c.st.energy, c.sleeping); if (cb.innerHTML !== h) cb.innerHTML = h; }
  const e = document.getElementById('cstt'); if (e) { const t = tr(c.status()); if (e.textContent !== t) e.textContent = t; }
  for (const [k] of STATS) { const el = document.getElementById('cs-' + k); if (el) { const h = k === 'energy' ? battHTML(c.st[k], c.sleeping) : paws(c.st[k]); if (el.innerHTML !== h) el.innerHTML = h; } }
}
// where you dragged each cat's card to (kept between runs)
let cardPos = {}; try { cardPos = JSON.parse(localStorage.getItem('deskpet-cardpos') || '{}') || {}; } catch (e) { cardPos = {}; }
function placeCard() {
  const c = card.cat; if (!c) return;
  const W = cardEl.offsetWidth || 300, H = cardEl.offsetHeight || 330;
  let x = c.x - W / 2, y = c.y - c.h - H - 16;
  const saved = cardPos[c.id]; if (saved) { x = saved.x; y = saved.y; } else y = Math.max(y, L.wa.y + 8);
  x = clamp(x, 0, L.w - W); y = clamp(y, 0, L.h - 40);
  cardEl.style.left = Math.round(x) + 'px'; cardEl.style.top = Math.round(y) + 'px';
}
function openCard(c, keepPos) {
  if (!c) return;
  card.cat = c; renderCard(); cardEl.style.display = 'block';
  if (!keepPos) placeCard(); // prev/next switching keeps the card where it is
  api.setFocusable(true);
  say(c, pick(['mrrp?', 'meow!', 'prrr']));
}
function closeCard() { card.cat = null; cardEl.style.display = 'none'; api.setFocusable(false); }
function overCard(x, y) {
  if (!card.cat) return false;
  const r = cardEl.getBoundingClientRect(); return x >= r.left && x <= r.right && y >= r.top && y <= r.bottom;
}
// drag the card by its top (roof + name banner + stats), anywhere on the screen.
// Pointer capture keeps the drag tied to this one press, and any move with the button already up ends it,
// so a release that Windows never delivers can't leave the card stuck to the cursor.
let cardDrag = null;
let pendingMove = null;
function endCardDrag() {
  if (!cardDrag) return;
  try { if (cardEl.hasPointerCapture(cardDrag.id)) cardEl.releasePointerCapture(cardDrag.id); } catch (e) { /* ignore */ }
  cardDrag = null; cardEl.classList.remove('dragging');
  try { localStorage.setItem('deskpet-cardpos', JSON.stringify(cardPos)); } catch (e) { /* ignore */ }
}
cardEl.addEventListener('mousedown', e => e.stopPropagation());
cardEl.addEventListener('pointerdown', e => {
  if (e.button !== 0 || e.target.closest('button') || !e.target.closest('.roof, .banner, .stats')) return;
  const r = cardEl.getBoundingClientRect();
  cardDrag = { id: e.pointerId, dx: e.clientX - r.left, dy: e.clientY - r.top };
  try { cardEl.setPointerCapture(e.pointerId); } catch (err) { /* ignore */ }
  cardEl.classList.add('dragging'); setInteractive(true); e.preventDefault();
});
window.addEventListener('pointermove', e => {
  if (!cardDrag) return;
  if (!(e.buttons & 1) || !card.cat) { endCardDrag(); return; } // button is no longer held: stop
  const W = cardEl.offsetWidth, x = clamp(e.clientX - cardDrag.dx, 0, L.w - W), y = clamp(e.clientY - cardDrag.dy, 0, L.h - 40);
  cardEl.style.left = Math.round(x) + 'px'; cardEl.style.top = Math.round(y) + 'px';
  cardPos[card.cat.id] = { x, y };
}, true);
for (const ev of ['pointerup', 'pointercancel', 'mouseup', 'blur']) window.addEventListener(ev, endCardDrag, true);
cardEl.addEventListener('lostpointercapture', endCardDrag);
cardEl.addEventListener('mouseup', e => e.stopPropagation());
cardEl.addEventListener('click', e => {
  const b = e.target.closest('button'); if (!b || !card.cat) return;
  if (b.dataset.tab) { card.tab = b.dataset.tab; renderCard(); return; }
  const a = b.dataset.a, c = card.cat;
  if (a === 'close') { closeCard(); return; }
  if (a === 'open-settings') { api.openSettings(); return; }
  if (a === 'move-display') {
    const d = (L.displays || [])[Number(b.dataset.i)]; if (!d) return;
    // macOS clips a spanning panel window to one display, so move the whole
    // overlay window to the target display instead of teleporting in union coords.
    const go = () => { c.x = L.w / 2; c.y = L.wa.y + L.wa.h; c.perched = false; say(c, 'mrrp!'); };
    pendingMove = go; api.setSettings({ displayId: d.id });
    return;
  }
  if (a === 'prev' || a === 'next') { const i = world.cats.indexOf(c), n = world.cats.length; openCard(world.cats[(i + (a === 'next' ? 1 : n - 1)) % n], true); return; }
  if (a === 'save-name') {
    const v = (document.getElementById('nm-in') || {}).value || '';
    if (v.trim()) {
      const name = v.trim().slice(0, 16);
      S.names = { ...(S.names || {}), [c.id]: name };
      S.profiles = profilesList().map(p => p.uid === c.id ? { ...p, name } : p);
      if (!S.profiles.some(p => p.uid === c.id)) S.profiles.push({ uid: c.id, breed: c.breed, name, enabled: true });
      c.profile = S.profiles.find(p => p.uid === c.id) || c.profile;
      api.setSettings({ profiles: S.profiles, names: { [c.id]: name } });
      renderCard();
    }
    return;
  }
  if (a === 'add-phrase') {
    const v = ((document.getElementById('ph-in') || {}).value || '').trim().slice(0, 40);
    if (v) { S.phrases = [...(S.phrases || []), v].slice(0, 20); api.setSettings({ phrases: S.phrases }); renderCard(); }
    return;
  }
  if (a === 'remove-cat') {
    const list = profilesList(); if (list.length <= 1) return;
    const msg = S.lang === 'ro' ? `O scoți pe ${c.name} dintre pisicile de pe desktop?` : `Remove ${c.name} from your desktop cats?`;
    if (!window.confirm(msg)) return;
    let profiles = list.filter(p => p.uid !== c.id);
    if (!profiles.some(p => p.enabled) && profiles[0]) profiles[0] = { ...profiles[0], enabled: true };
    S.profiles = profiles;
    api.setSettings({ profiles });
    closeCard();
    return;
  }
  if (a === 'clear-phrases') { S.phrases = []; api.setSettings({ phrases: [] }); renderCard(); return; }
  if (a === 'zoomies-all') doAction('all', 'zoomies');
  else if (a === 'treat-one') doAction(c.id, 'treat');
  else if (['ball', 'mouse', 'laser', 'feather', 'dinner', 'water', 'treat', 'removeball', 'box', 'scratch', 'game'].includes(a)) doAction('all', a);
  else if (['wrestle', 'tag', 'groombuddy', 'cuddle'].includes(a)) doAction(c.id, a);
  else doAction(c.id, a);
  b.classList.add('pop'); setTimeout(() => b.classList.remove('pop'), 180);
});

// ---------------- input ----------------
let dragging = null, pending = null, interactiveNow = false, lastDown = null;
let draggingToy = null, pendingToy = null;
// The fixed objects (food bowl, water fountain, cardboard box, scratching post)
// can be dragged along the floor to a new spot.
function toyAt(x, y) {
  const s = S.size;
  if (world.scratch && Math.abs(x - world.scratch.x) < 34 * s && y > objY(world.scratch) - 104 * s && y < objY(world.scratch) + 6) return world.scratch;
  if (world.box && Math.abs(x - world.box.x) < 58 * s && y > objY(world.box) - 72 * s && y < objY(world.box) + 6) return world.box;
  for (const b of [world.bowl, world.bowl2, world.water, world.water2]) if (b && Math.abs(x - b.x) < 40 * s && y > objY(b) - 76 * s && y < objY(b) + 6) return b;
  return null;
}
function setInteractive(v) { if (v !== interactiveNow) { interactiveNow = v; api.setInteractive(v); } }
function catAt(x, y) { for (let i = world.cats.length - 1; i >= 0; i--) if (world.cats[i].hit(x, y)) return world.cats[i]; return null; }
window.addEventListener('mousedown', e => {
  if (e.button !== 0 || overCard(e.clientX, e.clientY)) return;
  // Grabbing the front/lower part of a fixed object moves the object, even if a
  // cat is sitting in/behind it; grabbing the cat herself (higher up) drags her.
  const t0 = toyAt(e.clientX, e.clientY);
  if (t0 && e.clientY > objY(t0) - 42 * S.size) { pendingToy = { toy: t0, x: e.clientX, y: e.clientY, dx: t0.x - e.clientX, dy: objY(t0) - e.clientY }; return; }
  const c = catAt(e.clientX, e.clientY);
  if (c) sparklesAt(e.clientX, e.clientY, S.size);
  if (!c) { if (t0) pendingToy = { toy: t0, x: e.clientX, y: e.clientY, dx: t0.x - e.clientX, dy: objY(t0) - e.clientY }; return; }
  const now = performance.now();
  if (lastDown && lastDown.cat === c && now - lastDown.t < 380) { lastDown = null; pending = null; c.clicks = []; openCard(c); return; } // double-click
  lastDown = { cat: c, t: now };
  pending = { cat: c, x: e.clientX, y: e.clientY, t: now };
});
window.addEventListener('mousemove', e => {
  cursor.x = e.clientX; cursor.y = e.clientY; cursor.inside = true;
  if (pending && !dragging && Math.hypot(e.clientX - pending.x, e.clientY - pending.y) > 5) {
    dragging = pending.cat; dragging.grab(pending.x, pending.y); pending = null;
    world.cats.splice(world.cats.indexOf(dragging), 1); world.cats.push(dragging); // bring to front
    setInteractive(true);
  }
  if (dragging) dragging.dragTo(e.clientX, e.clientY, performance.now());
  if (pendingToy && !draggingToy && Math.hypot(e.clientX - pendingToy.x, e.clientY - pendingToy.y) > 5) { draggingToy = pendingToy; pendingToy = null; setInteractive(true); }
  if (draggingToy) {
    const t = draggingToy.toy;
    t.x = clamp(e.clientX + draggingToy.dx, minX() + 40, maxX() - 40);
    t.y = clamp(e.clientY + draggingToy.dy, L.wa.y + 130 * S.size, floorY()); // can be left on a higher line
    if (t.until) t.until = Math.max(t.until, performance.now() + 30000); // moving it keeps it around
    if (world.box === t && t.cat) { t.cat.x = t.x; t.cat.y = t.y; } // the cat rides along inside her box
  }
});
window.addEventListener('mouseup', e => {
  if (e.button !== 0) return;
  if (dragging) { dragging.release(); dragging = null; }
  else if (pending) { onClick(pending.cat); }
  pending = null;
  if (draggingToy) { spawnDust(draggingToy.toy.x, objY(draggingToy.toy), S.size * 0.8); draggingToy = null; }
  pendingToy = null;
});
window.addEventListener('blur', () => { if (dragging) { dragging.release(); dragging = null; } pending = null; draggingToy = null; pendingToy = null; });
window.addEventListener('contextmenu', e => { e.preventDefault(); if (overCard(e.clientX, e.clientY)) return; const c = catAt(e.clientX, e.clientY); api.contextMenu(c ? c.id : null, e.clientX, e.clientY); });
function onClick(c) {
  const now = performance.now(); c.clicks = c.clicks.filter(t => now - t < 2500); c.clicks.push(now);
  if (c.sleeping) { c.sleeping = false; c.interrupt(function* () { for (let i = 0; i < 2; i++) addParticle('heart', this.x + rnd(-15, 15), this.y - this.h * 0.7); yield* this.jumpTo(this.x, floorY(), 34, { crouch: 0.05 }); yield* this.wakeUp(); }, 2); return; }
  if (c.clicks.length >= 4) { c.clicks = []; c.interrupt(c.annoyed, 2); return; }
  c.interrupt(c.pet, 2);
}
api.onCursor(p => { cursor.x = p.x; cursor.y = p.y; cursor.inside = p.x >= 0 && p.y >= 0 && p.x <= L.w && p.y <= L.h; });
api.onLayout(l => { L = l; resize(); if (pendingMove) { const go = pendingMove; pendingMove = null; go(); } });
let wasQuiet = false;
function quietTransition() {
  const q = quietNow();
  if (q && !wasQuiet) { // entering quiet hours: settle down for a long nap
    for (const c of world.cats) if (!c.held && !c.sleeping) c.interrupt(function* () { if (this.y < floorY() - 4) yield* this.comeDown(); yield* this.sleepOn(240); }, 2);
  }
  wasQuiet = q;
}
api.onSettings(s => {
  const sizeChanged = s.size !== S.size, langChanged = s.lang !== S.lang;
  const profilesChanged = JSON.stringify(s.profiles || null) !== JSON.stringify(S.profiles || null) || JSON.stringify(s.names || null) !== JSON.stringify(S.names || null);
  S = s;
  if (sizeChanged) world.cats.forEach(c => { c.y = c.perched ? c.y : floorY(); });
  syncCats();
  if ((langChanged || profilesChanged) && card.cat) renderCard();
  quietTransition();
});
api.onInit(d => { L = d.layout; S = d.settings; if (d.version) APP_VERSION = d.version; resize(); syncCats(); });
api.onCmd(m => {
  if (m.cmd === 'action') doAction(m.cat, m.action);
  if (m.cmd === 'update-available') {
    const awake = world.cats.filter(c => !c.sleeping);
    const cat = awake[0] || world.cats[0];
    const cat2 = awake.find(c => c !== cat) || world.cats.find(c => c !== cat);
    const msg = { en: `⬆ New version v${m.version} is out!`, ro: `⬆ A apărut versiunea v${m.version}!`,
      es: `⬆ ¡Nueva versión v${m.version}!`, fr: `⬆ Nouvelle version v${m.version} !`, de: `⬆ Neue Version v${m.version}!` }[S.lang] || `⬆ New version v${m.version} is out!`;
    const hint = { en: 'Menu → ⬆ Update', ro: 'Meniu → ⬆ Actualizare', es: 'Menú → ⬆ Actualizar', fr: 'Menu → ⬆ Mettre à jour', de: 'Menü → ⬆ Update' }[S.lang] || 'Menu → ⬆ Update';
    // Sticky bubbles: one cat announces the version, the other where to update.
    if (cat && cat2) { say(cat, msg, 1800, true); say(cat2, hint, 1800, true); }
    else if (cat) say(cat, msg + ' ' + hint, 1800, true);
  }
});
window.addEventListener('keydown', e => { if (e.key === 'Escape') closeCard(); });

function resize() {
  const dpr = L.dpr || 1; canvas.style.width = L.w + 'px'; canvas.style.height = L.h + 'px';
  canvas.width = Math.round(L.w * dpr); canvas.height = Math.round(L.h * dpr);
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  for (const c of world.cats) { if (!c.perched) c.y = floorY(); c.x = clamp(c.x, minX(), maxX()); }
}

// ---------------- main loop ----------------
let last = performance.now(), prevDirty = [], lastCursor = { x: 0, y: 0 }, stillT = 0;
function frame(now) {
  requestAnimationFrame(frame);
  if (!ready) return;
  const allSleep = world.cats.length && world.cats.every(c => c.sleeping) && !world.particles.length && !world.ball && !dragging && !world.laser && !world.feather && !world.treats.length && !world.game && !card.cat;
  if (allSleep && now - last < 80) return; // idle: ~12 fps
  const dt = Math.min(0.05, (now - last) / 1000); last = now;
  // cursor motion bookkeeping
  const cm = Math.hypot(cursor.x - lastCursor.x, cursor.y - lastCursor.y); lastCursor = { x: cursor.x, y: cursor.y };
  if (cm > 3) { cursor.speed = cm / dt; cursor.still = 0; } else { cursor.still += dt; cursor.speed = 0; }
  // occasionally decide to chase the cursor when it moves near an idle cat
  if (S.chase !== 'never' && cursor.inside) {
    for (const c of world.cats) {
      if (c.prio === 0 && !c.sleeping && cursor.speed > 600 && Math.abs(cursor.y - floorY()) < 260 * c.s && Math.abs(cursor.x - c.x) < 500 * c.s &&
          Math.random() < (S.chase === 'often' ? 0.02 : 0.004)) c.interrupt(function* () { yield* this.look(); yield* this.chase(rnd(6, 12)); }, 1);
    }
  }
  const xsBefore = world.cats.map(c => c.x);
  for (const c of world.cats) {
    c.update(dt);
    // hovering = purring
    if (!c.held && !dragging && c.hit(cursor.x, cursor.y) && cursor.still > 0.8 && !c.sleeping) { c.hover += dt; if (c.hover > 1.2 && c.hoverHeart <= 0) { addParticle('heart', c.x + rnd(-10, 10) * c.s, c.y - c.h * 0.85); c.hoverHeart = 1.4; sound(c, 'purr'); } }
    else c.hover = 0;
  }
  // safety net: a walking or running cat always faces the way she is actually moving (never runs backwards)
  world.cats.forEach((c, i) => {
    const dx = c.x - xsBefore[i];
    if (!c.held && Math.abs(dx) > 0.3 && (c.cur.name === 'run' || c.cur.name === 'walk') && sgn(dx) !== c.dir) c.setDir(sgn(dx));
  });
  updateBall(dt); updateToys(dt); updateParticles(dt);
  if ((frame.qT = (frame.qT || 0) + dt) > 20) { frame.qT = 0; quietTransition(); }
  if (card.cat) { if (!world.cats.includes(card.cat)) closeCard(); else if ((card.t += dt) > 0.4) { card.t = 0; refreshCard(); } }
  // click-through only when not over a cat
  if (!dragging && !pending && !cardDrag && !draggingToy && !pendingToy) setInteractive(overCard(cursor.x, cursor.y) || world.cats.some(c => c.hit(cursor.x, cursor.y)) || !!toyAt(cursor.x, cursor.y));
  // paint (dirty-rect clearing keeps a full-screen canvas cheap)
  for (const r of prevDirty) ctx.clearRect(Math.floor(r.x), Math.floor(r.y), Math.ceil(r.w) + 2, Math.ceil(r.h) + 2);
  const dirty = [];
  drawScratch(dirty);
  drawBoxBack(dirty);
  drawToys(dirty);
  drawBall(dirty);
  for (const c of [...world.cats].sort((a, b) => a.y - b.y)) { const r = c.draw(); if (r) dirty.push(r); }
  drawBoxFront(dirty);
  drawGameHUD(dirty);
  drawParticles(dirty);
  prevDirty = dirty;
}
requestAnimationFrame(frame);

// dev/test hook (used by the automated test, harmless otherwise)
// test hook: render one sound offline and return its samples (used by the automated check only)
async function renderSound(kind, id = 'carol') {
  const keep = [AC, master]; const off = new OfflineAudioContext(1, 44100 * 3, 44100);
  AC = off; master = off.createGain(); master.connect(off.destination); master.gain.value = 1;
  const cat = world.cats.find(c => c.id === id); lastSound.delete(cat);
  const realOn = audioOn; let err = null;
  try { const prev = S.sound; S.sound = 'normal'; sound(cat, kind); S.sound = prev; } catch (e) { err = e; }
  [AC, master] = keep;
  const buf = await off.startRendering(); return Array.from(buf.getChannelData(0));
}
window.addEventListener('error', e => api.log('renderer error: ' + (e.message || e.type)));
  window.addEventListener('unhandledrejection', e => api.log('renderer rejection: ' + (e.reason && e.reason.message || e.reason)));
  setInterval(() => api.log('heartbeat ' + world.cats.map(c => c.id + '@' + Math.round(c.x) + ':' + c.act).join(' ') + ' hidden=' + document.hidden), 60000);
  window.__pets = { renderSound, sound, clipBuf, world, doAction, openCard, closeCard, card, cursor, S: () => S, L: () => L, ready: () => ready, Cat, quietNow, accessoryNow, journal: () => journal, startGame, spawnBox, spawnScratch, profiles: () => profilesList(), breeds: BREEDS, breedOf, profileOf, id2name, syncCats, toyAt };
})();
