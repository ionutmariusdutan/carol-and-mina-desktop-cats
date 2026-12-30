// Carol & Mina — Settings window. All changes go through deskpet.setSettings(patch);
// main validates, saves, and broadcasts the new settings back to every window.
(() => {
'use strict';
const api = window.deskpet || { onInit() {}, onSettings() {}, onSettingsSection() {}, setSettings() {} };
const BREEDS = window.PET_BREEDS || [];
const breedOf = id => BREEDS.find(b => b.id === id) || { id, nameEn: id, nameRo: id, traits: { energy: 1, vocal: 1, social: 1, size: 1 }, bioEn: '', bioRo: '' };

let S = { profiles: [], phrases: [], size: 1, chase: 'sometimes', sound: 'quiet', lang: 'en', quiet: 'off', accessory: 'none', battery: true, autostart: false, displayId: null };
let displays = [], version = '';
let selectedBreed = BREEDS.length > 2 ? BREEDS[2].id : 'carol';
let search = '', newName = '', newNameTouched = false;
let previewFrame = 0;
let importMsg = '';
let wizError = '';
let gh = { signedIn: false, login: null, code: '', busyUid: '', msg: '' };

const T = {
  en: { title: 'Settings', myCats: 'My cats', addCat: 'Add a cat', general: 'General', phrases: 'Custom phrases',
    enabled: 'On screen', delete: 'Delete', confirmDelete: 'Remove %s from your desktop cats?', moveUp: 'Move up', moveDown: 'Move down',
    lastCat: 'At least one cat stays on screen.', maxCats: 'Maximum 12 cats.', search: 'Search breeds…', name: 'Name', add: 'Add cat',
    size: 'Size', small: 'Small', normal: 'Normal', large: 'Large', huge: 'Huge',
    sounds: 'Sounds (meows & purrs)', off: 'Off', quietS: 'Quiet', normalS: 'Normal',
    language: 'Language / Limbă', quietHours: 'Quiet hours', night: 'Night (22:00-08:00)', work: 'Work hours (09:00-17:00)',
    accessories: 'Accessories', none: 'None', bow: 'Bow', collar: 'Collar with bell', hat: 'Hat', holiday: 'Holiday (auto)',
    chasing: 'Cursor chasing', often: 'Often', sometimes: 'Sometimes', never: 'Never',
    battery: 'Show energy battery', autostart: 'Start automatically when I log in', display: 'Display', primary: 'Primary display (auto)',
    phrasePh: 'Your phrase (max 40 chars)', addPhrase: 'Add phrase', clearPhrases: 'Clear phrases', noPhrases: 'No custom phrases yet. Cats will say these in speech bubbles.',
    energy: 'energy', vocal: 'vocal', social: 'social', sizeT: 'size', favToy: 'Favourite toy',
    createCat: 'Create your own cat', step: 'Step', of: 'of', photos: 'Name', generate: 'Generate', uploadSheet: 'Upload sheet', slicePreview: 'Slice & preview', saveProfile: 'Save profile',
    catName: 'Cat name', breedLabel: 'Breed (optional)', breedPh: 'e.g. Persian, Maine Coon, mixed', photosHint: 'You do not upload photos here. In the next step you will attach at least 8 photos of your cat (front and side, more is welcome) directly in Google Gemini, together with a Carol/Mina reference sheet. Here you only need her name.', addPhotos: 'Add photos',
    genHint: 'Copy the prompt, download the 2 reference sheets for both Carol and Mina, then in Google Gemini (Nano Banana) attach the reference + your photos and paste the prompt.',
    copyPrompt: 'Copy prompt', copied: 'Copied!', dlCarol: 'Download Carol reference', dlMina: 'Download Mina reference', openGemini: 'Open Gemini',
    sheetHint: 'Upload BOTH generated sheets: sheet 1 (idle/walk/run/sit) and sheet 2 (sleep/jump/play/stretch), 32 large poses each, 64 frames total.', chooseSheet: 'Sheet 1 (idle, walk, run, sit)', chooseSheet2: 'Sheet 2 (sleep, jump, play, stretch)', slicing: 'Slicing…', sliced: 'poses sliced', gridFallback: 'grid fallback used',
    traitsHint: 'Personality traits (0.7–1.3)', consent: 'I agree to publish this cat in the public GitHub list . Without consent she stays only on this computer.',
    saveCat: 'Save my cat', saved: 'Saved! She is on your desktop.', back: 'Back', next: 'Next', startOver: 'Start over', needName: 'Give your cat a name to continue.', needSheet: 'Upload and slice a sheet first.', exportProfile: 'Export profile (.json)', importProfile: 'Import profile', imported: 'Profile imported!', importError: 'Invalid profile file (needs 32 sprites).', publish: 'Publish on GitHub', unpublish: 'Withdraw from GitHub', publishing: 'Publishing…', ghSignin: 'Sign in with GitHub', ghCode: 'Enter this code on GitHub:', ghWaiting: 'Waiting for authorization…', ghAs: 'GitHub: @', ghSignout: 'Sign out', prOpen: 'Pull request open — waiting for approval', removalReq: 'Removal requested', viewPr: 'View pull request', needConsent: 'Consent was not given — this cat stays local.', consentToggle: 'I agree to publish this cat on GitHub', ghError: 'GitHub error: ', community: 'Community cats', communityHint: 'Cats published by their owners on GitHub. Add one to your desktop!', communityLoad: 'Load community cats', communityLoading: 'Loading…', communityEmpty: 'No community cats yet.', communityAdd: 'Add to desktop', communityAdded: 'Added!', addedBy: 'added by @', published: 'Published on GitHub', badges: 'Name + happiness badges' },
  ro: { title: 'Setări', myCats: 'Pisicile mele', addCat: 'Adaugă o pisică', general: 'General', phrases: 'Fraze proprii',
    enabled: 'Pe ecran', delete: 'Șterge', confirmDelete: 'O scoți pe %s dintre pisicile de pe desktop?', moveUp: 'Mută sus', moveDown: 'Mută jos',
    lastCat: 'Cel puțin o pisică rămâne pe ecran.', maxCats: 'Maximum 12 pisici.', search: 'Caută rase…', name: 'Nume', add: 'Adaugă pisica',
    size: 'Mărime', small: 'Mică', normal: 'Normală', large: 'Mare', huge: 'Uriașă',
    sounds: 'Sunete (mieunat și tors)', off: 'Oprite', quietS: 'Încet', normalS: 'Normal',
    language: 'Language / Limbă', quietHours: 'Ore de liniște', night: 'Noaptea (22:00-08:00)', work: 'Program de lucru (09:00-17:00)',
    accessories: 'Accesorii', none: 'Niciunul', bow: 'Fundiță', collar: 'Zgardă cu clopoțel', hat: 'Pălărie', holiday: 'Sărbători (automat)',
    chasing: 'Vânătoare de cursor', often: 'Des', sometimes: 'Uneori', never: 'Niciodată',
    battery: 'Arată bateria de energie', autostart: 'Pornește automat la autentificare', display: 'Ecran', primary: 'Ecran principal (automat)',
    phrasePh: 'Fraza ta (max 40 de caractere)', addPhrase: 'Adaugă fraza', clearPhrases: 'Șterge frazele', noPhrases: 'Nicio frază proprie încă. Pisicile le vor spune în balonașe.',
    energy: 'energie', vocal: 'vocală', social: 'sociabilă', sizeT: 'mărime', favToy: 'Jucăria preferată',
    createCat: 'Creează-ți pisica', step: 'Pasul', of: 'din', photos: 'Nume', generate: 'Generare', uploadSheet: 'Încarcă sheet-ul', slicePreview: 'Tăiere și previzualizare', saveProfile: 'Salvează profilul',
    catName: 'Numele pisicii', breedLabel: 'Rasa (opțional)', breedPh: 'ex. Persană, Maine Coon, metis', photosHint: 'Nu încarci poze aici. La pasul următor atașezi cel puțin 8 poze cu pisica ta (față și profil, mai multe sunt binevenite) direct în Google Gemini, împreună cu un sheet de referință Carol/Mina. Aici ai nevoie doar de numele ei.', addPhotos: 'Adaugă poze',
    genHint: 'Copiază promptul, descarcă cele 2 sheet-uri de referință pentru Carol și Mina, apoi în Google Gemini (Nano Banana) atașează referința + pozele tale și lipește promptul.',
    copyPrompt: 'Copiază promptul', copied: 'Copiat!', dlCarol: 'Descarcă referința Carol', dlMina: 'Descarcă referința Mina', openGemini: 'Deschide Gemini',
    sheetHint: 'Încarcă AMBELE sheet-uri generate: sheet 1 (idle/walk/run/sit) și sheet 2 (sleep/jump/play/stretch), câte 32 de poze mari, 64 de cadre în total.', chooseSheet: 'Sheet 1 (idle, walk, run, sit)', chooseSheet2: 'Sheet 2 (sleep, jump, play, stretch)', slicing: 'Se taie…', sliced: 'poze tăiate', gridFallback: 's-a folosit grila',
    traitsHint: 'Trăsături de personalitate (0.7–1.3)', consent: 'Sunt de acord ca pisica să fie publicată în lista publică GitHub . Fără acord rămâne doar pe acest calculator.',
    saveCat: 'Salvează pisica', saved: 'Salvată! E pe desktopul tău.', back: 'Înapoi', next: 'Continuă', startOver: 'Reîncepe', needName: 'Dă-i pisicii un nume ca să continui.', needSheet: 'Încarcă și taie mai întâi un sheet.', exportProfile: 'Exportă profilul (.json)', importProfile: 'Importă profil', imported: 'Profil importat!', importError: 'Fișier de profil invalid (trebuie 32 de sprite-uri).', publish: 'Publică pe GitHub', unpublish: 'Retrage de pe GitHub', publishing: 'Se publică…', ghSignin: 'Autentificare cu GitHub', ghCode: 'Introdu codul acesta pe GitHub:', ghWaiting: 'Aștept autorizarea…', ghAs: 'GitHub: @', ghSignout: 'Deconectare', prOpen: 'Pull request deschis — așteaptă aprobarea', removalReq: 'Retragere cerută', viewPr: 'Vezi pull request-ul', needConsent: 'Consimțământul nu a fost dat — pisica rămâne locală.', consentToggle: 'Sunt de acord să public această pisică pe GitHub', ghError: 'Eroare GitHub: ', community: 'Pisicile comunității', communityHint: 'Pisici publicate de stăpânii lor pe GitHub. Adaugă una pe desktop!', communityLoad: 'Încarcă pisicile comunității', communityLoading: 'Se încarcă…', communityEmpty: 'Încă nicio pisică a comunității.', communityAdd: 'Adaugă pe desktop', communityAdded: 'Adăugată!', addedBy: 'adăugată de @', published: 'Publicată pe GitHub', badges: 'Etichete nume + fericire' },
  es: { title: 'Ajustes', myCats: 'Mis gatas', addCat: 'Añadir una gata', general: 'General', phrases: 'Frases propias',
    enabled: 'En pantalla', delete: 'Eliminar', search: 'Buscar razas…', name: 'Nombre', add: 'Añadir gata',
    size: 'Tamaño', sounds: 'Sonidos', language: 'Idioma', quietHours: 'Horas de silencio', accessories: 'Accesorios',
    chasing: 'Perseguir cursor', battery: 'Mostrar batería de energía', autostart: 'Iniciar al iniciar sesión', display: 'Pantalla',
    energy: 'energía', vocal: 'vocal', social: 'social', sizeT: 'tamaño' },
  fr: { title: 'Réglages', myCats: 'Mes chattes', addCat: 'Ajouter une chatte', general: 'Général', phrases: 'Phrases perso',
    enabled: "À l'écran", delete: 'Supprimer', search: 'Chercher une race…', name: 'Nom', add: 'Ajouter',
    size: 'Taille', sounds: 'Sons', language: 'Langue', quietHours: 'Heures calmes', accessories: 'Accessoires',
    chasing: 'Chasse du curseur', battery: "Afficher la batterie d'énergie", autostart: "Démarrer à l'ouverture de session", display: 'Écran',
    energy: 'énergie', vocal: 'vocale', social: 'sociale', sizeT: 'taille' },
  de: { title: 'Einstellungen', myCats: 'Meine Katzen', addCat: 'Katze hinzufügen', general: 'Allgemein', phrases: 'Eigene Sprüche',
    enabled: 'Auf dem Bildschirm', delete: 'Löschen', search: 'Rassen suchen…', name: 'Name', add: 'Katze hinzufügen',
    size: 'Größe', sounds: 'Geräusche', language: 'Sprache', quietHours: 'Ruhezeiten', accessories: 'Accessoires',
    chasing: 'Cursor jagen', battery: 'Energiebatterie anzeigen', autostart: 'Automatisch bei Anmeldung starten', display: 'Bildschirm',
    energy: 'Energie', vocal: 'stimmlich', social: 'sozial', sizeT: 'Größe' },
};
const t = k => (T[S.lang] && T[S.lang][k]) || T.en[k] || k;
const esc = v => String(v == null ? '' : v).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const breedName = b => (S.lang === 'ro' ? b.nameRo : b.nameEn) || b.nameEn;
const breedBio = b => (S.lang === 'ro' ? b.bioRo : b.bioEn) || b.bioEn || '';
const profiles = () => Array.isArray(S.profiles) ? S.profiles : [];
const sendProfiles = list => api.setSettings({ profiles: list });

function traitBars(b) {
  const tr = b.traits || {};
  return '<div class="traits">' + ['energy', 'vocal', 'social', 'size'].map(k => {
    const v = Math.max(0.5, Math.min(1.5, tr[k] || 1));
    return `<div class="trait"><span>${esc(t(k === 'size' ? 'sizeT' : k))}</span><div class="bar"><div class="fill" style="width:${Math.round((v - 0.5) * 100)}%"></div></div></div>`;
  }).join('') + '</div>';
}

function galleryHtml() {
  const q = search.trim().toLowerCase();
  const list = BREEDS.filter(b => !q || b.nameEn.toLowerCase().includes(q) || b.nameRo.toLowerCase().includes(q) || b.id.includes(q));
  if (!list.length) return '<div class="hint">—</div>';
  return list.map(b => `
    <button type="button" class="breed-card${b.id === selectedBreed ? ' sel' : ''}" data-breed="${esc(b.id)}">
      ${b.isNew ? '<span class="new-badge">NEW</span>' : ''}
      <img src="../assets/${esc(b.id)}/idle_0.png" alt="">
      <div class="bn">${esc(breedName(b))}</div>
      ${traitBars(b)}
    </button>`).join('');
}

function addAreaHtml() {
  const b = breedOf(selectedBreed);
  const nameVal = newNameTouched ? newName : breedName(b).replace(/\s*\(.*\)\s*$/, '');
  const full = profiles().length >= 12;
  return `
    <img id="preview" src="../assets/${esc(b.id)}/walk_0.png" alt="">
    <div class="grow">
      <div><strong>${esc(breedName(b))}</strong></div>
      <div class="bio">${esc(breedBio(b))}</div>
      <input type="text" id="new-name" maxlength="16" placeholder="${esc(t('name'))}" value="${esc(nameVal)}">
      <button type="button" class="primary" id="add-btn" ${full ? 'disabled' : ''}>${esc(t('add'))}</button>
      ${full ? `<span class="hint">${esc(t('maxCats'))}</span>` : ''}
    </div>`;
}

function selectHtml(id, label, options, value) {
  return `<div class="frm"><label for="${id}">${esc(label)}</label><select id="${id}">` +
    options.map(([v, l]) => `<option value="${esc(v)}"${String(v) === String(value) ? ' selected' : ''}>${esc(l)}</option>`).join('') +
    '</select></div>';
}

// ---------- v4: Create your own cat (guided Gemini pack) ----------
const WKEY = 'deskpet-create-cat-v1';
const wiz = { step: 1, name: '', breed: '', bio: '', photoNames: [], photos: [], sheetName: '', sprites: null, fallback: false,
  traits: { energy: 1, vocal: 1, social: 1, size: 1 }, consent: false, slicing: 0, copied: false, saved: false };
try { const saved = JSON.parse(localStorage.getItem(WKEY) || '{}');
  if (saved && typeof saved === 'object') { wiz.step = Math.max(1, Math.min(5, saved.step || 1)); wiz.name = saved.name || '';
    wiz.photoNames = Array.isArray(saved.photoNames) ? saved.photoNames : [];
    if (saved.traits) wiz.traits = { ...wiz.traits, ...saved.traits }; wiz.consent = !!saved.consent; }
} catch (e) {}
function wizSave() { try { localStorage.setItem(WKEY, JSON.stringify({ step: wiz.step, name: wiz.name, breed: wiz.breed, photoNames: wiz.photoNames, traits: wiz.traits, consent: wiz.consent })); } catch (e) {} }
const wizPct = () => Math.round(((wiz.step - 1) + (wiz.step === 1 ? (wiz.name.trim() ? 1 : 0) : wiz.step === 4 && wiz.slicing ? wiz.slicing / 32 : 0)) / 5 * 100);

const BREED_PRESETS = {
  'Persian': { traits: { energy: 0.85, vocal: 0.85, social: 1.05, size: 1.0 }, bioEn: 'Persian: long luxurious coat, round face, calm and gentle. Loves quiet laps and long naps; needs daily brushing.', bioRo: 'Persană: blană lungă și bogată, față rotundă, calmă și blândă. Iubește liniștea și somnul lung; periaj zilnic.' },
  'Bengal': { traits: { energy: 1.3, vocal: 1.1, social: 1.0, size: 1.1 }, bioEn: 'Bengal: wild leopard spots, athletic and vocal. Needs play, climbing and attention.', bioRo: 'Bengal: pete ca de leopard, atletică și vocală. Are nevoie de joacă și atenție.' },
  'Ragdoll': { traits: { energy: 0.8, vocal: 0.8, social: 1.25, size: 1.15 }, bioEn: 'Ragdoll: big, floppy and devoted. Goes limp in your arms and follows you everywhere.', bioRo: 'Ragdoll: mare, moale și devotată. Se relaxează în brațe și te urmează peste tot.' },
  'Siamese': { traits: { energy: 1.15, vocal: 1.3, social: 1.2, size: 0.95 }, bioEn: 'Siamese: elegant points and a famous voice. Chatty, clever and people-oriented.', bioRo: 'Siameză: elegantă și celebră pentru voce. Vorbăreață, deșteaptă și atașată de oameni.' },
  'Sphynx': { traits: { energy: 1.1, vocal: 1.0, social: 1.25, size: 0.95 }, bioEn: 'Sphynx: hairless, warm and clownish. Craves body heat and constant company.', bioRo: 'Sphynx: fără blană, caldă și caraghioasă. Caută căldură și companie constantă.' },
  'Scottish Fold': { traits: { energy: 0.9, vocal: 0.8, social: 1.1, size: 1.0 }, bioEn: 'Scottish Fold: folded ears and a round owl face. Sweet, calm and cuddly.', bioRo: 'Scottish Fold: urechi pliate și față rotundă de bufniță. Dulce, calmă și lipicioasă.' },
  'Norwegian Forest': { traits: { energy: 1.0, vocal: 0.85, social: 1.0, size: 1.2 }, bioEn: 'Norwegian Forest: big Viking cat with a thick double coat. Friendly and a great climber.', bioRo: 'Pădure norvegiană: pisică mare de viking, blană dublă groasă. Prietenoasă și cățărătoare.' },
  'Siberian': { traits: { energy: 1.05, vocal: 0.9, social: 1.1, size: 1.15 }, bioEn: 'Siberian: sturdy, fluffy and playful, with a dog-like loyalty.', bioRo: 'Siberiană: robustă, pufoasă și jucăușă, cu loialitate de câine.' },
  'Turkish Angora': { traits: { energy: 1.15, vocal: 1.0, social: 1.05, size: 0.95 }, bioEn: 'Turkish Angora: silky white coat and graceful moves. Smart, lively and elegant.', bioRo: 'Angora turcească: blană mătăsoasă și mișcări grațioase. Deșteaptă și vioaie.' },
  'Mixed breed / Metis': { traits: { energy: 1.0, vocal: 1.0, social: 1.05, size: 1.0 }, bioEn: 'Mixed breed: one of a kind, with the best of everything.', bioRo: 'Metis: unică, cu ce e mai bun din toate.' },
};

const BREED_ALIASES = { 'albastru de rusia':'russian blue','angora turcească':'turkish angora','balineză':'balinese','bengaleză':'bengal','birmaneză':'birman','burmeză':'burmese','egyptian mau - pisica egipteană':'egyptian mau','himalayana':'himalayan','la perm':'laperm','norvegiana de pădure':'norwegian forest','pisica abisiană':'abyssinian','pisica bobtail japonez cu părul lung':'japanese bobtail','pisica bobtail japonez cu părul scurt':'japanese bobtail','pisica orientală cu păr lung':'oriental','pisica orientală cu păr scurt':'oriental','pisica persană cu păr lung':'persian','pisica siameză':'siamese','siberiană de pădure':'siberian','sphynx - pisica egipteană':'sphynx','metis / mixed breed':'mixed breed / metis' };
function breedPreset(name) {
  let n = (name || '').trim().toLowerCase();
  if (BREED_ALIASES[n]) n = BREED_ALIASES[n];
  if (!n) return null;
  for (const b of (window.PET_BREEDS || [])) {
    const base = b.nameEn.replace(/\s*\(.*\)\s*$/, '').toLowerCase();
    if (base === n) return { traits: b.traits, bioEn: b.bioEn, bioRo: b.bioRo };
  }
  for (const k of Object.keys(BREED_PRESETS)) if (k.toLowerCase() === n) return BREED_PRESETS[k];
  return null;
}

function wizPrompt() {
  return 'Create this same high-detail, clear, larger-sprite sheet for my cat. Turn my cat from these reference photos into a cute 2D pixel-art game character that I can use as an animated desktop pet, using the attached Carol/Mina sheet ONLY as the style and layout template. ' +
  'Preserve my cat\'s distinctive fur, eye colour, nose, facial markings, collar and body proportions. Make it adorable and expressive while keeping it recognizable as my actual cat. ' +
  'Create TWO game-ready sprite sheets at 2K resolution (2688x1512), each with exactly 32 large poses in 4 rows x 8 columns, 64 frames total. Use the attached Carol and Mina sheets as the reference model for layout, size and style. Include many intermediate in-between frames for fluid motion: smooth walking and running leg cycles, a full jump arc (crouch, take-off, airborne, landing) and natural transitions between poses (blinking, head turns, tail movement, breathing while sleeping, paw raises while playing, yawning and shaking while stretching). Each frame must differ slightly from the previous one so the animation flows without jumps. SHEET 1: row 1 idle and blinking x8, row 2 walking x8, row 3 running x8, row 4 sitting x8. SHEET 2 (same cat, same size and style): row 1 sleeping x8, row 2 jumping x8, row 3 playing with its paws x8, row 4 stretching x8. Generate sheet 1 first, then sheet 2. ' +
  'Plain uniform cream background (#f9f3e4), no text, no labels, no borders, no shadows, each pose fully inside its cell, same cat size in every pose, feet aligned.';
}
function wizHtml() {
  const steps = [t('photos'), t('generate'), t('uploadSheet'), t('slicePreview'), t('saveProfile')];
  let body = '';
  if (wiz.step === 1) body = `
    <div class="frm"><label>${esc(t('catName'))}</label><input type="text" id="wiz-name" maxlength="16" value="${esc(wiz.name)}"></div>
    <div class="frm"><label>${esc(t('breedLabel'))}</label><input type="text" id="wiz-breed" list="breed-list" maxlength="32" placeholder="${esc(t('breedPh'))}" value="${esc(wiz.breed)}"><datalist id="breed-list"><option value="Albastru de Rusia"></option><option value="American Shorthair"></option><option value="American Wirehair"></option><option value="Angora turcească"></option><option value="Asian"></option><option value="Australian Mist"></option><option value="Balineză"></option><option value="Bengaleză"></option><option value="Birmaneză"></option><option value="Bombay"></option><option value="British Longhair"></option><option value="British Shorthair"></option><option value="Burmeză"></option><option value="Burmilla"></option><option value="Chartreux"></option><option value="Chinchilla"></option><option value="Cornish Rex"></option><option value="Cymrics"></option><option value="Devon Rex"></option><option value="Egyptian Mau - Pisica egipteană"></option><option value="Exotic Shorthair"></option><option value="Himalayana"></option><option value="Khao Manee"></option><option value="Korat"></option><option value="La Perm"></option><option value="Lykoi"></option><option value="Maine Coon"></option><option value="Manx"></option><option value="Munchkin"></option><option value="Nebelung"></option><option value="Norvegiana de Pădure"></option><option value="Ocicat"></option><option value="Pisica abisiană"></option><option value="Pisica Bobtail Japonez Cu Părul Lung"></option><option value="Pisica Bobtail Japonez Cu Părul Scurt"></option><option value="Pisica Orientală cu păr lung"></option><option value="Pisica Orientală cu păr scurt"></option><option value="Pisica Persană cu păr lung"></option><option value="Pisica siameză"></option><option value="Pixie-bob"></option><option value="Ragamuffin"></option><option value="Ragdoll"></option><option value="Savannah"></option><option value="Scottish Fold"></option><option value="Selkirk Rex"></option><option value="Siberiană de pădure"></option><option value="Singapura"></option><option value="Snowshoe"></option><option value="Somali"></option><option value="Sphynx - Pisica egipteană"></option><option value="Thai"></option><option value="Tiffanie"></option><option value="Tonkinese"></option><option value="Toyger"></option><option value="Turkish Van"></option><option value="Metis / Mixed breed"></option><option value="Altă rasă / Other"></option></datalist></div>
    ${wiz.bio ? `<div class="hint">${esc(wiz.bio)}</div>` : ''}<div class="hint">${esc(t('photosHint'))}</div>`;
  else if (wiz.step === 2) body = `
    <div class="hint">${esc(t('genHint'))}</div>
    <textarea id="wiz-prompt" rows="6" readonly>${esc(wizPrompt())}</textarea>
    <div class="wiz-btns">
      <button type="button" id="wiz-copy">${esc(wiz.copied ? t('copied') : t('copyPrompt'))}</button>
      <button type="button" id="wiz-dl-carol">${esc(t('dlCarol'))}</button>
      <button type="button" id="wiz-dl-mina">${esc(t('dlMina'))}</button>
      <a href="https://gemini.google.com" target="_blank" rel="noreferrer"><button type="button">${esc(t('openGemini'))}</button></a>
    </div>`;
  else if (wiz.step === 3) body = `
    <div class="hint">${esc(t('sheetHint'))}</div>
    <div class="frm"><label>${esc(t('chooseSheet'))}</label><input type="file" id="wiz-sheet1" accept="image/*"></div>
    <div class="frm"><label>${esc(t('chooseSheet2'))}</label><input type="file" id="wiz-sheet2" accept="image/*"></div>
    ${wiz.sheetName ? `<div class="hint">${esc(wiz.sheetName)}</div>` : ''}${wizError ? `<div class="hint">⚠️ ${esc(wizError)}</div>` : ''}`;
  else if (wiz.step === 4) body = wiz.slicing
    ? `<div class="hint">${esc(t('slicing'))} ${wiz.slicing}/32</div>`
    : wiz.sprites ? `<div class="hint">64 ${esc(t('sliced'))}${wiz.fallback ? ' (' + esc(t('gridFallback')) + ')' : ''}</div>
      <div class="wiz-thumbs big">${Object.values(wiz.sprites).map(p => `<img src="${p}" alt="">`).join('')}</div>`
    : `<div class="hint">${esc(t('needSheet'))}</div>`;
  else body = `
    <div class="frm"><label>${esc(t('catName'))}</label><input type="text" id="wiz-name" maxlength="16" value="${esc(wiz.name)}"></div>
    ${wiz.bio ? `<div class="hint">${esc(wiz.breed)} — ${esc(wiz.bio)}</div>` : ''}<div class="hint">${esc(t('traitsHint'))}</div>
    ${['energy', 'vocal', 'social', 'size'].map(k => `
      <div class="frm"><label>${esc(t(k === 'size' ? 'sizeT' : k))} <span id="wiz-tv-${k}">${wiz.traits[k].toFixed(2)}</span></label>
      <input type="range" class="wiz-trait" data-k="${k}" min="0.7" max="1.3" step="0.05" value="${wiz.traits[k]}"></div>`).join('')}
    <label class="wiz-consent"><input type="checkbox" id="wiz-consent" ${wiz.consent ? 'checked' : ''}> ${esc(t('consent'))}</label>
    ${wiz.saved ? `<div class="hint">✅ ${esc(t('saved'))}</div>` : ''}`;
  const canNext = wiz.step === 1 ? !!wiz.name.trim() : wiz.step === 3 ? !!(wiz.sprites && Object.keys(wiz.sprites).length >= 64) : wiz.step === 4 ? !!wiz.sprites : true;
  return `<section id="sec-create">
    <h2>🐾 ${esc(t('createCat'))}</h2>
    <div class="wiz-steps">${steps.map((s, i) => `<span class="${i + 1 === wiz.step ? 'on' : i + 1 < wiz.step ? 'done' : ''}">${i + 1}. ${esc(s)}</span>`).join('')}</div>
    <div class="wiz-bar"><div class="wiz-fill" style="width:${wizPct()}%"></div></div>
    <div class="hint">${esc(t('step'))} ${wiz.step} ${esc(t('of'))} 5 · ${wizPct()}%</div>
    ${body}
    <div class="wiz-btns">
      <button type="button" id="wiz-back" ${wiz.step === 1 ? 'disabled' : ''}>${esc(t('back'))}</button>
      ${wiz.step < 5 ? `<button type="button" class="primary" id="wiz-next" ${canNext ? '' : 'disabled'}>${esc(t('next'))}</button>`
        : `<button type="button" class="primary" id="wiz-save" ${wiz.sprites && wiz.name.trim() ? '' : 'disabled'}>${esc(t('saveCat'))}</button>`}
      <button type="button" id="wiz-reset">${esc(t('startOver'))}</button>
    </div>
    ${wiz.step === 1 && !wiz.name.trim() ? `<div class="hint">${esc(t('needName'))}</div>` : ''}
  </section>`;
}
function wizSliceFile(file, part) {
  wizError = '';
  const reader = new FileReader();
  reader.onerror = () => { wizError = 'Could not read that image file. Try a PNG or JPEG sprite sheet.'; render(); };
  reader.onload = () => {
  const url = reader.result;
  const img = new Image();
  img.onerror = () => { wizError = 'Could not read that image file. Try a PNG or JPEG sprite sheet.'; if (api.log) api.log('wizard sheet read error: ' + file.name); render(); };
  img.onload = () => { try {
    const c = document.createElement('canvas'); c.width = img.naturalWidth; c.height = img.naturalHeight;
    const g = c.getContext('2d'); g.drawImage(img, 0, 0);
    const data = g.getImageData(0, 0, c.width, c.height);
    wiz.step = 4; wiz.slicing = 0; wizSave(); render();
    // Let the progress UI paint, then slice (synchronous, ~1s) with progress callbacks.
    setTimeout(() => { try {
      const r = window.PET_SLICE.sliceSheet({ width: c.width, height: c.height, data: data.data },
        done => { wiz.slicing = done; const el = document.querySelector('#sec-create .hint'); if (el) el.textContent = t('slicing') + ' ' + done + '/32'; }, part === 2 ? ['sleep','jump','play','stretch'] : ['idle','walk','run','sit']);
      wiz.fallback = r.fallback;
      wiz.sprites = wiz.sprites || {};
      for (const f of r.frames) {
        const src = document.createElement('canvas'); src.width = f.width; src.height = f.height;
        src.getContext('2d').putImageData(new ImageData(f.data, f.width, f.height), 0, 0);
        const out = document.createElement('canvas'); out.width = 200; out.height = 160;
        const og = out.getContext('2d'); og.imageSmoothingEnabled = true; og.imageSmoothingQuality = 'high';
        og.drawImage(src, Math.round((200 - f.scaledW) / 2), 158 - f.scaledH, f.scaledW, f.scaledH);
        wiz.sprites[f.name] = out.toDataURL('image/png');
      }
      wiz.slicing = 0; if (Object.keys(wiz.sprites).length < 64) wiz.step = 3; wizSave(); render();
    } catch (e) { wiz.step = 3; wiz.slicing = 0; wizError = 'Slicing failed: ' + e.message; if (api.log) api.log('wizard slice error: ' + e.message); render(); } }, 30);
    } catch (e) { wizError = 'Could not process that image: ' + e.message; if (api.log) api.log('wizard sheet error: ' + e.message); render(); }
  };
  img.src = url;
  };
  reader.readAsDataURL(file);
}


function publishHtml(p) {
  if (!p.custom) return '';
  const pub = p.custom.published;
  let inner = '';
  const consentBox = pub ? '' : `<label class="hint"><input type="checkbox" class="gh-consent" data-uid="${esc(p.uid)}" ${p.custom.consent ? 'checked' : ''}> ${esc(t('consentToggle'))}</label> `;
  if (!p.custom.consent) inner = consentBox + `<span class="hint">${esc(t('needConsent'))}</span>`;
  else if (gh.busyUid === p.uid) inner = `<span class="hint">${esc(t('publishing'))}</span>`;
  else if (pub && pub.state === 'published') inner = `<span class="hint">✅ ${esc(t('published'))}</span> <button type="button" class="gh-unpublish" data-uid="${esc(p.uid)}">${esc(t('unpublish'))}</button>`;
  else if (pub && pub.state === 'removal-requested') inner = `<span class="hint">${esc(t('removalReq'))}</span> ${pub.prUrl ? `<button type="button" class="gh-pr" data-url="${esc(pub.prUrl)}">${esc(t('viewPr'))}</button>` : ''}`;
  else if (pub) inner = `<span class="hint">${esc(t('prOpen'))}</span> ${pub.prUrl ? `<button type="button" class="gh-pr" data-url="${esc(pub.prUrl)}">${esc(t('viewPr'))}</button>` : ''} <button type="button" class="gh-unpublish" data-uid="${esc(p.uid)}">${esc(t('unpublish'))}</button>`;
  else inner = consentBox + `<button type="button" class="gh-publish" data-uid="${esc(p.uid)}">${esc(t('publish'))}</button>`;
  return `<div class="publish-row">${inner}</div>`;
}
let community = { loaded: false, loading: false, cats: [], msg: '', added: {} };
function communityHtml() {
  let inner = '';
  if (community.loading) inner = `<div class="hint">${esc(t('communityLoading'))}</div>`;
  else if (!community.loaded) inner = `<button type="button" id="community-load">${esc(t('communityLoad'))}</button>`;
  else if (!community.cats.length) inner = `<div class="hint">${esc(t('communityEmpty'))}</div>`;
  else inner = '<div class="gallery">' + community.cats.map(c => `
    <div class="breed-card">
      <img src="${esc(c.idleUrl)}" alt="">
      <div><b>${esc(c.name)}</b>${c.breed ? ' (' + esc(c.breed) + ')' : ''}</div>
      <div class="hint">${esc(t('addedBy'))}${esc(c.owner)}</div>
      ${c.bio ? `<div class="hint">${esc(c.bio)}</div>` : ''}
      <button type="button" class="community-add" data-slug="${esc(c.slug)}" ${community.added[c.slug] ? 'disabled' : ''}>${esc(community.added[c.slug] ? t('communityAdded') : t('communityAdd'))}</button>
    </div>`).join('') + '</div>';
  return `<section id="sec-community"><h2>🐾 ${esc(t('community'))}</h2>
    <div class="hint">${esc(t('communityHint'))}</div>${inner}
    ${community.msg ? `<div class="hint">${esc(community.msg)}</div>` : ''}</section>`;
}
function githubHtml() {
  if (!profiles().some(p => p.custom && p.custom.consent)) return '';
  let inner;
  if (gh.code) inner = `<span class="hint">${esc(t('ghCode'))} <b>${esc(gh.code)}</b> · ${esc(t('ghWaiting'))}</span>`;
  else if (gh.signedIn) inner = `<span class="hint">${esc(t('ghAs'))}${esc(gh.login || '')}</span> <button type="button" id="gh-signout">${esc(t('ghSignout'))}</button>`;
  else inner = `<button type="button" id="gh-signin">${esc(t('ghSignin'))}</button>`;
  return `<div class="publish-row">${inner}${gh.msg ? ` <span class="hint">${esc(gh.msg)}</span>` : ''}</div>`;
}

function render() {
  const list = profiles();
  const enabledCount = list.filter(p => p.enabled).length;
  document.title = 'Carol & Mina — ' + t('title');
  document.getElementById('app').innerHTML = `
    <h1>🐱 ${esc(t('title'))}</h1>
    <div class="ver">Carol &amp; Mina${version ? ' v' + esc(version) : ''}</div>

    <section id="sec-cats">
      <h2>${esc(t('myCats'))}</h2>
      ${list.map((p, i) => `
        <div class="cat-row">
          <img src="${p.custom && p.custom.sprites ? esc(p.custom.sprites.idle_0) : '../assets/' + esc(p.breed) + '/idle_0.png'}" alt="">
          <div class="grow">
            <input type="text" class="cat-name" data-uid="${esc(p.uid)}" maxlength="16" value="${esc(p.name)}" aria-label="${esc(t('name'))}">
            <div class="breed">${esc(p.custom ? t('createCat') : breedName(breedOf(p.breed)))}</div>
          </div>
          <label class="en"><input type="checkbox" class="cat-enabled" data-uid="${esc(p.uid)}" ${p.enabled ? 'checked' : ''} ${p.enabled && enabledCount <= 1 ? 'disabled' : ''}> ${esc(t('enabled'))}</label>
          <div class="btns">
            <button type="button" class="cat-up" data-uid="${esc(p.uid)}" title="${esc(t('moveUp'))}" ${i === 0 ? 'disabled' : ''}>↑</button>
            <button type="button" class="cat-down" data-uid="${esc(p.uid)}" title="${esc(t('moveDown'))}" ${i === list.length - 1 ? 'disabled' : ''}>↓</button>
            ${p.custom ? `<button type="button" class="cat-export" data-uid="${esc(p.uid)}" title="${esc(t('exportProfile'))}">⬇</button>` : ''}
            <button type="button" class="cat-del" data-uid="${esc(p.uid)}" title="${esc(t('delete'))}" ${list.length <= 1 ? 'disabled' : ''}>🗑</button>
          </div>
        </div>${publishHtml(p)}`).join('')}
      ${githubHtml()}
      <div class="hint">${esc(t('lastCat'))}</div>
      <div class="frm"><label>${esc(t('importProfile'))}</label><input type="file" id="import-profile" accept=".json,application/json"></div>
      ${importMsg ? `<div class="hint">${esc(importMsg)}</div>` : ''}
    </section>

    <section id="sec-add">
      <h2>${esc(t('addCat'))}</h2>
      <input type="text" class="search" id="breed-search" placeholder="${esc(t('search'))}" value="${esc(search)}">
      <div class="gallery" id="gallery">${galleryHtml()}</div>
      <div class="add-row" id="add-area">${addAreaHtml()}</div>
    </section>

    ${wizHtml()}

    ${communityHtml()}

    <section id="sec-general">
      <h2>${esc(t('general'))}</h2>
      ${selectHtml('opt-size', t('size'), [[0.75, t('small')], [1, t('normal')], [1.5, t('large')], [2, t('huge')]], S.size)}
      ${selectHtml('opt-sound', t('sounds'), [['off', t('off')], ['quiet', t('quietS')], ['normal', t('normalS')]], S.sound)}
      ${selectHtml('opt-lang', t('language'), [['en', 'English'], ['ro', 'Română'], ['es', 'Español'], ['fr', 'Français'], ['de', 'Deutsch']], S.lang)}
      ${selectHtml('opt-quiet', t('quietHours'), [['off', t('off')], ['night', t('night')], ['work', t('work')]], S.quiet)}
      ${selectHtml('opt-accessory', t('accessories'), [['none', t('none')], ['bow', t('bow')], ['collar', t('collar')], ['hat', t('hat')], ['holiday', t('holiday')]], S.accessory)}
      ${selectHtml('opt-chase', t('chasing'), [['often', t('often')], ['sometimes', t('sometimes')], ['never', t('never')]], S.chase)}
      ${selectHtml('opt-display', t('display'), [['', t('primary')], ['all', S.lang === 'ro' ? 'Toate ecranele' : 'All displays'], ...displays.map(d => [d.id, d.label])], S.displayId == null ? '' : S.displayId)}
      <div class="frm"><label for="opt-battery">${esc(t('battery'))}</label><input type="checkbox" id="opt-battery" ${S.battery !== false ? 'checked' : ''}></div>
      <div class="frm"><label for="opt-badges">${esc(t('badges'))}</label><input type="checkbox" id="opt-badges" ${S.badges ? 'checked' : '' }></div>
      <div class="frm"><label for="opt-autostart">${esc(t('autostart'))}</label><input type="checkbox" id="opt-autostart" ${S.autostart ? 'checked' : ''}></div>
    </section>

    <section id="sec-phrases">
      <h2>${esc(t('phrases'))}</h2>
      ${(S.phrases && S.phrases.length)
        ? '<ul class="phrases">' + S.phrases.map(p => `<li>${esc(p)}</li>`).join('') + '</ul>'
        : `<div class="hint">${esc(t('noPhrases'))}</div>`}
      <div class="phrase-add">
        <input type="text" id="phrase-input" maxlength="40" placeholder="${esc(t('phrasePh'))}">
        <button type="button" id="phrase-add-btn">${esc(t('addPhrase'))}</button>
        <button type="button" id="phrase-clear-btn" ${S.phrases && S.phrases.length ? '' : 'disabled'}>${esc(t('clearPhrases'))}</button>
      </div>
    </section>`;
}

// Live preview: cycle the selected breed's walk frames.
setInterval(() => {
  const img = document.getElementById('preview');
  if (!img) return;
  previewFrame = (previewFrame + 1) % 4;
  img.src = `../assets/${selectedBreed}/walk_${previewFrame}.png`;
}, 180);

function focusSection(section) {
  if (!section) return;
  const el = document.getElementById(section === 'add' ? 'sec-add' : 'sec-' + section);
  if (!el) return;
  el.scrollIntoView({ behavior: 'smooth', block: 'start' });
  el.classList.add('flash');
  setTimeout(() => el.classList.remove('flash'), 1600);
  if (section === 'add') { const s = document.getElementById('breed-search'); if (s) s.focus(); }
}

const app = document.getElementById('app');
app.addEventListener('input', e => {
  if (e.target.id === 'breed-search') {
    search = e.target.value;
    document.getElementById('gallery').innerHTML = galleryHtml(); // keep search focus
  } else if (e.target.id === 'new-name') {
    newName = e.target.value; newNameTouched = true;
  } else if (e.target.id === 'wiz-breed') {
    wiz.breed = e.target.value.slice(0, 32);
    const pr = breedPreset(wiz.breed);
    if (pr) { wiz.traits = { ...pr.traits }; wiz.bio = (S.lang === 'ro' ? pr.bioRo : pr.bioEn) || ''; }
    wizSave();
  } else if (e.target.id === 'wiz-name') {
    wiz.name = e.target.value.slice(0, 16); wizSave();
    const sv = document.getElementById('wiz-save'); if (sv) sv.disabled = !(wiz.sprites && wiz.name.trim());
    const nx = document.getElementById('wiz-next'); if (nx && wiz.step === 1) nx.disabled = !wiz.name.trim();
  } else if (e.target.classList.contains('wiz-trait')) {
    wiz.traits[e.target.dataset.k] = parseFloat(e.target.value); wizSave();
    const lab = document.getElementById('wiz-tv-' + e.target.dataset.k);
    if (lab) lab.textContent = wiz.traits[e.target.dataset.k].toFixed(2);
  }
});
app.addEventListener('change', e => {
  const el = e.target;
  if (el.id === 'wiz-photos') {
    const files = [...el.files];
    wiz.photoNames = [...wiz.photoNames, ...files.map(f => f.name)]; // append: more than 8 welcome
    let pending = files.length;
    if (!pending) { wizSave(); render(); return; }
    files.forEach(f => { const r = new FileReader();
      r.onload = () => { wiz.photos.push(r.result); if (--pending === 0) { wizSave(); render(); } };
      r.onerror = () => { if (--pending === 0) { wizSave(); render(); } };
      r.readAsDataURL(f); });
    return;
  }
  if ((el.id === 'wiz-sheet1' || el.id === 'wiz-sheet2') && el.files[0]) { wiz.sheetName = el.files[0].name; wizSliceFile(el.files[0], el.id === 'wiz-sheet2' ? 2 : 1); return; }
  if (el.id === 'wiz-consent') { wiz.consent = el.checked; wizSave(); return; }
  if (el.classList && el.classList.contains('gh-consent')) {
    sendProfiles(profiles().map(p => p.uid === el.dataset.uid && p.custom
      ? { ...p, custom: { ...p.custom, consent: el.checked } } : p));
    return;
  }
  if (el.id === 'import-profile' && el.files[0]) {
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const data = JSON.parse(reader.result);
        const prof = data && data.profile ? data.profile : data;
        const anims = ['idle','walk','run','sit','sleep','jump','play','stretch'];
        const ok = prof && prof.custom && prof.custom.sprites && anims.every(a => [0,1,2,3].every(i => {
          const v = prof.custom.sprites[a + '_' + i];
          return typeof v === 'string' && v.startsWith('data:image/png;base64,') && v.length <= 300 * 1024;
        }));
        const list = profiles();
        if (!ok || list.length >= 12) { importMsg = t('importError'); render(); return; }
        const stamp = Date.now().toString(36);
        const traits = {};
        for (const k of ['energy','vocal','social','size']) { const v = Number(prof.custom.traits && prof.custom.traits[k]); traits[k] = Number.isFinite(v) ? Math.max(0.7, Math.min(1.3, v)) : 1; }
        sendProfiles([...list, { uid: 'custom-' + stamp, breed: 'custom-' + stamp,
          name: String(prof.name || 'Cat').trim().slice(0, 16) || 'Cat', enabled: true,
          custom: { sprites: prof.custom.sprites, traits, consent: prof.custom.consent === true } }]);
        importMsg = '✅ ' + t('imported');
      } catch (err) { importMsg = t('importError'); render(); }
    };
    reader.readAsText(el.files[0]);
    return;
  }
  if (el.classList.contains('cat-name')) {
    const name = el.value.trim().slice(0, 16);
    if (!name) { render(); return; }
    sendProfiles(profiles().map(p => p.uid === el.dataset.uid ? { ...p, name } : p));
  } else if (el.classList.contains('cat-enabled')) {
    const list = profiles().map(p => p.uid === el.dataset.uid ? { ...p, enabled: el.checked } : p);
    if (!list.some(p => p.enabled)) { render(); return; } // never disable the last cat
    sendProfiles(list);
  } else if (el.id === 'opt-size') api.setSettings({ size: parseFloat(el.value) });
  else if (el.id === 'opt-sound') api.setSettings({ sound: el.value });
  else if (el.id === 'opt-lang') api.setSettings({ lang: el.value });
  else if (el.id === 'opt-quiet') api.setSettings({ quiet: el.value });
  else if (el.id === 'opt-accessory') api.setSettings({ accessory: el.value });
  else if (el.id === 'opt-chase') api.setSettings({ chase: el.value });
  else if (el.id === 'opt-display') api.setSettings({ displayId: el.value === '' ? null : el.value === 'all' ? 'all' : Number(el.value) });
  else if (el.id === 'opt-battery') api.setSettings({ battery: el.checked });
  else if (el.id === 'opt-autostart') api.setSettings({ autostart: el.checked });
  else if (el.id === 'opt-badges') api.setSettings({ badges: el.checked });
});
app.addEventListener('click', e => {
  const wizBtn = e.target.closest('button');
  if (wizBtn && wizBtn.id && wizBtn.id.startsWith('wiz-')) {
    if (wizBtn.id === 'wiz-next') { wiz.step = Math.min(5, wiz.step + 1); wizSave(); render(); }
    else if (wizBtn.id === 'wiz-back') { wiz.step = Math.max(1, wiz.step - 1); wizSave(); render(); }
    else if (wizBtn.id === 'wiz-reset') { Object.assign(wiz, { step: 1, name: '', photoNames: [], photos: [], sheetName: '', sprites: null, consent: false, saved: false }); wizSave(); render(); }
    else if (wizBtn.id === 'wiz-copy') {
      const ta = document.getElementById('wiz-prompt');
      const done = () => { wiz.copied = true; render(); };
      if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(wizPrompt()).then(done, () => { ta.select(); document.execCommand('copy'); done(); });
      else { ta.select(); document.execCommand('copy'); done(); }
    } else if (wizBtn.id === 'wiz-dl-carol' || wizBtn.id === 'wiz-dl-mina') {
      const which = wizBtn.id.endsWith('mina') ? 'mina' : 'carol';
      if (api.saveReference) api.saveReference(which).then(r => { if (r && !r.ok && !r.cancelled) alert(r.error || 'Save failed'); });
    } else if (wizBtn.id === 'wiz-save' && wiz.sprites && wiz.name.trim()) {
      const list = profiles();
      if (list.length >= 12) return;
      const stamp = Date.now().toString(36);
      sendProfiles([...list, { uid: 'custom-' + stamp, breed: 'custom-' + stamp, name: wiz.name.trim().slice(0, 16), enabled: true,
        custom: { sprites: wiz.sprites, traits: { ...wiz.traits }, consent: wiz.consent, breed: wiz.breed.trim(), bio: wiz.bio || '' } }]);
      wiz.saved = true; wizSave();
    }
    return;
  }
  const breedBtn = e.target.closest('.breed-card');
  if (breedBtn) {
    selectedBreed = breedBtn.dataset.breed;
    previewFrame = 0;
    document.getElementById('gallery').innerHTML = galleryHtml();
    document.getElementById('add-area').innerHTML = addAreaHtml();
    return;
  }
  const el = e.target.closest('button');
  if (!el) return;
  const list = profiles();
  const idx = list.findIndex(p => p.uid === el.dataset.uid);
  if (el.classList.contains('cat-export') && idx >= 0) {
    const p = list[idx];
    const blob = new Blob([JSON.stringify({ name: p.name, custom: p.custom }, null, 2)], { type: 'application/json' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = p.name.replace(/[^a-z0-9-]+/gi, '-') + '-profile.json';
    a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 4000);
  } else if (el.id === 'gh-signin' && api.githubSigninStart) {
    gh.msg = '';
    api.githubSigninStart().then(r => {
      gh.code = r.userCode; render();
      return api.githubSigninPoll();
    }).then(r => {
      gh.code = '';
      if (r && r.ok) { gh.signedIn = true; gh.login = r.login; }
      else gh.msg = t('ghError') + ((r && r.error) || '');
      render();
    }).catch(e => { gh.code = ''; gh.msg = t('ghError') + e.message; render(); });
  } else if (el.id === 'community-load' && api.communityList) {
    community.loading = true; community.msg = ''; render();
    api.communityList().then(r => {
      community.loading = false; community.loaded = true;
      if (r && r.ok) community.cats = r.cats || [];
      else community.msg = t('ghError') + ((r && r.error) || '');
      render();
    }).catch(e => { community.loading = false; community.msg = t('ghError') + e.message; render(); });
  } else if (el.classList.contains('community-add') && api.communityDownload) {
    const cat = community.cats.find(c => c.slug === el.dataset.slug);
    if (!cat || profiles().length >= 12) return;
    el.disabled = true;
    api.communityDownload(cat.slug).then(r => {
      if (!r || !r.ok) { community.msg = t('ghError') + ((r && r.error) || ''); render(); return; }
      const stamp = Date.now().toString(36);
      sendProfiles([...profiles(), { uid: 'custom-' + stamp, breed: 'custom-' + stamp,
        name: cat.name.slice(0, 16), enabled: true,
        custom: { sprites: r.sprites, traits: cat.traits || {}, consent: false, breed: cat.breed || '', bio: cat.bio || '' } }]);
      community.added[cat.slug] = true; render();
    }).catch(e => { community.msg = t('ghError') + e.message; render(); });
  } else if (el.id === 'gh-signout' && api.githubSignout) {
    api.githubSignout().then(() => { gh.signedIn = false; gh.login = null; render(); });
  } else if (el.classList.contains('gh-pr')) {
    if (api.openExternal) api.openExternal(el.dataset.url);
  } else if ((el.classList.contains('gh-publish') || el.classList.contains('gh-unpublish')) && idx >= 0) {
    const uid = el.dataset.uid;
    const run = () => {
      gh.busyUid = uid; gh.msg = ''; render();
      const fn = el.classList.contains('gh-publish') ? api.githubPublish : api.githubUnpublish;
      fn(uid).then(r => {
        gh.busyUid = '';
        if (!r || !r.ok) gh.msg = t('ghError') + ((r && r.error) || '');
        render();
      }).catch(e => { gh.busyUid = ''; gh.msg = t('ghError') + e.message; render(); });
    };
    if (!gh.signedIn && api.githubSigninStart) {
      gh.msg = '';
      api.githubSigninStart().then(r => { gh.code = r.userCode; render(); return api.githubSigninPoll(); })
        .then(r => { gh.code = ''; if (r && r.ok) { gh.signedIn = true; gh.login = r.login; run(); } else { gh.msg = t('ghError') + ((r && r.error) || ''); render(); } })
        .catch(e => { gh.code = ''; gh.msg = t('ghError') + e.message; render(); });
    } else run();
  } else if (el.classList.contains('cat-del') && idx >= 0 && list.length > 1) {
    if (window.confirm(t('confirmDelete').replace('%s', list[idx].name))) {
      sendProfiles(list.filter((_, i) => i !== idx));
    }
  } else if ((el.classList.contains('cat-up') || el.classList.contains('cat-down')) && idx >= 0) {
    const j = idx + (el.classList.contains('cat-up') ? -1 : 1);
    if (j < 0 || j >= list.length) return;
    const next = list.slice();
    [next[idx], next[j]] = [next[j], next[idx]];
    sendProfiles(next);
  } else if (el.id === 'add-btn') {
    if (list.length >= 12) return;
    const b = breedOf(selectedBreed);
    const input = document.getElementById('new-name');
    const name = ((input && input.value.trim()) || breedName(b)).slice(0, 16);
    let uid = `${selectedBreed}-${Date.now().toString(36)}`;
    while (list.some(p => p.uid === uid)) uid += 'x';
    newName = ''; newNameTouched = false;
    sendProfiles([...list, { uid, breed: selectedBreed, name, enabled: true }]);
  } else if (el.id === 'phrase-add-btn') {
    const input = document.getElementById('phrase-input');
    const v = input && input.value.trim().slice(0, 40);
    if (v) api.setSettings({ phrases: [...(S.phrases || []), v].slice(0, 20) });
  } else if (el.id === 'phrase-clear-btn') {
    api.setSettings({ phrases: [] });
  }
});
app.addEventListener('keydown', e => {
  if (e.key === 'Enter' && e.target.id === 'phrase-input') document.getElementById('phrase-add-btn').click();
});

function applyIncoming(settings, force) {
  if (settings) S = { ...S, ...settings };
  // Don't yank the UI from under someone typing in a text field.
  const a = document.activeElement;
  if (!force && a && a.tagName === 'INPUT' && a.type === 'text') return;
  render();
}
api.onInit(data => {
  if (!data) return;
  if (Array.isArray(data.displays)) displays = data.displays;
  if (data.version) version = data.version;
  applyIncoming(data.settings, true);
  if (data.section) setTimeout(() => focusSection(data.section), 60);
});
api.onSettings(settings => applyIncoming(settings, false));
api.onSettingsSection(section => focusSection(section));
if (api.githubRefreshPr) api.githubRefreshPr().catch(() => {});
if (api.githubStatus) api.githubStatus().then(r => { gh.signedIn = !!(r && r.signedIn); gh.login = r && r.login; render(); }).catch(() => {});
render();
})();
