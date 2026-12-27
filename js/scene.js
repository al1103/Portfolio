/* ============================================================================
   js/scene.js — the koi pond
   ----------------------------------------------------------------------------
   A sumi-e ink pond rendered with Three.js r169 behind the page.

   The whole frame is meant to read as wet ink on washi paper: black ink
   (#0a0a0a), near-white paper, and exactly one other colour in the entire
   site — the vermilion (#b01e1e) of the single red koi.

   ── the pipeline ──────────────────────────────────────────────────────────

     0  TRAIL     ping-pong, 512²   the koi stamp diluted ink into a top-down
                                    map that fades; this is their wake.
     1  SOUS      full res          everything *under* the water, on white
                                    paper: caustics, shadows, the ink wake,
                                    sunken rocks, the vermilion bleed, the koi.
     2  EAU       full res          a full-screen quad that samples SOUS
                                    through the water surface. The gradient of
                                    the wave height displaces the lookup, so
                                    the fish genuinely break up in the ripples.
                                    Then the floating things are drawn on top:
                                    lily pads, bamboo, rain, the falls, mist.
     3  PAPIER    to the canvas     the sumi-e pass: paper fibre, edge
                                    darkening where ink meets paper, and a warm
                                    grey sheet instead of a pure white one.

   (The painter's seal lives in the type layer, in css/site.css, beside the
   footer signature — a hanko is a signature, and it has to survive the
   sans-webgl fallback, where this canvas does not exist at all.)

   Ink layers are painted in order (depth test off, sorted by renderOrder) the
   way a brush stacks washes — never z-fought.

   Public API — see CONTRACT.md. We export nothing and assign window.Scene.
   ========================================================================== */

import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';

/* We pick every colour by eye in sRGB and write it straight to the framebuffer,
   so turn the automatic linear workflow off. What you type is what you see. */
THREE.ColorManagement.enabled = false;

/* ── the entire palette ─────────────────────────────────────────────────── */

const ENCRE = [0.039, 0.039, 0.039];       // --encre   #0a0a0a
const PIGMENT = [0.690, 0.118, 0.118];     // --pigment-koi #b01e1e
const PAPIER = 0xffffff;                   // clear colour; the post pass tints

const MAX_KOI = 26;                        // hard cap on the school
const RINGS = 6;                           // splash ripple slots in the shader
const GOUTTES = 240;                       // rain streaks
const BRUMES = 150;                        // mist particles at the falls
const TRAIL_R = 15;                        // half-size of the wake map, world
const SOL = -1.35;                         // the pond floor

/* ── module state ───────────────────────────────────────────────────────── */

let supported = true;
let started = false;
let canvas, renderer, camera, clock;
let sceneSous, sceneSur;
let rtSous = null, rtMain = null;
let trailA = null, trailB = null, trailSize = 512;
let quadEau, matEau;
let quadPost, matPost;
let quadFade, matFade;
let stamps = null;
let camTrail;
let cssW = 1, cssH = 1, prWanted = 1, prNow = 4;

const reducedMotion = (typeof matchMedia === 'function')
  ? matchMedia('(prefers-reduced-motion:reduce)')
  : { matches: false };

/* `etat` is what page.js hands us (absolute, per frame).
   `doux` is our own damped copy — page.js already lerps, but a jump to a new
   chapter, a resize or a first frame must never pop. */
const etat = {
  foule: 0, pigment: 0, taille: 0.5, petits: 0.5, ombre: 0.2, prof: 0.08,
  refraction: 0.2, curio: 0, cortege: 0, chute: 0, ciel: 0, meta: 0, pluie: 0
};
const doux = Object.assign({}, etat);

let temps = 0;
const souris = { actif: false, x: 0, z: 0 };

/* reusable scratch — never allocate inside the frame loop */
const _v3 = new THREE.Vector3();
const _v3b = new THREE.Vector3();
const _dir = new THREE.Vector3();
const _m4 = new THREE.Matrix4();
const _q = new THREE.Quaternion();
const _e = new THREE.Euler();
const _s = new THREE.Vector3();
const _t1 = new THREE.Vector3();
const _t2 = new THREE.Vector3();
const _haut = new THREE.Vector3();   // the camera's up axis, in world space

/* ── WebGL support probe ────────────────────────────────────────────────── */

try {
  const probe = document.createElement('canvas');
  const gl = probe.getContext('webgl2') || probe.getContext('webgl');
  supported = !!gl;
  if (gl && gl.getExtension) {
    const lose = gl.getExtension('WEBGL_lose_context');
    if (lose) lose.loseContext();
  }
} catch (err) {
  supported = false;
}

/* ============================================================================
   1 · shared shader snippets
   ========================================================================== */

const BRUIT = /* glsl */`
  float hash21(vec2 p) {
    p = fract(p * vec2(123.34, 456.21));
    p += dot(p, p + 45.32);
    return fract(p.x * p.y);
  }
  float bruit(vec2 p) {
    vec2 i = floor(p), f = fract(p);
    f = f * f * (3.0 - 2.0 * f);
    return mix(mix(hash21(i), hash21(i + vec2(1.0, 0.0)), f.x),
               mix(hash21(i + vec2(0.0, 1.0)), hash21(i + vec2(1.0, 1.0)), f.x), f.y);
  }
  float lum(vec3 c) { return dot(c, vec3(0.299, 0.587, 0.114)); }
`;

/* a vertex shader that puts a 2x2 plane straight into clip space */
const PLEIN_VERT = /* glsl */`
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = vec4(position.xy, 0.0, 1.0);
  }
`;

/* ============================================================================
   2 · the water
   ----------------------------------------------------------------------------
   For every pixel we rebuild the camera ray, intersect it with the water plane
   and evaluate a height field there. The screen-space gradient of that height
   is the surface normal projected onto the screen — displacing the lookup into
   the SOUS texture by it is a true refraction of what is under the water.
   ========================================================================== */

const EAU_FRAG = /* glsl */`
  precision highp float;

  varying vec2 vUv;

  uniform sampler2D uScene;
  uniform vec3  uCam;
  uniform mat4  uInvVP;
  uniform vec2  uRes;
  uniform float uTime;
  uniform float uRefraction;
  uniform float uCiel;
  uniform float uPluie;
  uniform float uCalme;
  uniform vec3  uInk;
  uniform vec4  uRings[RINGS];

  ${BRUIT}

  /* one expanding ring: a damped cosine riding a gaussian that travels out */
  float ringAt(vec2 p, vec2 c, float age, float force) {
    if (force <= 0.0 || age < 0.0 || age > 7.0) return 0.0;
    float d = distance(p, c);
    float r = age * 1.75;
    float env = exp(-(d - r) * (d - r) * 5.0) * exp(-age * 0.85);
    return cos((d - r) * 9.0) * env * force;
  }

  /* the resting swell of the pond */
  float houle(vec2 p) {
    float t = uTime;
    float h = 0.0;
    h += sin(p.x * 1.70 + t * 0.55) * 0.30;
    h += sin(p.y * 1.27 - t * 0.41) * 0.26;
    h += sin((p.x + p.y) * 0.91 + t * 0.30) * 0.22;
    h += sin((p.x - p.y * 1.4) * 2.60 - t * 0.78) * 0.11;
    h += sin((p.x * 0.6 + p.y * 0.3) * 4.10 + t * 1.15) * 0.05;
    return h * 0.26;
  }

  /* rain: one ring per cell of a coarse lattice, each on its own clock */
  float pluieRings(vec2 p) {
    if (uPluie <= 0.002) return 0.0;
    float sum = 0.0;
    vec2 cell = floor(p * 0.5);
    for (int i = 0; i < 2; i++) {
      for (int j = 0; j < 2; j++) {
        vec2 c = cell + vec2(float(i), float(j));
        float h1 = hash21(c);
        float h2 = hash21(c + 17.13);
        vec2 pos = (c + vec2(h1, h2)) * 2.0;
        float periode = 2.4;
        float age = fract((uTime * uCalme + h2 * 9.0) / periode) * periode;
        sum += ringAt(p, pos, age, 0.8 * uPluie);
      }
    }
    return sum;
  }

  void main() {
    vec2 ndc = vUv * 2.0 - 1.0;
    vec4 far = uInvVP * vec4(ndc, 1.0, 1.0);
    vec3 dir = normalize(far.xyz / far.w - uCam);

    float h = 0.0;
    float proche = 0.0;

    if (dir.y < -0.004) {
      float t = -uCam.y / dir.y;
      if (t > 0.0 && t < 260.0) {
        vec2 wp = uCam.xz + dir.xz * t;
        h = houle(wp) + pluieRings(wp);
        for (int i = 0; i < RINGS; i++) {
          h += ringAt(wp, uRings[i].xy, uTime - uRings[i].z, uRings[i].w);
        }
        /* far away the ripples alias into noise — calm them down */
        proche = 1.0 - smoothstep(34.0, 150.0, t);
        h *= proche;
      }
    }

    h *= (1.0 - uCiel);

    /* the screen-space slope of the height field IS the lens of the water */
    vec2 g = vec2(dFdx(h), dFdy(h));
    vec2 off = g * (2600.0 * uRefraction) / uRes;
    off = clamp(off, vec2(-0.055), vec2(0.055));

    vec3 col = texture2D(uScene, vUv + off).rgb;

    /* ink only on the crests: the brush ring of a drop, nothing more */
    float crete = clamp(abs(h) * 1.75, 0.0, 1.0);
    col = mix(col, uInk, crete * 0.085 * (1.0 - uCiel));
    /* and a paper-white glint on the far side of each wave */
    col = mix(col, vec3(1.0), clamp(-h * 0.9, 0.0, 1.0) * 0.13 * (1.0 - uCiel));

    gl_FragColor = vec4(col, 1.0);
  }
`;

/* ============================================================================
   3 · ink — koi, rocks, bamboo, the dragon's trailing fins
   ----------------------------------------------------------------------------
   The vertex half carries the swimming bend and the metamorphosis; the
   fragment half is nōtan — ink dilutes with depth, so a koi near the surface
   is dark and crisp and one below is pale, soft-edged and low contrast.
   ========================================================================== */

const ENCRE_VERT = /* glsl */`
  attribute float aPhase;    // per instance: where this koi is in its stroke
  attribute float aVitesse;  // per instance: how fast it beats its tail
  attribute float aInk;      // per instance: 0 = ink, 1 = vermilion
  attribute float aMeta;     // per instance: 0 = koi, 1 = dragon
  attribute float aFade;     // per instance: opacity (0 = not in the school)
  attribute vec3  aMorph;    // per vertex: the glTF dragon morph-target delta

  varying float vT;          // 0 at the nose, 1 at the tail (and beyond)
  varying float vInk;
  varying float vFade;
  varying float vMeta;
  varying float vProf;       // how deep under the surface, 0..1
  varying vec3  vN;
  varying vec3  vV;
  varying vec3  vWorld;

  uniform float uTime;
  uniform float uFreq;
  uniform float uNage;       // global swim amplitude (0 when motion is reduced)
  uniform float uTLen;       // length used to normalise vT
  uniform float uMorphOn;    // 1 when assets/koi.glb gave us a real morph target

  void main() {
    vec3 p = position;
    vec3 n = normal;

    float meta = aMeta;

    /* t runs 0 at the nose (+Z) to 1 at the tail (-Z) */
    float t = clamp((0.5 - p.z) / uTLen, 0.0, 1.0);

    /* ── metamorphosis ──────────────────────────────────────────────────
       If the model shipped a dragon blend shape we ride it. If it did not,
       we do the same job here: lengthen the body, thin it toward the tail. */
    p += aMorph * meta;
    float proc = (1.0 - uMorphOn) * meta;
    p.z -= proc * 0.85 * t * t;
    p.x *= 1.0 - 0.28 * proc * t;
    p.y *= 1.0 - 0.22 * proc * t;

    /* ── the travelling wave: amplitude rises toward the tail ──────────── */
    float ph  = p.z * uFreq - (uTime * aVitesse + aPhase);
    float amp = (0.035 + 0.21 * t * t) * (1.0 + meta * 0.7) * uNage;
    p.x += amp * sin(ph);

    /* rotate the normal by the slope of the bend (cheap but convincing) */
    float slope = amp * uFreq * cos(ph);
    n = normalize(vec3(n.x - slope * n.z, n.y, n.z + slope * n.x));

    mat3 im = mat3(1.0);
    vec4 mv = vec4(p, 1.0);
    #ifdef USE_INSTANCING
      mv = instanceMatrix * mv;
      im = mat3(instanceMatrix);
    #endif

    vec4 wp = modelMatrix * mv;
    vN = normalize(mat3(modelMatrix) * im * n);
    vV = cameraPosition - wp.xyz;

    vT = t;
    vInk = aInk;
    vFade = aFade;
    vMeta = meta;
    vProf = clamp(-wp.y / 1.15, 0.0, 1.0);
    vWorld = wp.xyz;

    gl_Position = projectionMatrix * viewMatrix * wp;
  }
`;

const ENCRE_FRAG = /* glsl */`
  precision highp float;

  varying float vT;
  varying float vInk;
  varying float vFade;
  varying float vMeta;
  varying float vProf;
  varying vec3  vN;
  varying vec3  vV;
  varying vec3  vWorld;

  uniform vec3  uInk;
  uniform vec3  uRouge;
  uniform float uOpacite;
  uniform float uRim;
  uniform float uDensTete;
  uniform float uDensQueue;
  uniform float uMetaOnly;
  uniform float uDilue;      // 1 = this layer dilutes with depth (the koi)
  uniform float uExpo;       // how tightly the contour hugs the silhouette
  uniform float uSec;        // 1 = a prop: a flat wash, painted not lit

  ${BRUIT}

  void main() {

    /* ══ props ══════════════════════════════════════════════════════════
       A rock in a sumi-e is a SHAPE. It is not a lit solid, and nothing in
       it is shaded by a surface normal — which is the whole point, because
       a low-poly model's normals are exactly what makes it read as an
       untextured game asset. So we throw the normal away entirely and paint
       the silhouette: one flat wash, heavier where the shape meets the
       water, broken up by the tooth of the paper.

       It is composited with a MIN blend, so a hundred overlapping triangles
       land on exactly the same value as one. That is what kills the faceting
       and the glassy see-through interior — and it makes the shape immune to
       winding, so a mirrored prop (negative scale) paints identically.

       The dark wet lip around the edge is not drawn here at all: the sumi-e
       pass finds every ink/paper boundary and darkens it for us.

       Everything below is keyed to gl_FragCoord and NOTHING else. That is the
       whole trick: every fragment that lands on a pixel — the front of the
       rock, the back of the rock, the twelve slivers in between — computes
       the identical number, so the min blend collapses them into one flat
       shape with no interior structure at all. Shade this from anything in
       3D and the solid comes back: you see through it, and the triangles
       return. It also means a mirrored prop paints identically, which a
       normal-shaded one does not. */
    if (uSec > 0.5) {
      vec2 fc = gl_FragCoord.xy;
      /* broad and quiet. Fine high-contrast noise here reads as gravel or
         camouflage; the sumi-e pass already lays the paper's tooth over the
         whole frame, so all this has to do is keep the wash from being a
         dead flat fill. */
      float n = bruit(fc * 0.0040) * 0.50
              + bruit(fc * 0.0130) * 0.32
              + bruit(fc * 0.0390) * 0.18;
      /* a wide range on purpose: ink that pooled on one side of the shape and
         ran dry on the other. Too narrow and a big prop reads as flat card. */
      float dens = uDensTete * (0.40 + n * 1.30);
      dens = clamp(dens * uOpacite, 0.0, 1.0);
      /* a min blend wants a colour, not a coverage */
      gl_FragColor = vec4(mix(vec3(1.0), uInk, dens), 1.0);
      return;
    }

    /* ══ the koi ════════════════════════════════════════════════════════
       nōtan: deep ink is diluted, pale, soft-edged. */
    float dil = vProf * uDilue;

    float rim = 1.0 - abs(dot(normalize(vN), normalize(vV)));
    float dens = mix(uDensTete, uDensQueue, smoothstep(0.03, 0.97, vT));
    dens *= mix(1.0, 0.34, dil);
    dens += pow(clamp(rim, 0.0, 1.0), mix(uExpo, uExpo + 2.8, dil))
          * uRim * mix(1.0, 0.28, dil);

    float a = clamp(dens, 0.0, 1.0) * vFade * uOpacite;
    a *= mix(1.0, vMeta, uMetaOnly);
    if (a < 0.004) discard;

    vec3 c = mix(uInk, uRouge, vInk);
    c = mix(c, vec3(0.965, 0.962, 0.955), dil * 0.5);   // washed out, not blue

    gl_FragColor = vec4(c, a);
  }
`;

/* ============================================================================
   4 · flat washes — lily pads, clouds, the falls, caustics, the ink wake
   ========================================================================== */

const PLAT_VERT = /* glsl */`
  varying vec2 vUv;
  varying vec3 vWorld;
  void main() {
    vUv = uv;
    vec4 wp = modelMatrix * vec4(position, 1.0);
    vWorld = wp.xyz;
    gl_Position = projectionMatrix * viewMatrix * wp;
  }
`;

const PLAT_FRAG = /* glsl */`
  precision highp float;
  varying vec2 vUv;
  varying vec3 vWorld;

  uniform vec3  uInk;
  uniform vec3  uRouge;
  uniform float uOpacite;
  uniform int   uMode;      // 0 pad · 1 cloud · 2 falls · 3 caustics · 4 wake
  uniform float uTime;
  uniform float uRayon;     // half-size of the wake map
  uniform sampler2D uTrail;

  ${BRUIT}

  /* A caustic web that breathes.

     Interference of sines is the cheap way to make one, but sin(x)*sin(y) is a
     SQUARE LATTICE, and stacking it at octave scales keeps every layer in
     register — you get swimming-pool tiling. So: warp the domain first, then
     rotate each layer by an angle that is not a fraction of pi and scale it by
     a ratio that is not 2, and let the y axis run at a different frequency to
     the x. Nothing lands on top of anything else, and nothing repeats. */
  float caustique(vec2 p, float t) {
    /* a slow domain warp, so even the underlying grid wanders */
    p += vec2(bruit(p * 0.33 + t * 0.028),
              bruit(p * 0.41 - t * 0.023)) * 1.9 - 0.95;

    float v = 0.0, amp = 1.0, tot = 0.0;
    for (int i = 0; i < 3; i++) {
      float fi = float(i);
      float ang = 0.73 + fi * 1.17;                 // 41.8deg, 108.8deg, 175.9deg
      float ca = cos(ang), sa = sin(ang);
      vec2 q = mat2(ca, -sa, sa, ca) * p * (1.0 + fi * 0.83);   // 1 : 1.83 : 2.66
      v += amp * abs(sin(q.x + t * (0.41 + fi * 0.19))
                   * sin(q.y * 1.37 - t * (0.33 + fi * 0.23)));
      tot += amp;
      amp *= 0.62;
    }
    return v / tot;
  }

  void main() {
    float a = 0.0;
    vec3 c = uInk;

    if (uMode == 0) {                      // ── lily pad: wash + dark rim
      float d = length(vUv - 0.5) * 2.0;
      if (d > 1.0) discard;
      a = 0.17 + smoothstep(0.70, 0.99, d) * 0.52;
      a *= 1.0 - smoothstep(0.985, 1.0, d);
      a *= 0.76 + 0.24 * bruit(vUv * 9.0);

    } else if (uMode == 1) {               // ── cloud: a soft torn ink wash
      vec2 q = vUv - 0.5;
      float d = length(q * vec2(1.0, 2.1));
      float n = bruit(vUv * 3.4 + vec2(uTime * 0.012, 0.0)) * 0.42
              + bruit(vUv * 8.0) * 0.20;
      a = smoothstep(0.52, 0.06, d - n * 0.26) * 0.17;

    } else if (uMode == 2) {
      /* ── the falls ──────────────────────────────────────────────────────
         A brush loaded with ink, dragged down a sheet. Not columns: columns
         give you hard vertical edges and a bar chart. Everything here is
         value noise stretched hard along y, so it breaks into strokes of
         wandering width and weight, layered at three speeds so the curtain
         has depth, and atomising into mist as it reaches the bottom. */
      vec2 uv = vUv;
      float t = uTime;
      float chute = 0.0;

      for (int i = 0; i < 3; i++) {
        float fi = float(i);
        /* The curtain spans the whole viewport, so a frequency of 13 gives
           strokes 200px wide — a blur, not a brush. These are water, they
           want to be narrow and numerous. */
        float x = 74.0 + fi * 61.0;              // stroke density, non-harmonic
        float vit = 1.15 + fi * 1.05;            // the near layer falls faster
        /* stretched noise = long strokes; two scales so they are not dashes */
        float n = bruit(vec2(uv.x * x, uv.y * 2.6 - t * vit)) * 0.60
                + bruit(vec2(uv.x * x * 2.3 + 37.0, uv.y * 0.8 - t * vit * 0.55)) * 0.40;
        /* a wet brush edge, never a cut one — but tight enough to read as a
           stroke rather than a gradient */
        float trait = smoothstep(0.44, 0.63, n);
        /* the loaded middle of the bristle leaves a darker core */
        float coeur = smoothstep(0.62, 0.78, n);
        /* and a slow envelope, so some strokes carry more ink than others */
        float poids = 0.30 + 0.70 * bruit(vec2(uv.x * x * 0.30 + fi * 11.0, t * 0.07));
        chute += (trait * 0.52 + coeur * 1.05) * poids * (0.40 - fi * 0.10);
      }

      /* the water arrives at the lip and breaks up at the foot */
      float haut = smoothstep(0.0, 0.14, 1.0 - uv.y);
      float bas = smoothstep(0.0, 0.34, uv.y);
      float ecume = bruit(vec2(uv.x * 46.0, uv.y * 30.0 - t * 2.6));
      chute = mix(chute * (0.25 + ecume * 1.1), chute, bas);

      /* a faint continuous veil behind the strokes, so it reads as a body of
         water rather than a handful of separate marks */
      float veil = 0.016 * bas * haut;

      float bord = smoothstep(0.0, 0.11, uv.x) * smoothstep(1.0, 0.89, uv.x);
      /* the chapter's headline and body copy sit on top of this, so the
         curtain has to stay a wash and never become a wall */
      a = (chute + veil) * bord * haut * mix(0.35, 1.0, bas) * 0.84;

    } else if (uMode == 3) {               // ── caustics on the pond floor
      /* barely there on purpose: this is the floor of the pond, not the
         subject. If you can read it as a pattern it is already too loud. */
      float v = caustique(vWorld.xz * 0.62, uTime);
      a = (1.0 - smoothstep(0.06, 0.78, v)) * 0.030;
      a *= 1.0 - smoothstep(0.45, 1.0, length(vUv - 0.5) * 2.0);

    } else {                               // ── the ink wake of the school
      vec2 uv = vec2(vWorld.x / (2.0 * uRayon) + 0.5,
                     0.5 - vWorld.z / (2.0 * uRayon));
      if (uv.x < 0.0 || uv.x > 1.0 || uv.y < 0.0 || uv.y > 1.0) discard;
      vec2 t = texture2D(uTrail, uv).rg;
      float encre = clamp(t.r, 0.0, 1.0);
      float rouge = clamp(t.g / max(t.r, 0.0015), 0.0, 1.0);
      /* the wake frays: a diluted edge, never a hard disc */
      encre *= 0.80 + 0.20 * bruit(vWorld.xz * 2.6 + uTime * 0.05);
      a = encre * 0.40;
      c = mix(uInk, uRouge, rouge);
    }

    a *= uOpacite;
    if (a < 0.004) discard;
    gl_FragColor = vec4(c, a);
  }
`;

/* ============================================================================
   5 · instanced blobs — floor shadows and the vermilion bleed
   ========================================================================== */

const BLOB_VERT = /* glsl */`
  attribute float aFade;
  attribute float aInk;
  varying vec2 vUv;
  varying float vFade;
  varying float vInk;
  varying vec3 vWorld;
  void main() {
    vUv = uv;
    vFade = aFade;
    vInk = aInk;
    vec4 mv = vec4(position, 1.0);
    #ifdef USE_INSTANCING
      mv = instanceMatrix * mv;
    #endif
    vec4 wp = modelMatrix * mv;
    vWorld = wp.xyz;
    gl_Position = projectionMatrix * viewMatrix * wp;
  }
`;

const OMBRE_FRAG = /* glsl */`
  precision highp float;
  varying vec2 vUv;
  varying float vFade;
  uniform vec3 uInk;
  uniform float uOpacite;
  void main() {
    float d = length(vUv - 0.5) * 2.0;
    float a = (1.0 - smoothstep(0.1, 1.0, d)) * uOpacite * vFade;
    if (a < 0.004) discard;
    gl_FragColor = vec4(uInk, a);
  }
`;

/* the wet-ink halo around the red koi: vermilion bleeding into the water */
const BLEED_FRAG = /* glsl */`
  precision highp float;
  varying vec2 vUv;
  varying float vFade;
  varying float vInk;
  varying vec3 vWorld;
  uniform vec3 uRouge;
  uniform float uOpacite;
  uniform float uTime;
  ${BRUIT}
  void main() {
    if (vInk < 0.02) discard;
    vec2 q = vUv - 0.5;
    float d = length(q) * 2.0;
    /* the edge of a wet stain is never a circle — let the fibres pull it */
    float frange = bruit(vWorld.xz * 2.2 + uTime * 0.06) * 0.34
                 + bruit(vWorld.xz * 6.0 - uTime * 0.03) * 0.16;
    d += (frange - 0.25) * 0.55;
    float a = (1.0 - smoothstep(0.08, 1.0, d));
    a = pow(a, 1.7) * vInk * vFade * uOpacite;
    if (a < 0.004) discard;
    gl_FragColor = vec4(uRouge, a);
  }
`;

/* ============================================================================
   6 · rain and mist
   ========================================================================== */

const PLUIE_VERT = /* glsl */`
  attribute float aSeed;
  attribute float aEnd;
  varying float vA;
  uniform float uTime;
  uniform float uHaut;
  uniform float uCalme;
  void main() {
    float v = 4.5 + aSeed * 5.0;
    float y = uHaut - mod(aSeed * uHaut * 3.0 + uTime * uCalme * v, uHaut);
    vec3 p = vec3(position.x, y - aEnd * (0.35 + aSeed * 0.5), position.z);
    vA = smoothstep(0.0, 0.8, y) * (1.0 - aEnd * 0.65);
    gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0);
  }
`;

const PLUIE_FRAG = /* glsl */`
  precision highp float;
  varying float vA;
  uniform vec3 uInk;
  uniform float uOpacite;
  void main() {
    float a = vA * uOpacite * 0.5;
    if (a < 0.004) discard;
    gl_FragColor = vec4(uInk, a);
  }
`;

/* Mist at the foot of the falls. It is *paper*, not ink: each puff lifts the
   streaks behind it, which is how white gets painted in a sumi-e — by leaving
   the sheet alone. */
const BRUME_VERT = /* glsl */`
  attribute float aSeed;
  varying float vA;
  varying float vSeed;
  uniform float uTime;
  uniform vec3  uBase;
  uniform float uLarge;
  uniform float uCalme;
  uniform float uTaille;
  void main() {
    float s = aSeed;
    float vie = fract(uTime * uCalme * (0.17 + s * 0.14) + s * 7.3);
    float ang = s * 43.0;
    vec3 p = uBase;
    p.x += (fract(s * 91.7) - 0.5) * uLarge * 0.95;
    p.z += (fract(s * 57.3) - 0.5) * uLarge * 0.22;
    p.y += vie * uLarge * 0.42;
    p.x += sin(ang + uTime * uCalme * 0.5) * uLarge * 0.06 * vie;

    vec4 mv = modelViewMatrix * vec4(p, 1.0);
    vA = sin(vie * 3.14159) * (0.4 + fract(s * 13.1) * 0.6);
    vSeed = s;
    gl_PointSize = uTaille * (1.0 + vie * 1.9) * (260.0 / max(-mv.z, 0.1));
    gl_Position = projectionMatrix * mv;
  }
`;

const BRUME_FRAG = /* glsl */`
  precision highp float;
  varying float vA;
  varying float vSeed;
  uniform float uOpacite;
  void main() {
    float d = length(gl_PointCoord - 0.5) * 2.0;
    float core = 1.0 - smoothstep(0.0, 1.0, d);
    float a = core * core * vA * uOpacite;
    if (a < 0.004) discard;
    gl_FragColor = vec4(1.0, 1.0, 1.0, a);
  }
`;

/* ============================================================================
   7 · the ink wake — a ping-pong map the koi stamp into
   ========================================================================== */

const FADE_FRAG = /* glsl */`
  precision highp float;
  varying vec2 vUv;
  uniform sampler2D uPrev;
  uniform float uFade;
  uniform vec2 uTexel;
  void main() {
    /* a five-tap blur as it fades — ink does not evaporate, it spreads */
    vec4 c = texture2D(uPrev, vUv) * 0.46;
    c += texture2D(uPrev, vUv + vec2(uTexel.x, 0.0)) * 0.135;
    c += texture2D(uPrev, vUv - vec2(uTexel.x, 0.0)) * 0.135;
    c += texture2D(uPrev, vUv + vec2(0.0, uTexel.y)) * 0.135;
    c += texture2D(uPrev, vUv - vec2(0.0, uTexel.y)) * 0.135;
    gl_FragColor = vec4(c.rgb * uFade, 1.0);
  }
`;

const STAMP_VERT = /* glsl */`
  attribute float aFade;
  attribute float aInk;
  varying vec2 vUv;
  varying float vFade;
  varying float vInk;
  void main() {
    vUv = uv;
    vFade = aFade;
    vInk = aInk;
    vec4 mv = vec4(position, 1.0);
    #ifdef USE_INSTANCING
      mv = instanceMatrix * mv;
    #endif
    gl_Position = projectionMatrix * modelViewMatrix * mv;
  }
`;

const STAMP_FRAG = /* glsl */`
  precision highp float;
  varying vec2 vUv;
  varying float vFade;
  varying float vInk;
  uniform float uForce;
  void main() {
    float d = length(vUv - 0.5) * 2.0;
    float f = 1.0 - smoothstep(0.0, 1.0, d);
    f = f * f * vFade * uForce;
    if (f <= 0.0) discard;
    /* red channel = ink, green channel = how much of it is vermilion */
    gl_FragColor = vec4(f, f * vInk, 0.0, 1.0);
  }
`;

/* ============================================================================
   8 · the sumi-e pass — wet ink on washi
   ========================================================================== */

const POST_FRAG = /* glsl */`
  precision highp float;
  varying vec2 vUv;

  uniform sampler2D uTex;
  uniform vec2  uRes;
  uniform float uBord;      // how hard ink darkens where it meets paper
  uniform float uGrain;

  ${BRUIT}

  void main() {
    vec2 px = 1.0 / uRes;
    vec3 col = texture2D(uTex, vUv).rgb;

    /* ── 1 · edge darkening ────────────────────────────────────────────
       Gradient magnitude of luminance. A brush leaves more pigment where the
       stroke stops, so every ink/paper boundary gets a darker lip. */
    float lx = lum(texture2D(uTex, vUv + vec2(px.x, 0.0)).rgb)
             - lum(texture2D(uTex, vUv - vec2(px.x, 0.0)).rgb);
    float ly = lum(texture2D(uTex, vUv + vec2(0.0, px.y)).rgb)
             - lum(texture2D(uTex, vUv - vec2(0.0, px.y)).rgb);
    float g = sqrt(lx * lx + ly * ly);
    col -= clamp(g, 0.0, 1.0) * uBord;

    /* ── 2 · the sheet ─────────────────────────────────────────────────
       Everything below is keyed to gl_FragCoord, not to uv, so the fibre sits
       on the paper and does not crawl with the camera. */
    float encre = clamp(1.0 - lum(col), 0.0, 1.0);

    /* long stretched fibres */
    float fibre = bruit(vec2(gl_FragCoord.x * 0.9, gl_FragCoord.y * 0.16));
    fibre = fibre * 0.6 + bruit(vec2(gl_FragCoord.x * 0.21, gl_FragCoord.y * 1.1)) * 0.4;
    col -= (fibre - 0.5) * uGrain * (0.30 + encre * 1.45);

    /* the fine tooth of the sheet */
    col -= (hash21(gl_FragCoord.xy) - 0.5) * uGrain * 0.45;

    /* broad unevenness in how the sheet drinks */
    float tache = bruit(gl_FragCoord.xy * 0.0042);
    col *= 0.994 + tache * 0.013;

    /* ── 3 · warm grey paper, never a screen white ─────────────────── */
    col = clamp(col, 0.0, 1.0) * vec3(0.9835, 0.9790, 0.9680);

    gl_FragColor = vec4(col, 1.0);
  }
`;

/* ============================================================================
   9 · material factories
   ========================================================================== */

const uTemps = { value: 0 };               // one clock, shared everywhere

function matEncre(opts) {
  const o = Object.assign({
    rim: 0.55, densTete: 0.30, densQueue: 0.30, opacite: 1,
    freq: 6.2, tLen: 1, metaOnly: 0, dilue: 0, expo: 2.4, sec: 0,
    side: THREE.DoubleSide
  }, opts || {});

  return new THREE.ShaderMaterial({
    vertexShader: ENCRE_VERT,
    fragmentShader: ENCRE_FRAG,
    transparent: true,
    depthTest: false,
    depthWrite: false,
    side: o.side,
    uniforms: {
      uTime: uTemps,
      uFreq: { value: o.freq },
      uNage: { value: 1 },
      uTLen: { value: o.tLen },
      uMorphOn: { value: 0 },
      uInk: { value: new THREE.Vector3(...ENCRE) },
      uRouge: { value: new THREE.Vector3(...PIGMENT) },
      uOpacite: { value: o.opacite },
      uRim: { value: o.rim },
      uDensTete: { value: o.densTete },
      uDensQueue: { value: o.densQueue },
      uMetaOnly: { value: o.metaOnly },
      uDilue: { value: o.dilue },
      uExpo: { value: o.expo },
      uSec: { value: o.sec }
    }
  });
}

/* One recipe for every solid prop, so a rock and a stalk of bamboo are painted
   with the same brush as the koi: a pale flat wash, a tight dark contour on
   the silhouette, and a dry-brush break across it. Front faces only — drawing
   the back of a rock through its front is what made it look like a polyhedron
   built out of glass. */
function matProp(densite) {
  const d = densite || 0.34;
  const m = matEncre({
    rim: 0, densTete: d, densQueue: d, freq: 0, tLen: 1,
    dilue: 0, sec: 1, side: THREE.DoubleSide
  });
  /* min(src, dst): overlapping faces cannot pile up, so the prop is a single
     flat shape however many triangles deep it happens to be */
  m.transparent = true;
  m.blending = THREE.CustomBlending;
  m.blendEquation = THREE.MinEquation;
  m.blendSrc = THREE.OneFactor;
  m.blendDst = THREE.OneFactor;
  m.blendEquationAlpha = THREE.MinEquation;
  m.blendSrcAlpha = THREE.OneFactor;
  m.blendDstAlpha = THREE.OneFactor;
  return m;
}

function matPlat(mode, opacite) {
  return new THREE.ShaderMaterial({
    vertexShader: PLAT_VERT,
    fragmentShader: PLAT_FRAG,
    transparent: true,
    depthTest: false,
    depthWrite: false,
    side: THREE.DoubleSide,
    uniforms: {
      uInk: { value: new THREE.Vector3(...ENCRE) },
      uRouge: { value: new THREE.Vector3(...PIGMENT) },
      uOpacite: { value: opacite === undefined ? 1 : opacite },
      uMode: { value: mode },
      uTime: uTemps,
      uRayon: { value: TRAIL_R },
      uTrail: { value: null }
    }
  });
}

/* Non-instanced props still need the per-instance attributes to exist. */
function attributsSolo(geo) {
  const n = geo.attributes.position.count;
  const un = (v) => {
    const a = new Float32Array(n);
    a.fill(v);
    return new THREE.BufferAttribute(a, 1);
  };
  geo.setAttribute('aPhase', un(0));
  geo.setAttribute('aVitesse', un(0));
  geo.setAttribute('aInk', un(0));
  geo.setAttribute('aMeta', un(0));
  geo.setAttribute('aFade', un(1));
  geo.setAttribute('aMorph', new THREE.BufferAttribute(new Float32Array(n * 3), 3));
  return geo;
}

/* ============================================================================
  10 · procedural geometry — the fallbacks
   ----------------------------------------------------------------------------
   Every model we try to load from assets/*.glb has a hand-built twin here, so
   a missing (or broken, or still-being-exported) file never empties the pond.
   ========================================================================== */

function rng(seed) {
  let s = seed >>> 0 || 1;
  return function () {
    s ^= s << 13; s >>>= 0;
    s ^= s >> 17;
    s ^= s << 5; s >>>= 0;
    return (s >>> 0) / 4294967296;
  };
}

/* A koi: a tapered tube along Z, a forked tail, pectoral and dorsal fins.
   Nose at +0.5, tail at -0.5, so the bend shader finds what it expects. */
function koiProcedural() {
  const SEG = 28, RAD = 10;
  const pos = [], nor = [], idx = [];

  const largeur = (t) => {
    if (t < 0.22) return 0.105 * Math.sin((t / 0.22) * Math.PI * 0.5);
    if (t < 0.55) return 0.105 - (t - 0.22) * 0.06;
    return Math.max(0.012, 0.085 * Math.pow(1 - (t - 0.55) / 0.45, 0.85));
  };
  const hauteur = (t) => largeur(t) * (t < 0.5 ? 1.28 : 1.0);

  for (let i = 0; i <= SEG; i++) {
    const t = i / SEG;
    const z = 0.5 - t;
    const rw = largeur(t), rh = hauteur(t);
    for (let j = 0; j <= RAD; j++) {
      const a = (j / RAD) * Math.PI * 2;
      const x = Math.cos(a) * rw;
      const y = Math.sin(a) * rh - 0.012 * Math.sin(t * Math.PI);
      pos.push(x, y, z);
      const n = new THREE.Vector3(
        Math.cos(a) / Math.max(rw, 1e-4),
        Math.sin(a) / Math.max(rh, 1e-4),
        0.25
      ).normalize();
      nor.push(n.x, n.y, n.z);
    }
  }
  for (let i = 0; i < SEG; i++) {
    for (let j = 0; j < RAD; j++) {
      const a = i * (RAD + 1) + j, b = a + RAD + 1;
      idx.push(a, b, a + 1, b, b + 1, a + 1);
    }
  }

  const corps = new THREE.BufferGeometry();
  corps.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  corps.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  corps.setIndex(idx);

  const morceaux = [corps];

  /* caudal fin — a flat forked tail behind the body */
  const queue = new THREE.BufferGeometry();
  queue.setAttribute('position', new THREE.Float32BufferAttribute([
    0, 0, -0.44, 0, 0.17, -0.62, 0, 0.05, -0.50,
    0, 0, -0.44, 0, 0.05, -0.50, 0, -0.17, -0.62,
    0, 0, -0.44, 0, -0.17, -0.62, 0, -0.04, -0.49
  ], 3));
  queue.computeVertexNormals();
  morceaux.push(queue);

  const aileron = (dx, z0, l, h) => {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute([
      0, 0, z0, dx * l, h * 0.25, z0 - l * 0.9, dx * l * 0.4, -h, z0 - l * 0.6
    ], 3));
    g.computeVertexNormals();
    return g;
  };
  morceaux.push(aileron(1, 0.22, 0.17, 0.05));
  morceaux.push(aileron(-1, 0.22, 0.17, 0.05));
  morceaux.push(aileron(1, -0.05, 0.13, 0.03));
  morceaux.push(aileron(-1, -0.05, 0.13, 0.03));

  return fusionner(morceaux);
}

/* Minimal geometry merge — we only ever merge position+normal, so doing it by
   hand avoids pulling BufferGeometryUtils over the network. */
function fusionner(liste) {
  let np = 0;
  for (const g of liste) np += g.attributes.position.count;

  const pos = new Float32Array(np * 3);
  const nor = new Float32Array(np * 3);
  const idx = [];
  let off = 0;

  for (const g of liste) {
    const p = g.attributes.position.array;
    const n = g.attributes.normal ? g.attributes.normal.array : null;
    pos.set(p, off * 3);
    if (n) nor.set(n, off * 3);
    const c = g.attributes.position.count;
    if (g.index) {
      const ia = g.index.array;
      for (let i = 0; i < ia.length; i++) idx.push(ia[i] + off);
    } else {
      for (let i = 0; i < c; i++) idx.push(i + off);
    }
    off += c;
    g.dispose();
  }

  const out = new THREE.BufferGeometry();
  out.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  out.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
  out.setIndex(idx);
  return out;
}

/* A rock cluster: a few squashed, jittered icosahedra. */
function rocherProcedural(seed) {
  const r = rng(seed);
  const liste = [];
  const n = 3 + Math.floor(r() * 2);
  for (let i = 0; i < n; i++) {
    const g = new THREE.IcosahedronGeometry(0.34 + r() * 0.22, 1);
    const p = g.attributes.position;
    for (let v = 0; v < p.count; v++) {
      /* Keep the jitter small. These blobs are painted as one flat
         silhouette, so any vertex that sticks out becomes a visible spike on
         the outline — and a boulder with spikes reads as a shattered crystal,
         not a rock. Low jitter, heavy overlap, so the union is a round mass
         with no gaps punched through it. */
      p.setXYZ(v,
        p.getX(v) * (1 + (r() - 0.5) * 0.20),
        Math.max(0, p.getY(v)) * (0.62 + r() * 0.34),
        p.getZ(v) * (1 + (r() - 0.5) * 0.20));
    }
    g.computeVertexNormals();
    g.translate((r() - 0.5) * 0.42, 0, (r() - 0.5) * 0.3);
    liste.push(g);
  }
  return fusionner(liste);
}

/* A bamboo stalk: stacked internodes plus a handful of leaf blades. */
function bambouProcedural(seed) {
  const r = rng(seed);
  const liste = [];
  const h = 2.0, n = 5;
  for (let i = 0; i < n; i++) {
    const seg = h / n;
    const rad = 0.052 * (1 - i / (n * 2.2));
    const g = new THREE.CylinderGeometry(rad * 0.92, rad, seg * 0.94, 7, 1, true);
    g.translate(0, seg * (i + 0.5), 0);
    liste.push(g);
  }
  for (let i = 0; i < 10; i++) {
    const g = new THREE.BufferGeometry();
    const a = r() * Math.PI * 2;
    const y = h * (0.42 + r() * 0.58);
    const l = 0.3 + r() * 0.32;
    const dx = Math.cos(a) * l, dz = Math.sin(a) * l;
    g.setAttribute('position', new THREE.Float32BufferAttribute([
      0, y, 0,
      dx, y + l * 0.45, dz,
      dx * 0.55, y - l * 0.12, dz * 0.55
    ], 3));
    g.computeVertexNormals();
    liste.push(g);
  }
  return fusionner(liste);
}

/* Lily pads: flat notched discs lying in XZ. */
function nenupharProcedural(seed) {
  const r = rng(seed);
  const grp = new THREE.Group();
  const mat = matPlat(0, 1);
  const n = 2 + Math.floor(r() * 3);
  for (let i = 0; i < n; i++) {
    const rad = 0.18 + r() * 0.3;
    const g = new THREE.CircleGeometry(rad, 30, r() * 6.283, Math.PI * 2 - 0.42);
    g.rotateX(-Math.PI / 2);
    const m = new THREE.Mesh(g, mat);
    m.position.set((r() - 0.5) * 1.0, 0.012 + i * 0.002, (r() - 0.5) * 0.8);
    grp.add(m);
  }
  grp.userData.largeur = 1.4;
  return grp;
}

/* A cloud: a few camera-facing wash planes, slightly offset. */
function nuageProcedural(seed) {
  const r = rng(seed);
  const grp = new THREE.Group();
  for (let i = 0; i < 3; i++) {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(1, 0.46), matPlat(1, 1));
    m.position.set((r() - 0.5) * 0.4, (r() - 0.5) * 0.16, i * 0.01);
    m.scale.setScalar(0.65 + r() * 0.5);
    grp.add(m);
  }
  grp.userData.largeur = 1;
  grp.userData.billboard = true;
  return grp;
}

/* The waterfall curtain. */
function chuteProcedural() {
  const grp = new THREE.Group();
  grp.add(new THREE.Mesh(new THREE.PlaneGeometry(1, 1, 1, 1), matPlat(2, 1)));
  grp.userData.largeur = 1;
  grp.userData.billboard = true;
  return grp;
}

/* ============================================================================
  11 · the school
   ========================================================================== */

const koiMesh = { corps: null, voiles: null, ombres: null, bleed: null };
const attrs = {};
const banc = [];
const vue = { minX: -8, maxX: 8, minZ: -8, maxZ: 8 };
let morphTrouve = false;

function initBanc() {
  const r = rng(7);
  for (let i = 0; i < MAX_KOI; i++) {
    banc.push({
      x: (r() - 0.5) * 10,
      z: (r() - 0.5) * 8,
      y: -0.3 - r() * 0.3,
      cap: r() * Math.PI * 2,
      vit: 0.55 + r() * 0.35,
      phase: r() * Math.PI * 2,
      battement: 5.5 + r() * 3.2,
      taille: 0.75 + r() * 0.4,
      derive: r() * Math.PI * 2,
      fade: 0, meta: 0, ink: 0,
      tx: 0, tz: 0, ty: 0, ech: 1
    });
  }
}

function construireKoi(geo, morph) {
  /* per-instance attributes, shared between body, fins, shadow and bleed */
  const f = (v) => new THREE.InstancedBufferAttribute(new Float32Array(MAX_KOI).fill(v), 1);
  attrs.aPhase = f(0);
  attrs.aVitesse = f(6);
  attrs.aInk = f(0);
  attrs.aMeta = f(0);
  attrs.aFade = f(0);
  attrs.aFadeOmbre = f(0);
  attrs.aFadeTache = f(0);

  const perInstance = ['aPhase', 'aVitesse', 'aInk', 'aMeta', 'aFade'];
  for (const k of perInstance) geo.setAttribute(k, attrs[k]);

  /* the `dragon` blend shape, if assets/koi.glb shipped one */
  if (morph) {
    geo.setAttribute('aMorph', morph);
    morphTrouve = true;
  } else {
    geo.setAttribute('aMorph',
      new THREE.BufferAttribute(new Float32Array(geo.attributes.position.count * 3), 3));
  }

  const matCorps = matEncre({
    rim: 0.62, densTete: 0.82, densQueue: 0.10, freq: 6.4, tLen: 1, dilue: 1
  });
  matCorps.uniforms.uMorphOn.value = morphTrouve ? 1 : 0;
  koiMesh.corps = new THREE.InstancedMesh(geo, matCorps, MAX_KOI);
  /* at meta = 1 the dragon runs ~2x the length of the unit koi, so the bounds
     three computed from the base pose are a lie — never cull on them */
  koiMesh.corps.frustumCulled = false;
  koiMesh.corps.renderOrder = 30;
  koiMesh.corps.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  sceneSous.add(koiMesh.corps);

  /* the dragon's trailing fins: a tapered ribbon dragged behind the tail,
     bent by the same wave, only visible while `meta` climbs */
  const voile = new THREE.PlaneGeometry(1, 1.8, 1, 20);
  voile.rotateX(-Math.PI / 2);
  voile.translate(0, 0.01, -1.25);          // spans z in [-2.15, -0.35]
  {
    const p = voile.attributes.position;
    for (let v = 0; v < p.count; v++) {
      const prog = THREE.MathUtils.clamp((-0.35 - p.getZ(v)) / 1.8, 0, 1);
      p.setX(v, p.getX(v) * 0.42 * Math.pow(1 - prog, 0.75));
    }
    voile.computeVertexNormals();
  }
  for (const k of perInstance) voile.setAttribute(k, attrs[k]);
  voile.setAttribute('aMorph',
    new THREE.BufferAttribute(new Float32Array(voile.attributes.position.count * 3), 3));

  koiMesh.voiles = new THREE.InstancedMesh(voile, matEncre({
    rim: 0.05, densTete: 0.34, densQueue: 0.0, freq: 5.0, tLen: 2.6,
    metaOnly: 1, dilue: 1
  }), MAX_KOI);
  koiMesh.voiles.frustumCulled = false;
  koiMesh.voiles.renderOrder = 29;
  koiMesh.voiles.instanceMatrix = koiMesh.corps.instanceMatrix;   // shared buffer
  /* assets/koi.glb ships a `dragon` morph target that already grows its own
     caudal streamers and whiskers — these ribbons are only the fallback, so
     they stand down whenever the real blend shape is driving. */
  koiMesh.voiles.visible = !morphTrouve;
  sceneSous.add(koiMesh.voiles);

  /* soft shadows on the pond floor */
  const plan = new THREE.PlaneGeometry(1, 1);
  plan.rotateX(-Math.PI / 2);
  plan.setAttribute('aFade', attrs.aFadeOmbre);
  plan.setAttribute('aInk', attrs.aInk);
  koiMesh.ombres = new THREE.InstancedMesh(plan, new THREE.ShaderMaterial({
    vertexShader: BLOB_VERT,
    fragmentShader: OMBRE_FRAG,
    transparent: true, depthTest: false, depthWrite: false,
    uniforms: {
      uInk: { value: new THREE.Vector3(...ENCRE) },
      uOpacite: { value: 0.25 }
    }
  }), MAX_KOI);
  koiMesh.ombres.frustumCulled = false;
  koiMesh.ombres.renderOrder = 4;
  koiMesh.ombres.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  sceneSous.add(koiMesh.ombres);

  /* the vermilion bleed — the only colour on the whole site */
  const halo = new THREE.PlaneGeometry(1, 1);
  halo.rotateX(-Math.PI / 2);
  halo.setAttribute('aFade', attrs.aFadeTache);
  halo.setAttribute('aInk', attrs.aInk);
  koiMesh.bleed = new THREE.InstancedMesh(halo, new THREE.ShaderMaterial({
    vertexShader: BLOB_VERT,
    fragmentShader: BLEED_FRAG,
    transparent: true, depthTest: false, depthWrite: false,
    uniforms: {
      uRouge: { value: new THREE.Vector3(...PIGMENT) },
      uOpacite: { value: 0.3 },
      uTime: uTemps
    }
  }), MAX_KOI);
  koiMesh.bleed.frustumCulled = false;
  koiMesh.bleed.renderOrder = 24;
  koiMesh.bleed.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  sceneSous.add(koiMesh.bleed);

  for (let i = 0; i < MAX_KOI; i++) {
    attrs.aPhase.setX(i, banc[i].phase);
    attrs.aVitesse.setX(i, banc[i].battement);
  }
  attrs.aPhase.needsUpdate = true;
  attrs.aVitesse.needsUpdate = true;

  /* the stamps that write the wake, driven by the same instance matrix */
  const tampon = new THREE.PlaneGeometry(1, 1);
  tampon.rotateX(-Math.PI / 2);
  tampon.setAttribute('aFade', attrs.aFade);
  tampon.setAttribute('aInk', attrs.aInk);
  stamps = new THREE.InstancedMesh(tampon, new THREE.ShaderMaterial({
    vertexShader: STAMP_VERT,
    fragmentShader: STAMP_FRAG,
    transparent: true,
    blending: THREE.AdditiveBlending,
    depthTest: false, depthWrite: false,
    uniforms: { uForce: { value: 0.06 } }
  }), MAX_KOI);
  stamps.frustumCulled = false;
  stamps.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
}

/* how many fish are swimming right now — the quality ladder can thin it */
function effectif() {
  const plein = THREE.MathUtils.clamp(
    Math.round(4 + doux.foule * (MAX_KOI - 4)), 1, MAX_KOI);
  return Math.max(3, Math.round(plein * (niveau <= 0 ? 0.55 : 1)));   // rung 0 thins the school
}

const LUMIERE = new THREE.Vector3(0.34, -1, 0.22).normalize();

function majBanc(dt) {
  const n = effectif();
  const centreX = (vue.minX + vue.maxX) * 0.5;
  const centreZ = (vue.minZ + vue.maxZ) * 0.5;
  const rayonX = Math.max(2, (vue.maxX - vue.minX) * 0.36);
  const rayonZ = Math.max(2, (vue.maxZ - vue.minZ) * 0.34);

  const tailleLead = 0.60 + 2.10 * doux.taille;
  const taillePetits = 0.34 + 0.86 * doux.petits;

  for (let i = 0; i < MAX_KOI; i++) {
    const k = banc[i];
    const vivant = i < n ? 1 : 0;
    k.fade = damp(k.fade, vivant, 2.2, dt);
    k.meta = damp(k.meta, doux.meta, 1.6, dt);
    k.ink = damp(k.ink, i === 0 ? doux.pigment : doux.pigment * 0.03, 2.5, dt);

    /* ── 1 · where does this fish want to be? ───────────────────────────── */
    k.derive += dt * (0.09 + (i % 7) * 0.012);
    let tx = centreX + Math.cos(k.derive * 1.0 + i * 1.7) * rayonX
                     + Math.sin(k.derive * 2.3 + i) * rayonX * 0.22;
    let tz = centreZ + Math.sin(k.derive * 0.83 + i * 2.3) * rayonZ
                     + Math.cos(k.derive * 1.7 + i) * rayonZ * 0.2;

    /* curiosity: drawn toward the pointer, each on its own little orbit */
    if (souris.actif && doux.curio > 0.001) {
      const w = doux.curio * (i === 0 ? 0.95 : 0.75);
      const a = k.derive * 1.6 + i * 0.9;
      tx = lerp(tx, souris.x + Math.cos(a) * (0.5 + i * 0.12), w);
      tz = lerp(tz, souris.z + Math.sin(a) * (0.5 + i * 0.12), w);
    }

    /* cortège: everyone slots in behind the fish in front */
    if (doux.cortege > 0.001 && i > 0) {
      const p = banc[i - 1];
      const ecart = 0.42 * (i === 1 ? tailleLead : taillePetits) + 0.5;
      tx = lerp(tx, p.x - Math.sin(p.cap) * ecart, doux.cortege);
      tz = lerp(tz, p.z - Math.cos(p.cap) * ecart, doux.cortege);
    }

    /* The falls: the school bunches at the foot and drives forward.
       Biased well off centre on purpose — the chapter's body copy is centred,
       and a column of climbing koi straight through it makes the paragraph
       unreadable. They climb beside the text, not over it. */
    if (doux.chute > 0.001) {
      tx = lerp(tx, centreX + rayonX * 0.72
                  + Math.sin(k.derive * 2.0 + i) * rayonX * 0.18, doux.chute);
      tz = lerp(tz, centreZ - rayonZ * 0.55, doux.chute);
    }

    /* the sky: wide, lazy circles */
    if (doux.ciel > 0.001) {
      const a = k.derive * 0.55 + i * 0.55;
      tx = lerp(tx, centreX + Math.cos(a) * rayonX * 1.05, doux.ciel);
      tz = lerp(tz, centreZ + Math.sin(a) * rayonZ * 0.9, doux.ciel);
    }

    k.tx = tx; k.tz = tz;

    /* ── 2 · separation, so the ink never clots ─────────────────────────── */
    if (vivant && doux.cortege < 0.5) {
      let sx = 0, sz = 0;
      for (let j = 0; j < n; j++) {
        if (j === i) continue;
        const o = banc[j];
        const dx = k.x - o.x, dz = k.z - o.z;
        const d2 = dx * dx + dz * dz;
        if (d2 > 0.0001 && d2 < 1.3) {
          const w = (1.3 - d2) / 1.3;
          sx += dx * w; sz += dz * w;
        }
      }
      k.tx += sx * 1.4;
      k.tz += sz * 1.4;
    }

    /* ── 3 · steer and swim ─────────────────────────────────────────────── */
    const dx = k.tx - k.x, dz = k.tz - k.z;
    const dist = Math.hypot(dx, dz);
    if (dist > 0.0005) {
      let diff = Math.atan2(dx, dz) - k.cap;
      while (diff > Math.PI) diff -= Math.PI * 2;
      while (diff < -Math.PI) diff += Math.PI * 2;
      const agilite = 1.6 + doux.curio * 2.2 + doux.cortege * 2.6;
      k.cap += THREE.MathUtils.clamp(diff, -1, 1) * Math.min(1, dt * agilite);
    }

    let vitesse = k.vit * (0.75 + Math.min(dist, 3) * 0.22);
    vitesse *= 1 + doux.chute * 0.75 - doux.ciel * 0.25;
    k.x += Math.sin(k.cap) * vitesse * dt;
    k.z += Math.cos(k.cap) * vitesse * dt;

    /* ── 4 · altitude — and therefore how diluted the ink reads ─────────── */
    const nage = -(0.10 + doux.prof * 1.55) - (i % 5) * 0.14;
    const grimpe = fract(k.derive * 0.42 + i * 0.17);
    const montee = (grimpe < 0.8 ? grimpe / 0.8 : (1 - grimpe) / 0.2);
    const yChute = 0.25 + montee * 3.4;
    const yCiel = 1.4 + Math.sin(k.derive * 1.4 + i) * 0.9 + (i % 4) * 0.35;
    let ty = nage;
    ty = lerp(ty, yChute, doux.chute);
    ty = lerp(ty, yCiel, doux.ciel);
    k.ty = ty;
    k.y = damp(k.y, ty, 1.8, dt);

    /* ── 5 · bake the matrices ──────────────────────────────────────────── */
    k.ech = (i === 0 ? tailleLead : taillePetits) * k.taille;

    const tangage = doux.chute * 0.62 + doux.ciel * 0.12
                  + Math.sin(k.derive * 1.9 + i) * 0.05;
    const roulis = Math.sin(k.derive * 1.3 + i * 2.1) * (0.12 + doux.ciel * 0.35);

    _e.set(tangage, k.cap, roulis, 'YXZ');
    _q.setFromEuler(_e);
    _v3.set(k.x, k.y, k.z);
    _s.setScalar(k.ech);
    _m4.compose(_v3, _q, _s);
    koiMesh.corps.setMatrixAt(i, _m4);

    /* the shadow: flattened onto the floor, pushed by the light */
    const dec = doux.prof * (k.y - SOL) * 2.2;
    _v3.set(k.x + LUMIERE.x * dec, SOL, k.z + LUMIERE.z * dec);
    _e.set(0, k.cap, 0, 'YXZ');
    _q.setFromEuler(_e);
    _s.set(k.ech * 0.75, 1, k.ech * 1.9);
    _m4.compose(_v3, _q, _s);
    koiMesh.ombres.setMatrixAt(i, _m4);

    /* the vermilion stain, just under the surface, wider than the fish */
    _v3.set(k.x, Math.min(k.y + 0.08, -0.02), k.z);
    _q.identity();
    _s.set(k.ech * 4.4, 1, k.ech * 4.4);
    _m4.compose(_v3, _q, _s);
    koiMesh.bleed.setMatrixAt(i, _m4);

    /* the wake stamp, flat on the wake map */
    _v3.set(k.x, 0, k.z);
    _s.set(k.ech * 1.5, 1, k.ech * 1.5);
    _m4.compose(_v3, _q, _s);
    stamps.setMatrixAt(i, _m4);

    attrs.aInk.setX(i, k.ink);
    attrs.aMeta.setX(i, k.meta);
    attrs.aFade.setX(i, k.fade);
    const noye = 1 - THREE.MathUtils.clamp(k.y * 0.35, 0, 0.9);   // how submerged
    attrs.aFadeOmbre.setX(i, k.fade * noye);
    /* the bleed is a stain IN the water: a koi climbing the falls must not
       drag a red cloud up through the air with it. A quarter of it stays, so
       the dragon in the sky still carries a breath of vermilion. */
    attrs.aFadeTache.setX(i, k.fade * (0.25 + 0.75 * noye));
  }

  koiMesh.corps.instanceMatrix.needsUpdate = true;
  koiMesh.ombres.instanceMatrix.needsUpdate = true;
  koiMesh.bleed.instanceMatrix.needsUpdate = true;
  stamps.instanceMatrix.needsUpdate = true;
  attrs.aInk.needsUpdate = true;
  attrs.aMeta.needsUpdate = true;
  attrs.aFade.needsUpdate = true;
  attrs.aFadeOmbre.needsUpdate = true;
  attrs.aFadeTache.needsUpdate = true;

  koiMesh.ombres.material.uniforms.uOpacite.value = doux.ombre * 0.55;
  koiMesh.bleed.material.uniforms.uOpacite.value = 0.34 * (1 - doux.ciel * 0.55);
}

/* ============================================================================
  12 · decor
   ========================================================================== */

const modeles = {};
const bassin = {};
let decorsActuels = [];
const chuteInfo = { pos: new THREE.Vector3(0, 0, -6), larg: 6, actif: 0 };

/* how heavily each prop is inked — a lotus pad is a leaf, a rock is a rock */
const DENSITE = {
  rocher: 0.31, 'rocher-2': 0.28, nenuphar: 0.21, bambou: 0.26
};

const PLACEMENT = {
  rocher: 'eau', 'rocher-2': 'eau', nenuphar: 'eau', bambou: 'eau',
  chute: 'billboard', nuage: 'billboard'
};
const DISTANCE = { chute: 17, nuage: 26 };

function gabarit(kind) {
  if (modeles[kind] !== undefined) return modeles[kind];
  let obj = null;
  if (kind === 'nuage') obj = nuageProcedural(11);
  else if (kind === 'chute') obj = chuteProcedural();
  else if (kind === 'nenuphar') obj = nenupharProcedural(23);
  else if (kind === 'rocher') obj = habiller(rocherProcedural(3), DENSITE.rocher);
  else if (kind === 'rocher-2') obj = habiller(rocherProcedural(91), DENSITE['rocher-2']);
  else if (kind === 'bambou') obj = habiller(bambouProcedural(41), DENSITE.bambou);
  modeles[kind] = obj;
  return obj;
}

/* wrap a raw geometry in the ink material and normalise its footprint */
function habiller(geo, densite) {
  attributsSolo(geo);
  geo.computeBoundingBox();
  const b = geo.boundingBox;
  geo.translate(-(b.min.x + b.max.x) / 2, -b.min.y, -(b.min.z + b.max.z) / 2);
  geo.computeBoundingBox();
  const s = new THREE.Vector3();
  geo.boundingBox.getSize(s);
  const grp = new THREE.Group();
  grp.add(new THREE.Mesh(geo, matProp(densite)));
  grp.userData.largeur = Math.max(s.x, s.z, 0.001);
  return grp;
}

function prendre(kind) {
  if (!bassin[kind]) bassin[kind] = { libres: [], tous: [] };
  const p = bassin[kind];
  if (p.libres.length) return p.libres.pop();
  const modele = gabarit(kind);
  if (!modele) return null;
  const o = modele.clone(true);
  o.userData = Object.assign({}, modele.userData);
  p.tous.push(o);
  return o;
}

function setDecorsInterne(liste) {
  decorsActuels = liste || [];
  if (!started) return;

  /* everything goes back in the pool, then we take what we need */
  for (const kind in bassin) {
    const p = bassin[kind];
    p.libres = p.tous.slice();
    for (const o of p.tous) o.visible = false;
  }
  chuteInfo.actif = 0;

  for (const d of decorsActuels) {
    const kind = d.kind;
    if (!PLACEMENT[kind]) continue;
    const o = prendre(kind);
    if (!o) continue;

    const parent = (d.level === 'dessus') ? sceneSur : sceneSous;
    if (o.parent !== parent) {
      if (o.parent) o.parent.remove(o);
      parent.add(o);
    }
    o.renderOrder = (d.level === 'dessus') ? 12 : 10;
    o.visible = true;

    const cx = d.x + d.w / 2;
    const cy = d.y + d.h / 2;

    if (PLACEMENT[kind] === 'billboard') {
      /* projected onto a plane a fixed distance in front of the camera, so the
         rect the page gave us lands exactly where the page put it */
      const dist = DISTANCE[kind] || 20;
      rayon(cx, cy, _v3).multiplyScalar(dist).add(camera.position);
      o.position.copy(_v3);
      o.quaternion.copy(camera.quaternion);

      const larg = Math.max(
        rayon(d.x, cy, _t1).multiplyScalar(dist)
          .distanceTo(rayon(d.x + d.w, cy, _t2).multiplyScalar(dist)), 0.01);
      let haut = larg;
      if (d.h > 1) {
        haut = Math.max(
          rayon(cx, d.y, _t1).multiplyScalar(dist)
            .distanceTo(rayon(cx, d.y + d.h, _t2).multiplyScalar(dist)), 0.01);
      }

      const kx = larg / (o.userData.largeur || 1);
      /* the falls are a curtain: they take the rect's height, not its width */
      const ky = (kind === 'chute') ? haut : kx;
      o.scale.set(kx * (d.flip ? -1 : 1), ky, kx);

      if (kind === 'chute') {
        /* remember where the water lands, so the mist knows where to rise */
        _haut.set(0, 1, 0).applyQuaternion(camera.quaternion);
        chuteInfo.pos.copy(o.position).addScaledVector(_haut, -ky * 0.46);
        chuteInfo.larg = larg;
        chuteInfo.actif = 1;
      }
    } else {
      versEau(cx, cy, 0, _v3);
      o.position.copy(_v3);
      const larg = Math.max(versEau(d.x, cy, 0, _t1)
        .distanceTo(versEau(d.x + d.w, cy, 0, _t2)), 0.01);
      const k = THREE.MathUtils.clamp(larg / (o.userData.largeur || 1), 0.05, 60);
      o.scale.set(k * (d.flip ? -1 : 1), k, k);
      o.rotation.set(0, d.flip ? 0.6 : -0.35, 0);
    }
  }
}

/* ============================================================================
  13 · rain, mist, caustics, the wake plane
   ========================================================================== */

let pluieMesh = null, brumeMesh = null, causMesh = null, sillage = null;

function construireAmbiance() {
  /* ── rain ──────────────────────────────────────────────────────────── */
  const r = rng(99);
  const pos = new Float32Array(GOUTTES * 2 * 3);
  const seed = new Float32Array(GOUTTES * 2);
  const end = new Float32Array(GOUTTES * 2);
  for (let i = 0; i < GOUTTES; i++) {
    const x = (r() - 0.5) * 26, z = (r() - 0.5) * 26, s = r();
    for (let e = 0; e < 2; e++) {
      const o = i * 2 + e;
      pos[o * 3] = x; pos[o * 3 + 2] = z;
      seed[o] = s; end[o] = e;
    }
  }
  const gp = new THREE.BufferGeometry();
  gp.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  gp.setAttribute('aSeed', new THREE.BufferAttribute(seed, 1));
  gp.setAttribute('aEnd', new THREE.BufferAttribute(end, 1));
  pluieMesh = new THREE.LineSegments(gp, new THREE.ShaderMaterial({
    vertexShader: PLUIE_VERT,
    fragmentShader: PLUIE_FRAG,
    transparent: true, depthTest: false, depthWrite: false,
    uniforms: {
      uTime: uTemps, uHaut: { value: 9 }, uCalme: { value: 1 },
      uInk: { value: new THREE.Vector3(...ENCRE) }, uOpacite: { value: 0 }
    }
  }));
  pluieMesh.frustumCulled = false;
  pluieMesh.renderOrder = 20;
  sceneSur.add(pluieMesh);

  /* ── mist at the foot of the falls ─────────────────────────────────── */
  const bp = new Float32Array(BRUMES * 3);
  const bs = new Float32Array(BRUMES);
  for (let i = 0; i < BRUMES; i++) bs[i] = r();
  const gb = new THREE.BufferGeometry();
  gb.setAttribute('position', new THREE.BufferAttribute(bp, 3));
  gb.setAttribute('aSeed', new THREE.BufferAttribute(bs, 1));
  brumeMesh = new THREE.Points(gb, new THREE.ShaderMaterial({
    vertexShader: BRUME_VERT,
    fragmentShader: BRUME_FRAG,
    transparent: true, depthTest: false, depthWrite: false,
    uniforms: {
      uTime: uTemps, uCalme: { value: 1 }, uOpacite: { value: 0 },
      uBase: { value: new THREE.Vector3() }, uLarge: { value: 6 },
      uTaille: { value: 0.22 }
    }
  }));
  brumeMesh.frustumCulled = false;
  brumeMesh.renderOrder = 22;
  sceneSur.add(brumeMesh);

  /* ── caustics on the pond floor ────────────────────────────────────── */
  const gc = new THREE.PlaneGeometry(46, 46);
  gc.rotateX(-Math.PI / 2);
  causMesh = new THREE.Mesh(gc, matPlat(3, 1));
  causMesh.position.y = SOL + 0.01;
  causMesh.frustumCulled = false;
  causMesh.renderOrder = 1;
  sceneSous.add(causMesh);

  /* ── the ink wake, read back out of the ping-pong map ──────────────── */
  const gs = new THREE.PlaneGeometry(TRAIL_R * 2, TRAIL_R * 2);
  gs.rotateX(-Math.PI / 2);
  sillage = new THREE.Mesh(gs, matPlat(4, 1));
  sillage.position.y = -0.42;
  sillage.frustumCulled = false;
  sillage.renderOrder = 6;
  sceneSous.add(sillage);
}

/* ============================================================================
  14 · camera rig
   ========================================================================== */

const CAM_ETANG = { pos: new THREE.Vector3(0, 7.4, 9.0), vise: new THREE.Vector3(0, 0, -1.2) };
const CAM_CIEL = { pos: new THREE.Vector3(0, 12.5, 11.5), vise: new THREE.Vector3(0, 3.4, -3.0) };

const camPos = CAM_ETANG.pos.clone();
const camVise = CAM_ETANG.vise.clone();

function majCamera(dt) {
  const c = THREE.MathUtils.clamp(doux.ciel, 0, 1);
  _v3.lerpVectors(CAM_ETANG.pos, CAM_CIEL.pos, c);
  /* a breath of drift so the painting is never quite still */
  _v3.x += Math.sin(temps * 0.11) * 0.22;
  _v3.y += Math.sin(temps * 0.17) * 0.12 + doux.chute * 0.7;
  camPos.lerp(_v3, 1 - Math.exp(-2.4 * dt));

  _v3.lerpVectors(CAM_ETANG.vise, CAM_CIEL.vise, c);
  _v3.y += doux.chute * 1.1;
  camVise.lerp(_v3, 1 - Math.exp(-2.4 * dt));

  camera.position.copy(camPos);
  camera.lookAt(camVise);
  camera.updateMatrixWorld();
}

/* ============================================================================
  15 · screen -> world
   ========================================================================== */

function rayon(px, py, out) {
  const nx = (px / cssW) * 2 - 1;
  const ny = -(py / cssH) * 2 + 1;
  out.set(nx, ny, 0.5).unproject(camera).sub(camera.position).normalize();
  return out;
}

/* intersect that ray with a horizontal plane; clamped so a point above the
   horizon still lands somewhere sane instead of at infinity */
function versEau(px, py, planeY, out) {
  rayon(px, py, _dir);
  let dy = _dir.y;
  if (dy > -0.02) dy = -0.02;
  let t = (planeY - camera.position.y) / dy;
  t = THREE.MathUtils.clamp(t, 0.2, 320);
  out.copy(camera.position).addScaledVector(_dir, t);
  out.y = planeY;
  return out;
}

function mesurerVue() {
  const a = versEau(cssW * 0.04, cssH * 0.98, 0, new THREE.Vector3());
  const b = versEau(cssW * 0.96, cssH * 0.98, 0, new THREE.Vector3());
  const c = versEau(cssW * 0.04, cssH * 0.26, 0, new THREE.Vector3());
  const d = versEau(cssW * 0.96, cssH * 0.26, 0, new THREE.Vector3());
  vue.minX = Math.min(a.x, b.x, c.x, d.x) * 0.82;
  vue.maxX = Math.max(a.x, b.x, c.x, d.x) * 0.82;
  vue.minZ = Math.min(a.z, b.z, c.z, d.z);
  vue.maxZ = Math.max(a.z, b.z, c.z, d.z);
  if (vue.maxZ - vue.minZ > 26) vue.minZ = vue.maxZ - 26;
  /* never let the school wander off the wake map */
  vue.minX = Math.max(vue.minX, -TRAIL_R + 2);
  vue.maxX = Math.min(vue.maxX, TRAIL_R - 2);
  vue.minZ = Math.max(vue.minZ, -TRAIL_R + 2);
  vue.maxZ = Math.min(vue.maxZ, TRAIL_R - 2);
}

/* ============================================================================
  16 · ripples
   ========================================================================== */

const anneaux = [];
let anneauSuivant = 0;
let splashEnAttente = null;   // a drop that landed before the first frame

function initAnneaux() {
  for (let i = 0; i < RINGS; i++) anneaux.push(new THREE.Vector4(0, 0, -999, 0));
}

/* A real drop does not make one clean circle. The impact throws a crown, and
   the crown falls back as a handful of smaller rings a beat later — so a hard
   splash gets satellites, staggered in time, scattered around the point. */
function eclabousser(px, py, force) {
  versEau(px, py, 0, _v3);
  const x = _v3.x, z = _v3.z;
  ajouterAnneau(x, z, force);

  if (force > 0.5) {
    const n = force > 1.1 ? 3 : 2;
    for (let i = 0; i < n; i++) {
      const a = Math.random() * Math.PI * 2;
      const r = 0.22 + Math.random() * 0.4 * force;
      const petit = anneaux[anneauSuivant];
      anneauSuivant = (anneauSuivant + 1) % RINGS;
      /* a start time in the future: the shader sees age < 0 and waits */
      petit.set(x + Math.cos(a) * r, z + Math.sin(a) * r,
        temps + 0.10 + i * 0.07,
        THREE.MathUtils.clamp(force * (0.3 + Math.random() * 0.25), 0.05, 2));
    }
  }
  plink(force);
}

function ajouterAnneau(x, z, force) {
  const a = anneaux[anneauSuivant];
  anneauSuivant = (anneauSuivant + 1) % RINGS;
  a.set(x, z, temps, THREE.MathUtils.clamp(force, 0.05, 2));
}

/* ============================================================================
  17 · sound — filtered noise, no files
   ========================================================================== */

const son = { ctx: null, master: null, on: false };

function construireSon() {
  const AC = window.AudioContext || window.webkitAudioContext;
  if (!AC) return false;
  const ctx = new AC();
  son.ctx = ctx;

  const master = ctx.createGain();
  master.gain.value = 0;
  master.connect(ctx.destination);
  son.master = master;

  /* two seconds of noise, looped — the body of the water */
  const len = Math.floor(ctx.sampleRate * 2);
  const buf = ctx.createBuffer(1, len, ctx.sampleRate);
  const d = buf.getChannelData(0);
  let last = 0;
  for (let i = 0; i < len; i++) {
    const w = Math.random() * 2 - 1;
    last = (last + 0.035 * w) / 1.035;      // a touch of brown noise
    d[i] = last * 3.2;
  }

  const faire = (type, freq, q, gain) => {
    const src = ctx.createBufferSource();
    src.buffer = buf; src.loop = true;
    const f = ctx.createBiquadFilter();
    f.type = type; f.frequency.value = freq; f.Q.value = q;
    const g = ctx.createGain(); g.gain.value = gain;
    src.connect(f); f.connect(g); g.connect(master);
    src.start();
    return { src, f, g };
  };

  const haut = faire('bandpass', 950, 0.8, 0.5);   // surface shimmer
  faire('lowpass', 260, 0.7, 0.75);                // depth

  /* a slow sway so the loop never becomes audible */
  const lfo = ctx.createOscillator();
  lfo.frequency.value = 0.06;
  const lg = ctx.createGain();
  lg.gain.value = 420;
  lfo.connect(lg); lg.connect(haut.f.frequency);
  lfo.start();

  return true;
}

function plink(force) {
  if (!son.ctx || !son.on) return;
  const ctx = son.ctx;
  const t = ctx.currentTime;
  const o = ctx.createOscillator();
  const g = ctx.createGain();
  o.type = 'sine';
  const f0 = 520 + Math.random() * 420;
  o.frequency.setValueAtTime(f0, t);
  o.frequency.exponentialRampToValueAtTime(f0 * 0.45, t + 0.18);
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(0.06 * THREE.MathUtils.clamp(force, 0.2, 1.4), t + 0.008);
  g.gain.exponentialRampToValueAtTime(0.0001, t + 0.28);
  o.connect(g); g.connect(son.master);
  o.start(t); o.stop(t + 0.32);
}

/* ============================================================================
  18 · plumbing
   ========================================================================== */

function lerp(a, b, t) { return a + (b - a) * t; }
function fract(x) { return x - Math.floor(x); }
/* frame-rate independent exponential approach */
function damp(a, b, lambda, dt) { return a + (b - a) * (1 - Math.exp(-lambda * dt)); }

function cibleRGBA(w, h, samples) {
  const rt = new THREE.WebGLRenderTarget(w, h, {
    minFilter: THREE.LinearFilter,
    magFilter: THREE.LinearFilter,
    format: THREE.RGBAFormat,
    depthBuffer: false,
    stencilBuffer: false,
    /* the props are painted as flat shapes, so their silhouette is a hard
       geometric edge — and the sumi-e pass hunts for edges and darkens them,
       which would turn every stair-step into a visible jaggy */
    samples: samples || 0
  });
  rt.texture.colorSpace = THREE.NoColorSpace;
  rt.texture.generateMipmaps = false;
  rt.texture.wrapS = rt.texture.wrapT = THREE.ClampToEdgeWrapping;
  return rt;
}

function dimensionner() {
  cssW = Math.max(1, window.innerWidth);
  cssH = Math.max(1, window.innerHeight);
  prWanted = Math.min(window.devicePixelRatio || 1, 2);
  appliquerTaille(cssW, cssH, Math.min(prNow, prWanted));
}

function appliquerTaille(w, h, pr) {
  prNow = pr;
  renderer.setPixelRatio(pr);
  renderer.setSize(w, h, false);           // css/site.css owns the canvas box
  camera.aspect = w / h;
  camera.updateProjectionMatrix();
  camera.updateMatrixWorld();

  const tw = Math.max(2, Math.floor(w * pr));
  const th = Math.max(2, Math.floor(h * pr));
  if (!rtSous) { rtSous = cibleRGBA(tw, th, 4); rtMain = cibleRGBA(tw, th, 4); }
  else { rtSous.setSize(tw, th); rtMain.setSize(tw, th); }

  if (matEau) matEau.uniforms.uRes.value.set(tw, th);
  if (matPost) matPost.uniforms.uRes.value.set(tw, th);

  mesurerVue();
  if (decorsActuels.length) setDecorsInterne(decorsActuels);
}

/* ── the quality ladder ───────────────────────────────────────────────────
   We drop the pixel ratio first (cheapest to lose), then the sumi-e pass and
   the ink wake, then the size of the school. One rung at a time, and slow to
   climb back, so it never oscillates.
     2 · everything          1 · no sumi-e pass, no wake      0 · fewer koi
*/
let niveau = 2;
const NIVEAU_MAX = 2;
let moyenne = 16, lourd = 0, leger = 0;

function surveiller(ms) {
  moyenne = moyenne * 0.92 + ms * 0.08;

  if (moyenne > 23) {
    lourd++; leger = 0;
    if (lourd > 70) {
      lourd = 0;
      if (prNow > 1) appliquerTaille(cssW, cssH, Math.max(1, prNow - 0.25));
      else if (niveau > 0) niveau--;
    }
  } else { lourd = 0; }

  if (moyenne < 12.5) {
    leger++;
    if (leger > 260) {
      leger = 0;
      if (niveau < NIVEAU_MAX) niveau++;
      else if (prNow < prWanted) appliquerTaille(cssW, cssH, Math.min(prWanted, prNow + 0.25));
    }
  } else { leger = 0; }
}

/* ============================================================================
  19 · the frame
   ========================================================================== */

const invVP = new THREE.Matrix4();
let premierRendu = null;

function boucle() {
  requestAnimationFrame(boucle);
  if (!started) return;

  const t0 = performance.now();
  const dt = Math.min(clock.getDelta(), 0.05);
  if (document.hidden) return;

  /* reduced motion: the painting breathes, it does not swim */
  const calme = reducedMotion.matches ? 0.08 : 1;
  temps += dt * calme;
  uTemps.value = temps;

  for (const k in etat) doux[k] = damp(doux[k], etat[k], 4.5, dt);

  majCamera(dt);
  majBanc(dt * calme);

  koiMesh.corps.material.uniforms.uNage.value = calme;
  koiMesh.voiles.material.uniforms.uNage.value = calme;

  pluieMesh.material.uniforms.uOpacite.value = doux.pluie;
  pluieMesh.material.uniforms.uCalme.value = calme;

  brumeMesh.material.uniforms.uOpacite.value = doux.chute * chuteInfo.actif * 0.75;
  brumeMesh.material.uniforms.uCalme.value = calme;
  brumeMesh.material.uniforms.uBase.value.copy(chuteInfo.pos);
  brumeMesh.material.uniforms.uLarge.value = chuteInfo.larg;

  causMesh.material.uniforms.uOpacite.value =
    (1 - doux.ciel) * (0.45 + doux.ombre * 1.4);
  sillage.material.uniforms.uOpacite.value = (1 - doux.ciel) * (niveau >= 1 ? 1 : 0);

  /* clouds and the falls always face us */
  for (const kind of ['nuage', 'chute']) {
    const p = bassin[kind];
    if (!p) continue;
    for (const o of p.tous) if (o.visible) o.quaternion.copy(camera.quaternion);
  }

  matEau.uniforms.uRefraction.value = doux.refraction;
  matEau.uniforms.uCiel.value = doux.ciel;
  matEau.uniforms.uPluie.value = doux.pluie;
  matEau.uniforms.uCalme.value = calme;
  matEau.uniforms.uCam.value.copy(camera.position);
  invVP.multiplyMatrices(camera.matrixWorld, camera.projectionMatrixInverse);
  matEau.uniforms.uInvVP.value.copy(invVP);

  if (splashEnAttente) {
    const e = splashEnAttente;
    splashEnAttente = null;
    eclabousser(e.x, e.y, e.force);
  }

  if (niveau >= 1) majSillage(dt * calme);
  rendre(null);

  surveiller(performance.now() - t0);

  if (premierRendu) { const r = premierRendu; premierRendu = null; r(); }
}

/* the ping-pong: fade what was there, then stamp the school into it */
function majSillage(dt) {
  matFade.uniforms.uPrev.value = trailA.texture;
  matFade.uniforms.uFade.value = Math.exp(-dt * 1.35);
  matFade.uniforms.uTexel.value.set(1 / trailSize, 1 / trailSize);
  stamps.material.uniforms.uForce.value = 0.075 * Math.min(dt * 60, 2);

  renderer.setRenderTarget(trailB);
  renderer.render(quadFade, camera);        // opaque, no clear needed
  renderer.render(stamps, camTrail);

  const t = trailA; trailA = trailB; trailB = t;
  sillage.material.uniforms.uTrail.value = trailA.texture;
}

function rendre(sortie) {
  renderer.autoClear = false;

  /* ── pass 1 · everything under the surface, on white paper ─────────── */
  renderer.setRenderTarget(rtSous);
  renderer.setClearColor(PAPIER, 1);
  renderer.clear(true, true, true);
  renderer.render(sceneSous, camera);

  /* ── pass 2 · the water, then everything floating on it ────────────── */
  const post = niveau >= 2;
  renderer.setRenderTarget(post ? rtMain : sortie);
  renderer.clear(true, true, true);
  matEau.uniforms.uScene.value = rtSous.texture;
  renderer.render(quadEau, camera);         // the quad ignores the matrices
  renderer.clearDepth();
  renderer.render(sceneSur, camera);

  /* ── pass 3 · wet ink on washi ─────────────────────────────────────── */
  if (post) {
    renderer.setRenderTarget(sortie);
    renderer.clear(true, true, true);
    matPost.uniforms.uTex.value = rtMain.texture;
    renderer.render(quadPost, camera);
  }
}

/* ============================================================================
  20 · loading
   ========================================================================== */

async function charger(onProgress) {
  const loader = new GLTFLoader();
  const fichiers = [
    ['koi', 'assets/koi.glb'],
    ['rocher', 'assets/rocher.glb'],
    ['nenuphar', 'assets/nenuphar.glb'],
    ['bambou', 'assets/bambou.glb']
  ];
  const out = {};
  let faits = 0;

  await Promise.all(fichiers.map(([nom, url]) => new Promise((resolve) => {
    let fini = false;
    const done = (g) => {
      if (fini) return;
      fini = true;
      out[nom] = g || null;
      faits++;
      try { if (onProgress) onProgress(faits / fichiers.length); } catch (e) { /* ignore */ }
      resolve();
    };
    /* never let a hung CDN or a missing file stall the pond */
    const minuteur = setTimeout(() => done(null), 6000);
    loader.load(url,
      (gltf) => { clearTimeout(minuteur); done(gltf); },
      undefined,
      () => { clearTimeout(minuteur); done(null); });
  })));

  return out;
}

function nettoyerAttributs(g) {
  for (const k in g.attributes) {
    if (k !== 'position' && k !== 'normal') g.deleteAttribute(k);
  }
}

/* Pull the koi out of a glTF: normalise it to a unit length on Z and, if the
   file shipped a `dragon` blend shape, hand its delta back as an attribute. */
function koiDepuisGLTF(gltf) {
  if (!gltf || !gltf.scene) return null;
  let mesh = null;
  gltf.scene.updateMatrixWorld(true);
  gltf.scene.traverse((o) => { if (!mesh && o.isMesh && o.geometry) mesh = o; });
  if (!mesh) return null;

  const geo = mesh.geometry.clone();

  /* find the dragon target before we strip the morph data */
  let morph = null;
  const dict = mesh.morphTargetDictionary;
  const cibles = geo.morphAttributes && geo.morphAttributes.position;
  if (dict && cibles) {
    let idx = dict.dragon;
    if (idx === undefined) idx = dict.Dragon;
    if (idx === undefined && cibles.length === 1) idx = 0;   // only one? take it
    if (idx !== undefined && cibles[idx]) morph = cibles[idx].clone();
  }
  geo.morphAttributes = {};

  geo.applyMatrix4(mesh.matrixWorld);
  if (!geo.attributes.normal) geo.computeVertexNormals();
  nettoyerAttributs(geo);

  geo.computeBoundingBox();
  const c = new THREE.Vector3(); geo.boundingBox.getCenter(c);
  const s = new THREE.Vector3(); geo.boundingBox.getSize(s);
  geo.translate(-c.x, -c.y, -c.z);
  const l = Math.max(s.z, 0.0001);
  geo.scale(1 / l, 1 / l, 1 / l);

  if (morph) {
    /* the delta is a direction, so it takes the scale but never the offset,
       and it must ride the same world rotation the geometry just took */
    const n = new THREE.Matrix3().setFromMatrix4(mesh.matrixWorld);
    const a = morph.array;
    const v = new THREE.Vector3();
    for (let i = 0; i < morph.count; i++) {
      v.fromBufferAttribute(morph, i).applyMatrix3(n).multiplyScalar(1 / l);
      a[i * 3] = v.x; a[i * 3 + 1] = v.y; a[i * 3 + 2] = v.z;
    }
    morph.needsUpdate = true;
  }

  return { geo, morph };
}

/* a loaded prop, dressed in ink and measured */
function propDepuisGLTF(gltf, densite) {
  if (!gltf || !gltf.scene) return null;
  gltf.scene.updateMatrixWorld(true);

  const geos = [];
  gltf.scene.traverse((o) => {
    if (o.isMesh && o.geometry) {
      const g = o.geometry.clone();
      g.morphAttributes = {};
      g.applyMatrix4(o.matrixWorld);
      if (!g.attributes.normal) g.computeVertexNormals();
      nettoyerAttributs(g);
      if (!g.index) {
        const n = g.attributes.position.count;
        const a = new Uint32Array(n);
        for (let i = 0; i < n; i++) a[i] = i;
        g.setIndex(new THREE.BufferAttribute(a, 1));
      }
      geos.push(g);
    }
  });
  if (!geos.length) return null;

  const geo = geos.length === 1 ? geos[0] : fusionner(geos);
  attributsSolo(geo);
  geo.computeBoundingBox();
  const b = geo.boundingBox;
  const c = new THREE.Vector3(); b.getCenter(c);
  geo.translate(-c.x, -b.min.y, -c.z);
  geo.computeBoundingBox();
  const s = new THREE.Vector3(); geo.boundingBox.getSize(s);

  const grp = new THREE.Group();
  grp.add(new THREE.Mesh(geo, matProp(densite)));
  grp.userData.largeur = Math.max(s.x, s.z, 0.001);
  return grp;
}

/* ============================================================================
  21 · boot
   ========================================================================== */

async function init(opts) {
  const o = opts || {};
  const onProgress = o.onProgress;

  if (!supported) {
    try { if (onProgress) onProgress(1); } catch (e) { /* ignore */ }
    return;
  }
  if (started) return;

  canvas = o.canvas || document.getElementById('scene');
  if (!canvas) { supported = false; API.supported = false; return; }

  try {
    renderer = new THREE.WebGLRenderer({
      canvas,
      antialias: true,
      alpha: false,
      /* snapshot() re-renders immediately before it reads the buffer, in the
         same task, so we do not pay for preserveDrawingBuffer all frame long */
      preserveDrawingBuffer: false,
      powerPreference: 'high-performance'
    });
  } catch (err) {
    supported = false;
    API.supported = false;
    try { if (onProgress) onProgress(1); } catch (e) { /* ignore */ }
    return;
  }

  renderer.setClearColor(PAPIER, 1);
  renderer.autoClear = false;

  clock = new THREE.Clock();
  sceneSous = new THREE.Scene();
  sceneSur = new THREE.Scene();

  camera = new THREE.PerspectiveCamera(32, 1, 0.3, 500);
  camera.position.copy(camPos);
  camera.lookAt(camVise);

  initAnneaux();
  initBanc();

  /* ── full-screen quads ──────────────────────────────────────────────── */
  const plein = new THREE.PlaneGeometry(2, 2);

  matEau = new THREE.ShaderMaterial({
    vertexShader: PLEIN_VERT,
    fragmentShader: EAU_FRAG,
    depthTest: false, depthWrite: false,
    uniforms: {
      uScene: { value: null },
      uCam: { value: new THREE.Vector3() },
      uInvVP: { value: new THREE.Matrix4() },
      uRes: { value: new THREE.Vector2(1, 1) },
      uTime: uTemps,
      uRefraction: { value: 0.2 },
      uCiel: { value: 0 },
      uPluie: { value: 0 },
      uCalme: { value: 1 },
      uInk: { value: new THREE.Vector3(...ENCRE) },
      uRings: { value: anneaux }
    }
  });
  matEau.defines = { RINGS: RINGS };
  quadEau = new THREE.Mesh(plein, matEau);
  quadEau.frustumCulled = false;

  matPost = new THREE.ShaderMaterial({
    vertexShader: PLEIN_VERT,
    fragmentShader: POST_FRAG,
    depthTest: false, depthWrite: false,
    uniforms: {
      uTex: { value: null },
      uRes: { value: new THREE.Vector2(1, 1) },
      uBord: { value: 0.74 },
      uGrain: { value: 0.052 }
    }
  });
  quadPost = new THREE.Mesh(plein, matPost);
  quadPost.frustumCulled = false;

  matFade = new THREE.ShaderMaterial({
    vertexShader: PLEIN_VERT,
    fragmentShader: FADE_FRAG,
    depthTest: false, depthWrite: false,
    uniforms: {
      uPrev: { value: null },
      uFade: { value: 0.98 },
      uTexel: { value: new THREE.Vector2(1 / trailSize, 1 / trailSize) }
    }
  });
  quadFade = new THREE.Mesh(plein, matFade);
  quadFade.frustumCulled = false;

  /* the wake map and the orthographic camera that writes it:
     world +X runs right, world +Z runs *down* the texture */
  trailA = cibleRGBA(trailSize, trailSize);
  trailB = cibleRGBA(trailSize, trailSize);
  camTrail = new THREE.OrthographicCamera(-TRAIL_R, TRAIL_R, TRAIL_R, -TRAIL_R, 0.1, 40);
  camTrail.position.set(0, 12, 0);
  camTrail.up.set(0, 0, -1);
  camTrail.lookAt(0, 0, 0);
  camTrail.updateMatrixWorld();

  /* both halves of the ping-pong start as bare paper */
  for (const rt of [trailA, trailB]) {
    renderer.setRenderTarget(rt);
    renderer.setClearColor(0x000000, 1);
    renderer.clear(true, false, false);
  }
  renderer.setRenderTarget(null);
  renderer.setClearColor(PAPIER, 1);

  construireAmbiance();
  sillage.material.uniforms.uTrail.value = trailA.texture;

  /* ── assets ─────────────────────────────────────────────────────────── */
  let gltfs = {};
  try { gltfs = await charger(onProgress); } catch (err) { gltfs = {}; }

  let koi = null;
  try { koi = koiDepuisGLTF(gltfs.koi); } catch (err) { koi = null; }
  if (!koi) koi = { geo: koiProcedural(), morph: null };   // the pond is never empty
  try {
    construireKoi(koi.geo, koi.morph);
  } catch (err) {
    /* a malformed model must never cost us the whole pond — start over clean */
    construireKoi(koiProcedural(), null);
  }

  for (const nom of ['rocher', 'nenuphar', 'bambou']) {
    let prop = null;
    try { prop = propDepuisGLTF(gltfs[nom], DENSITE[nom]); } catch (err) { prop = null; }
    if (prop) modeles[nom] = prop;
  }
  /* rocher-2 is the same rock, re-cut, when we have a model for it */
  if (modeles.rocher) {
    try {
      const v = modeles.rocher.clone(true);
      v.rotation.y = 2.1;
      v.scale.set(1, 0.72, 1.15);
      const w = new THREE.Group();
      w.add(v);
      w.userData = Object.assign({}, modeles.rocher.userData);
      modeles['rocher-2'] = w;
    } catch (err) { /* fall through to the procedural variant */ }
  }

  window.addEventListener('resize', dimensionner, { passive: true });
  dimensionner();

  started = true;
  if (decorsActuels.length) setDecorsInterne(decorsActuels);

  try { if (onProgress) onProgress(1); } catch (e) { /* ignore */ }

  clock.getDelta();                       // swallow the loading time
  const attente = new Promise((res) => {
    premierRendu = res;
    /* a hidden tab never fires rAF — never leave page.js waiting on us */
    setTimeout(() => { if (premierRendu) { premierRendu = null; res(); } }, 2500);
  });
  boucle();
  await attente;
}

/* ============================================================================
  22 · public API
   ========================================================================== */

const API = {
  supported,

  init,

  setState(s) {
    if (!supported || !s) return;
    for (const k in etat) {
      if (typeof s[k] === 'number' && isFinite(s[k])) etat[k] = s[k];
    }
  },

  setDecors(liste) {
    if (!supported) return;
    setDecorsInterne(liste);
  },

  setPointer(x, y) {
    if (!supported || !started) return;
    if (x === null || y === null || x === undefined || y === undefined) {
      souris.actif = false;
      return;
    }
    souris.actif = true;
    versEau(x, y, 0, _v3);
    souris.x = _v3.x;
    souris.z = _v3.z;
  },

  splash(x, y, force) {
    if (!supported) return;
    const f = (force === undefined) ? 1 : force;
    /* the intro drop can land before the first frame — hold it, don't lose it */
    if (!camera) { splashEnAttente = { x: x, y: y, force: f }; return; }
    eclabousser(x, y, f);
  },

  setSound(on) {
    if (!supported) return;
    if (on) {
      /* built lazily — this only ever runs inside a click handler */
      if (!son.ctx && !construireSon()) return;
      if (son.ctx.state === 'suspended') son.ctx.resume();
      son.on = true;
      const t = son.ctx.currentTime;
      son.master.gain.cancelScheduledValues(t);
      son.master.gain.setValueAtTime(son.master.gain.value, t);
      son.master.gain.linearRampToValueAtTime(0.16, t + 1.2);
    } else if (son.ctx) {
      son.on = false;
      const t = son.ctx.currentTime;
      son.master.gain.cancelScheduledValues(t);
      son.master.gain.setValueAtTime(son.master.gain.value, t);
      son.master.gain.linearRampToValueAtTime(0.0, t + 0.6);
    }
  },

  snapshot() {
    if (!supported || !started) return null;
    const pr = prNow;
    const niv = niveau;
    try {
      niveau = NIVEAU_MAX;                            // always the full look
      /* exactly twice the CSS resolution, as the wallpaper dialog promises.
         Going higher is tempting and wrong: it is a synchronous re-render of
         every pass, and 4x would stall the main thread for a visible beat. */
      appliquerTaille(cssW, cssH, 2);
      camera.updateMatrixWorld();
      invVP.multiplyMatrices(camera.matrixWorld, camera.projectionMatrixInverse);
      matEau.uniforms.uInvVP.value.copy(invVP);
      matEau.uniforms.uCam.value.copy(camera.position);
      rendre(null);
      return renderer.domElement.toDataURL('image/png');
    } catch (err) {
      return null;
    } finally {
      niveau = niv;
      appliquerTaille(cssW, cssH, pr);
    }
  }
};

/* When WebGL is missing every method above already short-circuits, but make
   the contract explicit: nothing here may ever throw. */
if (!supported) {
  API.init = function () { return Promise.resolve(); };
  API.setState = function () {};
  API.setDecors = function () {};
  API.setPointer = function () {};
  API.splash = function () {};
  API.setSound = function () {};
  API.snapshot = function () { return null; };
}

window.Scene = API;
