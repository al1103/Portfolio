// Souris, scroll, touches ; caméra : au scroll, l'eau, l'encre et les koi défilent avec la page.
// (scripts classiques chargés dans l'ordre par la page : ils partagent leurs déclarations)

// ---- souris, scroll, touches ----
const mouse = Proto.mouse();
const keys = Proto.keys(e => {
  if (e.key === 'c' || e.key === 'C') clear();
  if (e.key === ' '){ e.preventDefault(); clear(); reveal = 0; }
});
addEventListener('pointerdown', () => { seed = Math.random()*100; });
const scrollRaw = () => { const m = document.documentElement.scrollHeight - innerHeight; return m > 0 ? Math.min(1, Math.max(0, scrollY/m)) : 0; };
let prog = scrollRaw();

// ---- caméra : l'écran survole l'étang. Au scroll, l'eau, l'encre et le koi défilent avec la page (comme le décor) ----
// cameraY : la position de la caméra, en px. C'est le scroll ; une page peut la remplacer (index-riviere.html : courant avec inertie)
function cameraY(){ return scrollY; }
let lastSY = cameraY();
function shiftTex(t, d){ pass(pScale, t.w); bindTex(pScale, 'sSrc', 0, t.r.tex); gl.uniform1f(pScale.u('uK'), 1); gl.uniform2f(pScale.u('uOff'), 0, d); draw3(); t.swap(); }
function scrollWorld(){
  const cy = cameraY(), ds = cy - lastSY; lastSY = cy;
  if (!ds) return;
  const d = ds/cssH;                     // en hauteur de toile ; vers le haut en coordonnées GPU
  [vel, dye, lum, deplPhotos].forEach(t => shiftTex(t, d));
  // le koi est emporté (part réglable) ; plafonné pour qu'un saut (lien, rechargement) ne l'envoie pas à plusieurs écrans
  const Y = WY(), k = d*Y*P.entrainement, ky = Math.min(1.6*Y, Math.max(-0.6*Y, koi.y - k)) - koi.y;
  koi.y += ky; for (const v of koi.sp) v[1] += ky;
  for (const k of petits){ k.y -= d*Y; for (const v of k.sp) v[1] -= d*Y; }
  for (const g of gouttes) g.y -= d*Y;
  for (const t of trace) t[1] -= d*Y;   // le chemin du grand koi (le cortège, koi.js) est dans l'eau
  for (const r of ronds) r.y -= d*Y;
  souris.calme = 0;   // on scrolle : la main n'attend pas les koi
}

// ---- vitesse du scroll (hauteurs d'écran par seconde, lissée) : le grand koi s'en sert pour suivre (koiUpdate).
// Mesurée sur la caméra : pendant une pause (l'écran est figé), elle est nulle.
let vScroll = 0, camPrec = cameraY();
function vScrollUpdate(dt){ const c = cameraY(); vScroll = lagTo(vScroll, Math.abs(c - camPrec)/cssH/dt, dt, 0.05, 0.4); camPrec = c; }

// ---- pause de caméra : pendant qu'on scrolle dans la section el (haute, avec une scène sticky), l'écran entier se fige :
// papier, lavis, encre, eau et koi ne bougent plus, seule la page avance. Après la section, la caméra repart.
// Renvoie p : p.brut = scroll passé dans la section (px, 0 → p.L), p.f = le même avec inertie (s), p.L = longueur de la pause.
// tick(p), facultatif : appelé à chaque image, avant le déplacement de l'eau. Plusieurs pauses par page possibles :
// la caméra recule de toutes celles qu'on a passées.
// (la roue des projets, roue.js)
const pauses = [];
function pauseCamera(el, inertie, tick){
  const p = { el, inertie, tick, brut: 0, f: 0, L: 0 };
  p.mesure = () => {
    p.L = Math.max(0, el.offsetHeight - innerHeight);
    p.brut = Math.min(p.L, Math.max(0, -el.getBoundingClientRect().top));
  };
  p.mesure(); p.f = p.brut;
  pauses.push(p);
  if (pauses.length === 1){   // la première pause installe la caméra arrêtable et le lavis calé sur elle
    cameraY = () => pauses.reduce((y, q) => y - q.brut, scrollY);
    let t = performance.now();
    const base = scrollWorld;
    scrollWorld = () => {
      const now = performance.now(), dt = Math.min(0.1, (now - t)/1000); t = now;
      for (const q of pauses){
        q.mesure();
        q.f = lagTo(q.f, q.brut, dt, q.inertie, q.inertie);
        if (q.tick) q.tick(q);
      }
      base();
      // le lavis (fond de la page) défile normalement avec la page : on le fixe à l'écran et on le cale sur la caméra
      const b = document.body.style;
      b.backgroundAttachment = 'fixed'; b.backgroundPosition = '0 ' + (-cameraY()) + 'px';
    };
  }
  lastSY = cameraY();
  return p;
}
