# gtascii website

The website for [gtascii](https://github.com/1sakshm/gtascii), a software 3D engine and multiplayer
simulation that runs in a terminal. Live at **https://gtascii.pages.dev**.

## Add a note (an article, write-up or research)

1. Create a Markdown file in `content/notes/`, for example `content/notes/my-essay.md`.
2. Start it with this header:

   ```markdown
   ---
   title: "Why the city is drawn in text"
   date: 2027-01-05
   author: Your Name
   summary: "One or two sentences shown on the card."
   tags: [design, rendering]
   ---

   Your text in Markdown: headings, lists, tables, code, links and images all work.
   ```

3. It appears on the home page (newest three) and at `/#/notes/my-essay`. Images and videos can live in
   `public/media/` and be linked as `/media/file.webp`.

## Add a clip or a photo

Put the file in `public/media/` and add an entry to `public/media/media.json`:

```json
{ "id": "rooftops", "title": "Rooftops", "video": "/media/rooftops.mp4", "poster": "/media/rooftops-poster.webp",
  "caption": "What the clip shows.", "specs": "160×45 cells" }
```

Photos go in the `photos` list: `{ "src": "/media/shot.webp", "caption": "..." }`. `"hero"` picks the clip that
plays at the top of the page. MP4 (H.264) and WebP keep the page fast.

## Make clips from the game itself

`tools/capture.mjs` turns the game's terminal output into video: it replays the escape codes through a small
terminal emulator and draws every character with a monospace font, then encodes with ffmpeg.

```bash
# from a recording made in the game with F9 (an asciinema .cast file)
node tools/capture.mjs --cast path/to/recording.cast --name my-clip --stills 2,5

# or let the game play itself (autopilot), at a time of day and terminal size
node tools/capture.mjs --exe ../gtascii/build/client/gtascii.exe --cwd ../gtascii \
     --name dusk --hour 19 --size 160x45 --cw 10 --ch 20 --fs 17 --seconds 12 --skip 4 --stills 6
```

Needs Node 18+ and ffmpeg on the PATH. Output goes to `public/media/`. `--cw/--ch/--fs` set the pixel size of a
character cell and the font size; `--skip` drops the first seconds.

## Measurements

`public/data/bench.json` is the output of `gtascii-bench all` from the gtascii repository (`tools/bench`). Rerun
it and replace the file to update the charts.

## Run and deploy

```bash
npm install
npm run dev       # local preview
npm run build     # static site in dist/
npm run deploy    # build and publish to Cloudflare Pages (project "gtascii")
```
