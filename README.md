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
| Move | WASD / arrows | Left stick |
| Look | Mouse (click to lock) | Drag on right side / LOOK |
| Flashlight | F | LIGHT |
| Clip tripwire | E (when noticed, close) | — |
| Pistol | R / Ctrl | FIRE |
| Mute | M | — |
| Start / return | Enter / click | Tap |

## First playable

- Title screen and one handcrafted tunnel: entrance, branch, tripwire, listen cue, exit
- Low-res pixel raycast view, procedural clay textures, Web Audio ambience
- localStorage save with backup key (never wipes unknown schema versions)

Multiplayer / Supabase are out of scope for this pass.
