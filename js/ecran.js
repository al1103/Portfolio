// L'écran principal de Windows : l'heure et la signature tiennent dans ses coins (variables --e… de css/veille.css, posées par js/veille.js).
// Les dessins, eux, sont placés à la main pour un écran seul, un écran vertical, et trois écrans avec un 16:9 au milieu. Pour toute autre
// installation, un dessin peut tomber sur l'heure ou la signature : on le pousse, du plus petit trajet possible. Sauf les dessins pâles ou qui
// couvrent tout (data-fond), sur lesquels on lit très bien.
if (!ECRAN_PREVU){
  const AIR = 0.02;       // espace gardé autour de l'heure et de la signature (part de la hauteur de l'écran principal)
  const VIDE = 0.04;      // bord vide des dessins (part de leur taille) : il peut passer dessus
  const ecarter = () => {
    const a = AIR*ECRAN.h*innerHeight;
    const zones = [...document.querySelectorAll('.heure, .signature')].map(e => e.getBoundingClientRect())
      .map(r => ({ g: r.left - a, d: r.right + a, h: r.top - a, b: r.bottom + a }));
    for (const { el } of decors){
      if ('fond' in el.dataset) continue;
      const r = el.getBoundingClientRect(), vx = VIDE*r.width, vy = VIDE*r.height;
      const touche = (x, y) => zones.some(z => r.left + vx + x < z.d && r.right - vx + x > z.g && r.top + vy + y < z.b && r.bottom - vy + y > z.h);
      if (!r.width || !touche(0, 0)) continue;
      const essais = zones.flatMap(z => [[0, z.h - r.bottom + vy], [0, z.b - r.top - vy], [z.g - r.right + vx, 0], [z.d - r.left - vx, 0]])
        .filter(([x, y]) => !touche(x*1.001, y*1.001)).sort((p, q) => Math.hypot(...p) - Math.hypot(...q));
      if (essais.length) el.style.translate = essais[0].map(v => v.toFixed(1) + 'px').join(' ');
    }
  };
  const etatsAvant = etatsUpdate;   // appelée à chaque image (main.js) : on attend que le moteur ait donné sa hauteur à chaque dessin (decorUpdate)
  let fait = false;
  etatsUpdate = () => { etatsAvant(); if (!fait && decors.every(d => d.sized)){ fait = true; ecarter(); } };
}
