// Everything for the project page. Run `node site.mjs` to see the commands.
import { readFileSync, writeFileSync, existsSync, statSync, mkdtempSync, rmSync } from 'node:fs';
import { execFileSync, exec, spawn } from 'node:child_process';
import { tmpdir } from 'node:os';
import { createServer } from 'node:http';
import { fileURLToPath } from 'node:url';
import { dirname, join, normalize, extname, sep } from 'node:path';

const root = dirname(fileURLToPath(import.meta.url)), WEEKS = 26, DAY = 864e5;
const at = f => join(root, f);
const read = (f, or) => existsSync(at(f)) ? JSON.parse(readFileSync(at(f), 'utf8')) : or;
const write = (f, o) => writeFileSync(at(f), JSON.stringify(o, null, 2) + '\n');
let token;
function auth() {
  if (token === undefined) { token = process.env.GITHUB_TOKEN || ''; if (!token) try { token = execFileSync('gh', ['auth', 'token'], { encoding: 'utf8' }).trim(); } catch {} }
  return token ? { authorization: `Bearer ${token}` } : {};
}
async function gh(path) {
  const r = await fetch(`https://api.github.com/${path}`, { headers: { accept: 'application/vnd.github+json', 'user-agent': 'project-page', ...auth() } });
  if (!r.ok) throw new Error(`GitHub ${r.status} for ${path}`);
  return r.json();
}

// commits: [{date, text}], newest first → what the page needs
function summary(commits, last = commits[0]) {
  const weeks = Array(WEEKS).fill(0);
  for (const c of commits) { const w = Math.floor((Date.now() - Date.parse(c.date)) / DAY / 7); if (w >= 0 && w < WEEKS) weeks[WEEKS - 1 - w]++; }
  return { last: last?.date ?? null, text: last?.text ?? '', weeks };
}
async function fromGitHub(p) {
  const path = p.path ? `&path=${encodeURIComponent(p.path)}` : '', since = new Date(Date.now() - WEEKS * 7 * DAY).toISOString();
  const tidy = l => l.filter(c => c.parents.length < 2 && c.author?.type !== 'Bot' && !/\[bot\]/.test(c.commit.author.name)).map(c => ({ date: c.commit.author.date, text: c.commit.message.split('\n')[0] }));
  let recent = [];
  for (let page = 1; page <= 5; page++) { const l = await gh(`repos/${p.repo}/commits?per_page=100&page=${page}&since=${since}${path}`); recent.push(...tidy(l)); if (l.length < 100) break; }
  return summary(recent, recent[0] ?? tidy(await gh(`repos/${p.repo}/commits?per_page=20${path}`))[0]);
}
function fromFolder(p) {
  if (existsSync(join(p.folder, '.git'))) {
    const out = execFileSync('git', ['-C', p.folder, 'log', '--no-merges', '-n', '2000', '--format=%aI%x09%s'], { encoding: 'utf8', maxBuffer: 1e8 }).trim();
    return summary(out.split('\n').map(l => { const i = l.indexOf('\t'); return { date: l.slice(0, i), text: l.slice(i + 1) }; }));
  }
  const t = Math.max(...(p.files ?? ['.']).map(f => statSync(join(p.folder, f)).mtimeMs));
  return summary([{ date: new Date(t).toISOString(), text: '' }]);
}
async function collect(projects, before = {}) {
  const out = {};
  for (const p of projects) {
    try { out[p.id] = p.folder ? fromFolder(p) : p.repo ? await fromGitHub(p) : summary(p.touched ? [{ date: p.touched, text: '' }] : []); }
    catch (e) { console.warn(`  ${p.name}: ${e.message}. Keeping the old numbers.`); if (before[p.id]) out[p.id] = before[p.id]; }
  }
  return out;
}
async function update() {
  const asOf = new Date().toISOString(), priv = read('projects.local.json', null), old = { ...read('activity.json', {}).projects, ...read('activity.local.json', {}).projects };
  const shared = await collect(read('projects.json').projects, old);
  // Commit messages stay on this PC: the published file only has dates and counts.
  write('activity.json', { asOf, projects: Object.fromEntries(Object.entries(shared).map(([id, { last, weeks }]) => [id, { last, weeks }])) });
  if (priv) write('activity.local.json', { asOf, projects: { ...shared, ...await collect(priv.projects, old) } });
  console.log('Activity is up to date.');
}

const all = () => [...read('projects.json').projects, ...read('projects.local.json', { projects: [] }).projects];
async function scan() {
  const { owner } = read('projects.json'), skip = read('projects.local.json', {}).skip ?? [];
  const known = new Set([...all().map(p => p.repo?.split('/')[1]), ...skip].filter(Boolean).map(s => s.toLowerCase()));
  const found = (await gh(`users/${owner}/repos?per_page=100&sort=pushed`)).filter(r => !r.fork && !r.archived && !known.has(r.name.toLowerCase()));
  if (!found.length) return console.log('Every public repo is on the page or in the skip list.');
  console.log('Public repos that are not on the page yet:\n');
  for (const r of found) console.log(`  ${r.name}${r.description ? ': ' + r.description : ''}\n    node site.mjs add ${owner}/${r.name}\n`);
}
async function add(repo, where) {
  repo = (repo ?? '').replace(/^https:\/\/github\.com\//, '').replace(/(\.git)?\/?$/, '');
  if (!/^[\w.-]+\/[\w.-]+$/.test(repo)) throw new Error('Say which repo, for example: node site.mjs add tho-ple/my-thing');
  const r = await gh(`repos/${repo}`), local = where === '--local', file = local ? 'projects.local.json' : 'projects.json';
  if (r.private && !local) throw new Error(`${repo} is private. Use --local to show it only on this PC.`);
  if (all().some(p => p.repo === repo && !p.path)) throw new Error(`${repo} is already on the page.`);
  const { PATTERNS } = await import('./site/patterns.js'), used = new Set(all().map(p => p.pattern));
  const pattern = Object.keys(PATTERNS).find(k => !used.has(k)) ?? 'pulsar', data = read(file, { projects: [] });
  data.projects.unshift({ id: r.name.toLowerCase().replace(/[^a-z0-9]+/g, '-'), name: r.name, kind: 'tools', pattern, text: r.description || 'TODO: say what it is.', ...(r.homepage ? { open: r.homepage } : {}), repo });
  write(file, data);
  console.log(`Added ${r.name} as a ${PATTERNS[pattern].name}. Check its kind and text in ${file}.`);
  await update();
}

// Opens the project's `open` link in headless Chrome and saves what a visitor sees. CHROME overrides the path.
async function shot(id) {
  const file = ['projects.json', 'projects.local.json'].find(f => read(f, { projects: [] }).projects.some(p => p.id === id)), cfg = file && read(file), p = cfg?.projects.find(p => p.id === id);
  if (!p?.open) throw new Error(`Which project? It needs an "open" link: ${all().filter(p => p.open).map(p => p.id).join(', ')}`);
  const chrome = [process.env.CHROME, 'C:/Program Files/Google/Chrome/Application/chrome.exe', '/usr/bin/google-chrome', '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'].find(f => f && existsSync(f));
  if (!chrome) throw new Error('Chrome not found. Set CHROME to its path.');
  const dir = mkdtempSync(join(tmpdir(), 'shot-')), c = spawn(chrome, ['--headless=new', '--remote-debugging-port=0', '--enable-unsafe-swiftshader', '--no-first-run', '--hide-scrollbars', `--user-data-dir=${dir}`, 'about:blank'], { stdio: 'ignore' }), wait = ms => new Promise(r => setTimeout(r, ms));
  try {
    const portFile = join(dir, 'DevToolsActivePort'); for (let i = 0; i < 60 && !existsSync(portFile); i++) await wait(250);
    await wait(200); const port = readFileSync(portFile, 'utf8').split('\n')[0], tab = (await (await fetch(`http://127.0.0.1:${port}/json`)).json()).find(t => t.type === 'page');
    const ws = new WebSocket(tab.webSocketDebuggerUrl), open = new Map(); let n = 0; await new Promise((ok, no) => { ws.onopen = ok; ws.onerror = no; });
    ws.onmessage = m => { const d = JSON.parse(m.data); open.get(d.id)?.(d); }; const send = (method, params = {}) => new Promise(r => { open.set(++n, r); ws.send(JSON.stringify({ id: n, method, params })); });
    await send('Emulation.setDeviceMetricsOverride', { width: 1100, height: 688, deviceScaleFactor: 1, mobile: false });
    const nav = await send('Page.navigate', { url: p.open }); if (nav.result?.errorText) throw new Error(`${p.open}: ${nav.result.errorText}`);
    await wait(5000);
    const status = (await send('Runtime.evaluate', { expression: "performance.getEntriesByType('navigation')[0]?.responseStatus" })).result.result.value; if (status >= 400) throw new Error(`${p.open} answers ${status}, kept the old picture`);
    const pic = await send('Page.captureScreenshot', { format: 'webp', quality: 84 }); ws.close();
    p.shot ??= `site/shots/${id}.webp`; writeFileSync(at(p.shot), Buffer.from(pic.result.data, 'base64')); write(file, cfg); console.log(`Saved ${p.shot}`);
  } finally { c.kill(); await wait(600); try { rmSync(dir, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 }); } catch {} }
}

async function test() {
  const { PATTERNS, parse } = await import('./site/patterns.js'), bad = [], cfg = read('projects.json');
  const step = s => {
    const n = new Map(), out = new Set();
    for (const k of s) { const [x, y] = k.split(',').map(Number); for (let a = -1; a < 2; a++) for (let b = -1; b < 2; b++) if (a || b) { const q = `${x + a},${y + b}`; n.set(q, (n.get(q) ?? 0) + 1); } }
    for (const [k, c] of n) if (c === 3 || (c === 2 && s.has(k))) out.add(k);
    return out;
  };
  for (const [id, p] of Object.entries(PATTERNS)) {
    const { cells } = parse(p.rle), [dx, dy] = p.ship ?? [0, 0]; let s = new Set(cells.map(String)), gens = 0, first = null;
    while (gens < p.period) { s = step(s); gens++; const same = cells.every(([x, y]) => s.has(`${x + dx},${y + dy}`)) && (p.gun ? s.size === cells.length + 5 : s.size === cells.length); if (same && !first) first = gens; }
    if (first !== p.period) bad.push(`${id}: says period ${p.period}, is ${first}`);
  }
  const ids = new Set();
  for (const p of all()) {
    if (ids.has(p.id)) bad.push(`${p.id}: used twice`); ids.add(p.id);
    if (!PATTERNS[p.pattern]) bad.push(`${p.id}: unknown pattern ${p.pattern}`);
    if (!cfg.kinds[p.kind]) bad.push(`${p.id}: unknown kind ${p.kind}`);
    if (p.shot && !existsSync(at(p.shot))) bad.push(`${p.id}: missing ${p.shot}`);
    if (p.open && !/^https:\/\//.test(p.open)) bad.push(`${p.id}: "open" must be an https link`);
  }
  if (bad.length) { console.error(bad.join('\n')); process.exitCode = 1; } else console.log(`OK: ${Object.keys(PATTERNS).length} patterns, ${ids.size} projects.`);
}

const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.webp': 'image/webp', '.png': 'image/png', '.svg': 'image/svg+xml', '.woff2': 'font/woff2', '.pdf': 'application/pdf', '.mp4': 'video/mp4', '.txt': 'text/plain' };
async function serve(quiet) {
  const age = Date.now() - Date.parse(read('activity.json', { asOf: 0 }).asOf);
  if (!(age < DAY / 4) || (existsSync(at('projects.local.json')) && !existsSync(at('activity.local.json')))) await update().catch(e => console.warn(e.message));
  const port = 7171, url = `http://localhost:${port}/`;
  createServer((q, r) => {
    let f; try { f = normalize(at(decodeURIComponent(new URL(q.url, url).pathname))); } catch { r.writeHead(400).end(); return; }
    if (f.endsWith(sep)) f += 'index.html';
    if (!f.startsWith(root + sep) || f.includes(`${sep}.git`) || !existsSync(f) || !statSync(f).isFile()) { r.writeHead(404).end('Not found'); return; }
    r.writeHead(200, { 'content-type': `${TYPES[extname(f)] ?? 'application/octet-stream'}; charset=utf-8`, 'cache-control': 'no-store' }).end(readFileSync(f));
  }).on('error', e => { if (e.code !== 'EADDRINUSE') throw e; console.log('Already running.'); }).listen(port, '127.0.0.1', () => console.log(`${url}  (Ctrl+C stops it)`));
  if (!quiet) exec(`start "" "${url}"`);
}

const [cmd, a, b] = process.argv.slice(2);
const run = { open: () => serve(a === '--quiet'), update, scan, add: () => add(a, b), shot: () => shot(a), test }[cmd];
if (!run) console.log(`node site.mjs open               show the page here, private projects included
node site.mjs add owner/repo     put a repo on the page (--local: only on this PC)
node site.mjs shot id            take a new screenshot of a project
node site.mjs scan               list public repos that are not on the page
node site.mjs update             fetch the latest commits
node site.mjs test               check patterns and projects`);
else await Promise.resolve(run()).catch(e => { console.error(e.message); process.exitCode = 1; });
