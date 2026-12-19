// A miniature of the gtascii pipeline, in the browser: triangles -> 2x2 sub-sampled z-buffer ->
// lighting -> one glyph and colour per cell. Same ramp as the game's default " .:-=+*#%@".
const RAMP = ' .:-=+*#%@';

function torusMesh(R = 1.0, r = 0.42, nu = 36, nv = 18) {
  const P = [], N = [], T = [];
  for (let i = 0; i < nu; i++) for (let j = 0; j < nv; j++) {
    const u = (i / nu) * Math.PI * 2, v = (j / nv) * Math.PI * 2;
    P.push([(R + r * Math.cos(v)) * Math.cos(u), r * Math.sin(v), (R + r * Math.cos(v)) * Math.sin(u)]);
    N.push([Math.cos(v) * Math.cos(u), Math.sin(v), Math.cos(v) * Math.sin(u)]);
  }
  const id = (i, j) => ((i + nu) % nu) * nv + ((j + nv) % nv);
  for (let i = 0; i < nu; i++) for (let j = 0; j < nv; j++) {
    const a = id(i, j), b = id(i + 1, j), c = id(i + 1, j + 1), d = id(i, j + 1);
    T.push([a, c, b], [a, d, c]);
  }
  return { P, N, T, nu, nv };
}

export function startTorus(pre, opts) {
  const mesh = torusMesh();
  const cols = 72, rows = 30;
  let yaw = 0.6, pitch = 0.5, spin = 0, dragging = false, lx = 0, ly = 0, visible = true;
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
  pre.addEventListener('pointerdown', (e) => { dragging = true; lx = e.clientX; ly = e.clientY; pre.setPointerCapture(e.pointerId); });
  pre.addEventListener('pointermove', (e) => { if (!dragging) return; yaw += (e.clientX - lx) * 0.01; pitch += (e.clientY - ly) * 0.01; lx = e.clientX; ly = e.clientY; });
  pre.addEventListener('pointerup', () => { dragging = false; });
  new IntersectionObserver((e) => { visible = e[0].isIntersecting; }).observe(pre);

  let last = 0;
  const frame = (now) => {
    requestAnimationFrame(frame);
    if (!visible || now - last < 40) return;
    last = now;
    if (!dragging && !reduce) spin += 0.035;
    const ss = opts.samples() ? 2 : 1;
    const SW = cols * ss, SH = rows * ss;
    const depth = new Float32Array(SW * SH).fill(Infinity);
    const nbuf = new Float32Array(SW * SH * 3);
    const hit = new Uint8Array(SW * SH);
    // rotation: spin about the ring axis, then the viewer's yaw / pitch
    const cy = Math.cos(yaw + spin * 0.6), sy = Math.sin(yaw + spin * 0.6), cp = Math.cos(pitch + Math.sin(spin * 0.5) * 0.3), sp = Math.sin(pitch + Math.sin(spin * 0.5) * 0.3);
    const rot = (v) => { const x = v[0] * cy + v[2] * sy, z = -v[0] * sy + v[2] * cy; return [x, v[1] * cp - z * sp, v[1] * sp + z * cp]; };
    const camZ = 3.6, f = 1.6, aspect = 1.65; // cell height / width of this font (the game uses 2.0 for terminals)
    const proj = (p) => { const z = p[2] + camZ; return [SW / 2 + (p[0] * f / z) * (SW / 2) * 0.92, SH / 2 - (p[1] * f / z) * (SW / 2) * 0.92 / aspect, z]; };
    const RP = mesh.P.map(rot), RN = mesh.N.map(rot), S = RP.map(proj);
    for (const [a, b, c] of mesh.T) {
      const A = S[a], B = S[b], C = S[c];
      const area = (B[0] - A[0]) * (C[1] - A[1]) - (B[1] - A[1]) * (C[0] - A[0]);
      if (area <= 0) continue; // back face (screen y points down, so front faces wind this way)
      const minX = Math.max(0, Math.floor(Math.min(A[0], B[0], C[0]))), maxX = Math.min(SW - 1, Math.ceil(Math.max(A[0], B[0], C[0])));
      const minY = Math.max(0, Math.floor(Math.min(A[1], B[1], C[1]))), maxY = Math.min(SH - 1, Math.ceil(Math.max(A[1], B[1], C[1])));
      for (let y = minY; y <= maxY; y++) for (let x = minX; x <= maxX; x++) {
        const px = x + 0.5, py = y + 0.5;
        const w0 = ((B[0] - px) * (C[1] - py) - (B[1] - py) * (C[0] - px)) / area;
        const w1 = ((C[0] - px) * (A[1] - py) - (C[1] - py) * (A[0] - px)) / area;
        const w2 = 1 - w0 - w1;
        if (w0 < 0 || w1 < 0 || w2 < 0) continue;
        const z = w0 * A[2] + w1 * B[2] + w2 * C[2];
        const k = y * SW + x;
        if (z >= depth[k]) continue;
        depth[k] = z; hit[k] = 1;
        for (let q = 0; q < 3; q++) nbuf[k * 3 + q] = w0 * RN[a][q] + w1 * RN[b][q] + w2 * RN[c][q];
      }
    }
    // resolve: average the samples of each cell, light them, pick a glyph and a colour
    const L = [-0.5, 0.7, -0.6], ll = Math.hypot(...L);
    const color = opts.color();
    let html = '', run = '', runCol = '';
    const flush = () => { if (run) { html += runCol ? `<span style="color:${runCol}">${run}</span>` : run; run = ''; } };
    for (let cyy = 0; cyy < rows; cyy++) {
      for (let cx = 0; cx < cols; cx++) {
        let inten = 0, cover = 0, nx = 0, ny = 0;
        for (let sy2 = 0; sy2 < ss; sy2++) for (let sx2 = 0; sx2 < ss; sx2++) {
          const k = (cyy * ss + sy2) * SW + cx * ss + sx2;
          if (!hit[k]) continue;
          const n0 = nbuf[k * 3], n1 = nbuf[k * 3 + 1], n2 = nbuf[k * 3 + 2], nl = Math.hypot(n0, n1, n2) || 1;
          const d = Math.max(0, (n0 * L[0] + n1 * L[1] + n2 * L[2]) / (nl * ll));
          inten += 0.22 + 0.78 * d; cover++; nx += n0 / nl; ny += n1 / nl;
        }
        let ch = ' ', col = '';
        if (cover) {
          const i = (inten / cover) * (0.4 + 0.6 * cover / (ss * ss));
          ch = RAMP[Math.max(1, Math.min(9, Math.round(i * 9)))];
          if (color) {
            const t = (nx / cover + 1) / 2;
            const r = Math.round((255 * (1 - t) + 0 * t) * (0.35 + 0.65 * i));
            const g = Math.round((46 * (1 - t) + 240 * t) * (0.35 + 0.65 * i));
            const b = Math.round((136 * (1 - t) + 255 * t) * (0.35 + 0.65 * i));
            col = `rgb(${r & 0xf8},${g & 0xf8},${b & 0xf8})`;
          }
        }
        if (col !== runCol) { flush(); runCol = col; }
        run += ch === '<' ? '&lt;' : ch;
      }
      flush(); runCol = '';
      html += '\n';
    }
    pre.innerHTML = html;
  };
  requestAnimationFrame(frame);
}
