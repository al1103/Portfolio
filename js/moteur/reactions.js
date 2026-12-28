// Réactions des koi à la main : curiosité, peur, gouttes au clic (et leur son).
// (scripts classiques chargés dans l'ordre par la page : ils partagent leurs déclarations)

// ---- réactions des koi : curiosité (souris immobile), peur (clic ou geste rapide), goutte (clic) ----
const souris = { x: 0, y: 0, dans: false, v: 0, calme: 0, init: false, clic: false };   // en petits côtés, y vers le bas (comme les koi)
document.documentElement.addEventListener('pointerleave', () => { souris.dans = false; });
addEventListener('pointermove', () => { souris.dans = true; });
addEventListener('pointerup', e => { if (e.pointerType !== 'mouse') souris.dans = false; });   // doigt levé : plus de main dans l'eau
let gouttes = [];   // déposées au clic ; elles défilent avec la page et s'évanouissent
// une goutte que les koi viennent goûter, au point (x, y) de l'écran (px CSS), avec son son
function goutteAGouter(x, y){ gouttes.push({ x: x/innerWidth*WX(), y: y/cssH*WY(), t: 8 }); sonGoutte(); }
addEventListener('pointerdown', e => {
  if (e.target.closest && e.target.closest('#panel')) return;
  goutteAGouter(e.clientX, e.clientY);
  souris.clic = true;   // lu à l'image suivante par reagir
});
// la goutte du narrateur (scene.js) : elle tombe d'elle-même dans l'eau (encre, cercle, onde : une goutte de pluie, pluie.js)
// et les koi viennent la goûter
function goutteNarrateur(x, y){ goutteDePluie([x/innerWidth, 1 - y/cssH]); goutteAGouter(x, y); }
function sourisUpdate(dt){
  const x = mouse.x*WX(), y = mouse.y*innerHeight/cssH*WY();
  const v = souris.init ? Math.hypot(x - souris.x, y - souris.y)/dt : 0;
  souris.x = x; souris.y = y; souris.init = true;
  souris.v = lagTo(souris.v, v, dt, 0.03, 0.25);
  souris.calme = souris.dans && souris.v < 0.05 ? souris.calme + dt : 0;
  for (const g of gouttes) g.t -= dt;
  gouttes = gouttes.filter(g => g.t > 0);
}
// son de la goutte : un lecteur neuf à chaque clic (les sons se chevauchent), hauteur et volume un peu variés pour ne pas répéter
// (<audio> et non Web Audio : marche aussi en ouvrant la page par double-clic)
function sonGoutte(){
  if (P.sonGoutte <= 0 || sonCoupe) return;
  const a = new Audio('sons/goutte.mp3');
  a.preservesPitch = false; a.playbackRate = rnd(0.85, 1.2); a.volume = Math.min(1, P.sonGoutte*rnd(0.75, 1));
  a.play().catch(() => {});
}
const sstep = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a)/(b - a))); return t*t*(3 - 2*t); };
// présence d'une zone de la page à l'écran (0..1) : 1 quand le milieu de l'écran est bien dans la zone ; montée et extinction sur 0,7 écran aux bords
// (la pluie, les groupes de koi)
function presence(el){
  const r = el.getBoundingClientRect(), c = innerHeight/2;
  return sstep(0, 0.7, (c - r.top)/innerHeight)*sstep(0, 0.7, (r.bottom - c)/innerHeight);
}
// le point que suit un koi, modifié par ce que fait la main
function reagir(k, tg, dt){
  const dx = k.x - souris.x, dy = k.y - souris.y, d = Math.hypot(dx, dy) || 1e-6;
  // peur : un clic tout près, ou un coup de pinceau rapide -> il file à l'opposé, par impulsions (le sprint). Le survol ne fait jamais peur.
  // (la goutte reste : une fois remis de sa peur, il revient la goûter)
  if (d < P.rayonPeur && (souris.clic || mouse.down && souris.v > P.seuilPeur)){ k.peur = 1.2; k.fx = dx/d; k.fy = dy/d; }
  k.vise = true;   // peur, goutte : il vise directement (voir koiUpdate)
  if (k.peur > 0){ k.peur -= dt; return [k.x + k.fx*0.6, k.y + k.fy*0.6]; }
  // goutte : la plus proche à portée ; goûtée (disparaît) quand sa tête l'atteint
  let g = null, gd = P.rayonGoutte;
  for (const o of gouttes){ const e = Math.hypot(o.x - k.x, o.y - k.y); if (e < gd){ gd = e; g = o; } }
  if (g){ if (gd < 0.05 + 0.5*RV(k)) g.t = 0; return [g.x, g.y]; }
  k.vise = false;
  // curiosité : souris immobile à portée -> son point d'attache glisse vers la souris ; il vient flâner autour (laisse et courbes libres, voir koiUpdate)
  const w = Math.min(1, Math.max(0, (souris.calme - P.attente)/1.5))*(1 - sstep(0.6*P.curiosite, P.curiosite, d));
  return w > 0 ? [tg[0] + (souris.x - tg[0])*w, tg[1] + (souris.y - tg[1])*w] : tg;
}
