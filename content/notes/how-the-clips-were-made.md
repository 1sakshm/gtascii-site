---
title: "How the clips on this site were made"
date: 2026-12-19
author: Saksham Sharma
summary: "No screen recorder: the game's own terminal output is replayed through a small terminal emulator and drawn, character by character, into video."
tags: [tools, media]
---

Every clip and still on this site is made from the bytes the game writes to the terminal. Nothing was
filmed off a screen, and nothing was redrawn by hand.

## 1. Run the game on autopilot

`gtascii --autopilot` replaces the keyboard with a scripted 40-second loop: walk, run, jump, crouch, wave,
then take a car and drive. `--hour` sets the time of day, `--size` the terminal size, and `--frames` how
long to run. The game writes its frames to standard output exactly as it would to a terminal.

## 2. Split the stream into frames

The presenter wraps every frame in *synchronized output* markers (`ESC[?2026h` … `ESC[?2026l`), so the
stream splits cleanly into frames. The game runs at 60 frames per second, which gives each frame its time.
Recordings made in the game with **F9** (asciinema `.cast` files) work too, and keep their real timestamps.

## 3. Replay them through a terminal emulator

A small emulator (about 100 lines in `tools/capture.mjs`) applies the escape codes the game uses: cursor
moves, 24-bit colours and UTF-8 glyphs. The result is the grid of characters and colours that a terminal
would show for each frame.

## 4. Draw the characters

Each glyph is drawn once into an atlas with Cascadia Mono, using ffmpeg's text renderer. Frames are then
composed cell by cell: background colour, then the glyph in its foreground colour. The shade blocks
`░▒▓█` are filled exactly, so neighbouring cells join without seams.

## 5. Encode

The pixels are piped into ffmpeg and encoded as H.264 at 30 fps. Stills are saved as WebP at chosen
moments. A 160×45 terminal becomes a 1600×900 video, 10 by 20 pixels per character.

To add your own: record in the game with F9, then run
`node tools/capture.mjs --cast <file>.cast --name <name>`, and add the clip to `public/media/media.json`.
