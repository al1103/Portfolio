// L'heure, en pigment dans l'eau : un grand titre du site (js/moteur/decor.js), dans la page : <div class="titre heure"></div>.
// À chaque minute, une goutte tombe sur les chiffres : l'eau se trouble, les anciens partent en volutes, les nouveaux se forment.
// Sans .heure dans le tableau, ce fichier ne change rien.
const HEURE = {
  memoire: 0.6,      // vitesse à laquelle les chiffres se reforment après un passage (site : 1,8) : plus bas = l'encre traîne plus longtemps
  trouble: 2.5,      // à chaque minute, l'encre est laissée à l'eau pendant ce temps (s)…
  retour: 3,         // … puis les nouveaux chiffres reprennent leur force en ce temps (s)
  remous: 9,         // nombre de remous le long des chiffres,
  choc: 0.3,         // leur force (part de l'écran par seconde)
  rayon: 0.08,       // et leur taille (part de la hauteur)
};
const elHeure = document.querySelector('.heure');
if (elHeure){
  const titre = titres.find(t => t.el === elHeure);
  const texte = () => { const d = new Date(); return [d.getHours(), d.getMinutes()].map(n => String(n).padStart(2, '0')).join(':'); };
  const redessiner = () => { titre.cle = ''; };   // le moteur ne refait l'image d'un titre que si sa taille change : on le lui demande
  let change = -1e3;
  elHeure.textContent = texte();
  document.fonts.load('900 100px "Pathway Extreme"').then(redessiner);   // dessinés avant la police, ils seraient en Arial
  const nouvelleHeure = () => {
    elHeure.textContent = texte(); redessiner(); change = simT;
    const r = elHeure.getBoundingClientRect(), y = h => 1 - h/innerHeight;
    goutteNarrateur(hasard(r.left + 0.2*r.width, r.right - 0.2*r.width), hasard(r.top + 0.3*r.height, r.bottom - 0.3*r.height));
    for (let i = 0; i < HEURE.remous; i++){
      const a = hasard(0, 2*Math.PI), dir = [Math.cos(a), Math.sin(a)];
      const p = [(r.left + r.width*(i + 0.5)/HEURE.remous)/innerWidth, y(hasard(r.top + 0.2*r.height, r.bottom - 0.2*r.height))];
      splat(vel, p, [p[0] + dir[0]*0.004/asp, p[1] + dir[1]*0.004], dir, [dir[0]*sh*HEURE.choc, dir[1]*sh*HEURE.choc, 0, 0], HEURE.rayon, 0, [1e6, 1e6, 1e6, 1e6]);
    }
  };
  const etatsSuite = etatsUpdate;   // appelée à chaque image (main.js)
  etatsUpdate = () => {
    etatsSuite();
    if (elHeure.textContent !== texte()) nouvelleHeure();
    P.memoireTitres = HEURE.memoire*(0.04 + 0.96*sstep(HEURE.trouble, HEURE.trouble + HEURE.retour, simT - change));
  };
}
