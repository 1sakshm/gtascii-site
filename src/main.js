import './styles.css';
import { marked } from 'marked';
import { startSky } from './sky.js';
import { startTorus } from './torus.js';

const $ = (id) => document.getElementById(id);
const navLinks = [...document.querySelectorAll('.bar nav a')];
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const fmt = (n, d = 0) => Number(n).toLocaleString('en-US', { maximumFractionDigits: d, minimumFractionDigits: d });
const toast = (m) => { const t = $('toast'); t.textContent = m; t.classList.add('on'); clearTimeout(toast.h); toast.h = setTimeout(() => t.classList.remove('on'), 1800); };
const NS = 'http://www.w3.org/2000/svg';
const svgEl = (tag, attrs = {}, parent) => { const n = document.createElementNS(NS, tag); for (const k in attrs) n.setAttribute(k, attrs[k]); if (parent) parent.appendChild(n); return n; };

/* ---------------- notes: markdown files in content/notes ---------------- */
const files = import.meta.glob('/content/notes/*.md', { query: '?raw', import: 'default', eager: true });
const notes = Object.entries(files).map(([path, raw]) => {
  const m = raw.match(/^---\r?\n([\s\S]*?)\r?\n---\r?\n?([\s\S]*)$/);
  const meta = {};
  if (m) for (const line of m[1].split(/\r?\n/)) {
    const k = line.indexOf(':');
    if (k < 0) continue;
    let v = line.slice(k + 1).trim();
    if (v.startsWith('[')) v = v.slice(1, -1).split(',').map((x) => x.trim().replace(/^["']|["']$/g, '')).filter(Boolean);
    else v = v.replace(/^["']|["']$/g, '');
    meta[line.slice(0, k).trim()] = v;
  }
  const slug = path.split('/').pop().replace(/\.md$/, '');
  return { slug, title: meta.title || slug, date: meta.date || '', author: meta.author || '', summary: meta.summary || '', tags: meta.tags || [], body: m ? m[2] : raw };
}).sort((a, b) => String(b.date).localeCompare(String(a.date)) || a.slug.localeCompare(b.slug));
const niceDate = (d) => (d ? new Date(d + 'T12:00:00').toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' }) : '');
const noteCard = (n) => `<a class="note-card reveal" href="#/notes/${n.slug}"><span class="nm">${esc(niceDate(n.date))}${n.author ? ' · ' + esc(n.author) : ''}</span><h3>${esc(n.title)}</h3><p>${esc(n.summary)}</p><div class="tags">${(Array.isArray(n.tags) ? n.tags : []).map((t) => `<span>${esc(t)}</span>`).join('')}</div></a>`;
$('noteList').innerHTML = notes.slice(0, 3).map(noteCard).join('') || '<p class="empty">No notes yet.</p>';

/* ---------------- routing: #/ (home), #/notes, #/notes/slug, #/#section ---------------- */
function route() {
  const h = location.hash || '#/';
  const home = $('home'), view = $('notesView');
  if (h.startsWith('#/notes')) {
    const slug = h.split('/')[2];
    home.hidden = true; view.hidden = false;
    navLinks.forEach((a) => a.classList.toggle('on', a.getAttribute('href') === '#/notes'));
    if (slug) {
      const n = notes.find((x) => x.slug === slug);
      view.innerHTML = n
        ? `<article class="article"><a class="back" href="#/notes">← All notes</a><h1>${esc(n.title)}</h1><p class="meta">${esc(niceDate(n.date))}${n.author ? ' · ' + esc(n.author) : ''}</p><div class="prose">${marked.parse(n.body)}</div></article>`
        : `<article class="article"><a class="back" href="#/notes">← All notes</a><h1>Not found</h1></article>`;
      document.title = (n ? n.title + ' · ' : '') + 'gtascii';
    } else {
      view.innerHTML = `<div class="notes-index"><a class="back" href="#/">← Home</a><p class="eyebrow" style="margin-top:24px">Notes</p><h2>Write-ups and research.</h2><p class="lead">Technical notes, experiments and essays about gtascii. Each one is a Markdown file in <code>content/notes/</code>.</p><div class="note-list">${notes.map(noteCard).join('')}</div></div>`;
      document.title = 'Notes · gtascii';
    }
    window.scrollTo(0, 0);
    observeReveals();
  } else {
    const wasHidden = home.hidden;
    home.hidden = false; view.hidden = true;
    document.title = 'gtascii: a 3D engine and multiplayer city that runs in your terminal';
    const anchor = h.slice(2).replace(/^#/, '');
    if (anchor) requestAnimationFrame(() => document.getElementById(anchor)?.scrollIntoView({ behavior: wasHidden ? 'auto' : 'smooth' }));
    else if (wasHidden) window.scrollTo(0, 0);
  }
}
window.addEventListener('hashchange', route);

/* ---------------- reveal on scroll ---------------- */
const io = new IntersectionObserver((es) => es.forEach((e) => { if (e.isIntersecting) { e.target.classList.add('in'); io.unobserve(e.target); } }), { threshold: 0.12 });
function observeReveals() { document.querySelectorAll('.reveal:not(.in)').forEach((n) => io.observe(n)); }

/* ---------------- copy buttons ---------------- */
document.addEventListener('click', async (e) => {
  const b = e.target.closest('.npx');
  if (!b) return;
  const text = b.dataset.copy || 'npx gtascii';
  try { await navigator.clipboard.writeText(text); toast('Copied: ' + text); } catch { toast(text); }
});

/* ---------------- ticker ---------------- */
const facts = [['C++17', 'from scratch'], ['0', 'third-party dependencies'], ['60 fps', 'at 160×48 in the real city'], ['~14,000', 'triangles per frame'], ['30 Hz', 'authoritative server'], ['20 Hz', 'snapshots'], ['60', 'nearest entities per snapshot'], ['124', 'unit tests'], ['5', 'platforms on npm']];
const tk = facts.map(([b, s]) => `<span><b>${b}</b>${s}</span>`).join('');
$('ticker').innerHTML = tk + tk;

/* ---------------- media: hero, clips, stills, lightbox ---------------- */
const lb = $('lightbox');
const openLB = (html, cap) => { $('lbBody').innerHTML = html; $('lbCap').textContent = cap || ''; lb.hidden = false; document.body.style.overflow = 'hidden'; };
const closeLB = () => { lb.hidden = true; $('lbBody').innerHTML = ''; document.body.style.overflow = ''; };
$('lbClose').addEventListener('click', closeLB);
lb.addEventListener('click', (e) => { if (e.target === lb) closeLB(); });
document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && !lb.hidden) closeLB(); });

fetch('/media/media.json').then((r) => r.json()).then((m) => {
  const hero = m.clips.find((c) => c.id === m.hero) || m.clips[0];
  if (hero) {
    const v = $('heroVideo');
    v.poster = hero.poster || '';
    v.src = hero.video;
    v.play?.().catch(() => {});
    $('heroCap').textContent = `real terminal output · ${hero.specs || ''}`;
  }
  $('clips').innerHTML = m.clips.map((c, i) => `<button class="clip reveal" style="--d:${i * 0.08}s" data-i="${i}"><video src="${esc(c.video)}" poster="${esc(c.poster || '')}" muted loop playsinline preload="none"></video><div class="cb"><div class="ct">${esc(c.title)}<span>${esc(c.specs || '')}</span></div><p>${esc(c.caption || '')}</p></div></button>`).join('') || '<p class="empty">Add clips in public/media/media.json</p>';
  $('clips').querySelectorAll('.clip').forEach((b) => {
    const v = b.querySelector('video');
    b.addEventListener('mouseenter', () => v.play().catch(() => {}));
    b.addEventListener('mouseleave', () => v.pause());
    b.addEventListener('click', () => { const c = m.clips[+b.dataset.i]; openLB(`<video src="${esc(c.video)}" controls autoplay loop playsinline></video>`, `${c.title}: ${c.caption}`); });
  });
  $('stills').innerHTML = (m.photos || []).map((p, i) => `<button class="still reveal" style="--d:${(i % 3) * 0.06}s" data-i="${i}"><img src="${esc(p.src)}" alt="${esc(p.caption || 'gtascii screenshot')}" loading="lazy"></button>`).join('') || '<p class="empty">Add photos in public/media/media.json</p>';
  $('stills').querySelectorAll('.still').forEach((b) => b.addEventListener('click', () => { const p = m.photos[+b.dataset.i]; openLB(`<img src="${esc(p.src)}" alt="">`, p.caption); }));
  observeReveals();
}).catch(() => { $('clips').innerHTML = '<p class="empty">Could not load media.json</p>'; });

/* ---------------- pipeline stages ---------------- */
const STAGES = [
  {
    t: 'Transform', p: ['Every mesh is an indexed triangle list with one material per triangle, so a whole city chunk is a single draw call.', 'One 4×4 matrix takes each vertex from the model, through the world, into clip space.'],
    svg: (g) => {
      svgEl('rect', { x: 20, y: 30, width: 150, height: 150, rx: 10, class: 'pv-box' }, g);
      svgEl('polygon', { points: '50,150 140,150 95,60', class: 'pv-tri a' }, g);
      svgEl('text', { x: 95, y: 205, class: 'pv-t', 'text-anchor': 'middle' }, g).textContent = 'model space';
      svgEl('path', { d: 'M185 105 L245 105', class: 'pv-arrow' }, g);
      svgEl('text', { x: 215, y: 95, class: 'pv-s', 'text-anchor': 'middle' }, g).textContent = '× M·V·P';
      svgEl('rect', { x: 260, y: 30, width: 200, height: 150, rx: 10, class: 'pv-box c' }, g);
      svgEl('polygon', { points: '300,160 420,120 350,50', class: 'pv-tri b' }, g);
      svgEl('text', { x: 360, y: 205, class: 'pv-t', 'text-anchor': 'middle' }, g).textContent = 'clip space';
    },
  },
  {
    t: 'Cull and clip', p: ['Meshes outside the view frustum are skipped by their bounding box. Faces pointing away are dropped in world space.', 'A triangle that crosses the edge of the view is cut against all six planes, in homogeneous coordinates, so even geometry passing through the camera draws correctly.'],
    svg: (g) => {
      svgEl('polygon', { points: '40,190 240,40 440,190', class: 'pv-frust' }, g);
      svgEl('polygon', { points: '170,170 330,170 380,60', class: 'pv-tri ghost' }, g);
      svgEl('polygon', { points: '170,170 330,170 351.2,123.4 313.3,95', class: 'pv-tri a' }, g);
      svgEl('circle', { cx: 351.2, cy: 123.4, r: 5, class: 'pv-dot' }, g);
      svgEl('circle', { cx: 313.3, cy: 95, r: 5, class: 'pv-dot' }, g);
      svgEl('text', { x: 240, y: 212, class: 'pv-t', 'text-anchor': 'middle' }, g).textContent = 'clipped to the frustum: new vertices on the plane';
    },
  },
  {
    t: 'Rasterise', p: ['Each terminal cell is split into 2×2 samples. Every sample stores depth, normal, world position and material: a G-buffer.', 'Interpolation is perspective-correct and a z-buffer keeps the nearest surface. Cells are twice as tall as they are wide, so the projection is stretched to match.'],
    svg: (g) => {
      for (let y = 0; y < 5; y++) for (let x = 0; x < 9; x++) {
        svgEl('rect', { x: 30 + x * 46, y: 20 + y * 36, width: 46, height: 36, class: 'pv-cell' }, g);
        for (let sy = 0; sy < 2; sy++) for (let sx = 0; sx < 2; sx++) {
          const px = 30 + x * 46 + 11.5 + sx * 23, py = 20 + y * 36 + 9 + sy * 18;
          const inside = (py - 30) > (px - 70) * 0.55 && (py - 30) > (370 - px) * 0.42 && py < 190;
          svgEl('circle', { cx: px, cy: py, r: 4, class: inside ? 'pv-smp on' : 'pv-smp' }, g);
        }
      }
      svgEl('polyline', { points: '70,30 370,30 230,190 70,30', class: 'pv-edge' }, g);
    },
  },
  {
    t: 'Shade', p: ['Each sample is lit once: sun and sky by the time of day, the 16 nearest point lights, fog, and a soft fill light from the viewer. Overlapping triangles cost nothing extra.', 'The four samples are averaged. Brightness picks a character from the ramp, and the colour sets its 24-bit foreground and background. Silhouettes are darkened from the depth buffer.'],
    svg: (g) => {
      const ramp = ' .:-=+*#%@';
      for (let i = 0; i < 10; i++) {
        const v = i / 9;
        const r = Math.round(40 + 215 * v), gg = Math.round(20 + 120 * v), b = Math.round(90 + 60 * v);
        svgEl('rect', { x: 20 + i * 44, y: 50, width: 44, height: 70, fill: `rgb(${r * 0.35 | 0},${gg * 0.35 | 0},${b * 0.35 | 0})` }, g);
        const tx = svgEl('text', { x: 42 + i * 44, y: 96, class: 'pv-glyph', 'text-anchor': 'middle', fill: `rgb(${r},${gg},${b})` }, g);
        tx.textContent = ramp[i] === ' ' ? '·' : ramp[i];
        if (ramp[i] === ' ') tx.setAttribute('opacity', '.15');
      }
      svgEl('path', { d: 'M20 145 L460 145', class: 'pv-arrow' }, g);
      svgEl('text', { x: 20, y: 172, class: 'pv-t' }, g).textContent = 'dark';
      svgEl('text', { x: 460, y: 172, class: 'pv-t', 'text-anchor': 'end' }, g).textContent = 'bright';
      svgEl('text', { x: 240, y: 30, class: 'pv-s', 'text-anchor': 'middle' }, g).textContent = 'light intensity → glyph, colour → fg + bg';
    },
  },
  {
    t: 'Present', p: ['The new frame is compared with the last one, and only changed cells are written: a cursor move, a colour change, a UTF-8 glyph.', 'The frame is wrapped in synchronized-output markers so the terminal never shows half of it. That is about 10 bytes per changed cell; terminal speed, not the renderer, usually sets the frame rate.'],
    svg: (g) => {
      const parts = [['ESC[?2026h', 'c'], ['ESC[12;40H', 'p'], ['ESC[38;2;255;110;199m', 'k'], ['#', 'g'], ['ESC[48;2;40;12;60m', 'k'], ['%@', 'g'], ['ESC[3C', 'p'], ['=+', 'g'], ['ESC[?2026l', 'c']];
      let x = 20, y = 60;
      parts.forEach(([t, c]) => {
        const w = t.length * 8.4 + 10;
        if (x + w > 470) { x = 20; y += 40; }
        svgEl('rect', { x, y: y - 20, width: w, height: 28, rx: 6, class: 'pv-tok ' + c }, g);
        svgEl('text', { x: x + 5, y: y - 1, class: 'pv-code' }, g).textContent = t;
        x += w + 6;
      });
      svgEl('text', { x: 20, y: 190, class: 'pv-t' }, g).textContent = 'sync · move · colour · glyphs — only what changed';
    },
  },
];
function showStage(i) {
  document.querySelectorAll('.ps').forEach((b) => b.classList.toggle('on', +b.dataset.i === i));
  const s = STAGES[i];
  $('stageText').innerHTML = `<h3>${i + 1}. ${esc(s.t)}</h3>${s.p.map((x) => `<p>${esc(x)}</p>`).join('')}`;
  const vis = $('stageVis');
  vis.innerHTML = '';
  const svg = svgEl('svg', { viewBox: '0 0 480 220', role: 'img', 'aria-label': s.t }, vis);
  s.svg(svg);
  const st = $('stageText'); st.style.animation = 'none'; void st.offsetWidth; st.style.animation = '';
}
let stageAuto = true, stageI = 0;
document.querySelectorAll('.ps').forEach((b) => b.addEventListener('click', () => { stageAuto = false; stageI = +b.dataset.i; showStage(stageI); }));
showStage(0);
setInterval(() => { if (stageAuto && !document.hidden) { stageI = (stageI + 1) % STAGES.length; showStage(stageI); } }, 5200);

/* ---------------- live torus ---------------- */
const ramp = ' .:-=+*#%@';
$('ramp').innerHTML = [...ramp].map((c, i) => `<span style="background:rgb(${20 + i * 14},${8 + i * 4},${40 + i * 8});color:rgb(${120 + i * 15},${60 + i * 18},${200})">${c === ' ' ? '&nbsp;' : esc(c)}</span>`).join('');
startTorus($('torus'), { color: () => $('colorToggle').checked, samples: () => $('sampleToggle').checked });

/* ---------------- netcode timeline ---------------- */
(function netTimeline() {
  const svg = $('netSvg');
  const defs = svgEl('defs', {}, svg);
  const mk = (id, col) => { const m = svgEl('marker', { id, viewBox: '0 0 10 10', refX: 8, refY: 5, markerWidth: 6, markerHeight: 6, orient: 'auto' }, defs); svgEl('path', { d: 'M0 0L10 5L0 10z', fill: col }, m); };
  mk('aUp', '#00f0ff'); mk('aDn', '#ff2e88');
  svgEl('line', { x1: 70, y1: 70, x2: 620, y2: 70, class: 'nt-lane' }, svg);
  svgEl('line', { x1: 70, y1: 230, x2: 620, y2: 230, class: 'nt-lane' }, svg);
  svgEl('text', { x: 14, y: 75, class: 'nt-label' }, svg).textContent = 'server';
  svgEl('text', { x: 14, y: 235, class: 'nt-label' }, svg).textContent = 'client';
  svgEl('text', { x: 345, y: 30, class: 'nt-sub', 'text-anchor': 'middle' }, svg).textContent = 'simulates at 30 Hz · authoritative';
  svgEl('text', { x: 345, y: 285, class: 'nt-sub', 'text-anchor': 'middle' }, svg).textContent = 'predicts its own player · draws others 100 ms in the past';
  const ups = svgEl('g', {}, svg), downs = svgEl('g', {}, svg);
  const legend = svgEl('g', {}, svg);
  svgEl('line', { x1: 430, y1: 110, x2: 450, y2: 110, stroke: '#00f0ff', 'stroke-width': 2 }, legend);
  svgEl('text', { x: 456, y: 114, class: 'nt-key' }, legend).textContent = 'inputs ×60/s (last 4 each)';
  svgEl('line', { x1: 430, y1: 130, x2: 450, y2: 130, stroke: '#ff2e88', 'stroke-width': 2 }, legend);
  svgEl('text', { x: 456, y: 134, class: 'nt-key' }, legend).textContent = 'snapshots ×20/s (60 nearest)';
  let t = 0, last = performance.now(), visible = true;
  new IntersectionObserver((e) => { visible = e[0].isIntersecting; }).observe(svg);
  const span = 550, pxPerS = 300, lat = 0.06;
  const tick = (now) => {
    requestAnimationFrame(tick);
    const dt = Math.min(0.05, (now - last) / 1000); last = now;
    if (!visible) return;
    t += dt * 0.35; // slowed down so you can see it
    ups.innerHTML = ''; downs.innerHTML = '';
    const t0 = t - span / pxPerS;
    for (let k = Math.ceil(t0 * 60); k <= t * 60; k++) {
      const ts = k / 60, x = 70 + (ts - t0) * pxPerS;
      const prog = Math.min(1, (t - ts) / lat);
      svgEl('line', { x1: x, y1: 228, x2: x + 18 * prog, y2: 228 - 156 * prog, stroke: '#00f0ff', 'stroke-width': 1.4, 'stroke-opacity': 0.75, 'marker-end': prog >= 1 ? '' : 'url(#aUp)' }, ups);
    }
    for (let k = Math.ceil(t0 * 20); k <= t * 20; k++) {
      const ts = k / 20, x = 70 + (ts - t0) * pxPerS;
      const prog = Math.min(1, (t - ts) / lat);
      svgEl('line', { x1: x, y1: 72, x2: x + 18 * prog, y2: 72 + 156 * prog, stroke: '#ff2e88', 'stroke-width': 3, 'marker-end': 'url(#aDn)' }, downs);
      if (prog >= 1) svgEl('circle', { cx: x + 18, cy: 228, r: 5, fill: '#ff2e88', 'fill-opacity': 0.8 }, downs);
    }
  };
  requestAnimationFrame(tick);
})();

/* ---------------- charts from public/data/bench.json ---------------- */
fetch('/data/bench.json').then((r) => r.json()).then((b) => {
  const city = { frameMs: 11.31, tris: 13992, kb: 92.8 };
  $('kpis').innerHTML = [
    [`${fmt(city.tris)}`, 'triangles per frame in the real city, at 60 fps'],
    [`${fmt(city.frameMs, 1)} ms`, 'work per frame at 160×48 (budget 16.7)'],
    ['195 kbit/s', 'down per player, flat from 1 to 16 players'],
    ['~10 B', 'of terminal output per changed cell'],
  ].map(([v, s], i) => `<div class="kpi reveal" style="--d:${i * 0.07}s"><b>${v}</b><span>${s}</span></div>`).join('');

  // frame time vs triangles (log x)
  const svg = $('chartFrame');
  const W = 560, H = 320, L = 52, R = 16, T = 14, B = 42;
  svg.setAttribute('viewBox', `0 0 ${W} ${H}`);
  const sizes = [['120×36', '#00f0ff'], ['160×48', '#ff2e88'], ['240×67', '#ffd23f']];
  const xs = (v) => L + (v / 1.8e6) * (W - L - R);
  const ys = (v) => H - B - (v / 140) * (H - T - B);
  const grid = svgEl('g', { class: 'grid' }, svg);
  for (const v of [0, 20, 40, 60, 80, 100, 120, 140]) { svgEl('line', { x1: L, x2: W - R, y1: ys(v), y2: ys(v) }, grid); svgEl('text', { x: L - 8, y: ys(v) + 4, 'text-anchor': 'end' }, svg).textContent = v; }
  for (const v of [0, 4e5, 8e5, 1.2e6, 1.6e6]) { svgEl('line', { x1: xs(v), x2: xs(v), y1: T, y2: H - B }, grid); svgEl('text', { x: xs(v), y: H - B + 18, 'text-anchor': 'middle' }, svg).textContent = v === 0 ? '0' : v >= 1e6 ? (v / 1e6) + 'M' : (v / 1e3) + 'k'; }
  svgEl('text', { x: (W + L) / 2, y: H - 4, 'text-anchor': 'middle' }, svg).textContent = 'triangles submitted per frame';
  const yl = svgEl('text', { x: 14, y: (H - B + T) / 2, 'text-anchor': 'middle', transform: `rotate(-90 14 ${(H - B + T) / 2})` }, svg); yl.textContent = 'ms per frame';
  svgEl('line', { x1: L, x2: W - R, y1: ys(16.7), y2: ys(16.7), stroke: '#ff9e3d', 'stroke-dasharray': '5 5', 'stroke-width': 1.5 }, svg);
  svgEl('text', { x: W - R, y: ys(16.7) - 6, 'text-anchor': 'end', fill: '#ff9e3d' }, svg).textContent = '60 fps budget';
  svgEl('circle', { cx: xs(city.tris), cy: ys(city.frameMs), r: 7, fill: 'none', stroke: '#fff', 'stroke-width': 2 }, svg);
  svgEl('text', { x: xs(city.tris) + 12, y: ys(city.frameMs) - 14, fill: '#fff' }, svg).textContent = '← real city, 160×48';
  sizes.forEach(([label, col]) => {
    const [c, r] = label.split('×').map(Number);
    const pts = b.render.filter((d) => d.cols === c && d.rows === r);
    const d = pts.map((p, i) => `${i ? 'L' : 'M'}${xs(p.triangles).toFixed(1)} ${ys(p.frameMs).toFixed(1)}`).join('');
    const path = svgEl('path', { d, class: 'l', stroke: col }, svg);
    const len = path.getTotalLength ? path.getTotalLength() : 1000;
    path.style.setProperty('--len', len);
    pts.forEach((p) => { const dot = svgEl('circle', { cx: xs(p.triangles), cy: ys(p.frameMs), r: 4, fill: col, class: 'dot' }, svg); svgEl('title', {}, dot).textContent = `${label}: ${fmt(p.triangles)} triangles → ${fmt(p.frameMs, 1)} ms (draw ${fmt(p.drawMs, 1)}, shade ${fmt(p.resolveMs, 1)}, present ${fmt(p.encodeMs, 2)})`; });
  });
  $('legendFrame').innerHTML = sizes.map(([l, c]) => `<span><i style="background:${c}"></i>${l} cells</span>`).join('') + '<span><i style="background:#fff;height:2px"></i>circle: real city run</span>';

  // bandwidth per player
  const s2 = $('chartNet');
  s2.setAttribute('viewBox', `0 0 ${W} ${H}`);
  const n = b.net;
  const maxTotal = 3200;
  const xb = (i) => L + 20 + i * ((W - L - R - 40) / n.length);
  const bw = (W - L - R - 40) / n.length * 0.36;
  const y2 = (v) => H - B - (v / maxTotal) * (H - T - B);
  const g2 = svgEl('g', { class: 'grid' }, s2);
  for (const v of [0, 800, 1600, 2400, 3200]) { svgEl('line', { x1: L, x2: W - R, y1: y2(v), y2: y2(v) }, g2); svgEl('text', { x: L - 8, y: y2(v) + 4, 'text-anchor': 'end' }, s2).textContent = v; }
  const yl2 = svgEl('text', { x: 14, y: (H - B + T) / 2, 'text-anchor': 'middle', transform: `rotate(-90 14 ${(H - B + T) / 2})` }, s2); yl2.textContent = 'kbit/s';
  n.forEach((d, i) => {
    const x = xb(i);
    const r1 = svgEl('rect', { x, y: y2(d.downKbps), width: bw, height: H - B - y2(d.downKbps), fill: '#00f0ff', rx: 3, class: 'bar-r', style: `animation-delay:${i * 0.08}s` }, s2);
    svgEl('title', {}, r1).textContent = `${d.players} players: ${fmt(d.downKbps, 1)} kbit/s down per player (snapshots of ${fmt(d.avgSnapshotBytes)} bytes)`;
    const r2 = svgEl('rect', { x: x + bw + 4, y: y2(d.serverUpKbpsTotal), width: bw, height: H - B - y2(d.serverUpKbpsTotal), fill: '#ff2e88', rx: 3, class: 'bar-r', style: `animation-delay:${0.2 + i * 0.08}s` }, s2);
    svgEl('title', {}, r2).textContent = `${d.players} players: server sends ${fmt(d.serverUpKbpsTotal / 1000, 2)} Mbit/s in total`;
    svgEl('text', { x: x + bw + 2, y: H - B + 18, 'text-anchor': 'middle' }, s2).textContent = d.players + (i === 0 ? ' player' : '');
    svgEl('text', { x: x + bw / 2, y: y2(d.downKbps) - 6, 'text-anchor': 'middle', fill: '#00f0ff' }, s2).textContent = Math.round(d.downKbps);
  });
  svgEl('text', { x: (W + L) / 2, y: H - 4, 'text-anchor': 'middle' }, s2).textContent = 'players in the room';
  $('legendNet').innerHTML = '<span><i style="background:#00f0ff"></i>down, per player</span><span><i style="background:#ff2e88"></i>server upload, total</span><span>up per player: 41 kbit/s</span>';
  svg.closest('.chart').classList.add('reveal');
  s2.closest('.chart').classList.add('reveal');
  observeReveals();
});

/* ---------------- nav highlight ---------------- */
const navIO = new IntersectionObserver((es) => es.forEach((e) => {
  if (e.isIntersecting) navLinks.forEach((a) => a.classList.toggle('on', a.getAttribute('href') === '#/#' + e.target.id));
}), { rootMargin: '-45% 0px -50% 0px' });
['watch', 'how', 'numbers', 'notes', 'play'].forEach((id) => $(id) && navIO.observe($(id)));

/* ---------------- boot ---------------- */
document.querySelectorAll('.sec .wrap > *').forEach((n, i) => { n.classList.add('reveal'); });
startSky($('sky'));
observeReveals();
route();
