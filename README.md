# Tunnel Rats

A slow, tense first-person crawl through Vietnam War tunnels — inspired by the historical tunnel rats, not a twitch shooter.

## Play (dev)

```bash
npm install
npm run dev
```

## Build

```bash
npm run build          # production base `/tunnel-rats/`
npm run build:preview  # relative base, writes `preview/` for githack previews
npm test
```

## Controls

| Action | Desktop | Touch |
|--------|---------|-------|
| Crawl | WASD (W/S forward/back, A/D sidestep) | Left stick |
| Look | Mouse: click the canvas to lock, Esc to release. Moving up/down tilts the view a little. | Drag anywhere on the view |
| Turn (keyboard) | Left / right arrows, Q / C | n/a |
| Flashlight | F | LIGHT |
| Clip tripwire | E (when noticed, close) | CLIP |
| Pistol | R / Ctrl | FIRE |
| Mute | M | n/a |
| Start / return | Enter / click | Tap |

## What the view is

- Eye height sits close to the floor; ceilings, floors and wall heights vary per cell and are
  smoothed, so tunnels sag, pinch and drop instead of reading as a grid.
- Crawl bob, sway and the arm cycle follow distance actually crawled (slow, ~0.7 units/s).
- The internal buffer is sized to cover the screen at a whole-number pixel scale (320x200 at
  1280x800; a taller buffer in portrait), so mobile is not letterboxed.
- Art is drawn in code: laterite clay textures with roots, pick marks, damp patches and
  timber supports; sprites for the hands, pistol, crate, canteen and hanging roots; a 5x7 pixel
  font in `src/render/font.ts`.

## Checks

```bash
npm test               # sim, save, map shape, look/pitch, font glyph tests
npm run verify:font    # rasterises the font and compares pixels back to the glyph table
npm run verify:browser # builds preview/, drives it in Chromium at 1280x800 and 390x844
```

## Scope

One handcrafted tunnel: shaft, tripwire, drop into a chamber with a crate, a squeeze, a nook
with a canteen, a listen cue and an exit chamber. Low-res pixel raycast view with Web Audio
ambience and a localStorage save with a backup key (never wipes unknown schema versions).

Multiplayer / Supabase are out of scope for this pass.
