// Carol & Mina - desktop pets. Main process (Windows + macOS).
// One transparent, click-through, always-on-top window covers the chosen display.
// The renderer draws the cats on a canvas and only makes the window clickable
// while the mouse is actually over a cat, so it never gets in your way.
const { app, BrowserWindow, Tray, Menu, screen, ipcMain, nativeImage, globalShortcut, shell, dialog, safeStorage } = require('electron');
const github = require('./github');
const https = require('https');
const path = require('path');
const fs = require('fs');

const isMac = process.platform === 'darwin';
const isWin = process.platform === 'win32';

app.setAppUserModelId('com.carolandmina.deskpets');

// ---------- replace a previously running instance ----------
// Launching a newer build while an older one is running should take over:
// close the old process, keep the profile. Settings, names, autostart and
// care stats live in userData (keyed by app name, not by exe path/version),
// so nothing is lost when the old instance exits.
const { execFileSync } = require('child_process');
const pidFile = () => path.join(app.getPath('userData'), 'instance.pid');
function sleepSync(ms) { Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, ms); }
function previousPids() {
  const pids = new Set();
  try {
    const pid = parseInt(fs.readFileSync(pidFile(), 'utf8'), 10);
    if (pid && pid !== process.pid) { process.kill(pid, 0); pids.add(pid); }
  } catch (e) { /* no live pid recorded */ }
  // Older builds (<= 2.0.1) wrote no pid file: find them by process name.
  try {
    if (isWin) {
      const out = execFileSync('powershell.exe', ['-NoProfile', '-Command',
        "Get-Process | Where-Object { $_.ProcessName -like 'Carol and Mina*' -or $_.ProcessName -like 'Carol.and.Mina*' } | Select-Object -ExpandProperty Id"],
        { encoding: 'utf8', timeout: 8000, windowsHide: true });
      out.split(/\s+/).forEach(x => { const pid = parseInt(x, 10); if (pid) pids.add(pid); });
    } else {
      const out = execFileSync('pgrep', ['-f', 'Carol and Mina(\\.app|\\.exe|-)'], { encoding: 'utf8', timeout: 5000 });
      out.split(/\s+/).forEach(x => { const pid = parseInt(x, 10); if (pid) pids.add(pid); });
    }
  } catch (e) { /* none found */ }
  // Never kill ourselves or our ancestors (portable launcher, parent shell
  // whose command line may mention the app name).
  let anc = process.pid;
  for (let i = 0; i < 12 && anc > 1; i++) {
    pids.delete(anc);
    try {
      const stat = fs.readFileSync('/proc/' + anc + '/stat', 'utf8');
      anc = parseInt(stat.slice(stat.lastIndexOf(')') + 2).split(' ')[1], 10);
    } catch (e) { anc = process.ppid; pids.delete(anc); break; }
  }
  pids.delete(process.ppid);
  return [...pids];
}
function replacePreviousInstance() {
  const old = previousPids();
  if (!old.length) return;
  for (const pid of old) { try { process.kill(pid, 'SIGTERM'); } catch (e) { /* already gone */ } }
  // Give the old instance a moment to exit and release the single-instance
  // lock, then force-kill any survivor.
  for (let i = 0; i < 20; i++) {
    const alive = old.filter(pid => { try { process.kill(pid, 0); return true; } catch (e) { return false; } });
    if (!alive.length) break;
    if (i === 12) alive.forEach(pid => { try { process.kill(pid, 'SIGKILL'); } catch (e) { /* ignore */ } });
    sleepSync(100);
  }
}
replacePreviousInstance();
if (!app.requestSingleInstanceLock()) { app.quit(); }

const BREED_IDS = ['carol', 'mina', 'russian-blue', 'abyssinian', 'american-shorthair', 'birman', 'bombay', 'british-longhair', 'british-shorthair', 'burmese', 'chartreux', 'devon-rex', 'egyptian-mau', 'exotic-shorthair', 'german-rex', 'havana-brown', 'korat', 'kurilean-bobtail', 'laperm', 'maine-coon', 'manx', 'munchkin', 'nebelung'];
const DEFAULTS = {
  cats: ['carol', 'mina'],
  profiles: [
    { uid: 'carol', breed: 'carol', name: 'Carol', enabled: true },
    { uid: 'mina', breed: 'mina', name: 'Mina', enabled: true },
  ],
  size: 1,
  chase: 'sometimes', // often | sometimes | never
  displayId: null,
  autostart: false,
  badges: false,
  visible: true,
  battery: true,
  sound: 'quiet', // off | quiet | normal
  lang: 'en',     // en | ro | es | fr | de
  quiet: 'off',   // off | night (22:00-08:00) | work (09:00-17:00)
  accessory: 'none', // none | bow | collar | hat | holiday (auto by date)
  names: { carol: 'Carol', mina: 'Mina' },
  phrases: [],    // the user's own speech-bubble lines
};
let settings = { ...DEFAULTS };
const settingsFile = () => path.join(app.getPath('userData'), 'settings.json');
const CUSTOM_ANIMS = ['idle', 'walk', 'run', 'sit', 'sleep', 'jump', 'play', 'stretch'];
// Validate a user-created cat (v4): 32 PNG dataURLs, each <300KB, traits clamped, consent bool.
function sanitizeCustom(custom) {
  if (!custom || typeof custom !== 'object' || !custom.sprites || typeof custom.sprites !== 'object') return null;
  const sprites = {};
  const nFrames = custom.sprites.idle_7 ? 8 : 4;
  for (const an of CUSTOM_ANIMS) for (let i = 0; i < nFrames; i++) {
    const key = an + '_' + i, v = custom.sprites[key];
    if (typeof v !== 'string' || !v.startsWith('data:image/png;base64,') || v.length > 300 * 1024) return null;
    sprites[key] = v;
  }
  const traits = {};
  for (const k of ['energy', 'vocal', 'social', 'size']) {
    const v = Number(custom.traits && custom.traits[k]);
    traits[k] = Number.isFinite(v) ? Math.max(0.7, Math.min(1.3, v)) : 1;
  }
  const out = { sprites, traits, consent: custom.consent === true,
    breed: typeof custom.breed === 'string' ? custom.breed.trim().slice(0, 32) : '',
    bio: typeof custom.bio === 'string' ? custom.bio.trim().slice(0, 300) : '' };
  const pub = custom.published;
  if (pub && typeof pub === 'object' && typeof pub.slug === 'string' && /^[a-z0-9-]{1,40}$/.test(pub.slug)) {
    out.published = { slug: pub.slug,
      prUrl: typeof pub.prUrl === 'string' && pub.prUrl.startsWith('https://github.com/') ? pub.prUrl.slice(0, 200) : '',
      owner: typeof pub.owner === 'string' ? pub.owner.slice(0, 40) : '',
      state: ['removal-requested', 'published'].includes(pub.state) ? pub.state : 'pr-open' };
  }
  return out;
}
// Validate a profiles list from disk or IPC. Returns a clean copy, or null if invalid.
function sanitizeProfiles(list) {
  if (!Array.isArray(list) || !list.length || list.length > 12) return null;
  const seen = new Set(), out = [];
  for (const p of list) {
    if (!p || typeof p !== 'object') return null;
    const uid = typeof p.uid === 'string' ? p.uid : '';
    if (!/^[a-z0-9-]{1,40}$/.test(uid) || seen.has(uid)) return null;
    const isCustom = typeof p.breed === 'string' && /^custom-[a-z0-9-]{1,32}$/.test(p.breed);
    if (!BREED_IDS.includes(p.breed) && !isCustom) return null;
    const name = typeof p.name === 'string' ? p.name.trim().slice(0, 16) : '';
    if (!name) return null;
    seen.add(uid);
    const clean = { uid, breed: p.breed, name, enabled: !!p.enabled };
    if (isCustom) {
      const custom = sanitizeCustom(p.custom);
      if (!custom) return null;
      clean.custom = custom;
    }
    out.push(clean);
  }
  if (!out.some(p => p.enabled)) out[0].enabled = true; // at least one cat on screen
  return out;
}
// Keep the legacy cats/names fields in step with profiles (older builds, renderer fallback).
function syncLegacy() {
  settings.cats = settings.profiles.filter(p => p.enabled).map(p => p.uid);
  settings.names = {};
  for (const p of settings.profiles) settings.names[p.uid] = p.name;
}
function logLine(msg) {
  try {
    const f = path.join(app.getPath('userData'), 'app.log');
    fs.appendFileSync(f, new Date().toISOString() + ' ' + String(msg).slice(0, 500) + '\n');
    const st = fs.statSync(f); if (st.size > 512 * 1024) fs.writeFileSync(f, '');
  } catch {}
}
function loadSettings() {
  try {
    const raw = JSON.parse(fs.readFileSync(settingsFile(), 'utf8'));
    settings = { ...DEFAULTS, ...raw, names: { ...DEFAULTS.names, ...(raw.names || {}) }, phrases: Array.isArray(raw.phrases) ? raw.phrases : [] };
    let profiles = sanitizeProfiles(raw.profiles);
    if (!profiles) {
      // Migrate from the legacy two-cat model (settings.cats + settings.names).
      const enabled = Array.isArray(raw.cats) ? raw.cats : ['carol', 'mina'];
      profiles = ['carol', 'mina'].map(id => ({
        uid: id, breed: id,
        name: (raw.names && typeof raw.names[id] === 'string' && raw.names[id].trim()) ? raw.names[id].trim().slice(0, 16) : (id === 'carol' ? 'Carol' : 'Mina'),
        enabled: enabled.includes(id),
      }));
      profiles = sanitizeProfiles(profiles);
    } else {
      // Carol and Mina always exist as profiles (disabled if they were removed/hidden).
      for (const id of ['carol', 'mina']) {
        if (!profiles.some(p => p.uid === id)) {
          profiles.push({ uid: id, breed: id, name: settings.names[id] || (id === 'carol' ? 'Carol' : 'Mina'), enabled: false });
        }
      }
      while (profiles.length > 12) { // make room for Carol/Mina by dropping the last other profile
        let i = profiles.length - 1;
        while (i >= 0 && (profiles[i].uid === 'carol' || profiles[i].uid === 'mina')) i--;
        if (i < 0) break;
        profiles.splice(i, 1);
      }
      if (!profiles.some(p => p.enabled)) profiles[0].enabled = true;
    }
    settings.profiles = profiles;
    syncLegacy();
  } catch (e) { settings = { ...DEFAULTS, profiles: DEFAULTS.profiles.map(p => ({ ...p })) }; syncLegacy(); }
}
function saveSettings() {
  try { fs.mkdirSync(path.dirname(settingsFile()), { recursive: true }); fs.writeFileSync(settingsFile(), JSON.stringify(settings, null, 2)); } catch (e) { /* ignore */ }
}

let win = null, settingsWin = null, tray = null, curDisplay = null, pollTimer = null, topTimer = null;
let interactive = false;
const NAMES = { carol: 'Carol', mina: 'Mina' };
const nameOf = id => {
  const p = (settings.profiles || []).find(x => x.uid === id);
  return (p && p.name) || (settings.names && settings.names[id]) || NAMES[id] || id;
};

// ---------- start at login ----------
// Packaged app: the normal OS login item. Run from source (npm start / start-mac.command / start-windows.bat):
// the login item has to launch Electron *with this folder*, otherwise it would open an empty Electron window.
const LAUNCH_AGENT = () => path.join(app.getPath('home'), 'Library', 'LaunchAgents', 'com.carolandmina.deskpets.plist');
function setAutostart(on) {
  try {
    if (isMac && !app.isPackaged) {
      const f = LAUNCH_AGENT();
      if (on) {
        const esc = v => v.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
        const plist = `<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0"><dict>
  <key>Label</key><string>com.carolandmina.deskpets</string>
  <key>ProgramArguments</key><array><string>${esc(process.execPath)}</string><string>${esc(app.getAppPath())}</string></array>
  <key>RunAtLoad</key><true/>
  <key>ProcessType</key><string>Interactive</string>
</dict></plist>
`;
        fs.mkdirSync(path.dirname(f), { recursive: true }); fs.writeFileSync(f, plist);
      } else if (fs.existsSync(f)) fs.unlinkSync(f);
      return;
    }
    if (isWin) {
      // a portable .exe runs from a temp copy; register the real file the user double-clicked
      const exe = process.env.PORTABLE_EXECUTABLE_FILE || process.execPath;
      const args = app.isPackaged ? [] : [app.getAppPath()];
      app.setLoginItemSettings({ openAtLogin: !!on, path: exe, args, name: 'Carol and Mina' });
      return;
    }
    if (process.platform === 'linux') {
      // XDG autostart entry; AppImage runs from a temp mount, so register the real .AppImage file
      const dir = path.join(app.getPath('home'), '.config', 'autostart');
      const f = path.join(dir, 'carol-and-mina.desktop');
      if (on) {
        const exe = process.env.APPIMAGE || process.execPath;
        const args = app.isPackaged ? '' : ' "' + app.getAppPath() + '"';
        fs.mkdirSync(dir, { recursive: true });
        fs.writeFileSync(f, `[Desktop Entry]\nType=Application\nName=Carol and Mina\nExec="${exe}"${args}\nX-GNOME-Autostart-enabled=true\n`);
      } else if (fs.existsSync(f)) fs.unlinkSync(f);
      return;
    }
    app.setLoginItemSettings({ openAtLogin: !!on }); // packaged macOS app
  } catch (e) { console.error('autostart', e); }
}

function pickDisplay() {
  const all = screen.getAllDisplays();
  return all.find(d => d.id === settings.displayId) || screen.getPrimaryDisplay();
}

let curBounds = null;
function unionBounds() {
  const all = screen.getAllDisplays();
  const x = Math.min(...all.map(d => d.bounds.x)), y = Math.min(...all.map(d => d.bounds.y));
  const r = Math.max(...all.map(d => d.bounds.x + d.bounds.width));
  const btm = Math.max(...all.map(d => d.bounds.y + d.bounds.height));
  return { x, y, width: r - x, height: btm - y };
}
function layoutFor(d) {
  const allMode = settings.displayId === 'all';
  const b = allMode ? unionBounds() : d.bounds;
  curBounds = b;
  const wa = d.workArea;
  return {
    w: b.width, h: b.height, allDisplays: allMode,
    wa: { x: wa.x - b.x, y: wa.y - b.y, w: wa.width, h: wa.height },
    displays: screen.getAllDisplays().map((dd, i) => ({
      id: dd.id, label: `Display ${i + 1}`,
      x: dd.bounds.x - b.x, y: dd.bounds.y - b.y,
      w: dd.bounds.width, h: dd.bounds.height,
      waY: dd.workArea.y - b.y, waH: dd.workArea.height,
    })),
    dpr: d.scaleFactor || 1,
  };
}

function createWindow() {
  curDisplay = pickDisplay();
  const b = settings.displayId === 'all' ? unionBounds() : curDisplay.bounds;
  curBounds = b;
  win = new BrowserWindow({
    x: b.x, y: b.y, width: b.width, height: b.height,
    transparent: true, frame: false, hasShadow: false, backgroundColor: '#00000000',
    resizable: false, movable: false, minimizable: false, maximizable: false, fullscreenable: false,
    skipTaskbar: true, focusable: false, alwaysOnTop: true, show: false, enableLargerThanScreen: true,
    ...(isMac ? { type: 'panel' } : {}),
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true, nodeIntegration: false, backgroundThrottling: false, sandbox: true,
      autoplayPolicy: 'no-user-gesture-required', // so the cats can meow without a click first
    },
  });
  win.setAlwaysOnTop(true, 'screen-saver');
  if (isMac) win.setVisibleOnAllWorkspaces(true, { visibleOnFullScreen: true, skipTransformProcessType: true });
  win.setIgnoreMouseEvents(true, { forward: true });
  interactive = false;
  win.loadFile(path.join(__dirname, 'renderer', 'index.html'));
  win.once('ready-to-show', () => { if (settings.visible) win.showInactive(); });
  win.webContents.on('did-finish-load', () => sendInit());
  if (process.env.DESKPET_TEST) {
    win.webContents.on('console-message', (_e, lvl, msg) => console.log('[renderer]', lvl, msg)); // automated smoke test: screenshot the canvas then quit
    const shots = JSON.parse(process.env.DESKPET_TEST);
    shots.forEach(([ms, file, js]) => setTimeout(async () => {
      if (js) await win.webContents.executeJavaScript(js);
      setTimeout(async () => { const img = await win.webContents.capturePage(); fs.writeFileSync(file, img.toPNG()); }, 150);
    }, ms));
    setTimeout(() => app.quit(), shots[shots.length - 1][0] + 1500);
  }
  win.on('closed', () => { win = null; });
}

function sendInit() {
  if (!win) return;
  win.webContents.send('init', { layout: layoutFor(curDisplay), settings, version: app.getVersion() });
}

function displayList() {
  const primary = screen.getPrimaryDisplay();
  return screen.getAllDisplays().map((d, i) => ({
    id: d.id,
    label: `Display ${i + 1} (${d.bounds.width}x${d.bounds.height})${d.id === primary.id ? ' — primary' : ''}`,
  }));
}
function sendSettingsInit(section) {
  if (!settingsWin || settingsWin.isDestroyed()) return;
  settingsWin.webContents.send('init', { layout: null, settings, version: app.getVersion(), displays: displayList(), section: section || null });
}
function openSettings(section) {
  if (settingsWin && !settingsWin.isDestroyed()) {
    settingsWin.show(); settingsWin.maximize(); settingsWin.focus();
    if (section) settingsWin.webContents.send('settings-section', section);
    return;
  }
  settingsWin = new BrowserWindow({
    width: 760, height: 640, minWidth: 560, minHeight: 480,
    title: 'Carol & Mina — Settings',
    backgroundColor: '#fbf3e2',
    autoHideMenuBar: true,
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true, nodeIntegration: false, sandbox: true,
    },
  });
  settingsWin.maximize(); // Settings always opens maximized
  settingsWin.loadFile(path.join(__dirname, 'renderer', 'settings.html'));
  settingsWin.webContents.on('did-finish-load', () => sendSettingsInit(section));
  settingsWin.on('closed', () => { settingsWin = null; });
}

function repositionWindow() {
  if (!win) return;
  curDisplay = pickDisplay();
  const layout = layoutFor(curDisplay);
  logLine('display: setting=' + JSON.stringify(settings.displayId) +
    ' displays=' + JSON.stringify(screen.getAllDisplays().map(d => ({ id: d.id, bounds: d.bounds, workArea: d.workArea, scale: d.scaleFactor }))) +
    ' targetBounds=' + JSON.stringify(curBounds));
  win.setBounds(curBounds);
  logLine('display: window bounds after setBounds=' + JSON.stringify(win.getBounds()));
  win.webContents.send('layout', layout);
}

function startPolling() {
  let lx = -1, ly = -1;
  pollTimer = setInterval(() => {
    if (!win || win.isDestroyed() || !win.isVisible()) return;
    const p = screen.getCursorScreenPoint();
    const b = curBounds || curDisplay.bounds;
    const x = p.x - b.x, y = p.y - b.y;
    if (x === lx && y === ly) return;
    lx = x; ly = y;
    win.webContents.send('cursor', { x, y });
  }, 16);
  // Windows can push other topmost windows (e.g. the taskbar) above us; keep re-asserting.
  topTimer = setInterval(() => {
    if (win && !win.isDestroyed() && win.isVisible()) { win.setAlwaysOnTop(true, 'screen-saver'); if (isWin) win.moveTop(); }
  }, 4000);
}

// ---------- update check (GitHub Releases) ----------
let updateInfo = null; // { version, url } when a newer release exists
let updateNotified = null; // version already announced with a speech bubble this run
function newerVersion(a, b) { // is a > b ? (x.y.z)
  const pa = String(a).replace(/^v/, '').split('.').map(n => parseInt(n, 10) || 0);
  const pb = String(b).replace(/^v/, '').split('.').map(n => parseInt(n, 10) || 0);
  for (let i = 0; i < 3; i++) { if ((pa[i] || 0) !== (pb[i] || 0)) return (pa[i] || 0) > (pb[i] || 0); }
  return false;
}
function checkForUpdates() {
  try {
    const req = https.get({
      hostname: 'api.github.com',
      path: '/repos/ionutmariusdutan/carol-and-mina-desktop-cats/releases/latest',
      headers: { 'User-Agent': 'Carol-and-Mina/' + app.getVersion(), Accept: 'application/vnd.github+json' },
      timeout: 8000,
    }, res => {
      let body = '';
      res.on('data', d => { body += d; if (body.length > 200000) req.destroy(); });
      res.on('end', () => {
        try {
          const rel = JSON.parse(body);
          if (res.statusCode === 200 && rel.tag_name && newerVersion(rel.tag_name, app.getVersion())) {
            updateInfo = { version: String(rel.tag_name).replace(/^v/, ''), url: rel.html_url };
          } else updateInfo = null;
        } catch (e) { /* ignore: offline or rate-limited */ }
        rebuildTray();
        if (updateInfo && updateNotified !== updateInfo.version) {
          updateNotified = updateInfo.version;
          sendCmd({ cmd: 'update-available', version: updateInfo.version });
        }
      });
    });
    req.on('timeout', () => req.destroy());
    req.on('error', () => { /* ignore */ });
  } catch (e) { /* ignore */ }
}

// ---------- menus ----------
function sendCmd(msg) { if (win && !win.isDestroyed()) win.webContents.send('cmd', msg); }
function applySettings(patch) {
  settings = { ...settings, ...patch };
  syncLegacy(); saveSettings();
  if (win && !win.isDestroyed()) win.webContents.send('settings', settings);
  if (settingsWin && !settingsWin.isDestroyed()) settingsWin.webContents.send('settings', settings);
  if ('displayId' in patch) repositionWindow();
  if ('autostart' in patch) setAutostart(settings.autostart);
  rebuildTray();
}

async function removeCat(uid) {
  const list = settings.profiles || [];
  if (list.length <= 1) return;
  const prof = list.find(p => p.uid === uid); if (!prof) return;
  const ro = settings.lang === 'ro';
  const { response } = await dialog.showMessageBox({
    type: 'question',
    buttons: ro ? ['Scoate pisica', 'Anulează'] : ['Remove cat', 'Cancel'],
    defaultId: 1, cancelId: 1,
    message: ro ? `O scoți pe ${prof.name} dintre pisicile de pe desktop?` : `Remove ${prof.name} from your desktop cats?`,
    detail: ro ? 'Profilul ei va fi șters. O poți adăuga din nou oricând din Setări.' : 'Her profile will be deleted. You can add her again anytime from Settings.',
  });
  if (response !== 0) return;
  let profiles = list.filter(p => p.uid !== uid);
  if (!profiles.some(p => p.enabled) && profiles[0]) profiles[0] = { ...profiles[0], enabled: true };
  applySettings({ profiles });
}

function catActions(id) {
  const t = id || 'all';
  return [
    ...(id ? [{ label: 'Open care card', click: () => sendCmd({ cmd: 'action', cat: t, action: 'card' }) }] : []),
    { label: 'Pet / give love', click: () => sendCmd({ cmd: 'action', cat: t, action: 'pet' }) },
    { label: 'Come here (to my cursor)', click: () => sendCmd({ cmd: 'action', cat: t, action: 'callover' }) },
    { label: 'Follow me around', click: () => sendCmd({ cmd: 'action', cat: t, action: 'follow' }) },
    { label: 'High five', click: () => sendCmd({ cmd: 'action', cat: t, action: 'highfive' }) },
    { label: 'Zoomies!', click: () => sendCmd({ cmd: 'action', cat: t, action: 'zoomies' }) },
    { label: 'Meow!', click: () => sendCmd({ cmd: 'action', cat: t, action: 'meow' }) },
    { label: 'Play together', submenu: [
      { label: 'Play-fight', click: () => sendCmd({ cmd: 'action', cat: t, action: 'wrestle' }) },
      { label: 'Play tag', click: () => sendCmd({ cmd: 'action', cat: t, action: 'tag' }) },
      { label: 'Groom each other', click: () => sendCmd({ cmd: 'action', cat: t, action: 'groombuddy' }) },
      { label: 'Cuddle nap', click: () => sendCmd({ cmd: 'action', cat: t, action: 'cuddle' }) },
    ] },
    { label: 'Chase my cursor', click: () => sendCmd({ cmd: 'action', cat: t, action: 'chase' }) },
    { label: 'Jump', click: () => sendCmd({ cmd: 'action', cat: t, action: 'hop' }) },
    { label: 'Stretch', click: () => sendCmd({ cmd: 'action', cat: t, action: 'stretch' }) },
    { label: 'Groom / play', click: () => sendCmd({ cmd: 'action', cat: t, action: 'groom' }) },
    { label: 'Take a nap on the taskbar', click: () => sendCmd({ cmd: 'action', cat: t, action: 'nap' }) },
    { label: 'Wake up', click: () => sendCmd({ cmd: 'action', cat: t, action: 'wake' }) },
    { label: 'Come down from here', click: () => sendCmd({ cmd: 'action', cat: t, action: 'comedown' }) },
  ];
}

// ---------- menu text in Romanian ----------
const MENU_RO = {
  'Open care card': 'Deschide fișa pisicii', 'Pet / give love': 'Mângâie / dă-i iubire', 'Come here (to my cursor)': 'Vino aici (la cursor)',
  'Follow me around': 'Urmează-mă', 'High five': 'Bate palma', 'Zoomies!': 'Fuga nebună!', 'Meow!': 'Miau!', 'Play together': 'Joacă împreună',
  'Play-fight': 'Luptă în joacă', 'Play tag': 'De-a prinselea', 'Groom each other': 'Spălat reciproc', 'Cuddle nap': 'Somn îmbrățișate',
  'Chase my cursor': 'Vânează cursorul', 'Jump': 'Sari', 'Stretch': 'Întinde-te', 'Groom / play': 'Spală-te / joacă-te',
  'Take a nap on the taskbar': 'Trage un pui de somn', 'Wake up': 'Trezește-te', 'Come down from here': 'Coboară de acolo',
  'Both cats': 'Ambele pisici', 'Feed': 'Hrănește', 'Dinner bowl': 'Castron cu mâncare', 'Water bowl': 'Castron cu apă', 'Drop a treat': 'Aruncă o recompensă',
  'Play': 'Joacă', 'Toss a ball': 'Aruncă mingea', 'Toy mouse': 'Șoricel de jucărie', 'Laser dot': 'Punct laser',
  'Feather wand (follows your cursor)': 'Undiță cu pană (urmează cursorul)', 'Zoomies! (both cats)': 'Fuga nebună! (ambele pisici)',
  'Put the toys away': 'Strânge jucăriile', 'Cats': 'Pisici', 'Size': 'Mărime', 'Small': 'Mică', 'Normal': 'Normală', 'Large': 'Mare', 'Huge': 'Uriașă',
  'Cursor chasing': 'Vânătoare de cursor', 'Often': 'Des', 'Sometimes': 'Uneori', 'Never': 'Niciodată',
  'Sounds (meows & purrs)': 'Sunete (mieunat și tors)', 'Off': 'Oprite', 'Quiet': 'Încet',
  'Show energy battery': 'Arată bateria de energie', 'Display': 'Ecran', 'Start automatically when I log in': 'Pornește automat la autentificare',
  'Quit': 'Ieșire', 'Cardboard box': 'Cutie de carton', 'Scratching post': 'Stâlp de zgâriat', 'Treat-catching game (30s)': 'Joc: prinde deliciile (30s)',
  'Quiet hours': 'Ore de liniște', 'Night (22:00-08:00)': 'Noaptea (22:00-08:00)', 'Work hours (09:00-17:00)': 'Program de lucru (09:00-17:00)',
  'Accessories': 'Accesorii', 'None': 'Niciunul', 'Bow': 'Fundiță', 'Collar with bell': 'Zgardă cu clopoțel', 'Hat': 'Pălărie', 'Holiday (auto)': 'Sărbători (automat)',
  'Check for updates': 'Verifică actualizări',
  'Settings…': 'Setări…', 'Add a cat…': 'Adaugă o pisică…', 'All cats': 'Toate pisicile', 'Remove this cat…': 'Scoate această pisică…', 'Remove a cat…': 'Scoate o pisică…', 'Language': 'Limbă', 'Open logs folder': 'Deschide folderul cu log-uri',
};
const MENU_ES = {
  'Open care card': 'Abrir ficha', 'Pet / give love': 'Acariciar', 'Come here (to my cursor)': 'Ven aquí (a mi cursor)', 'Follow me around': 'Sígueme',
  'High five': 'Choca la pata', 'Zoomies!': '¡Correteo!', 'Meow!': '¡Miau!', 'Play together': 'Jugar juntas', 'Play-fight': 'Lucha juguetona',
  'Play tag': 'Pilla-pilla', 'Groom each other': 'Acicalarse', 'Cuddle nap': 'Siesta abrazadas', 'Chase my cursor': 'Persigue mi cursor',
  'Jump': 'Salta', 'Stretch': 'Estírate', 'Groom / play': 'Acicálate / juega', 'Take a nap on the taskbar': 'Echa una siesta', 'Wake up': 'Despierta',
  'Come down from here': 'Baja de ahí', 'Both cats': 'Ambas gatas', 'Feed': 'Comida', 'Dinner bowl': 'Cuenco de comida', 'Water bowl': 'Cuenco de agua',
  'Drop a treat': 'Suelta un premio', 'Play': 'Jugar', 'Toss a ball': 'Lanza una pelota', 'Toy mouse': 'Ratón de juguete', 'Laser dot': 'Punto láser',
  'Feather wand (follows your cursor)': 'Varita de plumas (sigue tu cursor)', 'Zoomies! (both cats)': '¡Correteo! (ambas)',
  'Cardboard box': 'Caja de cartón', 'Scratching post': 'Rascador', 'Treat-catching game (30s)': 'Juego de premios (30s)',
  'Put the toys away': 'Guardar juguetes', 'Cats': 'Gatas', 'Size': 'Tamaño', 'Small': 'Pequeño', 'Normal': 'Normal', 'Large': 'Grande', 'Huge': 'Enorme',
  'Cursor chasing': 'Perseguir cursor', 'Often': 'A menudo', 'Sometimes': 'A veces', 'Never': 'Nunca',
  'Sounds (meows & purrs)': 'Sonidos (maullidos y ronroneos)', 'Off': 'Apagado', 'Quiet': 'Bajo',
  'Quiet hours': 'Horas de silencio', 'Night (22:00-08:00)': 'Noche (22:00-08:00)', 'Work hours (09:00-17:00)': 'Horario laboral (09:00-17:00)',
  'Accessories': 'Accesorios', 'None': 'Ninguno', 'Bow': 'Lazo', 'Collar with bell': 'Collar con cascabel', 'Hat': 'Sombrero', 'Holiday (auto)': 'Fiestas (auto)',
  'Show energy battery': 'Mostrar batería de energía', 'Display': 'Pantalla', 'Start automatically when I log in': 'Iniciar al iniciar sesión',
  'Check for updates': 'Buscar actualizaciones', 'Quit': 'Salir',
  'Settings…': 'Ajustes…', 'Add a cat…': 'Añadir una gata…', 'All cats': 'Todas las gatas', 'Remove this cat…': 'Quitar esta gata…', 'Remove a cat…': 'Quitar una gata…', 'Language': 'Idioma',
};
const MENU_FR = {
  'Open care card': 'Ouvrir la fiche', 'Pet / give love': 'Caresser', 'Come here (to my cursor)': 'Viens ici (vers mon curseur)', 'Follow me around': 'Suis-moi',
  'High five': 'Tape-m’en cinq', 'Zoomies!': 'Course folle !', 'Meow!': 'Miaou !', 'Play together': 'Jouer ensemble', 'Play-fight': 'Bagarre pour rire',
  'Play tag': 'Chat perché', 'Groom each other': 'Toilette mutuelle', 'Cuddle nap': 'Sieste câlin', 'Chase my cursor': 'Chasse mon curseur',
  'Jump': 'Saute', 'Stretch': 'Étire-toi', 'Groom / play': 'Toilette / jeu', 'Take a nap on the taskbar': 'Fais une sieste', 'Wake up': 'Réveille-toi',
  'Come down from here': 'Descends de là', 'Both cats': 'Les deux chattes', 'Feed': 'Nourrir', 'Dinner bowl': 'Gamelle', 'Water bowl': "Gamelle d'eau",
  'Drop a treat': 'Lâcher une friandise', 'Play': 'Jouer', 'Toss a ball': 'Lancer une balle', 'Toy mouse': 'Souris jouet', 'Laser dot': 'Point laser',
  'Feather wand (follows your cursor)': 'Baguette à plumes (suit le curseur)', 'Zoomies! (both cats)': 'Course folle ! (les deux)',
  'Cardboard box': 'Carton', 'Scratching post': 'Griffoir', 'Treat-catching game (30s)': 'Jeu des friandises (30s)',
  'Put the toys away': 'Ranger les jouets', 'Cats': 'Chattes', 'Size': 'Taille', 'Small': 'Petite', 'Normal': 'Normale', 'Large': 'Grande', 'Huge': 'Énorme',
  'Cursor chasing': 'Chasse du curseur', 'Often': 'Souvent', 'Sometimes': 'Parfois', 'Never': 'Jamais',
  'Sounds (meows & purrs)': 'Sons (miaulements et ronrons)', 'Off': 'Coupés', 'Quiet': 'Doux',
  'Quiet hours': 'Heures calmes', 'Night (22:00-08:00)': 'Nuit (22h00-08h00)', 'Work hours (09:00-17:00)': 'Heures de travail (09h00-17h00)',
  'Accessories': 'Accessoires', 'None': 'Aucun', 'Bow': 'Nœud', 'Collar with bell': 'Collier à clochette', 'Hat': 'Chapeau', 'Holiday (auto)': 'Fêtes (auto)',
  'Show energy battery': "Afficher la batterie d'énergie", 'Display': 'Écran', 'Start automatically when I log in': "Démarrer à l'ouverture de session",
  'Check for updates': 'Vérifier les mises à jour', 'Quit': 'Quitter',
  'Settings…': 'Réglages…', 'Add a cat…': 'Ajouter une chatte…', 'All cats': 'Toutes les chattes', 'Remove this cat…': 'Retirer cette chatte…', 'Remove a cat…': 'Retirer une chatte…', 'Language': 'Langue',
};
const MENU_DE = {
  'Open care card': 'Pflegekarte öffnen', 'Pet / give love': 'Streicheln', 'Come here (to my cursor)': 'Komm her (zu meinem Cursor)', 'Follow me around': 'Folge mir',
  'High five': 'High five', 'Zoomies!': 'Zoomies!', 'Meow!': 'Miau!', 'Play together': 'Zusammen spielen', 'Play-fight': 'Spielkampf',
  'Play tag': 'Fangen spielen', 'Groom each other': 'Gegenseitig putzen', 'Cuddle nap': 'Kuschelschlaf', 'Chase my cursor': 'Jage meinen Cursor',
  'Jump': 'Spring', 'Stretch': 'Streck dich', 'Groom / play': 'Putzen / spielen', 'Take a nap on the taskbar': 'Mach ein Nickerchen', 'Wake up': 'Wach auf',
  'Come down from here': 'Komm da runter', 'Both cats': 'Beide Katzen', 'Feed': 'Füttern', 'Dinner bowl': 'Futternapf', 'Water bowl': 'Wassernapf',
  'Drop a treat': 'Leckerli fallen lassen', 'Play': 'Spielen', 'Toss a ball': 'Ball werfen', 'Toy mouse': 'Spielmaus', 'Laser dot': 'Laserpunkt',
  'Feather wand (follows your cursor)': 'Federwedel (folgt deinem Cursor)', 'Zoomies! (both cats)': 'Zoomies! (beide)',
  'Cardboard box': 'Pappkarton', 'Scratching post': 'Kratzbaum', 'Treat-catching game (30s)': 'Leckerli-Spiel (30s)',
  'Put the toys away': 'Spielzeug wegräumen', 'Cats': 'Katzen', 'Size': 'Größe', 'Small': 'Klein', 'Normal': 'Normal', 'Large': 'Groß', 'Huge': 'Riesig',
  'Cursor chasing': 'Cursor jagen', 'Often': 'Oft', 'Sometimes': 'Manchmal', 'Never': 'Nie',
  'Sounds (meows & purrs)': 'Geräusche (Miauen & Schnurren)', 'Off': 'Aus', 'Quiet': 'Leise',
  'Quiet hours': 'Ruhezeiten', 'Night (22:00-08:00)': 'Nachts (22:00-08:00)', 'Work hours (09:00-17:00)': 'Arbeitszeit (09:00-17:00)',
  'Accessories': 'Accessoires', 'None': 'Keine', 'Bow': 'Schleife', 'Collar with bell': 'Halsband mit Glöckchen', 'Hat': 'Hut', 'Holiday (auto)': 'Feiertage (auto)',
  'Show energy battery': 'Energiebatterie anzeigen', 'Display': 'Bildschirm', 'Start automatically when I log in': 'Automatisch bei Anmeldung starten',
  'Check for updates': 'Nach Updates suchen', 'Quit': 'Beenden',
  'Settings…': 'Einstellungen…', 'Add a cat…': 'Katze hinzufügen…', 'All cats': 'Alle Katzen', 'Remove this cat…': 'Diese Katze entfernen…', 'Remove a cat…': 'Eine Katze entfernen…', 'Language': 'Sprache',
};
const MENUS = { ro: MENU_RO, es: MENU_ES, fr: MENU_FR, de: MENU_DE };
function trMenu(items, parent) {
  const dict = MENUS[settings.lang];
  if (!dict) return items;
  const pre = { ro: ['Fișa: ', 'Ecranul ', 'Ascunde pisicile  (Ctrl/Cmd+Alt+P)', 'Arată pisicile  (Ctrl/Cmd+Alt+P)'],
    es: ['Ficha: ', 'Pantalla ', 'Ocultar gatas  (Ctrl/Cmd+Alt+P)', 'Mostrar gatas  (Ctrl/Cmd+Alt+P)'],
    fr: ['Fiche : ', 'Écran ', 'Masquer les chattes  (Ctrl/Cmd+Alt+P)', 'Afficher les chattes  (Ctrl/Cmd+Alt+P)'],
    de: ['Pflegekarte: ', 'Bildschirm ', 'Katzen verstecken  (Ctrl/Cmd+Alt+P)', 'Katzen zeigen  (Ctrl/Cmd+Alt+P)'] }[settings.lang];
  return items.map(it => {
    const o = { ...it };
    if (o.label) {
      let l = o.label;
      if (dict[l]) l = dict[l];
      else if (l.startsWith('Care card: ')) l = pre[0] + l.slice(11);
      else if (l.startsWith('Display ')) l = pre[1] + l.slice(8);
      else if (l.startsWith('Hide cats')) l = pre[2];
      else if (l.startsWith('Show cats')) l = pre[3];
      else if (l.startsWith('Version ')) l = ({ ro: 'Versiunea ', es: 'Versión ', fr: 'Version ', de: 'Version ' }[settings.lang] || 'Version ') + l.slice(8);
      o.label = l;
    }
    if (Array.isArray(o.submenu)) o.submenu = trMenu(o.submenu, it.label);
    return o;
  });
}

function buildMenu(catId) {
  const tpl = [];
  const all = action => () => sendCmd({ cmd: 'action', cat: 'all', action });
  const feed = { label: 'Feed', submenu: [
    { label: 'Dinner bowl', click: all('dinner') },
    { label: 'Water bowl', click: all('water') },
    { label: 'Drop a treat', click: all('treat') },
  ] };
  const play = { label: 'Play', submenu: [
    { label: 'Toss a ball', click: all('ball') },
    { label: 'Toy mouse', click: all('mouse') },
    { label: 'Laser dot', click: all('laser') },
    { label: 'Feather wand (follows your cursor)', click: all('feather') },
    { label: 'Zoomies! (both cats)', click: all('zoomies') },
    { label: 'Cardboard box', click: all('box') },
    { label: 'Scratching post', click: all('scratch') },
    { label: 'Treat-catching game (30s)', click: all('game') },
  ] };
  const langMenu = { label: 'Language', submenu: [['en', 'English'], ['ro', 'Română'], ['es', 'Español'], ['fr', 'Français'], ['de', 'Deutsch']]
    .map(([code, label]) => ({ label, type: 'radio', checked: settings.lang === code, click: () => applySettings({ lang: code }) })) };
  const hideShow = { label: settings.visible ? 'Hide cats  (Ctrl/Cmd+Alt+P)' : 'Show cats  (Ctrl/Cmd+Alt+P)', click: toggleVisible };
  if (catId) {
    tpl.push(
      { label: nameOf(catId), enabled: false },
      ...catActions(catId),
      ...((settings.profiles || []).length > 1 ? [{ type: 'separator' }, { label: 'Remove this cat…', click: () => removeCat(catId) }] : []),
      { type: 'separator' },
      { label: 'All cats', submenu: catActions(null) },
      feed, play,
      { label: 'Put the toys away', click: all('removeball') },
      { type: 'separator' },
      { label: 'Settings…', click: () => openSettings() },
      langMenu,
      hideShow,
      { label: 'Quit', click: () => app.quit() },
    );
  } else {
    tpl.push(
      { label: 'Carol & Mina', enabled: false },
      ...settings.profiles.filter(p => p.enabled).map(p => (
        { label: `Care card: ${p.name}`, click: () => sendCmd({ cmd: 'action', cat: p.uid, action: 'card' }) })),
      { label: 'Add a cat…', click: () => openSettings('add') },
      ...((settings.profiles || []).length > 1 ? [{ label: 'Remove a cat…', submenu: settings.profiles.map(p => ({ label: p.name, click: () => removeCat(p.uid) })) }] : []),
      { type: 'separator' },
      feed, play,
      { label: 'Put the toys away', click: all('removeball') },
      { type: 'separator' },
      { label: 'Settings…', click: () => openSettings() },
      langMenu,
      hideShow,
      ...(updateInfo ? [{ label: `⬆ Update available: v${updateInfo.version}`, click: () => shell.openExternal(updateInfo.url) }] : []),
      { label: 'Check for updates', click: () => checkForUpdates() },
      { label: 'Open logs folder', click: () => shell.openPath(app.getPath('userData')) },
      { label: 'Version ' + app.getVersion(), enabled: false },
      { label: 'Quit', click: () => app.quit() },
    );
  }
  return Menu.buildFromTemplate(trMenu(tpl));
}

function toggleVisible() {
  if (!win || win.isDestroyed()) return;
  settings.visible = !settings.visible; saveSettings();
  if (settings.visible) win.showInactive(); else win.hide();
  rebuildTray();
}

function rebuildTray() { if (tray) tray.setContextMenu(buildMenu(null)); }

function createTray() {
  let img = nativeImage.createFromPath(path.join(__dirname, 'assets', 'tray.png'));
  img = img.resize({ width: isMac ? 18 : 16, height: isMac ? 18 : 16 });
  tray = new Tray(img);
  tray.setToolTip('Carol & Mina v' + app.getVersion());
  rebuildTray();
  if (isWin) tray.on('click', () => tray.popUpContextMenu());
}

// ---------- IPC ----------


// --- GitHub publishing (v4.1) ---
let pendingFlow = null;
ipcMain.handle('github-status', () => {
  const tok = github.loadToken(app, safeStorage);
  return { signedIn: !!tok, login: tok ? tok.login : null };
});
ipcMain.handle('github-signin-start', async () => {
  pendingFlow = await github.startDeviceFlow();
  shell.openExternal(pendingFlow.verificationUri);
  logLine('github device flow started');
  return { userCode: pendingFlow.userCode, verificationUri: pendingFlow.verificationUri };
});
ipcMain.handle('github-signin-poll', async () => {
  if (!pendingFlow) return { ok: false, error: 'No sign-in in progress' };
  try {
    const tok = await github.pollDeviceFlow(app, safeStorage, pendingFlow, logLine);
    pendingFlow = null;
    return { ok: true, login: tok.login };
  } catch (e) { pendingFlow = null; logLine('github signin error: ' + e.message); return { ok: false, error: e.message }; }
});
ipcMain.handle('github-signout', () => { github.clearToken(app); logLine('github signed out'); return { ok: true }; });
function findProfile(uid) { return (settings.profiles || []).find(p => p.uid === uid) || null; }
ipcMain.handle('github-publish', async (_e, uid) => {
  const profile = findProfile(uid);
  if (!profile) return { ok: false, error: 'Cat not found' };
  try {
    const r = await github.publishCat(app, safeStorage, profile, logLine,
      step => { if (settingsWin && !settingsWin.isDestroyed()) settingsWin.webContents.send('github-progress', { uid, step }); });
    profile.custom.published = { slug: r.slug, prUrl: r.prUrl, owner: r.owner, state: 'pr-open' };
    applySettings({});
    return { ok: true, prUrl: r.prUrl, slug: r.slug };
  } catch (e) { logLine('github publish error: ' + e.message); return { ok: false, error: e.message }; }
});
ipcMain.handle('github-unpublish', async (_e, uid) => {
  const profile = findProfile(uid);
  if (!profile) return { ok: false, error: 'Cat not found' };
  try {
    const r = await github.unpublishCat(app, safeStorage, profile, logLine,
      step => { if (settingsWin && !settingsWin.isDestroyed()) settingsWin.webContents.send('github-progress', { uid, step }); });
    if (profile.custom.published) { profile.custom.published.state = 'removal-requested'; profile.custom.published.prUrl = r.prUrl; }
    applySettings({});
    return { ok: true, prUrl: r.prUrl, slug: r.slug };
  } catch (e) { logLine('github unpublish error: ' + e.message); return { ok: false, error: e.message }; }
});

ipcMain.handle('community-list', async () => {
  try { return { ok: true, cats: await github.listCommunity(app, safeStorage) }; }
  catch (e) { logLine('community list error: ' + e.message); return { ok: false, error: e.message }; }
});
ipcMain.handle('community-download', async (_e, slug) => {
  try { return { ok: true, sprites: await github.downloadCommunity(slug) }; }
  catch (e) { logLine('community download error: ' + e.message); return { ok: false, error: e.message }; }
});
ipcMain.handle('github-refresh-pr', async () => {
  let changed = false;
  for (const p of settings.profiles || []) {
    const pub = p.custom && p.custom.published;
    if (!pub || !pub.prUrl || pub.state === 'published') continue;
    try {
      const st = await github.prState(pub.prUrl, app, safeStorage);
      if (st === 'merged' && pub.state !== 'published') { pub.state = 'published'; changed = true; }
      else if (st === 'closed' && pub.state === 'pr-open') { delete p.custom.published; changed = true; }
    } catch (e) { /* offline: keep state */ }
  }
  if (changed) applySettings({});
  return { ok: true, changed };
});

ipcMain.on('open-external', (_e, url) => {
  if (typeof url === 'string' && url.startsWith('https://github.com/')) shell.openExternal(url);
});

ipcMain.handle('save-reference', async (_e, which) => {
  const name = which === 'mina' ? 'Mina' : 'Carol';
  try {
    const src = path.join(__dirname, 'assets', 'sheets', name + '.jpeg');
    const data = fs.readFileSync(src);
    const r = await dialog.showSaveDialog(settingsWin, { defaultPath: name + '-reference.jpeg', filters: [{ name: 'JPEG', extensions: ['jpeg', 'jpg'] }] });
    if (r.canceled || !r.filePath) { logLine('save-reference cancelled ' + name); return { ok: false, cancelled: true }; }
    fs.writeFileSync(r.filePath, data);
    logLine('save-reference saved ' + name + ' -> ' + r.filePath);
    return { ok: true, path: r.filePath };
  } catch (err) { logLine('save-reference error ' + name + ': ' + err.message); return { ok: false, error: err.message }; }
});

ipcMain.on('set-interactive', (_e, on) => {
  if (!win || win.isDestroyed() || on === interactive) return;
  interactive = on;
  if (on) win.setIgnoreMouseEvents(false); else win.setIgnoreMouseEvents(true, { forward: true });
});
ipcMain.on('context-menu', (_e, catId, cx, cy) => {
  if (!win || win.isDestroyed()) return;
  const menu = buildMenu(catId);
  if (typeof cx === 'number' && typeof cy === 'number') {
    // Open above the cats instead of hugging the taskbar: when the click is in
    // the lower part of the work area, anchor the menu so it ends above the cat.
    const b = win.getBounds();
    const wa = screen.getDisplayMatching(b).workArea;
    const x = Math.round(b.x + cx);
    let y = Math.round(b.y + cy);
    const MENU_H = 640; // approximate height of the cat menu
    if (y > wa.y + wa.height * 0.45) y = Math.max(wa.y + 8, y - MENU_H - 70);
    menu.popup({ window: win, x, y });
  } else menu.popup({ window: win });
});
ipcMain.on('quit', () => app.quit());
ipcMain.on('log', (_e, msg) => logLine(msg));
ipcMain.on('open-settings', (_e, section) => openSettings(typeof section === 'string' ? section : null));
ipcMain.on('settings-patch', (_e, patch) => {
  if (!patch || typeof patch !== 'object' || Array.isArray(patch)) return;
  const clean = {};
  // Profiles first: names below may then rename within the new list.
  if ('profiles' in patch) {
    const profiles = sanitizeProfiles(patch.profiles);
    if (profiles) clean.profiles = profiles;
  }
  if (patch.names && typeof patch.names === 'object' && !Array.isArray(patch.names)) {
    const profiles = (clean.profiles || settings.profiles).map(p => ({ ...p }));
    let changed = false;
    for (const p of profiles) {
      const v = patch.names[p.uid];
      if (typeof v === 'string' && v.trim()) { p.name = v.trim().slice(0, 16); changed = true; }
    }
    if (changed) clean.profiles = profiles;
  }
  if (Array.isArray(patch.phrases)) {
    clean.phrases = patch.phrases.filter(x => typeof x === 'string' && x.trim()).map(x => x.trim().slice(0, 40)).slice(0, 20);
  }
  if ([0.75, 1, 1.5, 2].includes(patch.size)) clean.size = patch.size;
  if (['often', 'sometimes', 'never'].includes(patch.chase)) clean.chase = patch.chase;
  if (['off', 'quiet', 'normal'].includes(patch.sound)) clean.sound = patch.sound;
  if (['en', 'ro', 'es', 'fr', 'de'].includes(patch.lang)) clean.lang = patch.lang;
  if (['off', 'night', 'work'].includes(patch.quiet)) clean.quiet = patch.quiet;
  if (['none', 'bow', 'collar', 'hat', 'holiday'].includes(patch.accessory)) clean.accessory = patch.accessory;
  if (typeof patch.battery === 'boolean') clean.battery = patch.battery;
  if (typeof patch.autostart === 'boolean') clean.autostart = patch.autostart;
  if ('displayId' in patch) {
    if (patch.displayId === null) clean.displayId = null;
    else if (patch.displayId === 'all') clean.displayId = 'all';
    else if (typeof patch.displayId === 'number' && screen.getAllDisplays().some(d => d.id === patch.displayId)) clean.displayId = patch.displayId;
  }
  if (Object.keys(clean).length) applySettings(clean);
});
ipcMain.on('set-focusable', (_e, v) => {
  if (!win || win.isDestroyed()) return;
  win.setFocusable(!!v); // the care card needs keyboard focus for its text inputs
  if (v) win.focus();
});

// ---------- lifecycle ----------
app.whenReady().then(() => { logLine('start v' + app.getVersion());
  try { fs.mkdirSync(app.getPath('userData'), { recursive: true }); fs.writeFileSync(pidFile(), String(process.pid)); } catch (e) { /* ignore */ }
  if (isMac && app.dock) app.dock.hide();
  loadSettings();
  createWindow();
  createTray();
  startPolling();
  globalShortcut.register('CommandOrControl+Alt+P', toggleVisible);
  for (const ev of ['display-added', 'display-removed', 'display-metrics-changed']) screen.on(ev, repositionWindow);
  setAutostart(settings.autostart); // refreshes the path in case the folder was moved
  setTimeout(checkForUpdates, 60 * 1000); // automatic check 1 minute after launch (gentle on slower systems)
  setInterval(checkForUpdates, 6 * 60 * 60 * 1000); // and every 6 hours while running
});
app.on('second-instance', () => { if (win) { settings.visible = true; win.showInactive(); } });
app.on('window-all-closed', () => { /* keep running in the tray */ });
app.on('will-quit', () => {
  globalShortcut.unregisterAll(); clearInterval(pollTimer); clearInterval(topTimer);
  try { if (parseInt(fs.readFileSync(pidFile(), 'utf8'), 10) === process.pid) fs.unlinkSync(pidFile()); } catch (e) { /* ignore */ }
});
