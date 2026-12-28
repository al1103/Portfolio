// Chaque petit koi vit sa vie. Sur le site, ils flânent en foule autour du grand koi ; ici ce fichier remplace cette règle (petitsUpdate, js/moteur/koi.js)
// sans toucher au moteur : chacun se choisit un endroit du bassin loin des autres, y va en flânant, puis en choisit un autre.
// Seules les gouttes les rassemblent encore, un instant (reagir, js/moteur/reactions.js).
const LIBRES = { marge: 0.08, flanerie: [0.45, 0.8], essais: 8 };   // marge au bord (petit côté) ; vitesse de leur point (part de leur vitesse max) ; endroits comparés
// un endroit au hasard, le plus loin possible de ceux que les autres occupent ou visent
function endroitLibre(k){
  const pris = [[koi.x, koi.y], ...petits.filter(o => o !== k && o.but).flatMap(o => [o.but, [o.x, o.y]])], m = LIBRES.marge;
  let mieux = null, loin = -1;
  for (let i = 0; i < LIBRES.essais; i++){
    const p = [rnd(m, WX() - m), rnd(m, WY() - m)], d = Math.min(...pris.map(q => Math.hypot(p[0] - q[0], p[1] - q[1])));
    if (d > loin){ loin = d; mieux = p; }
  }
  return mieux;
}
petitsUpdate = dt => {
  for (const k of petits){
    if (!k.but){ const p = endroitLibre(k); koiPlace(k, p[0], p[1], rnd(0, 2*Math.PI)); k.pt = p; k.but = p; }
    // son point glisse vers l'endroit choisi, sans le semer ; arrivé, il repart ailleurs
    const dx = k.but[0] - k.pt[0], dy = k.but[1] - k.pt[1], d = Math.hypot(dx, dy);
    if (d < 0.02){ k.but = endroitLibre(k); k.pas = rnd(...LIBRES.flanerie); }
    else if (Math.hypot(k.pt[0] - k.x, k.pt[1] - k.y) < P.laisse*ech(k)){ const s = Math.min(1, k.pas*VM(k)*dt/d); k.pt = [k.pt[0] + dx*s, k.pt[1] + dy*s]; }
    koiUpdate(k, dt, reagir(k, k.pt, dt));
    koiDraw(k);
  }
};
