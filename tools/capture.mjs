// Turns real gtascii terminal output into video clips and stills.
//
// The game's renderer writes ANSI escape codes; this script runs the game (or reads a saved
// stream / asciinema .cast), replays those codes through a small terminal emulator, draws each
// frame with a monospace font and pipes the pixels to ffmpeg. Nothing is staged: every pixel is
// a character the game wrote.
//
//   node tools/capture.mjs --exe ../gtascii/build/client/gtascii.exe --name golden-hour \
//        --hour 18.4 --size 120x36 --seconds 12 [--skip 2] [--stills 3,7.5]
//   node tools/capture.mjs --cast my-recording.cast --name my-clip     (a recording made with F9 in-game)
//
// Output: public/media/<name>.mp4, public/media/<name>-<t>.webp stills, and an entry printed for
// public/media/media.json.
import { spawn, spawnSync } from 'node:child_process';
import { mkdirSync, readFileSync, writeFileSync, existsSync, rmSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { tmpdir } from 'node:os';

const args = Object.fromEntries(process.argv.slice(2).reduce((acc, a, i, all) => {
  if (a.startsWith('--')) acc.push([a.slice(2), all[i + 1] && !all[i + 1].startsWith('--') ? all[i + 1] : true]);
  return acc;
}, []));
const name = args.name || 'clip';
const outDir = resolve(args.out || 'public/media');
mkdirSync(outDir, { recursive: true });
const FPS_IN = 60;
const fpsOut = +(args.fps || 30);
const font = args.font || 'C:/Windows/Fonts/CascadiaMono.ttf';
const CW = +(args.cw || 12), CH = +(args.ch || 24), FS = +(args.fs || 20);

// ---------------------------------------------------------------- 1. get the byte stream
let events = []; // [timeSeconds, string]
let cols, rows;
if (args.cast) {
  const lines = readFileSync(args.cast, 'utf8').split('\n').filter(Boolean);
  const header = JSON.parse(lines[0]);
  cols = header.width; rows = header.height;
  for (const l of lines.slice(1)) { const [t, kind, data] = JSON.parse(l); if (kind === 'o') events.push([t, data]); }
} else {
  [cols, rows] = String(args.size || '120x36').split('x').map(Number);
  const seconds = +(args.seconds || 10), skip = +(args.skip || 0);
  const frames = Math.round((seconds + skip) * FPS_IN) + 30;
  const gameArgs = ['--autopilot', '--frames', String(frames), '--size', `${cols}x${rows}`, '--no-audio', '--no-mouse'];
  if (args.hour) gameArgs.push('--hour', String(args.hour));
  if (args.seed) gameArgs.push('--seed', String(args.seed));
  if (args.samples) gameArgs.push('--samples', String(args.samples));
  if (args.exec) gameArgs.push('--exec', String(args.exec));
  console.error('running', args.exe, gameArgs.join(' '));
  const run = spawnSync(resolve(args.exe), gameArgs, { maxBuffer: 2 ** 31, cwd: args.cwd || undefined });
  if (run.status !== 0) { console.error(run.stderr?.toString()); process.exit(1); }
  const text = run.stdout.toString('utf8');
  // Frames are wrapped in synchronized-output markers; the game runs at 60 fps.
  const parts = text.split('\x1b[?2026h');
  events.push([0, parts[0]]);
  for (let i = 1; i < parts.length; i++) {
    let p = parts[i];
    const end = p.indexOf('\x1b[?2026l');
    if (i === parts.length - 1 && end >= 0) p = p.slice(0, end); // drop the exit summary
    const t = i / FPS_IN - skip;
    if (t >= -1e-9) events.push([t, p]);
    else events[0][1] += p; // before the clip starts: just update the screen state
  }
  console.error(`captured ${parts.length - 1} frames, ${(text.length / 1e6).toFixed(1)} MB of terminal output`);
}

// ---------------------------------------------------------------- 2. a tiny terminal emulator
const N = cols * rows;
const gch = new Array(N).fill(' ');
const gfg = new Uint8Array(N * 3).fill(255);
const gbg = new Uint8Array(N * 3);
let cx = 0, cy = 0, fg = [255, 255, 255], bg = [0, 0, 0];
const put = (ch) => {
  if (cx >= cols) { cx = 0; cy++; }
  if (cy >= rows) cy = rows - 1;
  const i = cy * cols + cx;
  gch[i] = ch;
  gfg[i * 3] = fg[0]; gfg[i * 3 + 1] = fg[1]; gfg[i * 3 + 2] = fg[2];
  gbg[i * 3] = bg[0]; gbg[i * 3 + 1] = bg[1]; gbg[i * 3 + 2] = bg[2];
  cx++;
};
const xterm256 = (n) => {
  const base = [[0, 0, 0], [205, 0, 0], [0, 205, 0], [205, 205, 0], [0, 0, 238], [205, 0, 205], [0, 205, 205], [229, 229, 229],
    [127, 127, 127], [255, 0, 0], [0, 255, 0], [255, 255, 0], [92, 92, 255], [255, 0, 255], [0, 255, 255], [255, 255, 255]];
  if (n < 16) return base[n];
  if (n < 232) { n -= 16; const s = [0, 95, 135, 175, 215, 255]; return [s[Math.floor(n / 36)], s[Math.floor(n / 6) % 6], s[n % 6]]; }
  const v = 8 + (n - 232) * 10; return [v, v, v];
};
const sgr = (ps) => {
  if (!ps.length) ps = [0];
  for (let k = 0; k < ps.length; k++) {
    const p = ps[k];
    if (p === 0) { fg = [255, 255, 255]; bg = [0, 0, 0]; }
    else if (p === 38 && ps[k + 1] === 2) { fg = [ps[k + 2], ps[k + 3], ps[k + 4]]; k += 4; }
    else if (p === 48 && ps[k + 1] === 2) { bg = [ps[k + 2], ps[k + 3], ps[k + 4]]; k += 4; }
    else if (p === 38 && ps[k + 1] === 5) { fg = xterm256(ps[k + 2]); k += 2; }
    else if (p === 48 && ps[k + 1] === 5) { bg = xterm256(ps[k + 2]); k += 2; }
    else if (p === 39) fg = [255, 255, 255];
    else if (p === 49) bg = [0, 0, 0];
  }
};
const feed = (s) => {
  for (let i = 0; i < s.length; i++) {
    const c = s[i];
    if (c === '\x1b') {
      const n = s[i + 1];
      if (n === '[') {
        let j = i + 2, priv = '';
        if (s[j] === '?' || s[j] === '>' || s[j] === '=') priv = s[j++];
        let pstr = '';
        while (j < s.length && /[0-9;:]/.test(s[j])) pstr += s[j++];
        const fin = s[j];
        const ps = pstr ? pstr.split(/[;:]/).map(Number) : [];
        if (!priv) {
          if (fin === 'H' || fin === 'f') { cy = Math.max(0, (ps[0] || 1) - 1); cx = Math.max(0, (ps[1] || 1) - 1); }
          else if (fin === 'C') cx += ps[0] || 1;
          else if (fin === 'D') cx = Math.max(0, cx - (ps[0] || 1));
          else if (fin === 'A') cy = Math.max(0, cy - (ps[0] || 1));
          else if (fin === 'B') cy = Math.min(rows - 1, cy + (ps[0] || 1));
          else if (fin === 'G') cx = Math.max(0, (ps[0] || 1) - 1);
          else if (fin === 'm') sgr(ps);
          else if (fin === 'J' && (ps[0] === 2 || ps[0] === 3)) { gch.fill(' '); gbg.fill(0); }
          else if (fin === 'K') { for (let x = cx; x < cols; x++) { const k = cy * cols + x; gch[k] = ' '; gbg[k * 3] = bg[0]; gbg[k * 3 + 1] = bg[1]; gbg[k * 3 + 2] = bg[2]; } }
        }
        i = j;
      } else if (n === ']') { // OSC ... BEL or ST
        let j = i + 2;
        while (j < s.length && s[j] !== '\x07' && !(s[j] === '\x1b' && s[j + 1] === '\\')) j++;
        i = s[j] === '\x07' ? j : j + 1;
      } else i += 1;
    } else if (c === '\r') cx = 0;
    else if (c === '\n') cy = Math.min(rows - 1, cy + 1);
    else if (c >= ' ') {
      const cp = s.codePointAt(i);
      if (cp > 0xffff) i++;
      put(String.fromCodePoint(cp));
    }
  }
};

// ---------------------------------------------------------------- 3. glyph atlas (via ffmpeg drawtext)
const W = cols * CW, H = rows * CH;
const work = join(tmpdir(), 'gtascii-capture-' + process.pid);
mkdirSync(work, { recursive: true });
// pass 1: replay to learn which glyphs appear
const glyphs = new Set([' ']);
for (const [, d] of events) { for (const ch of d.replace(/\x1b\[[0-9;:?>=]*[a-zA-Z]/g, '')) if (ch >= ' ') glyphs.add(ch); }
const list = [...glyphs];
const index = new Map(list.map((g, i) => [g, i]));
const fontEsc = font.replace(/:/g, '\\:');
const filters = list.map((g, i) => {
  writeFileSync(join(work, `g${i}.txt`), g === ' ' ? '' : g, 'utf8');
  return `drawtext=fontfile='${fontEsc}':textfile='${join(work, `g${i}.txt`).replace(/\\/g, '/').replace(/:/g, '\\:')}':expansion=none:fontsize=${FS}:fontcolor=white:x=${i * CW}+(${CW}-tw)/2:y=${Math.round(CH * 0.78)}-ascent`;
});
writeFileSync(join(work, 'atlas.txt'), filters.join(',\n'));
const atlasRun = spawnSync('ffmpeg', ['-v', 'error', '-y', '-f', 'lavfi', '-i', `color=black:s=${list.length * CW}x${CH}`, '-/vf', join(work, 'atlas.txt'),
  '-frames:v', '1', '-f', 'rawvideo', '-pix_fmt', 'gray', join(work, 'atlas.raw')], { encoding: 'utf8' });
if (atlasRun.status !== 0) { console.error(atlasRun.stderr); process.exit(1); }
const atlas = readFileSync(join(work, 'atlas.raw'));
const AW = list.length * CW;
// shade blocks drawn exactly, so neighbouring cells join without seams
const blockAlpha = { '█': 255, '▓': 191, '▒': 128, '░': 64 };

// ---------------------------------------------------------------- 4. compose frames
const frame = Buffer.alloc(W * H * 3);
const draw = () => {
  for (let y = 0; y < rows; y++) for (let x = 0; x < cols; x++) {
    const i = y * cols + x;
    const ch = gch[i];
    const gi = index.get(ch) ?? 0;
    const br = gbg[i * 3], bgc = gbg[i * 3 + 1], bb = gbg[i * 3 + 2];
    const fr = gfg[i * 3], fgc = gfg[i * 3 + 1], fb = gfg[i * 3 + 2];
    const block = blockAlpha[ch];
    for (let py = 0; py < CH; py++) {
      let o = ((y * CH + py) * W + x * CW) * 3;
      const arow = py * AW + gi * CW;
      for (let px = 0; px < CW; px++, o += 3) {
        const a = block !== undefined ? block : atlas[arow + px];
        frame[o] = (br * (255 - a) + fr * a) / 255;
        frame[o + 1] = (bgc * (255 - a) + fgc * a) / 255;
        frame[o + 2] = (bb * (255 - a) + fb * a) / 255;
      }
    }
  }
};

const stills = String(args.stills || '').split(',').filter(Boolean).map(Number);
const duration = events.length ? events[events.length - 1][0] : 0;
const total = Math.floor(duration * fpsOut);
console.error(`rendering ${total} frames at ${W}x${H}, ${fpsOut} fps, ${list.length} glyphs`);
const ff = spawn('ffmpeg', ['-v', 'error', '-y', '-f', 'rawvideo', '-pix_fmt', 'rgb24', '-s', `${W}x${H}`, '-r', String(fpsOut), '-i', '-',
  '-c:v', 'libx264', '-preset', 'slow', '-crf', String(args.crf || 20), '-pix_fmt', 'yuv420p', '-movflags', '+faststart', join(outDir, `${name}.mp4`)],
  { stdio: ['pipe', 'inherit', 'inherit'] });
const writeFrame = (buf) => new Promise((res) => (ff.stdin.write(buf) ? res() : ff.stdin.once('drain', res)));
const saveStill = (t) => {
  const file = join(outDir, `${name}-${String(t).replace('.', '_')}.webp`);
  const r = spawnSync('ffmpeg', ['-v', 'error', '-y', '-f', 'rawvideo', '-pix_fmt', 'rgb24', '-s', `${W}x${H}`, '-i', '-', '-quality', '90', file], { input: frame });
  if (r.status !== 0) console.error(r.stderr.toString());
  return file;
};
let ei = 0;
const savedStills = [];
for (let f = 0; f < total; f++) {
  const t = f / fpsOut;
  while (ei < events.length && events[ei][0] <= t) feed(events[ei++][1]);
  draw();
  for (const st of stills) if (st >= t && st < t + 1 / fpsOut) savedStills.push(saveStill(st));
  await writeFrame(frame);
}
ff.stdin.end();
await new Promise((r) => ff.on('close', r));
rmSync(work, { recursive: true, force: true });
console.log(JSON.stringify({ name, video: `media/${name}.mp4`, stills: savedStills.map((s) => 'media/' + s.split(/[\\/]/).pop()), cols, rows, seconds: +duration.toFixed(2) }));
