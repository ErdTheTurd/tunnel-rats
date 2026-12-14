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
| Turn (keyboard) | Left / right arrows | n/a |
| Flashlight | F | LIGHT |
| Use (open hatch / trapdoor, climb, pry, clip a noticed wire) | E | USE |
| Creep (half speed, much quieter) | Hold Shift | Push the stick partway |
| Stance down (stand, crouch, crawl) | C or Ctrl | DOWN |
| Stance up (needs a tall enough ceiling) | X | UP |
| Jump (a short hop; crouched or standing only, needs head room) | Space | JUMP |
| Pistol | R | FIRE |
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
npm run verify:traps    # stances, jump and the trap roster at 1280x800 and 390x844 (screenshots to /opt/cursor/artifacts)
npm run verify:gameplay # enemy in the beam, hatch/trapdoor, trap blast, game over -> title (+ reduced motion)
npm run verify:hands    # hands in every stance, fire and reach, plus trap readability in the beam
npm run verify:missions # title -> briefing -> descent -> mission HUDs -> complete screen, desktop + mobile
```

## Missions and briefing

Each run draws one of ten missions at random (never the same one twice in a row): rescue the POW
"Jimmy", recover intel documents, destroy a supply cache with a charge, recover a radio codebook,
map the network by reaching marked points, collect dog tags, plant a charge in an ammo store and
get out before it blows, capture an officer's map case, photograph a hospital chamber's medical
intel, or recon a camera's film. Placement, spawns and enemy count vary by mission and seed.

Flow: title, mission draw, a hand-animated briefing in a sandbagged tent (general, map board with
pins, typed subtitles, procedural radio/rotor/artillery ambience; skip with any key, click or tap),
a dusk descent down the shaft, then play. Completing the objective at an exit shows the mission
complete screen; any end returns to the title. Reduced motion removes swings and shakes.

## Gameplay

- Two dug levels (52x36 each, roughly 4x the walkable area of the first map): a sleeping room, supply
  caches, an aid station, a weapons room, storerooms, dead ends and a loop, linked by hidden trapdoors
  (floor) and ceiling hatches. The route to the exit is findable, not signposted.
- Doors: wooden and bamboo hatches set into the tunnel walls, plus trapdoors that stay hidden until you are
  close or your light catches them. One barred hatch needs the prying bar from a chamber. All animate.
- Stances: crawl, crouch, stand. Each has its own eye height, speed and noise (taller and faster is louder).
  Standing needs a tall ceiling (chambers, shafts); the game drops you a stance when the roof comes down.
  Shift still creeps at half speed in any stance. The HUD shows the current stance and status effects.
- Jump: a short hop (crouched or standing, with head room). It clears floor pits and floor wires, and gets you
  onto raised shelves that walking cannot climb. Landing is loud.
- No on-screen hint or message banners: the world and the HUD plates are all you get.
- Traps (each has a tell, a way past it, a consequence and a sim test). Press E near a noticed one to disarm:
  - Tripwire charge, tripwire grenade, grenade in a tin can on a wire: flash, shake (off under reduced
    motion), dust, ringing, heavy damage. Clip the wire, or hop it.
  - Punji pit under a brush cover, collapsing plank floor (drops you a level, hurt): hop over, or shore up with E.
  - Spiked mace on a wire (hanging ball, wire between stakes), bamboo whip (bent pole with spikes), arrow
    crossbow on a wire (crawl under the bolt), deadfall log (keep moving): delayed swing or fall after the wire.
  - Viper on a string from the roof (crawl under; poison over time), hornet box (swarm, slow, stings), cartridge
    on a nail (bang that carries to hunters, slows you), flooded false tunnel (damp new-dug patch; water
    fills the stub and drowns you slowly).
  - Spike board under a hidden trapdoor: lit, you see the stakes and knock them aside; dropping in blind impales you.
  Snapping or crossing a wire sets it off. Death goes to a short game-over screen with retry. There is no
  warning cue sound or voice.
- Hunters (5): patrol, hear noise by tunnel distance (crawling at full speed, doors, gunfire, blasts), see your
  flashlight beam, investigate the last known spot, chase at a deliberate pace, lose you if you go dark and
  still, and strike with a short-range knife after a wind-up. The pistol (6 rounds, more in caches) takes two
  hits and every shot carries across the map. Footsteps, scraping and whispers are panned in stereo.

## Scope

Low-res pixel raycast view with Web Audio ambience and a localStorage save with a backup key (never wipes unknown schema versions).
