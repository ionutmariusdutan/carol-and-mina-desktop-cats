// Carol & Mina — GitHub publishing for custom cats (v4.1).
// Device flow with the public OAuth client id (no secret in the app).
// Publishing = fork + branch + commit + Pull Request to the main repo,
// approved by the maintainer. Unpublishing = PR that removes the folder.
'use strict';
const https = require('https');
const fs = require('fs');
const path = require('path');

const CLIENT_ID = 'Ov23li0XYjl4LeeRddg2';
const OWNER = 'ionutmariusdutan';
const REPO = 'carol-and-mina-desktop-cats';
const ANIMS = ['idle', 'walk', 'run', 'sit', 'sleep', 'jump', 'play', 'stretch'];

function request(method, url, { token, body, form } = {}) {
  return new Promise((resolve, reject) => {
    const data = form ? new URLSearchParams(form).toString() : body ? JSON.stringify(body) : null;
    const req = https.request(url, {
      method,
      headers: {
        'User-Agent': 'Carol-and-Mina-Desktop-Cats',
        Accept: 'application/vnd.github+json',
        ...(token ? { Authorization: 'Bearer ' + token } : {}),
        ...(data ? { 'Content-Type': form ? 'application/x-www-form-urlencoded' : 'application/json', 'Content-Length': Buffer.byteLength(data) } : {}),
      },
    }, res => {
      let buf = '';
      res.on('data', c => { buf += c; });
      res.on('end', () => {
        let json = null;
        try { json = JSON.parse(buf); } catch (e) { /* plain */ }
        resolve({ status: res.statusCode, json, text: buf });
      });
    });
    req.on('error', reject);
    if (data) req.write(data);
    req.end();
  });
}
const api = (method, p, opts) => request(method, 'https://api.github.com' + p, opts);
async function apiOk(method, p, opts) {
  const r = await api(method, p, opts);
  if (r.status < 200 || r.status >= 300) throw new Error((r.json && r.json.message) || ('GitHub ' + r.status));
  return r.json;
}
const sleep = ms => new Promise(r => setTimeout(r, ms));

// --- token storage (encrypted with Electron safeStorage when available) ---
function tokenFile(app) { return path.join(app.getPath('userData'), 'github-token.json'); }
function saveToken(app, safeStorage, tok) {
  const payload = JSON.stringify(tok);
  const stored = safeStorage && safeStorage.isEncryptionAvailable()
    ? { enc: safeStorage.encryptString(payload).toString('base64') }
    : { plain: payload };
  fs.writeFileSync(tokenFile(app), JSON.stringify(stored), { mode: 0o600 });
}
function loadToken(app, safeStorage) {
  try {
    const stored = JSON.parse(fs.readFileSync(tokenFile(app), 'utf8'));
    const payload = stored.enc
      ? safeStorage.decryptString(Buffer.from(stored.enc, 'base64'))
      : stored.plain;
    return JSON.parse(payload);
  } catch (e) { return null; }
}
function clearToken(app) { try { fs.unlinkSync(tokenFile(app)); } catch (e) {} }

async function refreshIfNeeded(app, safeStorage, tok, log) {
  if (!tok || !tok.refresh_token || !tok.expires_at || Date.now() < tok.expires_at - 60000) return tok;
  const r = await request('POST', 'https://github.com/login/oauth/access_token', {
    form: { client_id: CLIENT_ID, grant_type: 'refresh_token', refresh_token: tok.refresh_token },
  });
  if (r.json && r.json.access_token) {
    const next = {
      access_token: r.json.access_token,
      refresh_token: r.json.refresh_token || tok.refresh_token,
      expires_at: r.json.expires_in ? Date.now() + r.json.expires_in * 1000 : null,
      login: tok.login,
    };
    saveToken(app, safeStorage, next);
    log('github token refreshed for ' + next.login);
    return next;
  }
  return tok;
}

// Device flow: returns {userCode, verificationUri, deviceCode, interval, expiresIn}
async function startDeviceFlow() {
  const r = await request('POST', 'https://github.com/login/device/code', {
    form: { client_id: CLIENT_ID, scope: 'public_repo' },
  });
  if (!r.json || !r.json.device_code) throw new Error((r.json && r.json.error_description) || 'Device flow failed');
  return {
    userCode: r.json.user_code,
    verificationUri: r.json.verification_uri,
    deviceCode: r.json.device_code,
    interval: r.json.interval || 5,
    expiresIn: r.json.expires_in || 900,
  };
}
async function pollDeviceFlow(app, safeStorage, flow, log) {
  const deadline = Date.now() + flow.expiresIn * 1000;
  let interval = flow.interval;
  while (Date.now() < deadline) {
    await sleep(interval * 1000);
    const r = await request('POST', 'https://github.com/login/oauth/access_token', {
      form: { client_id: CLIENT_ID, device_code: flow.deviceCode, grant_type: 'urn:ietf:params:oauth:grant-type:device_code' },
    });
    const j = r.json || {};
    if (j.access_token) {
      const me = await apiOk('GET', '/user', { token: j.access_token });
      const tok = {
        access_token: j.access_token,
        refresh_token: j.refresh_token || null,
        expires_at: j.expires_in ? Date.now() + j.expires_in * 1000 : null,
        login: me.login,
      };
      saveToken(app, safeStorage, tok);
      log('github signed in as ' + me.login);
      return tok;
    }
    if (j.error === 'authorization_pending') continue;
    if (j.error === 'slow_down') { interval += 5; continue; }
    throw new Error(j.error_description || j.error || 'Authorization failed');
  }
  throw new Error('Authorization timed out');
}

const slugify = (name, uid) => {
  const base = String(name || 'cat').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 24) || 'cat';
  return base + '-' + String(uid || '').replace(/^custom-/, '').slice(-6);
};

async function ensureFork(token, login, log) {
  if (login === OWNER) return OWNER; // maintainer publishes directly via branch+PR
  const existing = await api('GET', `/repos/${login}/${REPO}`, { token });
  if (existing.status === 200 && existing.json.fork) return login;
  await apiOk('POST', `/repos/${OWNER}/${REPO}/forks`, { token, body: {} });
  for (let i = 0; i < 20; i++) {
    await sleep(1500);
    const r = await api('GET', `/repos/${login}/${REPO}`, { token });
    if (r.status === 200) { log('github fork ready for ' + login); return login; }
  }
  throw new Error('Fork is taking too long — try again in a minute');
}

// Commit files [{path, contentBase64|null}] on a new branch; null content deletes.
async function commitOnBranch(token, repoOwner, branch, files, message, log) {
  const main = await apiOk('GET', `/repos/${repoOwner}/${REPO}/git/ref/heads/main`, { token });
  const baseSha = main.object.sha;
  const baseCommit = await apiOk('GET', `/repos/${repoOwner}/${REPO}/git/commits/${baseSha}`, { token });
  const tree = [];
  for (const f of files) {
    if (f.contentBase64 == null) {
      tree.push({ path: f.path, mode: '100644', type: 'blob', sha: null });
    } else {
      const blob = await apiOk('POST', `/repos/${repoOwner}/${REPO}/git/blobs`, {
        token, body: { content: f.contentBase64, encoding: 'base64' },
      });
      tree.push({ path: f.path, mode: '100644', type: 'blob', sha: blob.sha });
    }
  }
  const newTree = await apiOk('POST', `/repos/${repoOwner}/${REPO}/git/trees`, {
    token, body: { base_tree: baseCommit.tree.sha, tree },
  });
  const commit = await apiOk('POST', `/repos/${repoOwner}/${REPO}/git/commits`, {
    token, body: { message, tree: newTree.sha, parents: [baseSha] },
  });
  const ref = await api('POST', `/repos/${repoOwner}/${REPO}/git/refs`, {
    token, body: { ref: 'refs/heads/' + branch, sha: commit.sha },
  });
  if (ref.status === 422) { // branch exists: force-update it
    await apiOk('PATCH', `/repos/${repoOwner}/${REPO}/git/refs/heads/${branch}`, {
      token, body: { sha: commit.sha, force: true },
    });
  } else if (ref.status < 200 || ref.status >= 300) {
    throw new Error((ref.json && ref.json.message) || 'Could not create branch');
  }
  log('github committed ' + files.length + ' files on ' + branch);
  return commit.sha;
}

async function openPr(token, headOwner, branch, title, body) {
  const r = await api('POST', `/repos/${OWNER}/${REPO}/pulls`, {
    token, body: { title, body, head: headOwner + ':' + branch, base: 'main' },
  });
  if (r.status >= 200 && r.status < 300) return r.json.html_url;
  if (r.status === 422) { // PR already exists for this branch
    const list = await apiOk('GET', `/repos/${OWNER}/${REPO}/pulls?state=open&head=${headOwner}:${branch}`, { token });
    if (list.length) return list[0].html_url;
  }
  throw new Error((r.json && r.json.message) || 'Could not open pull request');
}

function validateCat(profile) {
  if (!profile || !profile.custom || profile.custom.consent !== true) throw new Error('Consent is required to publish');
  const sprites = profile.custom.sprites || {};
  const nF = sprites.idle_7 ? 8 : 4;
  for (const a of ANIMS) for (let i = 0; i < nF; i++) {
    const v = sprites[a + '_' + i];
    if (typeof v !== 'string' || !v.startsWith('data:image/png;base64,') || v.length > 400000) {
      throw new Error('Missing or invalid sprite ' + a + '_' + i);
    }
  }
}

async function publishCat(app, safeStorage, profile, log, progress) {
  validateCat(profile);
  let tok = loadToken(app, safeStorage);
  if (!tok) throw new Error('not-signed-in');
  tok = await refreshIfNeeded(app, safeStorage, tok, log);
  const slug = slugify(profile.name, profile.uid);
  const dir = 'community/' + slug;
  progress('fork');
  const repoOwner = await ensureFork(tok.access_token, tok.login, log);
  const files = [];
  const nF = profile.custom.sprites.idle_7 ? 8 : 4;
  for (const a of ANIMS) for (let i = 0; i < nF; i++) {
    files.push({
      path: `${dir}/${a}_${i}.png`,
      contentBase64: profile.custom.sprites[a + '_' + i].split(',')[1],
    });
  }
  const meta = {
    name: String(profile.name || 'Cat').slice(0, 16),
    owner: tok.login,
    slug,
    breed: profile.custom.breed || '',
    bio: profile.custom.bio || '',
    traits: profile.custom.traits || {},
    consent: true,
    app: 'Carol and Mina Desktop Cats',
    publishedAt: new Date().toISOString(),
  };
  files.push({ path: dir + '/profile.json', contentBase64: Buffer.from(JSON.stringify(meta, null, 2)).toString('base64') });
  progress('upload');
  const branch = 'community-cat-' + slug;
  await commitOnBranch(tok.access_token, repoOwner, branch, files, 'Add community cat ' + meta.name + ' (@' + tok.login + ')', log);
  progress('pr');
  const prUrl = await openPr(tok.access_token, repoOwner, branch,
    'Community cat: ' + meta.name + ' (@' + tok.login + ')',
    'Published from the Carol and Mina app with the owner\'s explicit consent.\n\n' +
    '- Cat: **' + meta.name + '**' + (meta.breed ? ' (' + meta.breed + ')' : '') + '\n- Owner: @' + tok.login + '\n- Folder: `' + dir + '/` (' + (nF * 8) + ' sprites + profile.json)\n\n' +
    'The owner can withdraw this cat at any time from the app (removal PR).');
  log('github publish PR ' + prUrl);
  return { slug, prUrl, owner: tok.login };
}

async function unpublishCat(app, safeStorage, profile, log, progress) {
  let tok = loadToken(app, safeStorage);
  if (!tok) throw new Error('not-signed-in');
  tok = await refreshIfNeeded(app, safeStorage, tok, log);
  const slug = (profile.custom && profile.custom.published && profile.custom.published.slug) || slugify(profile.name, profile.uid);
  const dir = 'community/' + slug;
  // ownership check: profile.json in main repo must name this user
  const check = await api('GET', `/repos/${OWNER}/${REPO}/contents/${dir}/profile.json`, { token: tok.access_token });
  if (check.status === 200 && check.json.content) {
    const meta = JSON.parse(Buffer.from(check.json.content, 'base64').toString('utf8'));
    if (meta.owner && meta.owner !== tok.login) throw new Error('This cat belongs to @' + meta.owner);
  }
  progress('fork');
  const repoOwner = await ensureFork(tok.access_token, tok.login, log);
  const files = [];
  for (const a of ANIMS) for (let i = 0; i < 4; i++) files.push({ path: `${dir}/${a}_${i}.png`, contentBase64: null });
  files.push({ path: dir + '/profile.json', contentBase64: null });
  progress('upload');
  const branch = 'remove-community-cat-' + slug;
  await commitOnBranch(tok.access_token, repoOwner, branch, files, 'Remove community cat ' + slug + ' (@' + tok.login + ')', log);
  progress('pr');
  const prUrl = await openPr(tok.access_token, repoOwner, branch,
    'Remove community cat: ' + slug + ' (@' + tok.login + ')',
    'The owner @' + tok.login + ' withdraws consent and asks to remove `' + dir + '/` from the public list.');
  log('github unpublish PR ' + prUrl);
  return { slug, prUrl, owner: tok.login };
}


// --- community list (public, no auth needed) ---
async function listCommunity(app, safeStorage) {
  const tok = app ? loadToken(app, safeStorage) : null;
  const opts = tok ? { token: tok.access_token } : {};
  const r = await api('GET', `/repos/${OWNER}/${REPO}/contents/community`, opts);
  if (r.status === 404) return [];
  if (r.status < 200 || r.status >= 300) throw new Error((r.json && r.json.message) || ('GitHub ' + r.status));
  const dirs = (r.json || []).filter(x => x.type === 'dir');
  const out = [];
  for (const d of dirs) {
    try {
      const p = await apiOk('GET', `/repos/${OWNER}/${REPO}/contents/community/${d.name}/profile.json`, opts);
      const meta = JSON.parse(Buffer.from(p.content, 'base64').toString('utf8'));
      out.push({ slug: d.name, name: meta.name || d.name, breed: meta.breed || '', bio: meta.bio || '',
        owner: meta.owner || '', traits: meta.traits || {},
        idleUrl: `https://raw.githubusercontent.com/${OWNER}/${REPO}/main/community/${d.name}/idle_0.png` });
    } catch (e) { /* skip broken entry */ }
  }
  return out;
}
function fetchBinary(url) {
  return new Promise((resolve, reject) => {
    https.get(url, { headers: { 'User-Agent': 'Carol-and-Mina-Desktop-Cats' } }, res => {
      if (res.statusCode >= 300 && res.statusCode < 400 && res.headers.location) return resolve(fetchBinary(res.headers.location));
      const chunks = [];
      res.on('data', c => chunks.push(c));
      res.on('end', () => res.statusCode === 200 ? resolve(Buffer.concat(chunks)) : reject(new Error('Download ' + res.statusCode)));
    }).on('error', reject);
  });
}
async function downloadCommunity(slug) {
  if (!/^[a-z0-9-]{1,40}$/.test(slug)) throw new Error('Invalid cat');
  const sprites = {};
  for (const an of ANIMS) for (let i = 0; i < 8; i++) {
    try {
      const buf = await fetchBinary(`https://raw.githubusercontent.com/${OWNER}/${REPO}/main/community/${slug}/${an}_${i}.png`);
      sprites[an + '_' + i] = 'data:image/png;base64,' + buf.toString('base64');
    } catch (e) { if (i < 4) throw e; }
  }
  return sprites;
}
async function prState(prUrl, app, safeStorage) {
  const tok = app ? loadToken(app, safeStorage) : null;
  const m = /github\.com\/[^/]+\/[^/]+\/pull\/(\d+)/.exec(prUrl || '');
  if (!m) return null;
  const r = await api('GET', `/repos/${OWNER}/${REPO}/pulls/${m[1]}`, tok ? { token: tok.access_token } : {});
  if (r.status !== 200) return null;
  return r.json.merged ? 'merged' : r.json.state; // open | closed | merged
}

module.exports = { listCommunity, downloadCommunity, prState, CLIENT_ID, OWNER, REPO, startDeviceFlow, pollDeviceFlow, publishCat, unpublishCat, loadToken, clearToken, slugify };
