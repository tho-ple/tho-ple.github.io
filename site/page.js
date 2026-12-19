import { PATTERNS, parse } from './patterns.js';
import { World, letters } from './life.js';

const $ = id => document.getElementById(id), DAY = 864e5;
const local = ['localhost', '127.0.0.1'].includes(location.hostname);
const get = (u, o) => fetch(u, o).then(r => { if (!r.ok) throw new Error(u); return r.json(); });
const h = (tag, props = {}, ...kids) => { const e = Object.assign(document.createElement(tag), props); e.append(...kids); return e; };

/* ---------- data ---------- */
const cfg = await get('projects.json', { cache: 'no-cache' });
const newest = local ? null : get(`https://raw.githubusercontent.com/${cfg.owner}/${cfg.owner}.github.io/activity/activity.json`).catch(() => null);
const act = (await newest) ?? await get('activity.json', { cache: 'no-cache' }).catch(() => ({ projects: {} }));
let projects = cfg.projects.map(p => ({ ...p, act: act.projects[p.id] }));
if (local) {
  const mine = await get('projects.local.json').catch(() => null), a = await get('activity.local.json').catch(() => ({ projects: {} }));
  projects = projects.map(p => ({ ...p, act: a.projects[p.id] ?? p.act }));
  if (mine) projects.push(...mine.projects.map(p => ({ ...p, act: a.projects[p.id], secret: true })));
}
const days = p => p.act?.last || p.touched ? Math.max(0, Math.floor((new Date().setHours(23, 59, 59) - Date.parse(p.act?.last ?? p.touched)) / DAY)) : 9999;
const ago = d => d > 9000 ? 'some time ago' : d === 0 ? 'today' : d === 1 ? 'yesterday' : d < 14 ? `${d} days ago` : d < 60 ? `${Math.round(d / 7)} weeks ago` : d < 700 ? `${Math.round(d / 30.4)} months ago` : `${Math.round(d / 365)} years ago`;
// ticks between generations, at 24 ticks a second
const pace = d => d <= 7 ? 3 : d <= 30 ? 5 : d <= 90 ? 12 : 36;
const colour = p => (cfg.kinds[p.kind] ?? Object.values(cfg.kinds)[0]).colour;
for (const p of projects) { p.days = days(p); p.colour = colour(p); p.pat = PATTERNS[p.pattern] ?? PATTERNS.pulsar; }

/* ---------- colours ---------- */
const rgb = s => [1, 3, 5].map(i => parseInt(s.slice(i, i + 2), 16));
const mix = (a, b, t) => `rgb(${a.map((v, i) => Math.round(v + (b[i] - v) * t))})`;
const BG = rgb('#071422');
function ramp(hex, dim = 1) {
  const c = rgb(hex), w = [255, 255, 255];
  return { live: [0, 1, 2, 3, 4, 5].map(a => dim < 1 ? mix(BG, c, dim) : mix(w, c, Math.min(1, .15 + a * .28))), fade: [0, 1, 2, 3, 4, 5, 6].map(f => mix(BG, c, f * .07 * dim)) };
}

/* ---------- world ---------- */
const stage = $('world'), cv = $('cells'), ctx = cv.getContext('2d');
let W = 0, H = 0, cell = 6, open = null, openRamp = ramp('#4d9be8', .62), title = null, colonies = [];

function colony(p) {
  const { cells, w, h } = parse(p.pat.rle), pad = p.pat.pad ?? [4, 4], [l, t, r, b] = pad.length === 4 ? pad : [pad[0], pad[1], pad[0], pad[1]];
  const world = new World(w + l + r, h + t + b); world.put(cells, l, t);
  return { p, world, ramp: ramp(p.colour), every: pace(p.days), gun: !!p.pat.gun, hot: false, pw: w, ph: h };
}
function layout() {
  const w = stage.clientWidth, view = window.innerHeight;
  if (!w) return;
  W = w; cell = W < 560 ? 4 : W < 1100 ? 5 : 6;
  const gut = Math.max(W * .04, 16), word = letters(cfg.title), tc = Math.max(3, Math.min(11, Math.floor((W - 2 * gut) / word.w)));
  $('title').style.height = `${word.h * tc}px`; $('title').style.width = `${word.w * tc}px`;
  const headBottom = $('head').offsetTop + $('head').offsetHeight;
  if (!colonies.length) colonies = projects.map(colony);

  // rows of alternating length, so the colonies sit like a loose hexagon grid
  const cols = Math.max(2, Math.min(6, Math.floor(W / 235))), rows = []; let left = colonies.length, odd = false;
  while (left > 0) { const n = Math.min(left, cols > 2 && odd ? cols - 1 : cols); rows.push(n); left -= n; odd = !odd; }
  if (cols > 2) { const n = colonies.length, R = rows.length, more = n % R; rows.forEach((_, r) => { rows[r] = Math.floor(n / R) + (r < more ? 1 : 0); }); }
  const top = headBottom + 18, foot = 70, slot = Math.max(W < 560 ? 160 : 168, Math.min(250, (view - top - foot) / rows.length));
  H = Math.max(view, Math.round(top + slot * rows.length + foot));
  stage.style.height = `${H}px`;
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  cv.width = W * dpr; cv.height = H * dpr; cv.style.width = `${W}px`; cv.style.height = `${H}px`; ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

  open = new World(Math.ceil(W / cell), Math.ceil(H / cell)); open.maxAge = 70; open.wall = new Uint8Array(open.w * open.h);
  const block = (x, y, w, h) => { for (let j = Math.max(0, Math.floor(y / cell)); j < Math.min(open.h, (y + h) / cell); j++) for (let i = Math.max(0, Math.floor(x / cell)); i < Math.min(open.w, (x + w) / cell); i++) open.wall[j * open.w + i] = 1; };

  let k = 0;
  rows.forEach((n, r) => {
    const span = (W - 2 * gut) / (cols > 2 ? n : cols);
    for (let i = 0; i < n; i++, k++) {
      const c = colonies[k], s = (k * 7919 % 13) / 13 - .5;
      c.size = c.gun ? cell : Math.max(cell, Math.min(Math.round(cell * 1.7), Math.floor((span - 26) / c.world.w), Math.floor((slot - 56) / c.world.h * 1.12)));
      const pw = c.world.w * c.size, ph = c.gun ? 11 * c.size : c.world.h * c.size;
      const cx = gut + span * (i + .5) + (cols > 2 ? s * Math.max(0, span - pw - 40) * .5 : 0), cy = top + slot * (r + .5) - 18 + (cols > 2 ? ((k * 31) % 7 - 3) * 3 : 0);
      c.x = Math.round((cx - pw / 2) / cell) * cell; c.y = Math.round((cy - ph / 2) / cell) * cell; c.bw = pw; c.bh = ph;
      c.x = Math.max(4, Math.min(W - pw - 4, c.x)); if (c.gun) c.x -= c.x % cell;
      const a = c.a, trim = c.gun || c.p.pat.ship ? 0 : Math.max(0, (ph - (c.ph + 6) * c.size) / 2);
      Object.assign(a.style, { left: `${c.x}px`, top: `${c.y + trim}px`, width: `${pw}px`, height: `${ph - 2 * trim}px` });
      block(c.x, c.y, pw, ph);
      const t = a.firstChild; block(c.x + t.offsetLeft - (c.gun ? 0 : t.offsetWidth / 2) - 4, c.y + trim + a.offsetHeight, t.offsetWidth + 8, t.offsetHeight + 4);
    }
  });
  const hd = $('head').getBoundingClientRect(), para = $('head').querySelector('p');
  block(hd.left - 6, $('head').offsetTop - 6, Math.max(word.w * tc, para.offsetWidth) + 18, hd.height + 12);
  block(0, H - 64, W, 64);
  title = { word, size: tc, x: $('head').offsetLeft, y: $('head').offsetTop, world: null, left: 0 };
  for (let i = 0; i < W * H / 26000; i++) spark(Math.random() * open.w | 0, Math.random() * open.h | 0, 7);
  for (let i = 0; i < 24; i++) open.step();
  draw();
}
function spark(x, y, size, density = .4) {
  const cells = []; for (let j = 0; j < size; j++) for (let i = 0; i < size; i++) if (Math.random() < density) cells.push([i, j]);
  open.put(cells, x - (size >> 1), y - (size >> 1));
}
function wakeTitle() {
  if (title.left) return;
  const { word } = title; title.world = new World(word.w + 12, word.h + 7); title.world.put(word.cells, 6, 6); title.left = 70;
}

function paint(world, r, x0, y0, s, aged = true) {
  const { w, grid, age, fade } = world, g = s > 5 ? 1 : .75;
  for (let i = 0; i < grid.length; i++) {
    if (!grid[i] && !fade[i]) continue;
    ctx.fillStyle = grid[i] ? r.live[aged ? Math.min(5, age[i]) : 5] : r.fade[fade[i]];
    ctx.fillRect(x0 + (i % w) * s, y0 + ((i / w) | 0) * s, s - g, s - g);
  }
}
function draw() {
  ctx.fillStyle = '#071422'; ctx.fillRect(0, 0, W, H);
  for (const c of colonies) {
    const R = Math.max(c.bw, c.bh) * (c.hot ? .95 : .78), x = c.x + c.bw / 2, y = c.y + c.bh / 2, g = ctx.createRadialGradient(x, y, 0, x, y, R);
    const a = c.hot ? '66' : c.p.days <= 30 ? '3d' : '1f'; g.addColorStop(0, c.p.colour + a); g.addColorStop(1, c.p.colour + '00');
    ctx.fillStyle = g; ctx.fillRect(x - R, y - R, 2 * R, 2 * R);
  }
  paint(open, openRamp, 0, 0, cell, false);
  for (const c of colonies) paint(c.world, c.ramp, c.x, c.y, c.size);
  if (title.world) paint(title.world, titleRamp, title.x - 6 * title.size, title.y - 6 * title.size, title.size);
  else { ctx.fillStyle = '#fff'; for (const [x, y] of title.word.cells) ctx.fillRect(title.x + x * title.size, title.y + y * title.size, title.size - 1, title.size - 1); }
}
const titleRamp = ramp('#bcdcff');

// A glider that has left the gun moves into the open world, cell for cell.
function release(c) {
  const { w, h, grid, age } = c.world, out = [];
  for (let x = 0; x < w; x++) if (grid[11 * w + x]) return;
  for (let y = 12; y < h; y++) for (let x = 0; x < w; x++) if (grid[y * w + x]) out.push([x, y]);
  if (out.length !== 5) return;
  for (const [x, y] of out) { grid[y * w + x] = 0; age[y * w + x] = 0; }
  open.put(out, c.x / cell, c.y / cell);
}

let tick = 0, last = 0, running = !matchMedia('(prefers-reduced-motion: reduce)').matches, seen = true;
function frame(t) {
  requestAnimationFrame(frame);
  if (!running || !seen || t - last < 1000 / 24) return;
  last = t; tick++; let dirty = false;
  for (const c of colonies) if (tick % (c.hot ? 2 : c.every) === 0) { c.world.step(); if (c.gun) release(c); dirty = true; }
  if (tick % 3 === 0) {
    open.step(); dirty = true;
    if (tick % 48 === 0 && open.alive < W * H / cell / cell * .012) spark(Math.random() * open.w | 0, Math.random() * open.h | 0, 8);
    if (title.left) { if (--title.left) title.world.step(); else title.world = null; }
  }
  if (dirty) draw();
  if (sheetWorld) sheetWorld(tick);
}

/* ---------- the projects on the stage ---------- */
colonies = projects.map(colony);
for (const c of colonies) {
  const { p } = c, a = h('a', { href: `#${p.id}`, className: c.gun ? 'gun' : '' }, h('span', { textContent: p.name }));
  if (p.secret) a.firstChild.append(h('small', { textContent: 'only on this PC' }));
  a.style.setProperty('--k', p.colour);
  for (const [on, v] of [['pointerenter', true], ['pointerleave', false], ['focus', true], ['blur', false]]) a.addEventListener(on, () => { c.hot = v; if (!running) draw(); });
  c.a = a; $('colonies').append(a);
}

let drawing = false;
const dab = e => { const b = stage.getBoundingClientRect(); spark((e.clientX - b.left) / cell | 0, (e.clientY - b.top) / cell | 0, e.pointerType === 'mouse' ? 4 : 9, .5); if (!running) draw(); };
stage.addEventListener('pointerdown', e => {
  if (e.button || e.target.closest('a,button')) return;
  if (e.target.closest('#title')) { wakeTitle(); return; }
  if (e.pointerType === 'mouse') { drawing = true; dab(e); }
});
stage.addEventListener('pointermove', e => { if (drawing) dab(e); });
addEventListener('pointerup', () => { drawing = false; });
stage.addEventListener('click', e => { if (e.pointerType !== 'mouse' && e.pointerType && !e.target.closest('a,button,#title')) dab(e); });
const label = () => { $('pause').textContent = running ? 'Pause' : 'Play'; };
$('pause').addEventListener('click', () => { running = !running; label(); });
label();

/* ---------- list ---------- */
const weeks = (el, p) => { const w = p.act?.weeks ?? []; el.replaceChildren(...Array.from({ length: 26 }, (_, i) => { const n = w[i] ?? 0, e = h('i'); e.dataset.n = n === 0 ? 0 : n < 3 ? 1 : n < 10 ? 2 : 3; return e; })); el.setAttribute('role', 'img'); el.setAttribute('aria-label', `${w.reduce((a, b) => a + b, 0)} commits in the last 26 weeks`); return el; };
const ordered = [...projects].sort((a, b) => a.days - b.days);
$('rows').append(...ordered.map(p => {
  const a = h('a', { href: `#${p.id}` },
    h('b', { textContent: p.name }, h('small', { textContent: cfg.kinds[p.kind].label + (p.secret ? ', only on this PC' : '') })),
    weeks(h('div', { className: 'weeks' }), p),
    h('span', { className: 'msg', textContent: p.next ? `Next: ${p.next}` : p.act?.text || p.text }),
    h('time', { textContent: ago(p.days) }));
  a.style.setProperty('--k', p.colour); return h('li', {}, a);
}));
if (act.asOf) $('asof').textContent = `Activity checked ${new Date(act.asOf).toLocaleString('en-GB', { day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit' })}`;

/* ---------- detail sheet ---------- */
const sheet = $('sheet'); let sheetWorld = null, shown = null;
function bigPattern(p) {
  const c = colony(p), cols = c.world.w, rows = c.gun ? 18 : c.world.h, s = Math.floor(1040 / Math.max(cols, rows * 1.8)), cv = h('canvas', { width: 1040, height: Math.max(rows * s, 560) }), x = cv.getContext('2d');
  const ox = (1040 - cols * s) / 2, oy = (cv.height - rows * s) / 2;
  const show = () => { x.fillStyle = '#071422'; x.fillRect(0, 0, cv.width, cv.height); const { w, grid, age, fade } = c.world; for (let i = 0; i < w * rows; i++) if (grid[i] || fade[i]) { x.fillStyle = grid[i] ? c.ramp.live[Math.min(5, age[i])] : c.ramp.fade[fade[i]]; x.fillRect(ox + (i % w) * s, oy + ((i / w) | 0) * s, s - 2, s - 2); } };
  show(); sheetWorld = t => { if (t % c.every === 0) { c.world.step(); show(); } };
  return cv;
}
function openSheet(p) {
  shown = p; sheetWorld = null; sheet.style.setProperty('--k', p.colour);
  $('s-pic').replaceChildren(p.shot ? h('img', { src: p.shot, alt: `Screenshot of ${p.name}` }) : bigPattern(p));
  $('s-kind').textContent = cfg.kinds[p.kind].label + (p.secret ? ', only on this PC' : ''); $('s-name').textContent = p.name; $('s-text').textContent = p.text;
  const links = [], src = p.repo && `https://github.com/${p.repo}${p.path ? `/tree/main/${encodeURIComponent(p.path)}` : ''}`;
  const link = (href, text, cls = '') => h('a', { href, textContent: text, className: cls, target: '_blank', rel: 'noopener' });
  if (p.open) links.push(link(p.open, p.openLabel ?? 'Open it', 'go'));
  if (src) links.push(link(src, p.open ? 'Source' : 'See it on GitHub', p.open ? '' : 'go'));
  if (!p.secret) { const b = h('button', { type: 'button', textContent: 'Copy link' }); b.onclick = async () => { try { await navigator.clipboard.writeText(`${location.origin}${location.pathname}#${p.id}`); b.textContent = 'Link copied'; } catch { b.textContent = 'Copying is blocked'; } }; links.push(b); }
  $('s-links').replaceChildren(...links);
  $('s-weeks').hidden = !p.act?.weeks.some(Boolean); weeks($('s-weeks'), p);
  $('s-last').textContent = `Last worked on ${ago(p.days)}${p.act?.text ? `: “${p.act.text}”` : '.'}${p.next ? ` Next: ${p.next}` : ''}`;
  $('s-pattern').textContent = p.pat.gun ? `In the world it’s a ${p.pat.name}, which fires a new glider every 30 generations.` : `In the world it’s the Life pattern “${p.pat.name}”, which ${p.pat.ship ? 'flies and returns to its shape' : 'repeats'} every ${p.pat.period} generations.`;
  if (!sheet.open) sheet.showModal(); sheet.scrollTop = 0;
}
const route = () => { const p = projects.find(p => `#${p.id}` === location.hash); if (p) openSheet(p); else if (sheet.open) sheet.close(); };
const go = d => { location.hash = ordered[(ordered.indexOf(shown) + d + ordered.length) % ordered.length].id; };
sheet.addEventListener('close', () => { sheetWorld = null; if (shown && location.hash === `#${shown.id}`) history.replaceState(null, '', location.pathname); });
sheet.addEventListener('click', e => { if (e.target === sheet) sheet.close(); });
sheet.addEventListener('keydown', e => { if (e.key === 'ArrowRight') go(1); if (e.key === 'ArrowLeft') go(-1); });
$('s-close').onclick = () => sheet.close(); $('s-prev').onclick = () => go(-1); $('s-next').onclick = () => go(1);
addEventListener('hashchange', route);

/* ---------- go ---------- */
await document.fonts.ready;
layout(); route(); requestAnimationFrame(frame);
new IntersectionObserver(([e]) => { seen = e.isIntersecting; }).observe(stage);
let was = `${innerWidth}`; addEventListener('resize', () => { if (was !== `${innerWidth}` || Math.abs(innerHeight - H) > 160 && innerWidth > 820) { was = `${innerWidth}`; layout(); } });
