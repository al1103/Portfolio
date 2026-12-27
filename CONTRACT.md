# Build contract — koi pond portfolio

Static site, no build step. Files:

```
index.html      (DONE — do not edit)
css/site.css    (owner: CSS agent)
js/scene.js     (owner: SCENE agent)   ES module, Three.js r169 via importmap
js/page.js      (owner: PAGE agent)    ES module
assets/*.glb    (owner: BLENDER agent)
```

Three.js is loaded via an import map already in index.html:
`import * as THREE from 'three'` and `import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js'`.

## Design tokens (must match exactly — declared in css/site.css :root)

```
--encre:#0a0a0a            ink / text
--papier:#fff              paper / background
--papier-voile:#f0f0f1f5   dialog veil
--filet:rgba(10,10,10,.15) hairlines
--pigment-koi:#b01e1e      the one red koi
--marge:6vw  --marge-droite:12vw
--gouttiere:clamp(24px,3vw,48px)
--colonne:25vw   --ligne-titre:60vw
--f-titre:"Pathway Extreme",Helvetica,Arial,sans-serif   weight 900, UPPERCASE,
         line-height .85, letter-spacing -.01em
--t-titre:max(42px,8.75vw)
--t-phrase:calc(var(--t-titre)*.75)      <- .titre.phrase (the big headlines)
--t-sous-titre:max(24px,calc(var(--t-phrase)*.5))
--t-lien:18px  --t-label:11px  --t-bouton:14px  --t-texte:16px
--f-texte:Inter,Arial,sans-serif
--goutte:0 50% 50% 50%     the water-drop border-radius (used with rotate(45deg))
--logo:88px --coin:50px --coin-marge:20px
--decor-m:1.25             mobile decor scale
```
body cursor is `crosshair`. Page is white, type is ink, 3D canvas sits behind.

## Layout primitives used by index.html

- `.ecran` — a scroll chapter. `min-height:var(--duree,125vh)`, `position:relative`.
  On `max-width:760px` it uses `--duree-m` when set.
- `.bloc` — absolutely positioned text block inside an `.ecran`:
  `left:var(--x,var(--marge)); top:var(--y,12vh); max-width:var(--l,var(--ligne-titre))`,
  `display:grid; gap:var(--gouttiere); justify-items:start`.
  Modifiers `.droite` (anchor right, text-align right), `.bas` (anchor bottom via --y),
  `.centre` (centred, width:max-content).
  Mobile overrides read `--x-m`, `--y-m`, `--l-m` with the desktop var as fallback.
- `.serre` — tight grid, `gap:calc(var(--gouttiere)/3)`.
- `.texte` — `width:var(--colonne)`, Inter 16/1.6. Inside `.bloc` it gets
  `margin-top:var(--ecart,0)` (mobile `--ecart-m`).
- `.titre` — the uppercase display face. `.phrase` and `.sous-titre` size modifiers.
- `.label` — 11px Inter, letter-spacing .14em, uppercase, opacity .55.
- `.lien` — uppercase Pathway 18px button/anchor, no underline;
  on hover it inverts: `background:var(--encre); color:var(--papier)`.
- `.bouton` — solid ink pill, 12px 20px, Inter 500 14px uppercase, white text.
- `.mot` — inline underlined text button.
- `.liens` — flex, wrap, centred, gap --gouttiere.
- `.decor` — invisible absolutely-positioned rectangle that tells the 3D scene where to
  put a prop: `left:var(--x,0); top:var(--y,0); width:var(--l,30vw)`, `.droite` anchors right.
  Mobile: `--x-m/--y-m/--l-m`, else `calc(var(--l)*var(--decor-m))`. `pointer-events:none`.
- `.zone` — full-width band, `top:var(--y,0); height:var(--h,100%)` (mobile `--h-m`).
- `.cle` — zero-size scroll keyframe marker at `top:var(--y,0)`.
- `.cta-scroll` / `.cta-goutte` — "scroll to swim" cue: a 1px 48px ink line with a
  5x10px drop falling down it on a 2.2s infinite loop.
- `.pastille` — round-drop button: square, `border-radius:var(--goutte)` + `rotate(45deg)`
  on a `::before`, ink fill, white text, counter-rotated content. `.pastille-dl` sits at
  `right:10vw; top:80vh`, size clamp(96px,8vw,128px), scales to 1.1 on hover.
- `.terre` / `.roue-scene` (sticky 100vh) / `.roue` (visually hidden ol) / `.roue-tout`.
- `header` holds `.logo-nh` (fixed top-left), `.bouton-son` + `.bouton-dl` (fixed top-right,
  dl one slot to the left of son), `.menu-bouton` (mobile only) and `.reperes` (fixed right,
  vertically centred column of drop-shaped dots; each dot reveals its `.bouton` label on
  hover to its left; `[aria-current]` dot scales 1.7 and goes opaque).
- `dialog.about` — full-screen veil, `opacity` transition with `allow-discrete`,
  `::backdrop{background:none}`, body `.about-corps` centred grid; `.about .texte`
  is `width:calc(2*var(--colonne)); max-width:620px`. `.croix` close button fixed top-right,
  two 26x2 bars crossed. `.liste` variant holds `.index` (ol): rows are
  `grid-template-columns:2fr 1fr 1.5fr` with 1px `--filet` borders; hovering one row
  fades the others to .3 opacity.
- `.cookies` — fixed bottom-left panel, white, width 50vw (mobile min(340px,...)).
- Intro: `html.entree` hides page content; `.entree-goutte` is a 30px ink drop fixed at
  50%/25% using `--goutte` + rotate(45deg), scaled by `--pret` (0..1);
  `.entree-chiffre` shows the percentage under it.
  `html.entree-chute` drops it to 55% and shrinks it (duration from `--chute`).
  `html.entree-fin` fades the page in.
- Mobile (<=760px): `.reperes` becomes a full-screen ink panel revealed by `.menu-bouton`
  (`html.menu-ouvert`), labels become big Pathway text in white, staggered in.
  `.bouton-dl` and `.pastille-dl` are hidden.
- `html.sans-webgl` fallback: hide `#scene`, `.decor`, `.zone`, `.cta-scroll`, `.pastille-dl`,
  `.bouton-son`, `.reperes`, `.menu-bouton` and empty `.ecran`; make `.ecran` static flow
  (`min-height:0; padding:12vh var(--marge)`), `.bloc` static, and reveal `.roue`/`.roue-tout`
  as a normal list. Must stay readable with no canvas at all.
- Respect `@media (prefers-reduced-motion:reduce)` everywhere.

## js/scene.js — public API (SCENE agent owns, PAGE agent consumes)

Exports nothing; assigns `window.Scene`:

```js
window.Scene = {
  // Called once by page.js. Resolves when the first frame is on screen.
  init({ canvas, onProgress }) -> Promise<void>   // onProgress(p) p in 0..1
  setState(state)        // absolute, already-interpolated values (see keys below)
  setDecors(list)        // [{kind, level, flip, x, y, w, h}] in CSS px, viewport space
  setPointer(x, y)       // viewport px, or (null,null) when the pointer leaves
  splash(x, y, force)    // viewport px — a drop hits the water
  setSound(on)           // bool — WebAudio ambience, must only start from a user gesture
  snapshot()             // -> dataURL of the current frame at 2x
  supported              // bool, false when WebGL is unavailable
}
```

`setState` keys, all numbers, all already lerped by page.js:

| key | range | meaning |
|---|---|---|
| foule | 0..1 | size of the school (0 = a handful, 1 = a crowd) |
| pigment | 0..1 | the lead koi turns from ink to `--pigment-koi` |
| taille | 0..1 | scale of the lead koi |
| petits | 0..1 | scale of the rest of the school |
| ombre | 0..1 | opacity of the shadows cast on the pond floor |
| prof | 0..1 | shadow offset — how far the koi float above the floor |
| refraction | 0..1 | strength of the water distortion |
| curio | 0..1 | how strongly the koi are drawn to the pointer |
| cortege | 0..1 | the school falls into a line behind the lead koi |
| chute | 0..1 | the waterfall chapter: koi swim upward against the current |
| ciel | 0..1 | the sky chapter: camera lifts, clouds, water fades out |
| meta | 0..1 | metamorphosis — the koi lengthen and grow trailing fins |
| pluie | 0..1 | rain falling on the pond, each drop ringing the surface |

`setDecors` kinds, taken from `data-img` in index.html:
`rocher`, `rocher-2`, `nenuphar`, `bambou`, `chute`, `nuage`.
`level` is `"dessous"` (under the koi) or `"dessus"` (over them); `flip` mirrors it.

## assets — BLENDER agent owns

Low-poly stylised models, Y-up, metres, origin centred on the footprint,
exported as **glTF-Binary (.glb)**, each under ~250 KB:

- `assets/koi.glb` — a koi ~1.0 long on **+Z**, nose at +Z, tail at -Z, flat on XZ.
  Single mesh named `koi`, so a vertex shader can bend it along Z.
- `assets/nenuphar.glb` — lotus pad(s), radius ~0.5, lying in XZ.
- `assets/rocher.glb` — a rock cluster, ~1 wide.
- `assets/bambou.glb` — a bamboo stalk with leaves, ~2 tall on +Y.

Materials: plain, untextured, light grey — scene.js overrides them with its own
ink material. Keep vertex counts low (koi under ~1500 tris). No animation data needed.
If Blender cannot produce a file, scene.js must fall back to procedural geometry.
