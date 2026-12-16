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
| Look | Mouse: click the canvas to lock, Esc to release (that pauses). Up/down tilts the view. Look is applied every rendered frame, 0.0018 rad per mouse pixel on both axes, no smoothing or acceleration. | Drag anywhere on the view |
| Turn (keyboard) | Left / right arrows | n/a |
| Flashlight | F | LIGHT |
| Use / take / search (pick up what the beam found, open the top-down view of the prop in front of you, open hatch / trapdoor, climb, pry, clip a noticed wire) | E | USE |
| Back out of a prop's top-down view (the mouse is free there; the next click on the world re-locks it) | Esc, E or right-click | X button, or USE |
| Strike: punch, or knife stab if you carry one; a silent takedown if an unaware hunter is right in front of you with his back to you | V | HIT (tap) |
| Shove (makes space, stuns) | G | HIT (hold) |
| Pack (pauses the game; arrows / WASD move, E or Enter uses). Q switches between the GEAR and CRAFT pages | Tab or I, Q | PACK |
| Pour water on the wall, ceiling or floor you face | T (or use the canteen / bucket in the pack) | pack |
| Field manual: every crafting recipe, parts and result (take one from any desk; A D turn the page) | B (or READ in the pack) | pack |
| Hold a map (A D mark type, E mark, G erase, W S level, Q next map) | N | pack |
| Creep (half speed, much quieter) | Hold Shift | Push the stick partway |
| Stance down (stand, crouch, crawl) | C or Ctrl | DOWN |
| Stance up (needs a tall enough ceiling) | X | UP |
| Jump (a short hop; crouched or standing only, needs head room) | Space | JUMP |
| Pistol | R | FIRE |
| Mute / volume | M, and - / = | Sound widget |
| Controls card (every binding, from the table the input code reads) | H or F1 | ? button |
| Pause | P, or releasing the mouse | n/a |
| Start / return | Enter / click | Tap |

## What the view is

- Eye height sits close to the floor; ceilings, floors and wall heights vary per cell and are
  smoothed, so tunnels sag, pinch and drop instead of reading as a grid.
- Crawl bob, sway and the arm cycle follow distance actually crawled (slow, ~0.7 units/s).
- The internal buffer is sized to cover the screen at a whole-number pixel scale (320x200 at
  1280x800; a taller buffer in portrait), so mobile is not letterboxed.
- Art is drawn in code: laterite clay textures with roots, pick marks, damp patches and
  timber supports; sprites for the hands, pistol, crate, canteen and hanging roots; pixel fonts
  built from tables in `src/render/font.ts` (chunky proportional HUD face, typewriter with ink
  variation and struck words, handwriting) and a stencil crate logo in `src/render/display.ts`.

## Checks

```bash
npm test               # sim, save, map shape, look/pitch, font glyph tests
npm run verify:font    # rasterises the font and compares pixels back to the glyph table
npm run verify:browser # builds preview/, drives it in Chromium at 1280x800 and 390x844
npm run verify:traps    # stances, jump and the trap roster at 1280x800 and 390x844 (screenshots to /opt/cursor/artifacts)
npm run verify:gameplay # enemy in the beam, hatch/trapdoor, trap blast, game over -> title (+ reduced motion)
npm run verify:hands    # hands in every stance, fire and reach, plus trap readability in the beam
npm run verify:bench    # the top-down prop view with a real mouse and a finger: drawers, well crank, key and lock chains, mouse look after leaving (screenshots to /opt/cursor/artifacts)
npm run verify:doors    # walks to hatches, a trapdoor and a ceiling hatch on both levels, reads the prompt, opens them with a real E press, and springs each trap room
npm run verify:missions # title -> briefing -> descent -> mission HUDs -> complete screen, desktop + mobile
```

## Doors and trap rooms

Every door, hatch and trapdoor shows a prompt plate when you face it: `OPEN DOOR`, `OPEN TRAPDOOR`, `OPEN HATCH`, `CLIMB DOWN`, `LOCKED. NEED PRYING BAR`, `PRY DOOR OPEN`. A door in front of you beats furniture and pickups for E. No furniture may stand in or beside a doorway, and `npm test` flood-fills 240 mission runs (10 missions x 24 seeds) from the spawn, opening unlocked doors, fetching bars and keys, prying barred hatches and climbing trapdoors, and fails if any room, objective or the exit cannot be reached.

Zero to two dead-end chambers per run are rigged as trap rooms (`src/game/traproom.ts`, sites in `layout.ts`). A hidden iron plate clicks, three-quarters of a second later the door slams (bang, shake, noise, a line of text). There is always a way out, and the test models each one:

- slam and dig: the frame is jammed; about ten E presses dig it out, and every swing makes noise hunters can hear
- grate and gap: an iron grate drops; a draft hints after nine seconds, and shining the light along the walls shows a crawl gap behind rotten boards
- gas and pry: a grate drops and gas fills the room (a full health bar lasts about 45 seconds); mash E to pry it loose, progress settles back if you stop; doing nothing is fatal and you restart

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

## Level design

Two 56x40 levels are authored by hand in `src/game/layout.ts` (an ASCII-plan DSL: rooms, galleries,
squeezes, doors, props, items, traps and patrol routes) and built by `src/game/levels.ts`. Rooms are real
spaces with a purpose (entry shaft, sleeping bay, kitchen with a smoke trench to a vent chamber, water well,
shrine, rice store, drop room, cistern; below: aid station, radio room, officer quarters, conference room,
ammo store, cells, supply store). Missions seed the entry point, item and objective placement and which
patrols guard what. Each room name flashes on entry.

## Pickups, pack and melee

Items sit in the world and glint when the torch beam crosses them; a prompt appears when you are close
and E takes one with a short reach animation. Tab (or PACK) opens a small pack where each item can be
used: rounds, bandages, matches and batteries (torch time), knife, wire cutters, charges, bar and key,
and the mission items. The torch battery drains only while lit. Punching, stabbing, shoving and takedowns
are quiet (a pistol shot is loud) and use their own hand frames.

## Furniture: the top-down view

E on a prop (desk, crate, shelf, bunk, map table, kitchen table, pot, stove, radio, the wells, and the
chain pieces below) lets go of the mouse and opens a hand-drawn top-down close view of it, lit by your
torch (the circle follows the cursor; with the torch off you work by feel in a tiny glow). The cursor is a
hand. Everything is click and drag, or touch and drag:

- Slide drawers open, lift lids and plates, shove papers, straw, rags, jars, pillows and pot lids aside to
  uncover what is under them, drag an item (or a bowl of rice) to the PACK strip along the bottom edge to
  take it. Tap a document to read it, tap again to turn it over. Radios have a dial you turn in a circle
  and a battery hatch.
- Each prop type has its own layout, and what is in it and where varies with the mission seed.
- Esc, E or right-click backs out; the X in the corner works for touch. Pointer lock re-engages on the next
  click, the look accumulator is cleared on the way in and out, so the view never jumps.
- The world keeps running. Moving a drawer, a lid or a jar is heard by hunters nearby (the same noise
  system as everything else), an approaching hunter tints the screen edges red, and taking a hit throws you
  out of the view.
- Booby traps keep working: a wired lid, drawer or jar shows its thread in the view. Drag across the wire
  to clip it (silent with cutters, a bell without) before you pull the piece it is tied to; pull first and it goes
  off for half a normal blast.
- Rice pots and kitchen tables heal once; stoves hold warm ash and sometimes matches; map tables show a
  sketch of the level; radios can be tuned any number of times and the static carries.
- In `intel_docs` the orders may be in the officer's desk instead of the tin box, and in `hospital_intel`
  a ward shelf holds a set of papers; either counts toward the objective.

### Key and lock chains

Each run seeds two to four multi-step puzzles (from the mission seed, so they differ every run and repeat for
a given seed). Locked pieces show a keyhole or padlock, rattle when you try them, and open only for the right item
from your pack; there are no hint banners.

- Well key: crank a bucket down a well (drag in circles on the crank) to the water, wind it back, and a brass
  key rides up in it. Tap the lock with the key in your pack to open a locked desk drawer or a footlocker.
- Combination: a smudged supply memo (in a desk, crate, shelf or bunk, sometimes under other papers) gives
  three digits. Turn the three wheels of a strongbox below (drag up or down) to open it.
- Map and panel: a folded sketch marks a loose wall panel on one level. Slide the board and the cache is behind it.
- Radio digits: tune a radio to the middle station and a voice counts the digits for a strongbox on the lower level.
- Chains pay out extra batteries, bandages, ammo, wire cutters, matches, intel documents on the intel missions,
  and the iron key for the barred hatch on the POW mission. Notes you pick up can be read from the pack.

## Briefing voice

Every briefing line (40 clips across the ten missions) is voiced offline. Generated by `tools/tts/render.py`:

- Model: Kokoro-82M v1.0 (Apache-2.0), voice `am_onyx`, speed 0.9, via `kokoro` / `misaki` 0.9.4 (Apache-2.0).
  `espeak-ng` (GPL) is used only as a render-time phonemiser fallback; nothing of it ships.
- Post-processing: pitch down 100 cents, band-pass, compression, saturation, light room reverb, hiss and
  crackle, to sound like a bunker radio. Output is mono Ogg Vorbis, about 1 MB in total.
- The mouth flaps follow the clip's amplitude envelope (`BRIEF_VOICE.env` in `src/game/briefVoice.ts`).
- Caveat: the voice was produced and checked headlessly (durations, levels, envelopes), not listened to.
  Sample clips are attached to the pull request; please listen before you ship.
- Volume: `-` / `=` or the Sound widget; M or the widget mutes. The setting persists.

## Tools, signs, pits and hunters

- **Shovel.** Hold E on loose clay, a cave-in or a mound to dig. It is slow and it is loud. V swings it as a slow melee.
- **Brush.** Signs start caked in dirt. Hold E to brush one clean. The brush snaps after three signs; there are always more signs than brushes.
- **Signs.** Arrows toward the objective and the exit, and Vietnamese tunnel marks with a short translation.
- **Punji pits.** The only tell is a few off-colour leaf flecks on the floor. Crawl slowly, or probe with the shovel or knife, to find and disarm them. A pit never blocks the only way.
- **Hunters.** More patrols, a sleeper in side chambers who wakes on noise, and an ambusher under a lid in a spider hole.
- **Invisible-wall fix.** Collision now follows the drawn floor. A test walks every open tile and doorway.

## Switches, terrain, light and maps

- Start screen switches: LAYOUT (NORMAL or NON-EUCLID) and ENEMIES (ON or OFF). Off spawns no
  enemies and leaves every trap. In co-op the host picks both; they ride in the start message.
- Non-Euclid layout: up to two portal pairs per level join dead-end corridors. The cast is done
  in an unfolded plane (`castRay` in `sim.ts`, transforms in `portals.ts`), so a link is
  seamless, and walking through turns you with it. Only dead ends are joined and the real map
  is unchanged, so the level stays solvable (tested with `reachWithPortals`).
  Not drawn through a link: sprites and enemies.
- Digging: any wall that is not a door, border, trap room or exit can be dug with the shovel
  (hold E, about 8 s). Tap walls with E: HOLLOW means a side passage or sealed chamber. Odd soil
  texture marks some of them, and a few are decoys. Dig up (look up, hold E, level 1 only) to
  open a shaft to the surface; place a ladder and climb. Without a finished mission the run
  goes back down.
- Water: fill a canteen (3) or bucket (6) at a well with E, pour with T. Laterite walls and
  ceilings only give once wet. Wet tiles are drawn darker with a glint.
- Light: bulbs (+1) and the flashlight (+2) add beam level up to 4: brighter and farther. The
  BEAM bars show it.
- Maps: found in desks (partly filled), crafted from 4 parchment (fills as you walk) and
  combined in the CRAFT page. Hold N to read. A grease pencil (charcoal) lets you pencil marks;
  they stay on that sheet. Maps are per player and not synced.
- CRAFT page: 41 recipes, scrolling, all listed in the field manual. Everything that can be found
  can also be made (except the mission papers and paper scraps). Raw parts convert into each other at a
  loss, so making is dearer than finding: rope from vine, sticks from bamboo, scrap into wire, tin casing,
  blades and keys, powder from matches, glass from scrap and fuel. Long chains: a shovel is a steel blade
  (3 scrap + a grease pencil) + a haft (2 sticks + cloth) + rope; a flashlight is a tin casing + battery +
  glass + 2 wire. Scrap and rope lie about; blades, casings, powder and glass are scarce. Bulbs and
  flashlights fit the torch at once, so they are made but never carried.
- `?notut` in the URL skips the general's tutorial prompt (used by the browser tests).
- Co-op sync (same channel, same 15 Hz budget): wet tiles (`w`), shafts and ladders (`u`), dug
  generic walls (`g`), plus the existing pickups.

## Co-op (2 to 4 players)

The title screen offers SOLO, HOST CO-OP and JOIN CO-OP. The host gets a four character room code; joiners type it in. The host picks the mission and seed, and every client builds the same tunnel from it.

- The host runs the hunters and sends their positions. Guests send hits and noise. Doors, traps, dug walls, taken items, cleaned signs and mission progress are sent as small changes.
- Transport is Supabase Realtime **broadcast and presence only**. No tables, auth, functions or storage are used. Settings are in `src/net/config.ts`; channels are `tunnelrats:room:coop:<code>`.
- Each client sends at most 12 batches a second, positions quantized. Nothing is sent per frame.
- Nicknames are capitals, digits and spaces, 10 long at most. Ids are random per session. There is no chat and nothing is stored.
- A downed crawler can be revived by a teammate holding E for about three seconds. If everyone is down, the run ends.
- The room is left when the tab hides or closes. If the host leaves, the next player takes over the hunters.
- Solo never loads the network code and works offline.
- The host only runs hunters on its own level, so hunters on a level nobody on the host's side is standing in wait for them.

`npm run verify:coop` opens a room with two headless browsers against the shared project, walks both in, counts websocket frames, and closes everything.

### Co-op fix notes

A guest used to be dropped from the room a few seconds after the run started: the join-wait timer ran even after the start and closed the connection. The host then saw no teammate. `npm run verify:coop` now drives the whole flow (host, join by code, start, wait, crawl with the keys) against a production build and checks that each player sees the other's sprite on screen. Run it against the live site with `COOP_URL=https://erdtheturd.github.io/tunnel-rats/ node scripts/browser-coop.mjs`.
