/* =====================================================================
   js/page.js — everything that is not rendering.

   Owns: the scroll keyframe engine, zones, decor measurement, the intro,
   navigation, dialogs, the cookie banner, the project wheel, the pointer
   and the sound toggle.  It is the only consumer of `window.Scene`
   (see CONTRACT.md § "js/scene.js — public API").

   No framework, no build step.  Every call into Scene is optional-chained
   so the page keeps working if js/scene.js failed to load at all.
   One rAF loop drives everything; layout is read outside of it and cached.
   ===================================================================== */

/* ---------------------------------------------------------------------
   0 · CONFIG — the only things you should ever need to edit.
   --------------------------------------------------------------------- */

const CONFIG = {
  /* Site name — used for the wallpaper file name and the mail subject. */
  nom: 'Koi',

  /*  ⚠️  PLACEHOLDER ADDRESS — NOT A REAL MAILBOX.  ⚠️
      Replace this with your own address before putting the site online.
      It is revealed as selectable text when a [data-mail] button is used;
      nothing is ever sent from the page itself.                        */
  email: 'hello@example.invalid',

  /* Subject pre-filled in the mailto: link. */
  sujetMail: 'Hello from the pond',

  /* Social links (the markup already carries these; kept here so one
     place governs them if you wire them up from JS later).            */
  liens: {
    github: 'https://github.com/al1103',
    linkedin: 'https://www.linkedin.com/'
  },

  /* localStorage key holding the cookie answer ('granted' | 'denied'). */
  cleCookies: 'koi.cookies',

  /* Delay before the cookie banner appears, in ms. */
  delaiCookies: 4500,

  /* Intro: how long the ink drop falls, in ms (mirrored into --chute). */
  chute: 900,

  /* Hard ceiling on Scene.init() — past this the page is revealed anyway
     so a hung WebGL init can never leave a blank screen.               */
  delaiInitMax: 12000,

  /* Project wheel geometry. Every title is a spoke: it keeps its left end on
     a fixed vertical line and rides up the wheel as you scroll, so the fan
     separates vertically instead of knotting together at a shared pivot.
     `rayon` is derived at runtime from the REAL rendered line height, so the
     spacing holds at any viewport and any type size. */
  roue: {
    pas: 16,          // degrees of tilt between neighbouring titles
    ecart: 1.55,      // neighbour clearance, in rendered line-box heights
    fenetre: 1.7,     // hide a title further than this many steps from readable
    detente: 0.9,     // 0..1 — how strongly the wheel dwells on each title
    rayonMax: 0.95    // cap the wheel radius at this fraction of scene height
  }
};

/* ---------------------------------------------------------------------
   1 · Small helpers
   --------------------------------------------------------------------- */

const racine = document.documentElement;
const clamp = (v, a = 0, b = 1) => (v < a ? a : v > b ? b : v);
const lerp = (a, b, t) => a + (b - a) * t;
/** Classic smoothstep ease, used for every keyframe interpolation. */
const douce = t => { t = clamp(t); return t * t * (3 - 2 * t); };
/** Absolute document Y of an element's border box. */
const docY = el => el.getBoundingClientRect().top + window.scrollY;

const moinsDeMouvement = window.matchMedia('(prefers-reduced-motion: reduce)');
const estMobile = () => window.innerWidth <= 760;

/** localStorage can throw (private mode, blocked third-party storage). */
const stock = {
  get(k) { try { return localStorage.getItem(k); } catch { return null; } },
  set(k, v) { try { localStorage.setItem(k, v); } catch { /* ignore */ } },
  del(k) { try { localStorage.removeItem(k); } catch { /* ignore */ } }
};

/** Every Scene entry point, guarded. `S()` is null until scene.js lands. */
const S = () => window.Scene || null;
const sceneEtat = s => window.Scene?.setState?.(s);
const sceneDecors = d => window.Scene?.setDecors?.(d);
const scenePointeur = (x, y) => window.Scene?.setPointer?.(x, y);
const sceneSplash = (x, y, f) => window.Scene?.splash?.(x, y, f);

/* ---------------------------------------------------------------------
   2 · The state the scene is driven with.
   Keys and ranges come straight from CONTRACT.md.  These defaults are
   only ever visible before the first keyframe, which is at Y ≈ 0.
   --------------------------------------------------------------------- */

const ETAT_BASE = {
  foule: 0, pigment: 0, taille: 0.58, petits: 0.66, ombre: 0.25,
  prof: 0.07, refraction: 0.15, curio: 0.6, cortege: 0, chute: 0,
  ciel: 0, meta: 0, pluie: 0
};
const CLES_ETAT = Object.keys(ETAT_BASE);

/* The single object pushed to Scene.setState each frame (reused, never
   reallocated, so the scene can hold onto it without churn). */
const etatCourant = { ...ETAT_BASE };

/* ---------------------------------------------------------------------
   3 · Measured layout — recomputed on load, on resize, and whenever the
   document's height changes.  Nothing below is read inside the rAF loop.
   --------------------------------------------------------------------- */

let images = [];      // keyframes: {y, etat} sorted by y, etat cumulative
let zones = [];       // {nom, haut, bas, rampe}
let decors = [];      // {kind, level, flip, dx, dy, w, h, vivant, el}
let reperes = [];     // {bouton, haut, bas}
let terre = null;     // {haut, course} — the project wheel's scroll range
let vh = window.innerHeight;

/** Collect every [data-etat] element and turn it into a sorted,
 *  cumulative keyframe track.  A keyframe only declares what it changes;
 *  everything else is inherited from the keyframe before it. */
function mesurerImages() {
  const brut = [];
  for (const el of document.querySelectorAll('[data-etat]')) {
    let etat;
    try { etat = JSON.parse(el.dataset.etat); }
    catch { continue; }                        // malformed JSON → skip
    if (!etat || typeof etat !== 'object') continue;
    /* `.cle` markers are zero-size and sit at their own --y; sections and
       blocks use their top edge.  Both are just the border-box top. */
    brut.push({ y: docY(el), etat });
  }
  brut.sort((a, b) => a.y - b.y);

  /* Accumulate so each keyframe carries a complete state. */
  let courant = { ...ETAT_BASE };
  images = brut.map(k => {
    courant = { ...courant, ...k.etat };
    return { y: k.y, etat: courant };
  });
}

/** `.zone[data-zone]` bands → a 0..1 coverage value merged into the state. */
function mesurerZones() {
  zones = [];
  for (const el of document.querySelectorAll('.zone[data-zone]')) {
    const r = el.getBoundingClientRect();
    const haut = r.top + window.scrollY;
    const h = r.height || 1;
    zones.push({
      nom: el.dataset.zone,
      haut,
      bas: haut + h,
      /* Ramp in and out over whichever is shorter: most of a viewport, or
         a quarter of the band — so short bands still reach 1. */
      rampe: Math.max(1, Math.min(vh * 0.8, h * 0.25))
    });
  }
}

/** `.decor` rectangles → cached document-space boxes.
 *  A decor inside a `position:sticky` ancestor (the project wheel) moves
 *  with it, so it is flagged `vivant` and re-measured in the read phase
 *  of the frame instead of being cached. */
function mesurerDecors() {
  decors = [];
  for (const el of document.querySelectorAll('.decor')) {
    const r = el.getBoundingClientRect();
    decors.push({
      el,
      kind: el.dataset.img || '',
      level: el.dataset.niveau || 'dessous',
      flip: el.hasAttribute('data-retourne'),
      dx: r.left + window.scrollX,
      dy: r.top + window.scrollY,
      w: r.width,
      h: r.height,
      vivant: aAncetreCollant(el)
    });
  }
}

function aAncetreCollant(el) {
  for (let p = el.parentElement; p && p !== document.body; p = p.parentElement) {
    if (getComputedStyle(p).position === 'sticky') return true;
  }
  return false;
}

/** Nav dots → the document range of the section each one points at. */
function mesurerReperes() {
  reperes = [];
  for (const b of document.querySelectorAll('.reperes button[data-vers]')) {
    const cible = document.querySelector(b.dataset.vers);
    if (!cible) continue;
    const section = cible.closest('.ecran') || cible;
    const r = section.getBoundingClientRect();
    reperes.push({ bouton: b, haut: r.top + window.scrollY, bas: r.top + window.scrollY + r.height });
  }
}

function mesurerTerre() {
  const el = document.querySelector('.terre');
  if (!el) { terre = null; return; }
  const r = el.getBoundingClientRect();
  /* `.terre` is 300vh (220vh on mobile), so the scroll course is normally
     ample. Guard the degenerate case anyway: if it were ever shorter than
     the viewport, a 1px course would make the wheel snap between titles
     instead of turning. Fall back to the block's own height. */
  terre = { haut: r.top + window.scrollY, course: Math.max(r.height - vh, r.height * 0.5, 1) };
}

function toutMesurer() {
  vh = window.innerHeight;
  mesurerImages();
  mesurerZones();
  mesurerDecors();
  mesurerReperes();
  mesurerTerre();
  mesurerRoue();
}

/* Debounced remeasure, shared by resize / fonts / document growth. */
let tRemesure = 0;
function remesurerBientot(delai = 120) {
  clearTimeout(tRemesure);
  tRemesure = setTimeout(toutMesurer, delai);
}

/* ---------------------------------------------------------------------
   4 · The scroll keyframe engine
   --------------------------------------------------------------------- */

/** Fill `etatCourant` from the playhead position. */
function calculerEtat(tete) {
  if (!images.length) return;

  /* Before the first / after the last keyframe: hold. */
  if (tete <= images[0].y) { Object.assign(etatCourant, images[0].etat); return; }
  const dernier = images[images.length - 1];
  if (tete >= dernier.y) { Object.assign(etatCourant, dernier.etat); return; }

  /* Linear scan from a cached cursor — the playhead only ever creeps. */
  let i = indiceCache;
  while (i > 0 && images[i].y > tete) i--;
  while (i < images.length - 2 && images[i + 1].y <= tete) i++;
  indiceCache = i;

  const a = images[i], b = images[i + 1];
  const span = b.y - a.y;
  const t = span > 0 ? douce((tete - a.y) / span) : 1;

  for (const k of CLES_ETAT) {
    const va = a.etat[k], vb = b.etat[k];
    etatCourant[k] = (va === undefined || vb === undefined)
      ? (vb === undefined ? (va ?? 0) : vb)
      : lerp(va, vb, t);
  }
}
let indiceCache = 0;

/** Zones override their own key (currently just `pluie`). */
function appliquerZones(tete) {
  for (const z of zones) {
    const entree = clamp((tete - z.haut) / z.rampe);
    const sortie = clamp((z.bas - tete) / z.rampe);
    etatCourant[z.nom] = douce(entree) * douce(sortie);
  }
}

/* ---------------------------------------------------------------------
   5 · Decors pushed to the scene each frame
   --------------------------------------------------------------------- */

function pousserDecors(sy) {
  /* A fresh array each frame: the objects are allocated anyway, and this
     way scene.js may safely hold on to the list it is handed. */
  const listeDecors = [];
  const marge = vh * 0.6;                       // how far off-screen we still send
  for (const d of decors) {
    let x = d.dx, y = d.dy - sy, w = d.w, h = d.h;
    if (d.vivant) {
      /* Sticky ancestor: this one genuinely moves. Reading it here, in the
         frame's read phase before any DOM write, keeps layout clean. */
      const r = d.el.getBoundingClientRect();
      x = r.left; y = r.top; w = r.width; h = r.height;
    }
    if (y + h < -marge || y > vh + marge) continue;
    listeDecors.push({ kind: d.kind, level: d.level, flip: d.flip, x, y, w, h });
  }
  sceneDecors(listeDecors);
}

/* ---------------------------------------------------------------------
   6 · The project wheel
   `.terre` holds a sticky `.roue-scene` and a visually hidden `ol.roue`.
   We build a visible fan of titles that pivots from the bottom-left.
   --------------------------------------------------------------------- */

let motsRoue = [];        // {el, index}
let roueConteneur = null;
let hauteurMot = 0;       // rendered line-box height of one title, px
let rayonRoue = 0;        // wheel radius, px — derived from hauteurMot

/** The wheel's radius is what sets how far apart neighbours sit vertically:
 *  two titles one step apart clear each other by about `rayon * pas` px.
 *  Deriving it from the measured line height (rather than a guessed
 *  constant) is what makes the fan legible at any type size. */
function mesurerRoue() {
  if (!motsRoue.length) return;
  /* offsetHeight is the untransformed layout height — unaffected by the
     rotation we are about to apply. */
  hauteurMot = motsRoue[0].el.offsetHeight || 1;
  const pasRad = CONFIG.roue.pas * Math.PI / 180;
  const plafond = (roueConteneur?.parentElement?.offsetHeight || vh) * CONFIG.roue.rayonMax;
  rayonRoue = Math.min(CONFIG.roue.ecart * hauteurMot / pasRad, plafond);
}

function construireRoue() {
  const scene = document.querySelector('.terre .roue-scene');
  const liste = document.querySelector('.terre ol.roue');
  if (!scene || !liste) return;

  const liens = [...liste.querySelectorAll('li > a')];
  if (!liens.length) return;

  roueConteneur = document.createElement('div');
  roueConteneur.className = 'roue-visuelle';
  /* Positioned inline so the wheel works whatever the stylesheet does. */
  Object.assign(roueConteneur.style, {
    position: 'absolute',
    left: 'var(--marge, 6vw)',
    right: '0',
    top: '0',
    bottom: '0',
    pointerEvents: 'none'
  });

  liens.forEach((a, i) => {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'roue-mot titre';
    b.textContent = a.textContent.trim();
    b.dataset.projet = a.dataset.projet || '';
    Object.assign(b.style, {
      position: 'absolute',
      left: '0',
      top: '50%',
      /* Pivot is the title's OWN left-centre, and its left end never moves
         horizontally — that is what keeps tilted titles from swinging across
         the left edge and being cut mid-word. */
      transformOrigin: '0 50%',
      /* Typography (font, size, line-height, white-space) belongs to
         css/site.css — `.roue-mot` carries `.titre` and inherits the
         display face from it. Nothing here may override that. */
      background: 'none',
      border: '0',
      padding: '0',
      margin: '0',
      color: 'inherit',
      cursor: 'pointer',
      pointerEvents: 'auto',
      willChange: 'transform, opacity'
    });
    b.addEventListener('click', () => ouvrirDialogue('projets'));
    roueConteneur.appendChild(b);
    motsRoue.push({ el: b, index: i });
  });

  scene.appendChild(roueConteneur);

  /* The hidden <ol> stays in the accessibility tree for the no-WebGL
     fallback, but must not double every tab stop while the wheel is up. */
  if (!racine.classList.contains('sans-webgl')) {
    for (const a of liens) a.tabIndex = -1;
  }
}

function animerRoue(sy) {
  if (!terre || !motsRoue.length || !rayonRoue) return;
  const C = CONFIG.roue;
  const n = motsRoue.length;
  const p = clamp((sy - terre.haut) / terre.course);

  /* Wheel position: title i is exactly readable when `tete === i`. Running
     from -0.5 to n-0.5 means the fan arrives and leaves off-centre rather
     than starting and ending on a title. The detent makes the wheel linger
     on each title and hurry between them, so there is almost always one
     clear subject instead of two half-faded ones. */
  const tete = detente(p * n - 0.5, C.detente);

  /* Whichever title is nearest the readable angle is THE subject — even
     mid-transition, when neither is fully faded in. That guarantees exactly
     one tab stop and one click target at all times, never two and never
     none. */
  let sujet = motsRoue[0];
  for (const m of motsRoue) {
    if (Math.abs(m.index - tete) < Math.abs(sujet.index - tete)) sujet = m;
  }

  for (const m of motsRoue) {
    const st = m.el.style;
    const focus = document.activeElement === m.el;
    /* Steps away from readable. Positive = still below, hasn't arrived yet. */
    const ecart = m.index - tete;
    const u = Math.abs(ecart);

    /* Out of the window: hide it outright so it cannot be tabbed or clicked.
       A focused title is always kept on screen, wherever the wheel is. */
    if (u > C.fenetre && !focus) {
      if (m.cache !== true) { st.visibility = 'hidden'; m.cache = true; }
      majAccesMot(m, false, focus);
      continue;
    }
    if (m.cache !== false) { st.visibility = 'visible'; m.cache = false; }

    const theta = ecart * C.pas;                       // degrees of tilt
    /* Each title keeps its left end on the same vertical line and slides up
       the wheel: neighbours separate by about `rayon * pas` px, which is
       `ecart` line-heights of clear air. The -H/2 centres the line box on
       its own pivot. */
    const y = rayonRoue * Math.sin(theta * Math.PI / 180) - hauteurMot / 2;
    st.transform = `translateY(${y.toFixed(1)}px) rotate(${theta.toFixed(2)}deg)`;

    /* Hard falloff: by half a step off, a title is already a faint trace, so
       at any moment exactly one of them reads as the subject. */
    const r = clamp(1 - u / 0.8);
    st.opacity = focus ? '1' : (0.07 + 0.93 * Math.pow(r, 1.8)).toFixed(3);

    majAccesMot(m, m === sujet, focus);
  }
}

/** A smooth detent: slope is (1 - a) at each integer and (1 + a) between
 *  them, so the wheel rests on a title and accelerates through the gaps.
 *  Exactly periodic, so a title is dead-on readable at every integer. */
function detente(w, a) {
  return w - a * Math.sin(2 * Math.PI * w) / (2 * Math.PI);
}

/** Only the readable title is a tab stop and a click target; the ghosts are
 *  decoration. A title that currently holds focus is never taken out of the
 *  tab order or hidden from assistive tech under the visitor's feet. */
function majAccesMot(m, sujet, focus) {
  const st = m.el.style;
  const pe = sujet ? 'auto' : 'none';
  if (st.pointerEvents !== pe) st.pointerEvents = pe;
  if (focus) return;
  const voulu = sujet ? 0 : -1;
  if (m.el.tabIndex !== voulu) {
    m.el.tabIndex = voulu;
    if (sujet) m.el.removeAttribute('aria-hidden');
    else m.el.setAttribute('aria-hidden', 'true');
  }
}

/* ---------------------------------------------------------------------
   7 · Navigation — dots, aria-current, mobile menu
   --------------------------------------------------------------------- */

let repereActif = null;

function majRepereActif(tete) {
  let gagnant = null;
  for (const r of reperes) {
    if (tete >= r.haut && tete < r.bas) { gagnant = r.bouton; break; }
    if (tete >= r.haut) gagnant = r.bouton;          // fall back to the last passed
  }
  if (gagnant === repereActif) return;
  if (repereActif) repereActif.removeAttribute('aria-current');
  if (gagnant) gagnant.setAttribute('aria-current', 'true');
  repereActif = gagnant;
}

function allerVers(selecteur, versLeHaut) {
  const cible = document.querySelector(selecteur);
  if (!cible) return;
  const r = cible.getBoundingClientRect();
  const haut = r.top + window.scrollY;
  const y = versLeHaut
    ? haut - vh * 0.08
    : haut + r.height / 2 - vh / 2;
  window.scrollTo({
    top: Math.max(0, y),
    behavior: moinsDeMouvement.matches ? 'auto' : 'smooth'
  });
}

function fermerMenu() {
  racine.classList.remove('menu-ouvert');
  document.querySelector('.menu-bouton')?.setAttribute('aria-expanded', 'false');
}

function brancherNav() {
  for (const b of document.querySelectorAll('.reperes button[data-vers]')) {
    b.addEventListener('click', () => {
      allerVers(b.dataset.vers, b.hasAttribute('data-haut'));
      fermerMenu();
    });
  }

  const menu = document.querySelector('.menu-bouton');
  menu?.addEventListener('click', () => {
    const ouvert = racine.classList.toggle('menu-ouvert');
    menu.setAttribute('aria-expanded', String(ouvert));
  });

  /* The logo goes home. */
  document.querySelector('.logo-nh')?.addEventListener('click', e => {
    e.preventDefault();
    window.scrollTo({ top: 0, behavior: moinsDeMouvement.matches ? 'auto' : 'smooth' });
    fermerMenu();
  });
}

/* ---------------------------------------------------------------------
   8 · Dialogs
   --------------------------------------------------------------------- */

let dialogueOuvert = null;

function ouvrirDialogue(id) {
  const d = document.getElementById(id);
  if (!d || typeof d.showModal !== 'function') return;
  if (d.open) return;
  try { d.showModal(); } catch { return; }
  dialogueOuvert = d;
  /* While a dialog is up the scene must stop chasing the pointer. */
  scenePointeur(null, null);
  if (id === 'wallpaper') peindreApercu(d);
  d.querySelector('.croix')?.focus({ preventScroll: true });
}

function brancherDialogues() {
  /* Anything carrying data-about opens the matching <dialog>. */
  document.addEventListener('click', e => {
    const dec = e.target.closest('[data-about]');
    if (!dec) return;
    e.preventDefault();

    /* `.roue-tout` carries its own heading via data-titre. */
    const d = document.getElementById(dec.dataset.about);
    if (d && dec.dataset.titre) {
      const h = d.querySelector('.titre');
      if (h) {
        if (h.dataset.titreOrigine === undefined) h.dataset.titreOrigine = h.textContent;
        h.textContent = dec.dataset.titre;
      }
    } else if (d) {
      const h = d.querySelector('.titre');
      if (h && h.dataset.titreOrigine !== undefined) h.textContent = h.dataset.titreOrigine;
    }

    ouvrirDialogue(dec.dataset.about);
    fermerMenu();
  });

  for (const d of document.querySelectorAll('dialog')) {
    d.querySelector('.croix')?.addEventListener('click', () => d.close());
    /* Native Escape fires `cancel` then `close`; we only track `close`. */
    d.addEventListener('close', () => { if (dialogueOuvert === d) dialogueOuvert = null; });
    /* Clicking the veil outside the body closes it too. */
    d.addEventListener('click', e => { if (e.target === d) d.close(); });
    /* Internal "#projets" anchors inside the list shouldn't navigate. */
    d.addEventListener('click', e => {
      const a = e.target.closest('a[href^="#"]');
      if (a) e.preventDefault();
    });
  }
}

/* ---------------------------------------------------------------------
   9 · The email reveal
   mailto: is routinely blocked inside sandboxed frames, so the address is
   also shown as selectable text.  Nothing here ever sends anything, and
   the page never claims that it did.
   --------------------------------------------------------------------- */

function revelerMail(bouton) {
  if (bouton.dataset.mailOuvert === '1') {
    bouton.nextElementSibling?.querySelector('a')?.focus();
    return;
  }
  bouton.dataset.mailOuvert = '1';

  const enveloppe = document.createElement('span');
  enveloppe.className = 'mail-revele';
  enveloppe.style.display = 'inline-grid';
  enveloppe.style.gap = '.4em';
  enveloppe.style.justifyItems = 'start';

  const lien = document.createElement('a');
  lien.className = 'mot';
  lien.href = `mailto:${CONFIG.email}?subject=${encodeURIComponent(CONFIG.sujetMail)}`;
  lien.textContent = CONFIG.email;
  lien.style.userSelect = 'text';

  const note = document.createElement('span');
  note.className = 'label';
  note.textContent = 'Select and copy it if your mail app does not open.';

  enveloppe.append(lien, note);
  bouton.insertAdjacentElement('afterend', enveloppe);

  /* Best-effort clipboard copy — silently ignored where it is unavailable. */
  navigator.clipboard?.writeText?.(CONFIG.email)
    .then(() => { note.textContent = 'Copied to your clipboard.'; })
    .catch(() => { /* leave the original hint */ });

  lien.focus({ preventScroll: true });
}

function brancherMail() {
  document.addEventListener('click', e => {
    const b = e.target.closest('[data-mail]');
    if (!b) return;
    e.preventDefault();
    revelerMail(b);
  });
}

/* ---------------------------------------------------------------------
   10 · The wallpaper dialog
   --------------------------------------------------------------------- */

function messageWallpaper(dialogue, texte) {
  let p = dialogue.querySelector('.demo-message');
  if (!p) {
    p = document.createElement('p');
    p.className = 'label demo-message';
    dialogue.querySelector('.about-demo .texte')?.appendChild(p);
  }
  p.textContent = texte;
}

/** Paint the live frame into `canvas.demo` as a preview. */
function peindreApercu(dialogue) {
  const toile = dialogue.querySelector('canvas.demo');
  if (!toile) return;
  const ctx = toile.getContext('2d');
  if (!ctx) return;

  const url = (() => { try { return S()?.snapshot?.(); } catch { return null; } })();
  if (!url) {
    ctx.clearRect(0, 0, toile.width, toile.height);
    ctx.fillStyle = '#f0f0f1';
    ctx.fillRect(0, 0, toile.width, toile.height);
    messageWallpaper(dialogue, 'The pond is not running, so there is nothing to save right now.');
    return;
  }
  const img = new Image();
  img.onload = () => {
    /* cover-fit the snapshot into the preview box */
    const e = Math.max(toile.width / img.width, toile.height / img.height);
    const w = img.width * e, h = img.height * e;
    ctx.clearRect(0, 0, toile.width, toile.height);
    ctx.drawImage(img, (toile.width - w) / 2, (toile.height - h) / 2, w, h);
  };
  img.onerror = () => messageWallpaper(dialogue, 'The preview could not be drawn.');
  img.src = url;
}

function brancherWallpaper() {
  document.addEventListener('click', e => {
    const b = e.target.closest('[data-shot]');
    if (!b) return;
    e.preventDefault();
    const dialogue = b.closest('dialog');
    try {
      const url = S()?.snapshot?.();
      if (!url) throw new Error('no frame');
      const a = document.createElement('a');
      a.href = url;
      a.download = `${CONFIG.nom.toLowerCase()}-wallpaper-${Date.now()}.png`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      /* Downloads are blocked outright in some sandboxed contexts and we
         get no event either way, so we never claim it succeeded. */
      if (dialogue) messageWallpaper(dialogue,
        'Sent to your browser. If nothing arrived, right-click the preview above and choose “Save image as…”.');
    } catch (err) {
      if (dialogue) messageWallpaper(dialogue,
        'This browser blocked the download. Right-click the preview above and choose “Save image as…” instead.');
    }
  });
}

/* ---------------------------------------------------------------------
   11 · Cookie banner
   No analytics script is loaded anywhere in this file — see the hook.
   --------------------------------------------------------------------- */

function montrerCookies(oui) {
  const panneau = document.querySelector('.cookies');
  if (!panneau) return;
  panneau.hidden = !oui;
  panneau.classList.toggle('montre', oui);
}

/** Hook: this is where an analytics loader would go, and nowhere else.
 *  It is deliberately empty — nothing is loaded, before or after consent. */
function appliquerConsentement(choix) {
  if (choix !== 'granted') return;
  /* ──────────────────────────────────────────────────────────────────
     ANALYTICS HOOK — intentionally not implemented.
     Insert the vendor snippet here (and only here) if you ever add one.
     Example shape:
       const s = document.createElement('script');
       s.src = 'https://…/script.js'; s.defer = true;
       document.head.appendChild(s);
     ────────────────────────────────────────────────────────────────── */
}

function brancherCookies() {
  const dejaChoisi = stock.get(CONFIG.cleCookies);
  if (dejaChoisi) appliquerConsentement(dejaChoisi);
  else setTimeout(() => { if (!stock.get(CONFIG.cleCookies)) montrerCookies(true); }, CONFIG.delaiCookies);

  document.addEventListener('click', e => {
    const choix = e.target.closest('[data-choix]');
    if (choix) {
      stock.set(CONFIG.cleCookies, choix.dataset.choix);
      appliquerConsentement(choix.dataset.choix);
      montrerCookies(false);
      return;
    }
    /* The footer link lets the visitor change their mind. */
    if (e.target.closest('[data-cookies]')) {
      e.preventDefault();
      stock.del(CONFIG.cleCookies);
      montrerCookies(true);
    }
  });
}

/* ---------------------------------------------------------------------
   12 · Pointer and sound
   --------------------------------------------------------------------- */

function estInterface(cible) {
  return !!cible.closest?.('button, a, dialog, header, .cookies, input, label, [data-about]');
}

function brancherPointeur() {
  window.addEventListener('pointermove', e => {
    if (dialogueOuvert) return;                  // dialogs suppress pointer effects
    scenePointeur(e.clientX, e.clientY);
  }, { passive: true });

  document.addEventListener('pointerleave', () => scenePointeur(null, null));
  window.addEventListener('blur', () => scenePointeur(null, null));

  /* A click on the water rings it. Clicks on the interface do not. */
  window.addEventListener('pointerdown', e => {
    if (dialogueOuvert || estInterface(e.target)) return;
    sceneSplash(e.clientX, e.clientY, 1);
  }, { passive: true });
}

function brancherSon() {
  const b = document.querySelector('.bouton-son');
  if (!b) return;
  let actif = false;
  b.addEventListener('click', () => {
    actif = !actif;
    /* WebAudio may only start from this gesture — hence the call here. */
    window.Scene?.setSound?.(actif);
    b.setAttribute('aria-pressed', String(actif));
  });
}

/* ---------------------------------------------------------------------
   13 · The intro — ink drop, progress, splash, reveal
   --------------------------------------------------------------------- */

let pretCible = 0;        // progress reported by Scene.init
let pretAffiche = 0;      // eased value actually written to --pret
let introFinie = false;
const chiffre = document.querySelector('.entree-chiffre');

function ecrirePret(p) {
  racine.style.setProperty('--pret', p.toFixed(4));
  if (chiffre) chiffre.textContent = Math.round(p * 100) + '%';
}

/* The intro holds the page still, so nobody lands mid-pond while the drop
   is still falling. This is deliberately a JS-only lock: css/site.css does
   not lock scrolling, because a CSS lock could not be undone if JS died.
   Here it is cleared from two independent places — finirIntro(), which
   every code path reaches (success, timeout, error, no-WebGL), and a
   failsafe timer armed at the same moment as the lock itself — so a thrown
   error can never strand a visitor on a frozen page. */
let minuteurScroll = 0;

function bloquerScroll() {
  if (!racine.classList.contains('entree')) return;   // deep link: never lock
  racine.style.overflow = 'hidden';
  clearTimeout(minuteurScroll);
  minuteurScroll = setTimeout(libererScroll, CONFIG.delaiInitMax + CONFIG.chute + 1000);
}

function libererScroll() {
  clearTimeout(minuteurScroll);
  racine.style.overflow = '';
}

/** Reveal the page. Safe to call twice; only the first call does anything. */
function finirIntro(avecGoutte = true) {
  if (introFinie) return;
  introFinie = true;
  pretCible = 1;

  if (!racine.classList.contains('entree')) {       // deep link: nothing to play
    libererScroll();
    racine.classList.add('entree-fin');
    return;
  }

  const duree = (avecGoutte && !moinsDeMouvement.matches) ? CONFIG.chute : 0;
  ecrirePret(1);
  racine.style.setProperty('--chute', duree + 'ms');
  racine.classList.add('entree-chute');

  setTimeout(() => {
    /* The drop lands at 50% / 55% of the viewport — ring the pond there. */
    sceneSplash(window.innerWidth * 0.5, window.innerHeight * 0.55, 1);
    racine.classList.add('entree-fin');
    racine.classList.remove('entree');
    libererScroll();
    /* Layout can shift once the page is revealed. */
    toutMesurer();
  }, duree);
}

function sansWebgl() {
  racine.classList.add('sans-webgl');
  for (const a of document.querySelectorAll('.terre ol.roue a')) a.tabIndex = 0;
  roueConteneur?.remove();
  motsRoue = [];
}

/** Wait for scene.js to assign window.Scene (it is a separate module and
 *  may still be fetching Three.js from the CDN when we start). */
function attendreScene(maxMs = 4000) {
  return new Promise(resolve => {
    if (window.Scene) return resolve(window.Scene);
    const t0 = performance.now();
    const tic = () => {
      if (window.Scene) return resolve(window.Scene);
      if (performance.now() - t0 > maxMs) return resolve(null);
      setTimeout(tic, 60);
    };
    tic();
  });
}

async function demarrerScene() {
  const canvas = document.getElementById('scene');
  const scene = await attendreScene();

  if (!scene || scene.supported === false || !canvas) {
    sansWebgl();
    finirIntro(false);
    return;
  }

  /* Hard timeout: whatever happens, the page is never left blank. */
  const garde = new Promise(resolve => setTimeout(() => resolve('timeout'), CONFIG.delaiInitMax));

  let resultat;
  try {
    resultat = await Promise.race([
      Promise.resolve(scene.init?.({ canvas, onProgress: p => { pretCible = clamp(p); } })).then(() => 'ok'),
      garde
    ]);
  } catch (err) {
    console.warn('[page] Scene.init failed:', err);
    resultat = 'erreur';
  }

  if (resultat !== 'ok') {
    console.warn('[page] Scene.init did not finish (' + resultat + ') — revealing the page anyway.');
    if (resultat === 'erreur') sansWebgl();
  }
  finirIntro(resultat === 'ok');
}

/* ---------------------------------------------------------------------
   14 · The single rAF loop.
   Read phase first (scroll position, sticky decors), then the scene push,
   then DOM writes.  No cached-layout invalidation in between.
   --------------------------------------------------------------------- */

function boucle() {
  requestAnimationFrame(boucle);

  /* ── read ─────────────────────────────────────────────────────────── */
  const sy = window.scrollY;
  const tete = sy + vh * 0.5;            // the playhead

  /* ── compute + push ───────────────────────────────────────────────── */
  calculerEtat(tete);
  appliquerZones(tete);
  sceneEtat(etatCourant);
  pousserDecors(sy);

  /* ── write ────────────────────────────────────────────────────────── */
  if (!introFinie || pretAffiche < 1) {
    const vitesse = moinsDeMouvement.matches ? 1 : 0.12;
    pretAffiche = lerp(pretAffiche, pretCible, vitesse);
    if (pretCible - pretAffiche < 0.002) pretAffiche = pretCible;
    if (!introFinie) ecrirePret(pretAffiche);
  }
  animerRoue(sy);
  majRepereActif(tete);
}

/* ---------------------------------------------------------------------
   15 · Boot
   --------------------------------------------------------------------- */

function brancherClavier() {
  document.addEventListener('keydown', e => {
    if (e.key !== 'Escape') return;
    if (racine.classList.contains('menu-ouvert')) fermerMenu();
    /* <dialog> closes itself on Escape; nothing to do for it here. */
  });
}

function brancherRedimension() {
  window.addEventListener('resize', () => {
    vh = window.innerHeight;
    if (!estMobile()) fermerMenu();
    remesurerBientot();
  });
  window.addEventListener('orientationchange', () => remesurerBientot(250));

  /* The document's height changes when fonts land or the intro clears. */
  if ('ResizeObserver' in window) {
    const ro = new ResizeObserver(() => remesurerBientot(160));
    const cible = document.getElementById('page');
    if (cible) ro.observe(cible);
  }
  document.fonts?.ready?.then(() => remesurerBientot(60));
}

function demarrer() {
  bloquerScroll();
  toutMesurer();
  construireRoue();
  brancherNav();
  brancherDialogues();
  brancherMail();
  brancherWallpaper();
  brancherCookies();
  brancherPointeur();
  brancherSon();
  brancherClavier();
  brancherRedimension();

  /* Remeasure once the wheel is in the DOM and once more after layout settles. */
  toutMesurer();
  setTimeout(toutMesurer, 400);

  requestAnimationFrame(boucle);
  demarrerScene();
}

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', demarrer, { once: true });
} else {
  demarrer();
}
