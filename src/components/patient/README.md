# Patient models and clinical skin

## Patient model names

Patient models are named `PT_<group>_<number>`:

| Code | Patient | Examples |
|---|---|---|
| `AM` | Adult male | `PT_AM_1`, `PT_AM_2` |
| `AF` | Adult female | `PT_AF_1` |
| `C` | Child (sex not coded) | `PT_C_1` |

Each model is a GLB file at `public/patient/<ID>.glb`, for example `public/patient/PT_AF_1.glb`.

Number 0 is for test models (`PT_AM_0`). To try any model without changing a scenario, open the site with `?patient=PT_AM_0` in the address. The choice lasts until the browser tab closes, and `?patient=default` clears it.

A scenario chooses its model with `patientInfo.modelId`, for example `modelId: 'PT_AF_1'`. If a scenario sets no `modelId`, patients under 18 get `PT_C_1` and everyone else gets `PT_AM_1`. If the chosen file isn't there yet, the app tries `PT_AM_1`, then `PT_AM_0`, then the old `Patient.glb`, then the GitHub release copy. You can add the new models one at a time.

Helpers for this are in `patientModels.ts`: `parsePatientId`, `resolvePatientId` and `patientModelCandidates`.

### What a model needs

- A rigged humanoid with skin weights. These bone-naming schemes are recognised: MakeHuman, MetaHuman / Unreal, Mixamo and Rigify.
- Recognisable mesh or material names, such as `body`, `head`, `skin`, `teeth`, `tongue` and `eye`. Props, clothes, bedding, hair and lashes are left alone.
- A camera in the file, since `Patient3D` uses the GLB's own camera. This is only for models that don't have the PT bones.

The model needs no extra painting or export settings for the skin signs.

## Animations (`animation/`)

Every patient whose bones have the same names as `PT_AM_0` gets all the animations. Nothing has to be animated, exported or set up for a new patient: add the GLB and it works. The model doesn't need its own clips, camera or `breath` shape key, and hospital shorts are added automatically.

To see an animation without playing a case, open the site with `?preview=animations`. Add `&patient=PT_AF_1` to check another patient.

| File | What it holds |
|---|---|
| `public/patient/animations/PT_clips.glb` | Patient clips on the PT bones: blink, head tilt, sniffing position, going limp, fasciculations, shock, seizure and more |
| `public/props/OR_props.glb` | Equipment, gloved hands and their clips |
| `animation/sequences.ts` | What happens in what order for each action, and which camera view it uses. Change timing here |
| `animation/breathing.ts` | When and how the chest moves |
| `animation/ORStage.ts` | Runs the sequences, hoses, ventilator bellows and camera |
| `animation/PatientBody.ts` | Runs the patient's clips, breathing and chest compressions |

The clips are played as changes from the rest pose, so they fit bodies and faces of any size, and several can run at once. Equipment is placed on each patient from the position of the bones and skin (`animation/ptRig.ts`).

### Changing a movement

Either edit the numbers in `tools/animations/` and rebuild:

```sh
node tools/animations/build-patient-clips.mjs
node tools/animations/build-props.mjs
```

or open the GLB in Blender, edit the action, and export it over the same file as glTF Binary with Animation Mode set to Actions. Keep the object, bone and action names. Rebuilding replaces Blender edits, so choose one way for each file.

## Clinical skin (`clinicalSkin.ts`)

The skin shows these signs, each on a scale from 0 to 1. Every sign fades in over its own time:

| Sign | Where it shows | Fade time (63%) |
|---|---|---|
| `cyanosisCentral` | Lips (with a faint ring around the mouth), tongue, gums | 3 s |
| `cyanosisPeripheral` | Fingertips and nail beds, toes, ears, nose tip | 5 s |
| `pallor` | Whole skin, strongest on the face and lips; slightly on the sclera | 3 s |
| `flushing` | Face, neck, upper chest | 2.5 s |
| `jaundice` | Whole skin and the sclera (scleral icterus) | 30 s |
| `mottling` | Starts at the knees and spreads outward: 0.2 ≈ knees, 0.5 ≈ mid-thigh, 0.85 ≈ groin, 1 = beyond (the mottling score) | 8 s |
| `diaphoresis` | Wet sheen with beads of sweat, most on the face and chest | 6 s |

### How it works

- **Regions come from the rig.** A vertex moved by a lip bone is part of the lips, and one moved by a distal finger bone is a fingertip. Mottling uses each vertex's distance from the knee joints.
- **Lips are found by colour.** The module measures this model's normal skin redness and treats clearly redder texels around the mouth as lip. This works for any skin tone.
- **Teeth and irises stay their own colour.** Teeth stay white because only red texels count as gum. On the eyes, only the pale sclera is tinted.

### Rigs without lip or finger bones

Mixamo faces, for example, have no lip bones. For these, add a vertex attribute named `_CLINICAL_MASK` (VEC4) to the GLB. Its four channels are central cyanosis, peripheral cyanosis, flush zone and mottling progression. When this attribute is present, the module uses it instead of the bone-derived mask.

### Using it

OR.sim (React Three Fiber), as in `Patient3D.tsx`:

```tsx
useClinicalSkin(gltf.scene, clinicalSkinFromPatient(patientState));
```

Plain three.js, in any website:

```ts
const skin = installClinicalSkin(gltf.scene);
skin.setTarget({ cyanosisCentral: 0.8, cyanosisPeripheral: 0.6, diaphoresis: 1 });
// every frame:
skin.update(deltaSeconds);
// on teardown (restores the original materials):
skin.dispose();
```

### From physiology to signs

`clinicalSkinFromPatient(state, extras)` maps OR.sim's `PatientState` to signs:

- **Central cyanosis** uses the engine's `cyanosis` value. If you pass `{ hb }` (in g/dL), it is computed from deoxygenated haemoglobin instead (`cyanosisFromSaturation`). Cyanosis becomes visible at about 3 g/dL of arterial deoxy-Hb, which is around SpO2 80% at Hb 15. An anaemic patient (Hb 8) stays pink even at SpO2 70%.
- **Peripheral cyanosis and mottling** follow low flow and vasoconstriction (low MAP, low CO, high SVR) and cold (temperature below 35.5 °C).
- **Flushing** comes from the engine value, plus fever above 38.3 °C.
- **Jaundice** comes from `{ bilirubin }` (mg/dL, visible from about 2.5) or a direct `{ jaundice }` value.
- **Cardiac arrest** gives a grey-blue, mottled, pale patient.
