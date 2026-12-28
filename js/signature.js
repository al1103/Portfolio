// La signature (logo + nothuman.be) dans l'encre : c'est un titre du site (js/moteur/decor.js), posé par js/charger.js.
// Le moteur ne sait dessiner que du texte : après lui, on ajoute le logo à sa place dans la même image (l'encre = ce qui est sombre dans le logo).
const signature = titres.find(t => t.el.matches('.signature')), logo = signature.el.querySelector('img');
let logoPret = false;
const OUVRE = 0.010;   // part de la largeur du logo
const titreImageSite = titreImage;
titreImage = (t, r) => {
  titreImageSite(t, r);
  if (t !== signature || !logoPret) return;
  const k = cw/cssW, b = logo.getBoundingClientRect(), n = Math.round(b.width*k), c = document.createElement('canvas');
  c.width = c.height = n;
  const x = c.getContext('2d'); x.imageSmoothingQuality = 'high'; x.drawImage(logo, 0, 0, n, n);
  // l'encre bave et bouche les traits fins : on élargit d'abord la croix blanche d'un peu de chaque côté (le plus clair gagne)
  x.globalCompositeOperation = 'lighten';
  for (const [dx, dy] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) x.drawImage(logo, dx*OUVRE*n, dy*OUVRE*n, n, n);
  const d = x.getImageData(0, 0, n, n), p = d.data;
  for (let i = 0; i < p.length; i += 4){ const encre = 255 - p[i]; p[i] = t.p2 ? 0 : 255; p[i + 1] = t.p2 ? 255 : 0; p[i + 2] = 0; p[i + 3] = encre; }
  // la texture du titre est encore celle que le moteur vient d'envoyer
  gl.texSubImage2D(gl.TEXTURE_2D, 0, Math.round((b.left - r.left + t.marge)*k), Math.round((b.top - r.top + t.marge)*k), gl.RGBA, gl.UNSIGNED_BYTE, d);
};
Promise.all([logo.decode(), document.fonts.load('500 20px "Pathway Extreme"', 'nothuman.be')]).then(() => { logoPret = true; signature.cle = ''; });   // cle vide : image à refaire
