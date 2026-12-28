// La scène : ce que la page demande au moteur, au fil du scroll. Tout se déclare dans le HTML (index.html) :
//
//   - les ÉTATS : data-etat='{"pigmentKoi":1, "taille":0.38}' sur un élément fixe ces réglages (l'objet P, js/moteur/reglages.js)
//     quand le MILIEU de cet élément passe au milieu de l'écran. Chaque clé a sa propre suite : entre deux éléments qui la donnent,
//     elle passe de l'un à l'autre en fondu doux ; avant le premier et après le dernier, elle garde leur valeur.
//     Un état ne dit donc que ce qui change. Pour qu'une clé TIENNE une valeur jusqu'à un point, la redonner à ce point.
//     N'importe quel élément peut porter un état : une section (son milieu), un bloc de texte (son milieu), un repère invisible
//     <i class="cle" style="--y:40vh"> posé où l'on veut (son point = son haut). Un élément sticky (la scène de la roue) reste au milieu
//     de l'écran tant qu'il est collé : son état tient pendant toute la pause.
//   - la MÉTAMORPHOSE koi → dragon : pendant la traversée de la section [data-metamorphose] (la cascade) ; remonter la défait.
//   - la GOUTTE du narrateur : data-goutte='{"delai":1.8, "x":0.62, "y":0.55}' (s ; place en fraction de l'écran) sur une section :
//     peu après l'arrivée, si la page est encore là, une goutte tombe dans l'eau et les koi viennent la goûter.
// Chargé après js/moteur/dragon-encre.js, avant roue.js et main.js.

// ---- états ----
const etats = [...document.querySelectorAll('[data-etat]')].map(el => {
  const p = JSON.parse(el.dataset.etat);
  for (const k in p) if (!(k in P)) fail('data-etat : réglage inconnu « ' + k + ' » (voir js/moteur/reglages.js)');
  return { el, p, y: 0 };
});
// pour chaque clé : les états qui la donnent
const pistes = {};
for (const e of etats) for (const k in e.p) (pistes[k] = pistes[k] || []).push(e);
function etatsUpdate(){
  for (const e of etats){ const r = e.el.getBoundingClientRect(); e.y = (r.top + r.bottom)/2; }
  const c = innerHeight/2;
  for (const k in pistes){
    const L = pistes[k].slice().sort((a, b) => a.y - b.y);
    let i = 0;
    while (i < L.length - 1 && L[i + 1].y <= c) i++;
    const j = Math.min(i + 1, L.length - 1), t = j > i ? sstep(L[i].y, L[j].y, c) : 0;
    P[k] = lerp(L[i].p[k], L[j].p[k], t);
  }
}

// ---- métamorphose : le saut d'abord (la taille du koi culmine au milieu de la cascade, voir ses états), puis le dragon
// apparaît au sommet du saut : de 45 % à 90 % de la traversée. Sans section [data-metamorphose], le koi reste koi. ----
const cascadeEl = document.querySelector('[data-metamorphose]');
function morphTick(){
  if (!cascadeEl){ M.m = 0; return; }
  const r = cascadeEl.getBoundingClientRect(), h = r.bottom - r.top;
  M.m = sstep(r.top + 0.45*h, r.bottom - 0.1*h, innerHeight/2);
}
// le temps de fn, la taille et la nage du grand koi (P) prennent les valeurs de la métamorphose, puis reviennent
// (appelé autour du grand koi seulement, par js/moteur/dragon-encre.js : les petits koi et le panneau gardent leurs valeurs)
function avecDragon(fn){
  const m = M.m, old = { taille: P.taille };
  M.L0 = P.taille; M.Ld = P.taille*DRAGON.longueur; M.L = lerp(M.L0, M.Ld, m);
  for (const k in DRAGON.nage){ old[k] = P[k]; P[k] = lerp(P[k], DRAGON.nage[k], m); }
  P.taille = M.L;
  try { fn(); } finally { Object.assign(P, old); }
}

// ---- la goutte du narrateur ----
for (const el of document.querySelectorAll('[data-goutte]')){
  const g = JSON.parse(el.dataset.goutte);
  setTimeout(() => {
    const r = el.getBoundingClientRect();
    if (r.top < innerHeight*0.5 && r.bottom > innerHeight*0.5) goutteNarrateur(g.x*innerWidth, g.y*innerHeight);
  }, g.delai*1000);
}
