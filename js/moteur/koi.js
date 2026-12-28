// Les koi : trajet au scroll, nage, dessin (grand koi + petits koi dans leurs zones .koi-zone).
// (scripts classiques chargés dans l'ordre par la page : ils partagent leurs déclarations)

// ================= KOI =================
// Coordonnées du koi : en « petits côtés » de l'écran, y vers le bas (comme le canvas 2D).
// Le monde fait donc WX() × WY() : 1 dans la petite dimension, plus dans l'autre. Aucun pixel en dur.
const WX = () => Math.max(1, asp), WY = () => Math.max(1, 1/asp);

// trajet, en fractions de l'écran (0-1) : il s'adapte à tous les formats. Début du scroll -> fin ; il reste à l'écran jusqu'au bout
const PATH = [[0.5, 0.55], [0.78, 0.3], [0.82, 0.72], [0.45, 0.82], [0.18, 0.5], [0.35, 0.18], [0.66, 0.32], [0.62, 0.7], [0.35, 0.55]];
const cr = (a, b, c, d, t) => 0.5*(2*b + (c - a)*t + (2*a - 5*b + 4*c - d)*t*t + (3*b - a - 3*c + d)*t*t*t);
function pathAt(u){
  const n = PATH.length - 1, s = Math.min(n - 1e-6, Math.max(0, u*n)), i = Math.floor(s), f = s - i;
  const A = PATH[Math.max(0, i - 1)], B = PATH[i], C = PATH[i + 1], D = PATH[Math.min(n, i + 2)];
  return [cr(A[0], B[0], C[0], D[0], f)*WX(), cr(A[1], B[1], C[1], D[1], f)*WY()];
}

// silhouette (vu de dessus), en fraction de la longueur : [position le long du corps, demi-largeur]
const BODY  = [[0, 0], [0.012, 0.045], [0.04, 0.068], [0.1, 0.09], [0.2, 0.1], [0.3, 0.097], [0.4, 0.084], [0.5, 0.064], [0.6, 0.04], [0.68, 0.024], [0.72, 0.02]];
const TAIL  = [[0.6, 0.02], [0.7, 0.04], [0.78, 0.09], [0.88, 0.15], [0.95, 0.165], [1, 0.12]];   // queue papillon : bord extérieur
const NOTCH = [[0.6, 0], [0.86, 0], [1, 0.05]];                                                          // fourche au milieu de la queue
// taches noires : [position, côté (-1..1 de la demi-largeur), rayon (fraction de la longueur)]
const SPOTS = [[0.05, 0.05, 0.04], [0.16, 0.5, 0.055], [0.24, -0.45, 0.065], [0.33, 0.35, 0.07], [0.42, -0.35, 0.055], [0.5, 0.45, 0.045], [0.57, -0.15, 0.035], [0.64, 0.25, 0.025]];
const tab = (T, t) => { if (t <= T[0][0]) return T[0][1]; for (let i = 1; i < T.length; i++) if (t <= T[i][0]){ const [a, va] = T[i - 1], [b, vb] = T[i]; return va + (vb - va)*(t - a)/(b - a); } return T[T.length - 1][1]; };

const NS = 48;                       // vertèbres (tête = 0)
// échelle d'un koi : 1 pour le grand ; les petits suivent « taille petits koi » (± leur variation). Virages et vitesse suivent la taille.
const ech = k => k.main ? 1 : P.taillePetits*k.vari;
const LK = k => P.taille*ech(k), RV = k => P.rayonVirage*ech(k), VM = k => P.vitesseMax*(0.4 + 0.6*ech(k));
const rnd = (a, b) => a + (b - a)*Math.random();
function makeKoi(main, vari){
  const cv = document.createElement('canvas');
  // taches : celles du modèle pour le grand ; tirées au hasard autour pour les petits (pas de clones)
  const spots = main ? SPOTS : SPOTS.filter(() => Math.random() > 0.25)
    .map(([t, s, r]) => [t + rnd(-0.04, 0.04), Math.max(-0.7, Math.min(0.7, s + rnd(-0.4, 0.4))), r*rnd(0.6, 1.4)]);
  return { main, vari, x: 0, y: 0, a: 0, v: 0, ph: rnd(0, 6), act: 0, sp: [], q: [], next: 0, allure: 1, kick: 0, sprint: false, peur: 0, fx: 0, fy: 0, vise: false, l1: rnd(0, 6), l2: rnd(0, 6),
           spots, cv, cx: cv.getContext('2d'), tex: Proto.texture(gl), n: 0, texN: 0, rect: [0, 0, 0, 0], vis: false };
}
function koiPlace(k, x, y, a){
  k.x = x; k.y = y; k.a = a; k.v = VM(k)*0.5;
  const seg = LK(k)/(NS - 1);
  k.sp = Array.from({ length: NS }, (_, i) => [x - Math.cos(a)*i*seg, y - Math.sin(a)*i*seg]);
}
const koi = makeKoi(true, 1);
function koiInit(){ const t = pathAt(0); koiPlace(koi, t[0] - 0.25, t[1], 0); }
koiInit();

const wrapA = a => Math.atan2(Math.sin(a), Math.cos(a));
function koiUpdate(koi, dt, target){
  // la tête nage vers son point : elle accélère quand elle est loin, ne vire pas plus serré que rayonVirage
  const dx = target[0] - koi.x, dy = target[1] - koi.y, dist = Math.hypot(dx, dy);
  // allure au hasard : régulièrement (autour de P.changement secondes), il choisit une nouvelle vitesse entre 0 et vitesseMax
  koi.next -= dt;
  if (koi.next <= 0){ koi.allure = Math.random(); koi.next = P.changement*(0.5 + Math.random()); }
  // élan : seulement quand le scroll l'a vraiment semé (au-delà de la laisse) ; en deçà il flâne à son allure
  const L = P.laisse*ech(koi), retard = Math.max(0, dist - L);
  // sprint : sa tête est hors de l'écran alors que son point est dedans (pas à la fin, quand il quitte la page)
  const dans = (x, y, m) => x > -m && x < WX() + m && y > -m && y < WY() + m;
  // ou : il a peur (voir reagir)
  koi.sprint = koi.peur > 0 || koi.main && !dans(koi.x, koi.y, -0.02) && dans(target[0], target[1], 0);
  if (koi.sprint){
    // impulsions : accélération brève (premier quart du cycle) jusqu'à sprint × vitesseMax, puis glisse
    koi.kick = (koi.kick + dt*P.impulsions) % 1;
    const pousse = koi.kick < 0.25;
    koi.v = lagTo(koi.v, VM(koi)*(pousse ? P.sprint : 0.8), dt, 0.08, 0.35);
  } else if (koi.suit){
    // dans un cortège (petitsUpdate, koi.suit = vitesse v du grand koi, cap a de son chemin à la place du petit) : il prend sa vitesse,
    // plus s'il est en retard sur sa place, moins s'il est en avance (mesuré le long du chemin) : en avance, il ralentit et attend au lieu de faire demi-tour
    koi.kick = 0;
    const avance = -(dx*Math.cos(koi.suit.a) + dy*Math.sin(koi.suit.a));
    koi.v = lagTo(koi.v, Math.min(P.sprint*P.vitesseMax, Math.max(0, koi.suit.v - avance*P.elan)), dt, 0.3, 0.6);
  } else {
    koi.kick = 0;
    // le grand koi suit le scroll : plus on scrolle vite, plus il nage vite (jusqu'à sprint × vitesse max), sans attendre d'être semé
    const suivi = koi.main ? P.suiviScroll*vScroll : 0;
    const vise = Math.min(VM(koi), VM(koi)*(P.allureMin + (1 - P.allureMin)*koi.allure) + retard*P.elan) + suivi;
    koi.v = lagTo(koi.v, Math.min(P.sprint*VM(koi), vise), dt, P.acceleration, P.glisse);   // il démarre franchement, puis glisse
  }
  // cap : errance libre près de son point, laisse au-delà. Il ne vise jamais un point proche (sinon il ne peut que tourner autour) :
  // près de son point il flâne en courbes douces qui changent de sens ; plus il s'en éloigne, plus la laisse le ramène.
  // Une goutte à goûter, la peur ou le sprint : il vise directement. Le grand koi revient aussi vers son point en approchant du bord de l'écran.
  const turn = koi.v/Math.max(0.01, RV(koi));
  const bord = koi.main ? 1 - sstep(0.05, P.margeBord, Math.min(koi.x, WX() - koi.x, koi.y, WY() - koi.y)) : 0;
  // quand on scrolle, le grand koi file vers son point au lieu de flâner : on voit qu'il suit
  const presse = koi.main ? sstep(0.05, 0.5, vScroll) : 0;
  const w = koi.sprint || koi.vise ? 1 : Math.max(bord, presse, sstep(0.6*L, L, dist));
  // cap visé : son point ; dans un cortège, près de sa place, il prend plutôt le sens du chemin du grand koi (viser un point tout proche le ferait boucler)
  let cap = Math.atan2(dy, dx);
  if (koi.suit) cap += wrapA(koi.suit.a - cap)*0.85*(1 - sstep(0.15, 0.45, dist));
  const da = wrapA(cap - koi.a), vers = Math.sign(da)*Math.min(Math.abs(da), turn*dt);
  const libre = P.virageLibre*(0.6*Math.sin(simT*0.6 + koi.l1) + 0.4*Math.sin(simT*1.45 + koi.l2))*dt;
  koi.a += Math.max(-turn*dt, Math.min(turn*dt, w*vers + (1 - w)*libre));
  koi.x += Math.cos(koi.a)*koi.v*dt; koi.y += Math.sin(koi.a)*koi.v*dt;
  // colonne : chaque vertèbre suit la précédente à distance fixe (le corps épouse la trajectoire de la tête)
  const s = koi.sp, seg = LK(koi)/(NS - 1);
  s[0][0] = koi.x; s[0][1] = koi.y;
  for (let i = 1; i < NS; i++){
    const ex = s[i][0] - s[i - 1][0], ey = s[i][1] - s[i - 1][1], l = Math.hypot(ex, ey) || 1e-6;
    s[i][0] = s[i - 1][0] + ex/l*seg; s[i][1] = s[i - 1][1] + ey/l*seg;
  }
  // nage : une vague court de la tête vers la queue, plus ample et plus rapide quand il force
  // (en sprint, la queue peut battre plus fort et plus vite : jusqu'à 2)
  koi.act = lagTo(koi.act, Math.min(koi.sprint ? 2 : 1, koi.v/Math.max(0.01, VM(koi)*0.6)), dt, koi.sprint ? 0.08 : 0.3, 1.2);
  koi.ph += dt*2*Math.PI*P.frequence*(0.6 + 1.4*koi.act);
  const amp = P.ondulation*(0.45 + 0.55*koi.act)*LK(koi);
  koi.q = s.map((p, i) => {
    const t = i/(NS - 1), a = s[Math.max(0, i - 1)], b = s[Math.min(NS - 1, i + 1)];
    const tx = b[0] - a[0], ty = b[1] - a[1], l = Math.hypot(tx, ty) || 1e-6;
    const off = amp*(0.08 + 0.92*t*t)*Math.sin(koi.ph - 2*Math.PI*P.onde*t);
    return [p[0] - ty/l*off, p[1] + tx/l*off];
  });
}

// repère le long du corps ondulé : position, tangente (vers la queue), normale
function frame(t){
  const q = cur.q, f = Math.min(1, Math.max(0, t))*(NS - 1), i = Math.min(NS - 2, Math.floor(f)), r = f - i;
  const a = q[i], b = q[i + 1], tx = b[0] - a[0], ty = b[1] - a[1], l = Math.hypot(tx, ty) || 1e-6;
  return { x: a[0] + tx*r, y: a[1] + ty*r, tx: tx/l, ty: ty/l, nx: -ty/l, ny: tx/l };
}
const at = (t, side) => { const f = frame(t); return [f.x + f.nx*side, f.y + f.ny*side]; };
const range = (a, b, n) => Array.from({ length: n }, (_, i) => a + (b - a)*i/(n - 1));
// tracé lissé passant au milieu des points (courbes quadratiques)
function curve(pts, close){
  kx.beginPath(); kx.moveTo(pts[0][0], pts[0][1]);
  for (let i = 1; i < pts.length - 1; i++) kx.quadraticCurveTo(pts[i][0], pts[i][1], (pts[i][0] + pts[i + 1][0])/2, (pts[i][1] + pts[i + 1][1])/2);
  const e = pts[pts.length - 1]; kx.lineTo(e[0], e[1]);
  if (close) kx.closePath();
}

// le grand koi en couleur (P.pigmentKoi) : ses taches et ses nageoires passent du noir au rouge (0 → 1 : fondu), changé en pigment dans l'encre
const partPigment = k => k.main ? Math.min(1, Math.max(0, P.pigmentKoi)) : 0;
const vers = (a, b, m) => a.map((v, i) => Math.round(v + (b[i] - v)*m));   // couleur de a vers b
// couleur des taches : noires ; celles du grand koi vont vers le rouge pur avec partPigment — le rouge est un repère,
// pas une couleur : la mémoire de l'encre (FS_MEMORY) change la part rouge (rouge − vert) en pigment --pigment-koi
const couleurTaches = k => vers([8, 8, 8], [255, 0, 0], partPigment(k));
// une tache, centrée en c, allongée dans le sens du corps (repère f, voir frame), de rayon R. Partagée avec le dragon (dragon.js)
function tache(c, f, R, rgb){
  kx.save(); kx.translate(c[0], c[1]); kx.rotate(Math.atan2(f.ty, f.tx)); kx.scale(1.35, 0.85);
  const g = kx.createRadialGradient(0, 0, 0, 0, 0, R);
  g.addColorStop(0, `rgba(${rgb},1)`); g.addColorStop(0.55, `rgba(${rgb},0.95)`); g.addColorStop(1, `rgba(${rgb},0)`);
  kx.fillStyle = g; kx.beginPath(); kx.arc(0, 0, R, 0, 2*Math.PI); kx.fill(); kx.restore();
}

// nageoire en éventail : attachée au bord du corps, orientée vers l'arrière et l'extérieur
function fan(t, side, len, ang, spread){
  const L = LK(cur), f = frame(t), w = tab(BODY, t)*L*0.8;
  const bx = f.x + f.nx*side*w, by = f.y + f.ny*side*w;
  const dir = Math.atan2(f.ty, f.tx) + side*ang, R = 9, tips = [];
  for (let k = 0; k <= R; k++){
    const u = k/R, th = dir + side*(u - 0.5)*spread;
    const r = len*L*(0.55 + 0.45*Math.sin(Math.PI*(0.15 + 0.85*u)))*(0.92 + 0.08*Math.sin(k*2.3));
    tips.push([bx + Math.cos(th)*r, by + Math.sin(th)*r]);
  }
  const g = kx.createRadialGradient(bx, by, 0, bx, by, len*L);
  // en pigment (voir les taches dans koiDraw) : plein à la base, léger vers les pointes ; les rayons restent à l'encre
  const m = partPigment(cur);
  g.addColorStop(0, `rgba(${vers([110, 110, 110], [255, 60, 60], m)},0.95)`); g.addColorStop(1, `rgba(${vers([215, 215, 215], [255, 190, 190], m)},0.55)`);
  kx.fillStyle = g; curve([[bx, by], ...tips, [bx, by]], true); kx.fill();
  kx.strokeStyle = 'rgba(50,50,50,0.45)'; kx.lineWidth = 0.0035*L;
  kx.beginPath(); tips.forEach(p => { kx.moveTo(bx, by); kx.lineTo(p[0], p[1]); }); kx.stroke();
}

function koiDraw(koi){
  cur = koi; kx = koi.cx;
  const L = LK(koi), hw = t => tab(BODY, t)*L, km = P.resKoi;
  // carré qui suit le koi : centré sur sa colonne, assez grand pour la queue, les nageoires et l'ondulation, avec une marge blanche
  // (colonne ≤ L + 2 × ondulation ; nageoires, queue, barbillons ≤ 0.34 L de part et d'autre)
  const side = L*(1.72 + 2*P.ondulation), np = Math.ceil(side*km);
  let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity;
  for (const [x, y] of koi.q){ x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); }
  const bx = (x0 + x1)/2 - side/2, by = (y0 + y1)/2 - side/2;
  // le carré en fraction de l'écran (y vers le haut) : là où sa feuille est posée sur la feuille des koi
  const R = koi.rect = [bx/WX(), 1 - (by + side)/WY(), (bx + side)/WX(), 1 - by/WY()];
  koi.vis = R[2] > 0 && R[0] < 1 && R[3] > 0 && R[1] < 1;
  if (!koi.vis) return;   // hors de l'écran : rien à dessiner
  if (np !== koi.n){ koi.n = koi.cv.width = koi.cv.height = np; }
  kx.setTransform(1, 0, 0, 1, 0, 0); kx.clearRect(0, 0, np, np);   // feuille transparente : le koi recouvre le décor dessous
  kx.setTransform(km, 0, 0, km, -bx*km, -by*km);
  kx.lineCap = 'round'; kx.lineJoin = 'round';
  // queue papillon : deux voiles translucides striées
  const ts = range(0.6, 1, 18);
  for (const side of [1, -1]){
    const outer = ts.map(t => at(t, side*tab(TAIL, t)*L)), inner = ts.map(t => at(t, side*tab(NOTCH, t)*L)).reverse();
    kx.fillStyle = 'rgba(150,150,150,0.7)'; curve([...outer, ...inner], true); kx.fill();
    kx.strokeStyle = 'rgba(35,35,35,0.35)'; kx.lineWidth = 0.004*L;
    for (let k = 1; k <= 7; k++){ const m = k/8; curve(ts.map(t => at(t, side*(tab(NOTCH, t) + (tab(TAIL, t) - tab(NOTCH, t))*m)*L)), false); kx.stroke(); }
  }
  // nageoires (sous le corps) : pectorales qui rament doucement, se replient quand il file
  const flap = Math.sin(koi.ph*0.5), fold = 1 - 0.45*koi.act;
  fan(0.2, 1, 0.24, (0.75 + 0.25*flap)*fold + 0.25, 0.7);
  fan(0.2, -1, 0.24, (0.75 - 0.25*flap)*fold + 0.25, 0.7);
  fan(0.45, 1, 0.1, 0.9, 0.5); fan(0.45, -1, 0.1, 0.9, 0.5);
  // corps
  const bt = range(0, 0.72, 30);
  const body = [...bt.map(t => at(t, hw(t))), ...bt.slice().reverse().map(t => at(t, -hw(t)))];
  kx.fillStyle = '#b4b4b4'; curve(body, true); kx.fill();
  kx.save(); curve(body, true); kx.clip();
  // volume : le dos est plus clair que les flancs
  kx.strokeStyle = 'rgba(255,255,255,0.35)'; kx.lineWidth = 0.11*L; curve(range(0.02, 0.7, 20).map(t => at(t, 0)), false); kx.stroke();
  // taches
  const rgb = couleurTaches(koi);
  for (const [t, s, r] of koi.spots) tache(at(t, s*hw(t)), frame(t), r*L, rgb);
  // nageoire dorsale (vue de dessus : une ligne sombre sur l'échine) et reflet blanc à côté
  kx.strokeStyle = 'rgba(25,25,25,0.7)'; kx.lineWidth = 0.012*L; curve(range(0.22, 0.62, 14).map(t => at(t, 0)), false); kx.stroke();
  kx.strokeStyle = 'rgba(255,255,255,0.75)'; kx.lineWidth = 0.022*L; curve(range(0.07, 0.6, 16).map(t => at(t, 0.35*hw(t))), false); kx.stroke();
  kx.restore();
  // contour
  kx.strokeStyle = 'rgba(30,30,30,0.7)'; kx.lineWidth = 0.006*L; curve(body, true); kx.stroke();
  // yeux et barbillons
  kx.fillStyle = '#111';
  for (const s of [1, -1]){ const e = at(0.055, s*hw(0.055)*0.75); kx.beginPath(); kx.arc(e[0], e[1], 0.008*L, 0, 2*Math.PI); kx.fill(); }
  const n = frame(0.0);
  kx.strokeStyle = 'rgba(30,30,30,0.8)'; kx.lineWidth = 0.003*L;
  for (const s of [1, -1]){
    const b = at(0.012, s*hw(0.012)*0.6), wig = Math.sin(koi.ph*0.7 + s)*0.01*L;
    kx.beginPath(); kx.moveTo(b[0], b[1]);
    kx.quadraticCurveTo(b[0] - n.tx*0.03*L + n.nx*s*0.02*L, b[1] - n.ty*0.03*L + n.ny*s*0.02*L,
                        b[0] - n.tx*0.035*L + n.nx*s*(0.05*L + wig), b[1] - n.ty*0.035*L + n.ny*s*(0.05*L + wig));
    kx.stroke();
  }
  // vers le GPU : sans retournement (plus rapide) ; on ne réalloue la texture que si sa taille change
  // prémultiplié : le lissage des bords ne fabrique pas de liseré sombre autour du koi
  gl.bindTexture(gl.TEXTURE_2D, koi.tex); gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false); gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true);
  if (koi.texN !== np){ koi.texN = np; gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, koi.cv); }
  else gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, gl.RGBA, gl.UNSIGNED_BYTE, koi.cv);
  gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false);
}

// ================= PETITS KOI =================
// Dans la page : <div class="koi-zone" data-niveau="dessous|dessus">, placée en CSS. Un petit koi y vit sa vie et défile avec la page.
// Il est traité comme le grand (sillage, mémoire) : voir drawKois. dessous = passe sous le grand koi ; dessus = sur le grand koi. Le nénuphar reste au-dessus de tous.
// Groupe (le public, écran 3 de SCENARIO-NH.md) : <div class="koi-zone" data-groupe="5">, une zone qui abrite 5 petits koi. Tant qu'elle
// occupe l'écran (presence, reactions.js), ils flânent autour du grand koi, indifférents (la foule). Ils le rejoignent en cortège
// à mesure que P.cortege monte de 0 à 1 (un état de la scène, posé dans la page : data-etat, voir scene.js), un à un :
// derrière lui, dans son sillage, deux par deux en V, alignés sur sa nage. Dans le cortège, ils ne suivent que lui (ni souris, ni goutte).
const petits = [...document.querySelectorAll('.koi-zone')].flatMap(el => {
  const n = +(el.dataset.groupe || 0);
  return Array.from({ length: Math.max(1, n) }, (_, i) => Object.assign(makeKoi(false, rnd(0.85, 1.15)),
    { el, dessous: el.dataset.niveau !== 'dessus', w: [rnd(0, 6), rnd(0, 6), rnd(0, 6), rnd(0, 6)], placed: false,
      // rang dans le cortège : rangée (0 = la plus proche), côté, et seuil d'arrivée (le premier dès l'entrée de la zone, le dernier plus tard)
      rang: n ? { rangee: Math.floor(i/2), cote: i % 2 ? 1 : -1, arrivee: 0.6*i/n } : null }));
});
// le chemin récent de la tête du grand koi (le plus récent en premier), en coordonnées du monde : le cortège le suit comme des canetons,
// sans pivoter d'un bloc quand il tourne. Il défile avec la page (entrees.js).
const trace = [];
function traceUpdate(){
  const h = koi.sp[0], t = trace[0];
  if (!t || Math.hypot(h[0] - t[0], h[1] - t[1]) > 0.01){ trace.unshift([h[0], h[1]]); if (trace.length > 400) trace.pop(); }
}
// le point du chemin à la distance d derrière la tête (null si le chemin est encore trop court)
function surTrace(d){
  let p = koi.sp[0];
  for (const q of trace){
    const l = Math.hypot(q[0] - p[0], q[1] - p[1]);
    if (l >= d && l > 0){ const f = d/l; return [p[0] + (q[0] - p[0])*f, p[1] + (q[1] - p[1])*f]; }
    d -= l; p = q;
  }
  return null;
}
// la place d'un petit koi dans le cortège : sur le chemin du grand, derrière sa queue, décalé sur le côté (le V s'ouvre avec les rangées).
// Renvoie [x, y, cap] : cap = le sens du chemin à cet endroit (celui qu'avait le grand koi en y passant), que le petit prend près de sa place.
function placeCortege(k){
  const { rangee, cote } = k.rang, d = LK(koi) + P.cortegeDistance + rangee*P.cortegeEcart;
  const s = cote*P.cortegeLargeur*(1 + rangee)*0.5 + 0.03*Math.sin(simT*0.5 + k.w[0]);   // un peu de jeu : pas une parade militaire
  const p = surTrace(d), a = surTrace(d - 0.08), b = surTrace(d + 0.08);
  if (!p || !a || !b) return [koi.x, koi.y, koi.a];   // au tout début, le chemin n'existe pas encore : il rejoint le grand koi
  const l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1e-6, ax = (b[0] - a[0])/l, ay = (b[1] - a[1])/l;   // le sens du chemin, vers l'arrière
  return [p[0] - ay*s, p[1] + ax*s, Math.atan2(-ay, -ax)];
}
function petitsUpdate(dt){
  const Wx = WX(), Wy = WY();
  traceUpdate();
  for (const k of petits){
    const r = k.el.getBoundingClientRect();
    const cx = (r.left + r.right)/2/cssW*Wx, cy = (r.top + r.bottom)/2/cssH*Wy, hx = r.width/2/cssW*Wx, hy = r.height/2/cssH*Wy;
    // posé au centre de la zone (dans un groupe : au hasard dans la zone, pas tous au même endroit)
    if (!k.placed){ const s = k.rang ? 0.8 : 0; koiPlace(k, cx + rnd(-s, s)*hx, cy + rnd(-s, s)*hy, rnd(0, 2*Math.PI)); k.placed = true; }
    // son point se promène autour de la zone : jusqu'à « errance » × la demi-zone, moins 2 rayons de virage (moins si la zone est petite)
    const m = Math.min(2*RV(k), 0.9*Math.min(hx, hy)), e = P.errancePetits, t = simT*1.5;
    const u = 0.7*Math.sin(t*0.23 + k.w[0]) + 0.3*Math.sin(t*0.61 + k.w[1]);
    const v = 0.7*Math.sin(t*0.19 + k.w[2]) + 0.3*Math.sin(t*0.53 + k.w[3]);
    let tg = [cx + u*Math.max(0, hx*e - m), cy + v*Math.max(0, hy*e - m)];
    // groupe : dans la zone, ils flânent autour du grand koi, indifférents (leur point se promène loin de lui, ils ne le visent pas) : la foule où il se fond
    const ici = k.rang ? presence(k.el) : 0;
    if (ici > 0){ const f = [koi.x + u*P.foule*WX()/2, koi.y + v*P.foule*WY()/2]; tg = [tg[0] + (f[0] - tg[0])*ici, tg[1] + (f[1] - tg[1])*ici]; }
    // groupe : à mesure que le cortège se forme (P.cortege), son point glisse vers sa place (chacun à son tour : seuil d'arrivée)
    const a = k.rang ? sstep(k.rang.arrivee, k.rang.arrivee + 0.35, ici*P.cortege) : 0;
    const c = a > 0 ? placeCortege(k) : null;
    if (c) tg = [tg[0] + (c[0] - tg[0])*a, tg[1] + (c[1] - tg[1])*a];
    // dans le cortège, il ne suit que le grand koi et vise sa place (il épouse sa nage) ; sinon, la main le détourne (reagir)
    // et il règle sa vitesse sur la sienne et son cap sur le chemin (k.suit, koiUpdate)
    k.suit = a > 0.5 ? { v: koi.v, a: c[2] } : null;
    if (a > 0.5) k.vise = true; else tg = reagir(k, tg, dt);
    koiUpdate(k, dt, tg);
    koiDraw(k);
  }
}
