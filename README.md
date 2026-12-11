# Ascension Arena

A free 3D arena fighting game for **mobile browsers**, inspired by flashy, flight-heavy anime arena fighters.
Two "body-kun" style mannequins fight across a canyon arena. They fly, rush each other down, trade ki blasts, vanish out of combos and **ascend through power levels**.

**▶ Play: https://ty-robb.github.io/ascension-arena/** (best in landscape, and you can add it to your home screen for fullscreen)

![Ascending on mobile](docs/mobile-ascend.png)

| Knockback | Super beam |
|---|---|
| ![Knockback](docs/knockback.png) | ![Beam](docs/beam.png) |

## Features

- **Free flight**: take off at any time, fight at any altitude, land on top of the rock mesas.
- **Ascension levels**: charge ki, then ASCEND through *Ascended I → II → III*. Each level is faster and hits harder, and gives you a new aura colour, glowing seam lines and crackling sparks. Ascended forms slowly drain ki. Run dry and you drop a level.
- **Lock-on combat**: a 5-hit melee string with a launcher finisher. Attacking from range auto-rushes the opponent.
- **Ki blasts** (homing), a **super beam** (40 ki), **guard**, **dash** with i-frames, and **vanish** (dash while being hit, 25 ki) to teleport behind your attacker.
- **CPU opponent** on Easy, Normal or Hard. Matches are best of 3 rounds with a 99-second timer.
- **Touch controls** (floating joystick and a button cluster) plus keyboard controls on desktop.
- No build step and no install. Built with plain ES modules and [three.js](https://threejs.org), loaded from a CDN. The sound effects are synthesized in code.

## Controls

| Action | Touch | Keyboard |
|---|---|---|
| Move (relative to the opponent) | Left stick | W A S D |
| Fly up / down | ▲ / ▼ | Space / C |
| Melee combo (rushes in if far) | ATK ×5 | J |
| Ki blast | KI | K |
| Dash · **Vanish** while hit (25 ki) | DASH | L / Shift |
| Guard (hold) | GUARD | H |
| Charge ki (hold) | CHARGE | U |
| Ascend a level (50 ki) | ASCEND | O |
| Super beam (40 ki) | SUPER | I |
| Pause | II | Esc |

## Run locally

Any static file server works:

```bash
npx http-server -p 8080 -c-1 .
# or
python -m http.server 8080
```

Then open http://localhost:8080. To play on your phone, open `http://<your-pc-ip>:8080` on the same Wi-Fi network.

URL flags: `?autostart=1&difficulty=hard` skips the menu. `?low` lowers the graphics settings. `?procedural` ignores any custom model. `?model=path.glb` loads a custom model.

## The mannequin, Blockbench and Meshy

The fighters are built procedurally from [`src/rig.js`](src/rig.js). That file defines one bone per joint (hips, spine, chest, neck, head, and the arms and legs). Each body segment is a gray shape with black seam lines, like the classic body-kun drawing figure. Every animation is a procedural key pose in [`src/poses.js`](src/poses.js), so the game needs no animation files.

The same rig is exported as a **Blockbench project**: [`models/mannequin.bbmodel`](models/mannequin.bbmodel). It has one group per bone, and every game pose is included as a Blockbench animation. You can open it in Blockbench and remodel the character, for example with the **Meshy** AI plugin. Then export a `.glb` and the game will use your model instead of the built-in one.

See **[docs/BLOCKBENCH_MESHY.md](docs/BLOCKBENCH_MESHY.md)** for the step-by-step workflow.

Regenerate the `.bbmodel` after editing the rig or poses:

```bash
node tools/generate-bbmodel.mjs
```

## Project layout

```
index.html              page, HUD, touch controls, menus
css/style.css           UI styling (mobile first, safe-area aware)
src/main.js             game loop, camera, rounds, HUD
src/fighter.js          mannequin builder, fighter state machine, combat, flight, ascension
src/poses.js            procedural animation poses (shared with the Blockbench exporter)
src/rig.js              bone hierarchy and body proportions (shared with the Blockbench exporter)
src/effects.js          particles, ki blasts, beams, shockwaves
src/ai.js               CPU opponent
src/arena.js            terrain, rock mesas, sky, lighting
src/input.js            joystick, buttons, keyboard
src/sfx.js              synthesized sound effects
tools/generate-bbmodel.mjs  writes models/mannequin.bbmodel
assets/config.json      set "fighterModel" to use a custom .glb
```

## License

MIT. See [LICENSE](LICENSE). This is an original fan-made game and is not affiliated with any commercial franchise.
