# Modelling and animating the fighters with Blockbench + Meshy

The game animates the fighter **by bone name**. Any model works as long as it has groups named like the rig in [`src/rig.js`](../src/rig.js) and its pivots sit at the joints. The procedural poses then drive it, so you don't need to bake any animation clips.

```
hips
├── spine
│   └── chest
│       ├── neck
│       │   └── head
│       ├── upper_arm_l ── forearm_l ── hand_l
│       └── upper_arm_r ── forearm_r ── hand_r
├── thigh_l ── shin_l ── foot_l
└── thigh_r ── shin_r ── foot_r
```

The character faces **+Z** (south in Blockbench). `_l` is the character's left side (+X). The rest pose is standing straight with the arms hanging down.

## 1. Open the starter rig

1. Install [Blockbench](https://www.blockbench.net) (desktop or web).
2. **File → Open Model** → `models/mannequin.bbmodel`.
   You get a blocky mannequin, about 1.8 m tall (29 Blockbench units), with all the bones already in place.
3. Switch to the **Animate** tab to preview every pose the game uses: `idle`, `run`, `fly`, `punch_l`, `kick_r`, `beam_fire`, `transform` and the rest.

## 2. Generate parts with Meshy

[Meshy](https://www.meshy.ai) generates 3D models from text or an image.

**Option A: the Meshy plugin inside Blockbench**
1. **File → Plugins**, search for **Meshy** and install it. You need a Meshy account and API key.
2. Generate each body part from a prompt or a reference image (use your own photo or drawing of a posable figure). For example: *"smooth gray plastic mannequin forearm, black seam lines, low poly"*.
3. The generated mesh is added to your project.

**Option B: the Meshy website**
1. Generate the model on meshy.ai and download it as **OBJ** or **GLB**.
2. In Blockbench, **File → Import → OBJ** (or drag the file in).

### Put the pieces on the bones

A model that comes out as one solid mesh can't bend at the joints. Split it so each body segment is its own mesh. Use Meshy's per-part generation, or cut the mesh in Blockbench's Edit mode. Then:

1. Drag each piece into the matching group in the Outliner (for example the forearm mesh into `forearm_l`).
2. Delete the placeholder cube in that group (named `*_mesh`).
3. **Don't rename the groups or move their pivot points.** The pivots are the joints.

## 3. (Optional) Tweak the animations

The `.bbmodel` animations are a preview of [`src/poses.js`](../src/poses.js). The game uses the poses in that file. To change how a move looks in game, edit `src/poses.js`. The values are radians, X swings a limb forward and back, and Z raises it sideways. Then run `node tools/generate-bbmodel.mjs` to refresh the Blockbench preview.

## 4. Export and use it in the game

1. **File → Export → Export glTF Model**. Choose `.glb` and keep the default scale (Blockbench converts 16 units to 1 metre).
2. Save it as `assets/fighter.glb`.
3. Edit `assets/config.json`:
   ```json
   { "fighterModel": "assets/fighter.glb" }
   ```
4. Reload the game. Both fighters use your model, and the rival is tinted darker. If a bone name is missing, the browser console says which one, and the game falls back to the built-in mannequin.

You can also test a model without editing the config: `index.html?model=assets/fighter.glb`.

### Tips

- Keep each piece under about 5k triangles so phones stay at 60 fps. Meshy's *low poly* option and Blockbench's mesh tools both help.
- The glowing seam lines of the ascended forms only exist on the built-in mannequin. Custom models still get the aura, sparks and shockwaves.
- Add `?procedural` to the URL to compare against the built-in mannequin.
