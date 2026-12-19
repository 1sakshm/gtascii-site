// The hero backdrop: a synthwave sunset drawn entirely with the game's character ramp.
// A grid of monospace cells; each cell picks a glyph by brightness, like the engine does.
const RAMP = ' .:-=+*#%@';
const lerp = (a, b, t) => a + (b - a) * t;
const mix = (c1, c2, t) => [lerp(c1[0], c2[0], t), lerp(c1[1], c2[1], t), lerp(c1[2], c2[2], t)];

export function startSky(canvas) {
  const ctx = canvas.getContext('2d', { alpha: false });
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
  let W = 0, H = 0, cw = 12, ch = 20, cols = 0, rows = 0, dpr = 1;
  let visible = true, last = 0, t0 = performance.now();
  const resize = () => {
    dpr = Math.min(devicePixelRatio || 1, 2);
    W = canvas.clientWidth; H = canvas.clientHeight;
    canvas.width = W * dpr; canvas.height = H * dpr;
    cw = W < 700 ? 9 : 12; ch = cw * 1.75;
    cols = Math.ceil(W / cw); rows = Math.ceil(H / ch);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.font = `700 ${Math.round(ch * 0.78)}px "JetBrains Mono", monospace`;
    ctx.textBaseline = 'top';
  };
  new ResizeObserver(resize).observe(canvas);
  new IntersectionObserver((e) => { visible = e[0].isIntersecting; }).observe(canvas);
  resize();

  // palm silhouettes: [x fraction, height fraction, lean]
  const palms = [[0.06, 0.5, -0.25], [0.15, 0.36, 0.2], [0.86, 0.46, 0.3], [0.95, 0.32, -0.15]];

  const frame = (now) => {
    requestAnimationFrame(frame);
    if (!visible || document.hidden) return;
    if (now - last < (reduce ? 1e9 : 42)) return; // ~24 fps is plenty for text
    last = now;
    const t = (now - t0) / 1000;
    const horizon = Math.floor(rows * 0.62);
    const sunX = cols * 0.62, sunY = horizon - rows * 0.02, sunR = Math.min(cols * 0.26, rows * 0.5);
    ctx.fillStyle = '#0b0618';
    ctx.fillRect(0, 0, W, H);
    for (let y = 0; y < rows; y++) {
      for (let x = 0; x < cols; x++) {
        let glyph = ' ', col = null;
        if (y < horizon) {
          // sky: deep violet to hot pink near the horizon, with drifting stars
          const k = y / horizon;
          const sky = mix([20, 8, 46], [140, 30, 110], Math.pow(k, 2.2));
          let b = 0.18 + 0.5 * Math.pow(k, 3);
          const star = Math.sin(x * 12.9898 + y * 78.233) * 43758.5453;
          if ((star - Math.floor(star)) > 0.985 && k < 0.6) b = 0.55 + 0.4 * Math.sin(t * 2 + x);
          // the sun: striped disc, stripes scroll down like the classic sunset
          const dx = (x - sunX) / (sunR * 1.0), dy = (y - sunY) / (sunR * 0.55);
          const d = Math.sqrt(dx * dx + dy * dy);
          if (d < 1) {
            const v = (y - (sunY - sunR * 0.55)) / (sunR * 0.55 * 2);
            const stripe = v > 0.45 && ((y + Math.floor(t * 3)) % 4 === 0);
            if (!stripe) {
              b = 0.95 - d * 0.25;
              col = mix([255, 214, 63], [255, 46, 136], Math.min(1, Math.max(0, v * 1.2)));
            } else { b = 0.12; col = sky; }
          } else if (d < 1.25) {
            b = Math.max(b, 0.35 * (1.25 - d) / 0.25 + 0.15);
            col = mix(sky, [255, 80, 150], 0.5);
          }
          glyph = RAMP[Math.max(0, Math.min(9, Math.floor(b * 9.99)))];
          col = col || mix(sky, [255, 255, 255], b * 0.25);
        } else {
          // floor: a perspective grid scrolling towards the viewer
          const z = (y - horizon + 1) / (rows - horizon);
          const depth = 1 / z;
          const lineZ = (depth * 2 + t * 1.6) % 1;
          const xw = (x - cols / 2) * z * 0.18;
          const lineX = Math.abs(xw - Math.round(xw));
          const onH = lineZ < 0.12 * z + 0.04, onV = lineX < 0.05 + 0.05 * z;
          const glow = mix([60, 10, 90], [255, 46, 136], z);
          if (onH && onV) { glyph = '+'; col = [255, 210, 240]; }
          else if (onH) { glyph = '-'; col = glow; }
          else if (onV) { glyph = z > 0.5 ? '|' : ':'; col = mix(glow, [0, 240, 255], 0.5); }
          else { glyph = z > 0.6 ? '.' : ' '; col = [40, 10, 60]; }
        }
        // palms in front of everything
        for (const [px, ph, lean] of palms) {
          const baseX = px * cols, topY = horizon - ph * rows;
          if (y > topY && y <= horizon + 2) {
            const f = (y - topY) / (horizon + 2 - topY);
            const trunkX = baseX + lean * (1 - f) * rows * 0.35 + Math.sin(t * 0.8 + px * 9) * (1 - f) * 0.8;
            if (Math.abs(x - trunkX) < 0.9 + f * 0.6) { glyph = '#'; col = [18, 6, 30]; }
          }
          const crownX = baseX + lean * rows * 0.35 + Math.sin(t * 0.8 + px * 9) * 0.8;
          const cdy = y - topY, cdx = x - crownX;
          for (let leaf = 0; leaf < 6; leaf++) {
            const a = (leaf / 6) * Math.PI * 2 + Math.sin(t * 0.7 + leaf) * 0.08;
            const along = cdx * Math.cos(a) + cdy * 2 * Math.sin(a);
            const across = -cdx * Math.sin(a) + cdy * 2 * Math.cos(a);
            const len = rows * 0.22;
            if (along > 0 && along < len && Math.abs(across - (along * along) / (len * 3.2)) < 1.1) { glyph = '@'; col = [18, 6, 30]; }
          }
        }
        if (glyph !== ' ') {
          ctx.fillStyle = `rgb(${col[0] | 0},${col[1] | 0},${col[2] | 0})`;
          ctx.fillText(glyph, x * cw, y * ch);
        }
      }
    }
  };
  requestAnimationFrame(frame);
}
