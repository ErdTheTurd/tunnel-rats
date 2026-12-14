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
| Use (open hatch / trapdoor, climb, pry, clip a noticed wire) | E | USE |
| Creep (half speed, much quieter) | Hold Shift | Push the stick partway |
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
npm run verify:gameplay # enemy in the beam, hatch/trapdoor, trap blast, game over + retry (+ reduced motion)
```

## Gameplay

- Two dug levels (52x36 each, roughly 4x the walkable area of the first map): a sleeping room, supply
  caches, an aid station, a weapons room, storerooms, dead ends and a loop, linked by hidden trapdoors
  (floor) and ceiling hatches. The route to the exit is findable, not signposted.
- Doors: wooden and bamboo hatches set into the tunnel walls, plus trapdoors that stay hidden until you are
  close or your light catches them. One barred hatch needs the prying bar from a chamber. All animate.
- Traps: tripwire charge, tripwire grenade, punji pit under a brush cover. Snapping or crossing a wire sets it
  off: flash, shake (off under reduced motion), dust, muffled ringing, heavy damage or death. A noticed wire
  can still be clipped with E. Death goes to a short game-over screen with retry. There is no warning cue
  sound or voice: noticing a trap only shows hint text.
- Hunters (5): patrol, hear noise by tunnel distance (crawling at full speed, doors, gunfire, blasts), see your
  flashlight beam, investigate the last known spot, chase at a deliberate pace, lose you if you go dark and
  still, and strike with a short-range knife after a wind-up. The pistol (6 rounds, more in caches) takes two
  hits and every shot carries across the map. Footsteps, scraping and whispers are panned in stereo.

## Scope

Low-res pixel raycast view with Web Audio ambience and a localStorage save with a backup key (never wipes unknown schema versions).
