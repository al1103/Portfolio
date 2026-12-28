// Métamorphose koi → dragon : le dessin de la créature (creatureDraw) et ses réglages (DRAGON).
// Le koi garde sa nage (koiUpdate de koi.js). M.m (0 = koi, 1 = dragon) fait glisser ses proportions et ses pièces :
// le corps s'étire par le milieu, les nageoires se replient et les pattes sortent, les barbillons deviennent moustaches,
// la ligne dorsale devient crête, les taches s'effacent sous les écailles, la queue en voiles laisse place à une touffe.
// Le dessin reprend celui de koiDraw (koi.js) en l'étendant : koiDraw n'a pas de réglage de métamorphose.
// À faire un jour : une seule fonction de dessin pour les deux (koiDraw et creatureDraw).

// silhouette du dragon (vu de dessus), en fraction de SA longueur : [position le long du corps, demi-largeur]
// crâne de dragon : narines renflées, museau étroit, arcades, joues larges (plus large que le corps), cou mince ;
// puis corps long et régulier, queue effilée
const DBODY = [[0, 0.004], [0.003, 0.012], [0.008, 0.017], [0.016, 0.015], [0.024, 0.014], [0.034, 0.019], [0.044, 0.03],
               [0.054, 0.04], [0.064, 0.043], [0.074, 0.034], [0.084, 0.022], [0.1, 0.021], [0.14, 0.027], [0.22, 0.035],
               [0.4, 0.036], [0.6, 0.03], [0.8, 0.018], [0.93, 0.008], [0.97, 0.004]];
// repères de la tête (fraction de la longueur du dragon)
const TETE = { narines: 0.008, yeux: 0.046, cornes: 0.052, joues: 0.064, nuque: 0.075 };
// le dragon : sa longueur (× celle du koi) et sa nage, qui remplace celle du koi (reglages.js) au fil de la métamorphose.
// Virages serrés quand il doit tourner ; en flânant, courbes libres comme le koi (0,6 : à 1,4 il s'enroulait sur lui-même, 14/12).
// allureMin : il ralentit mais ne s'arrête jamais (le koi, lui, peut faire des pauses).
// grisTete, grisQueue : couleur du corps (0 = noir, 255 = blanc) ; plus clair que ~150, il passe au blanc dans l'encre (17/12 : 95 → 195, il blanchissait ;
// puis gris → noir : « ça ne va pas », il reste noir). taches : nombre de taches BLANCHES du dragon (l'inverse du koi, noir taché de blanc),
// sur la moitié avant ; degradeTaches : 1 = régulières, plus grand = plus serrées vers la tête et plus rares vers le milieu ;
// reductionTaches : elles rapetissent vers le milieu (0 = même taille, 0.7 = les dernières font 30 % des premières)
const DRAGON = { longueur: 2.2, grisTete: 8, grisQueue: 25, taches: 16, degradeTaches: 1.8, reductionTaches: 0.7, nage: { ondulation: 0.045, onde: 1.8, frequence: 0.22, rayonVirage: 0.12, vitesseMax: 0.4, virageLibre: 0.6, allureMin: 0.4 } };
// [position le long du corps, sens] : 1 = bras (coude vers l'arrière, main vers l'avant), -1 = jambe (genou vers l'avant, pied vers l'arrière)
const PATTES = [[0.17, 1], [0.52, -1]];

// état de la métamorphose, fixé à chaque image par la page : m, longueur du koi L0, du dragon Ld, actuelle L
const M = { m: 0, L0: 0.4, Ld: 1.2, L: 0.4 };
const lerp = (a, b, m) => a + (b - a)*m;
const hash = i => { const s = Math.sin(i*12.9898)*43758.5453; return s - Math.floor(s); };   // hasard fixe (pas de scintillement)
const gris = (v, a) => `rgba(${v | 0},${v | 0},${v | 0},${a})`;

// le koi s'étire par le milieu : sa tête (20 % avant) et sa queue (40 % arrière) gardent leur taille réelle.
// u = position sur le koi d'origine, t = position sur la colonne actuelle (plus longue). À m = 0, t = u.
const HEAD_U = 0.2, TAIL_U = 0.6;
function bornes(){ const r = M.L0/M.L; return [r, HEAD_U*r, 1 - (1 - TAIL_U)*r]; }
function tOf(u){ const [r, a, b] = bornes(); if (u <= HEAD_U) return u*r; if (u >= TAIL_U) return 1 - (1 - u)*r; return a + (b - a)*(u - HEAD_U)/(TAIL_U - HEAD_U); }
function uOf(t){ const [r, a, b] = bornes(); if (t <= a) return t/r; if (t >= b) return 1 - (1 - t)/r; return HEAD_U + (TAIL_U - HEAD_U)*(t - a)/(b - a); }
// demi-largeur réelle au point t : celle du koi (étiré) fondue dans celle du dragon
const hwA = t => lerp(tab(BODY, uOf(t))*M.L0, tab(DBODY, t)*M.Ld, M.m);

// repère local au point t : dehors (normale, du côté side) et vers l'avant ; d(θ) : 0 = avant, π/2 = dehors, π = arrière
function repere(t, side){
  const f = frame(t), o = [f.nx*side, f.ny*side], av = [-f.tx, -f.ty];
  return { f, d: th => [av[0]*Math.cos(th) + o[0]*Math.sin(th), av[1]*Math.cos(th) + o[1]*Math.sin(th)] };
}
const plus = (p, v, s) => [p[0] + v[0]*s, p[1] + v[1]*s];
function trait(pts, couleur, w){ kx.strokeStyle = couleur; kx.lineWidth = w; curve(pts, false); kx.stroke(); }
// touche de pinceau : forme pleine le long d'un tracé, largeur w0 au départ, w1 au bout (0 = pointe)
function ruban(pts, w0, w1, couleur){
  const n = pts.length, g = [], d = [];
  for (let i = 0; i < n; i++){
    const a = pts[Math.max(0, i - 1)], b = pts[Math.min(n - 1, i + 1)], tx = b[0] - a[0], ty = b[1] - a[1], l = Math.hypot(tx, ty) || 1e-6;
    const w = lerp(w0, w1, i/(n - 1))/2;
    g.push([pts[i][0] - ty/l*w, pts[i][1] + tx/l*w]); d.push([pts[i][0] + ty/l*w, pts[i][1] - tx/l*w]);
  }
  kx.fillStyle = couleur; curve([...g, ...d.reverse()], true); kx.fill();
}
// courbe qui passe par a, b (au milieu) et c, échantillonnée en n points
function arc3(a, b, c, n){
  const k = [2*b[0] - (a[0] + c[0])/2, 2*b[1] - (a[1] + c[1])/2];
  return Array.from({ length: n }, (_, i) => { const s = i/(n - 1), r = 1 - s; return [r*r*a[0] + 2*r*s*k[0] + s*s*c[0], r*r*a[1] + 2*r*s*k[1] + s*s*c[1]]; });
}

// nageoire du koi : fan() de koi.js, posée au bord du corps actuel (fan mesure tout en P.taille : on la lui prête le temps du dessin)
function nageoire(u, side, len, ang, spread){
  const t = tOf(u), Le = hwA(t)/tab(BODY, t), old = P.taille;
  P.taille = Le; fan(t, side, len*M.L0/Le, ang, spread); P.taille = old;
}

// patte : une touche effilée de l'épaule à la main, coudée, puis quatre griffes recourbées. Rame doucement avec la nage.
// sens 1 = bras (coude vers l'arrière, main vers l'avant) ; -1 = jambe (genou vers l'avant, pied vers l'arrière)
function patte(t, side, sens, dec){
  const s = 0.075*M.Ld*M.m, { d } = repere(t, side), b = at(t, side*hwA(t)*0.6);
  const sw = 0.3*Math.sin(cur.ph*0.5 + dec);
  const coude = plus(b, d(Math.PI/2 + sens*0.6 + sw), 0.5*s);
  const th2 = Math.PI/2 - sens*0.9 + 0.6*sw, poignet = plus(coude, d(th2), 0.42*s);
  ruban(arc3(b, coude, poignet, 12), 0.2*s, 0.1*s, '#222');
  for (let k = 0; k < 4; k++){
    const th = th2 + (k/3 - 0.5)*1.3, c = plus(poignet, d(th), 0.13*s), bout = plus(c, d(th - sens*1.4), 0.07*s);
    ruban(arc3(poignet, c, bout, 8), 0.06*s, 0, '#151515');
  }
}

// touffe de queue : mèches qui s'ouvrent au bout du corps et ondulent
function touffe(){
  const Ld = M.Ld, m = M.m;
  for (let i = 0; i < 11; i++){
    const s = (i/10 - 0.5)*2, t0 = 0.86 + 0.08*hash(i + 200), f = frame(t0), b = at(t0, s*hwA(t0)*0.9);
    const len = (0.07 + 0.06*hash(i + 300))*Ld*m, wv = Math.sin(cur.ph*0.8 + i)*0.25;
    let dx = f.tx + f.nx*(s*0.55 + wv*0.4), dy = f.ty + f.ny*(s*0.55 + wv*0.4); const l = Math.hypot(dx, dy); dx /= l; dy /= l;
    const mid = [b[0] + dx*len*0.5 + f.nx*wv*len*0.15, b[1] + dy*len*0.5 + f.ny*wv*len*0.15];
    trait([b, mid, [b[0] + dx*len, b[1] + dy*len]], gris(60, 0.55*m), 0.007*Ld*(1 - 0.4*Math.abs(s)));
  }
}

// crinière : des mèches de cheveux. Chaque mèche (3 à 4 brins effilés) part de la nuque, se couche vers l'arrière
// et ondule : une vague la parcourt de la racine à la pointe, plus ample vers la pointe, comme des cheveux dans l'eau.
const MECHES = 7, N_BRIN = 14;
function criniere(){
  const Ld = M.Ld, m = M.m;
  for (const side of [1, -1]) for (let j = 0; j < MECHES; j++){
    const id = j*2 + (side > 0 ? 0 : 1), t = TETE.nuque + 0.1*j/(MECHES - 1) + 0.008*hash(id + 400);
    const { d } = repere(t, side), racine = at(t, side*hwA(t)*0.75);
    const lm = (0.09 + 0.06*hash(id + 50))*Ld*m*(1 - 0.35*j/(MECHES - 1));   // mèches plus longues vers la tête
    const ph = cur.ph*0.6 + id*0.9, nb = 3 + (hash(id + 70) > 0.5 ? 1 : 0);
    for (let k = 0; k < nb; k++){
      const len = lm*(1 - 0.18*k), th0 = Math.PI - 0.75 + 0.22*k - 0.15*hash(id*7 + k);   // brins légèrement ouverts en éventail
      let p = plus(racine, d(Math.PI/2), 0.004*Ld*(k - 1)); const pts = [p];
      for (let i = 1; i < N_BRIN; i++){
        const s = i/(N_BRIN - 1);
        const th = lerp(th0, Math.PI - 0.12, s) + 0.45*s*Math.sin(ph - s*5 + k*0.4);   // se couche vers l'arrière + vague
        p = plus(p, d(th), len/(N_BRIN - 1)); pts.push(p);
      }
      ruban(pts, 0.016*Ld*m*(1 - 0.25*k), 0, gris(18 + 25*k, 0.85));
    }
  }
}

// cornes : vers l'arrière et le dehors, avec un andouiller
function cornes(){
  const Ld = M.Ld, m = M.m, len = 0.085*Ld*m;
  for (const side of [1, -1]){
    const { d } = repere(TETE.cornes, side), b = at(TETE.cornes, side*hwA(TETE.cornes)*0.45);
    const mid = plus(b, d(Math.PI - 0.5), len*0.55), bout = plus(mid, d(Math.PI - 0.3), len*0.45);
    trait([b, mid, bout], gris(25, m), 0.011*Ld*m);
    trait([mid, plus(mid, d(Math.PI/2 + 0.2), len*0.3)], gris(25, m), 0.007*Ld*m);
  }
}

// crâne : narines recourbées, arcades sourcilières au-dessus des yeux, pointes des joues vers l'arrière
function tete(){
  const Ld = M.Ld, m = M.m, c = gris(20, 0.9*m);
  for (const side of [1, -1]){
    const { d } = repere(TETE.narines, side), n = at(TETE.narines, side*hwA(TETE.narines)*0.45);
    ruban(arc3(n, plus(n, d(1.6), 0.006*Ld), plus(n, d(2.6), 0.01*Ld), 8), 0.005*Ld, 0, c);
    const t0 = TETE.yeux - 0.008, t1 = TETE.yeux + 0.01;
    ruban(arc3(at(t0, side*hwA(t0)*0.3), at(TETE.yeux, side*hwA(TETE.yeux)*0.78), plus(at(t1, side*hwA(t1)*0.95), repere(t1, side).d(2.4), 0.012*Ld), 10), 0.008*Ld, 0, c);
    for (let k = 0; k < 3; k++){
      const t = TETE.joues - 0.006 + 0.007*k, r = repere(t, side), b = at(t, side*hwA(t)*0.92);
      const len = (0.022 - 0.004*k)*Ld*m, th = 2.2 + 0.25*k;
      ruban(arc3(b, plus(b, r.d(th), len*0.55), plus(plus(b, r.d(th), len), r.d(th + 0.5), len*0.15), 8), 0.009*Ld, 0, c);
    }
  }
}

// barbillons → moustaches : partent des narines vers l'avant, puis s'enroulent vers l'arrière et ondulent
function moustaches(){
  const m = M.m, l = lerp(0.05*M.L0, 0.24*M.Ld, m), N = 14, tn = lerp(0.012, TETE.narines, m);
  kx.strokeStyle = gris(30, 0.8); kx.lineWidth = lerp(0.003*M.L0, 0.0035*M.Ld, m);
  for (const side of [1, -1]){
    const { d } = repere(tn, side);
    let p = at(tn, side*hwA(tn)*lerp(0.6, 0.7, m)); const pts = [p];
    for (let j = 1; j < N; j++){
      const s = j/(N - 1), wig = Math.sin(cur.ph*0.7 + side + s*5)*0.35*m;
      p = plus(p, d(0.9 + s*(0.4 + 2.0*m) + wig), l/(N - 1)); pts.push(p);
    }
    curve(pts, false); kx.stroke();
  }
}

function creatureDraw(){
  const m = M.m, km = 1 - m, L0 = M.L0, Ld = M.Ld;
  kx.lineCap = 'round'; kx.lineJoin = 'round';
  // dessous : touffe de queue, queue papillon et nageoires du koi qui s'effacent, pattes qui sortent
  if (m > 0) touffe();
  if (km > 0){
    kx.globalAlpha = Math.pow(km, 0.7);
    const us = range(0.6, 1, 18);
    for (const side of [1, -1]){
      const outer = us.map(u => at(tOf(u), side*tab(TAIL, u)*L0*km)), inner = us.map(u => at(tOf(u), side*tab(NOTCH, u)*L0*km)).reverse();
      kx.fillStyle = 'rgba(150,150,150,0.7)'; curve([...outer, ...inner], true); kx.fill();
      kx.strokeStyle = 'rgba(35,35,35,0.35)'; kx.lineWidth = 0.004*L0;
      for (let k = 1; k <= 7; k++){ const q = k/8; curve(us.map(u => at(tOf(u), side*(tab(NOTCH, u) + (tab(TAIL, u) - tab(NOTCH, u))*q)*L0*km)), false); kx.stroke(); }
    }
    kx.globalAlpha = km;
    const flap = Math.sin(cur.ph*0.5), fold = 1 - 0.45*cur.act, r = 1 - 0.7*m;
    nageoire(0.2, 1, 0.24*r, (0.75 + 0.25*flap)*fold + 0.25, 0.7);
    nageoire(0.2, -1, 0.24*r, (0.75 - 0.25*flap)*fold + 0.25, 0.7);
    nageoire(0.45, 1, 0.1*r, 0.9, 0.5); nageoire(0.45, -1, 0.1*r, 0.9, 0.5);
    kx.globalAlpha = 1;
  }
  if (m > 0){ kx.globalAlpha = Math.min(1, m*1.5); PATTES.forEach(([t, sens], i) => { patte(t, 1, sens, i*2); patte(t, -1, sens, i*2 + Math.PI); }); kx.globalAlpha = 1; }

  // corps : en dragon, du gris foncé (tête) au gris moyen (queue) — jamais clair : un gris clair, avec le contraste de l'encre, passe au blanc
  // points plus serrés vers la tête : le crâne a des détails fins, le corps non
  const E = lerp(tOf(0.72), 0.97, m), bt = range(0, 1, 96).map(s => E*Math.pow(s, 1.7));
  const body = [...bt.map(t => at(t, hwA(t))), ...bt.slice().reverse().map(t => at(t, -hwA(t)))];
  const h = at(0, 0), q = at(E, 0), g = kx.createLinearGradient(h[0], h[1], q[0], q[1]);
  g.addColorStop(0, gris(lerp(180, DRAGON.grisTete, m), 1)); g.addColorStop(1, gris(lerp(180, DRAGON.grisQueue, m), 1));
  kx.fillStyle = g; curve(body, true); kx.fill();
  kx.save(); curve(body, true); kx.clip();
  // volume : le dos est plus clair que les flancs
  trait(range(0.02, E*0.97, 30).map(t => at(t, 0)), `rgba(255,255,255,${lerp(0.35, 0.1, m)})`, 0.11*L0);   // en dragon : à peine
  // taches du koi (s'effacent)
  if (km > 0){
    kx.globalAlpha = km;
    const rgb = couleurTaches(cur);   // koi.js : noires, ou en pigment (P.pigmentKoi)
    for (const [u, s, r] of cur.spots){ const t = tOf(u); tache(at(t, s*hwA(t)), frame(t), r*L0, rgb); }
    // nageoire dorsale du koi
    trait(range(0.22, 0.62, 14).map(u => at(tOf(u), 0)), gris(25, 0.7*km), 0.012*L0);
    kx.globalAlpha = 1;
  }
  // taches blanches du dragon (le papier apparaît à travers l'encre), sur la moitié avant du corps : serrées derrière la tête,
  // de plus en plus rares jusqu'au milieu (dégradé de quantité : DRAGON.degradeTaches). Elles viennent avec lui
  if (m > 0){
    kx.globalAlpha = m;
    for (let i = 0; i < DRAGON.taches; i++){
      const u = (i + 0.8*hash(i + 500))/DRAGON.taches, t = 0.08 + 0.42*Math.pow(u, DRAGON.degradeTaches), s = (2*hash(i + 600) - 1)*0.6;
      tache(at(t, s*hwA(t)), frame(t), (0.012 + 0.014*hash(i + 700))*Ld*(1 - DRAGON.reductionTaches*u), '255,255,255');
    }
    kx.globalAlpha = 1;
  }
  // écailles du dragon : chevrons pointés vers la tête
  if (m > 0) for (let t = 0.1; t < E - 0.04; t += 0.022){ const w = hwA(t); trait([at(t, w*0.9), at(t - 0.01, 0), at(t, -w*0.9)], gris(40, 0.3*m), 0.004*Ld); }
  // reflet blanc le long du flanc
  const r1 = lerp(tOf(0.6), 0.85, m);
  trait(range(tOf(0.07), r1, 24).map(t => at(t, 0.35*hwA(t))), `rgba(255,255,255,${0.75*(1 - 0.85*m)})`, 0.022*L0);
  kx.restore();
  // crête du dragon : dents le long de l'échine
  if (m > 0){
    const pts = []; let i = 0;
    for (let t = 0.09; t < 0.9; t += 0.008, i++) pts.push(at(t, (i % 2 ? 1 : -1)*0.01*Ld*m*(1 - t)));
    trait(pts, gris(25, 0.75*m), 0.004*Ld);
  }
  // contour
  kx.strokeStyle = gris(30, lerp(0.7, 0.35, m)); kx.lineWidth = 0.006*L0; curve(body, true); kx.stroke();
  // tête du dragon : crinière et cornes
  if (m > 0){ criniere(); cornes(); }
  // yeux, puis le crâne du dragon (arcades par-dessus les yeux)
  const te = lerp(tOf(0.055), TETE.yeux, m), re = lerp(0.008*L0, 0.005*Ld, m);
  kx.fillStyle = '#111';
  for (const s of [1, -1]){ const e = at(te, s*hwA(te)*lerp(0.75, 0.55, m)); kx.beginPath(); kx.arc(e[0], e[1], re, 0, 2*Math.PI); kx.fill(); }
  if (m > 0) tete();
  moustaches();
}
