// Le grand koi métamorphosable dans l'encre (M.m, piloté par la page : scene.js). koi.js ne change pas :
// on enveloppe koiUpdate et koiDraw pour le grand koi seulement. Les petits koi gardent leur taille et leur nage.

const koiUpdateKoi = koiUpdate, koiDrawKoi = koiDraw;
koiUpdate = (k, dt, tg) => {
  if (!k.main) return koiUpdateKoi(k, dt, tg);
  morphTick(dt);   // le grand koi est mis à jour une fois par image : on avance la métamorphose ici
  avecDragon(() => koiUpdateKoi(k, dt, tg));
};
koiDraw = k => k.main ? avecDragon(() => feuilleDragon(k)) : koiDrawKoi(k);

// La feuille du grand koi : le même principe que dans koiDraw (koi.js), dont ces lignes sont reprises —
// un carré qui suit le koi, dessiné en 2D puis envoyé au GPU. Différence : le dragon s'enroule, son carré suit
// donc l'étendue réelle de sa colonne (plus une marge pour moustaches, crinière, pattes, touffe) au lieu de sa longueur.
// Taille arrondie à 64 pixels (pas de nouvelle texture à chaque image), plafonnée.
// À la fusion dans koi.js : une seule fonction de feuille pour les deux.
const FEUILLE_MAX = 2048;
function feuilleDragon(koi){
  cur = koi; kx = koi.cx;
  let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity;
  for (const [x, y] of koi.q){ x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); }
  const side = Math.max(x1 - x0, y1 - y0) + 2*lerp(0.47*M.L0, 0.22*M.Ld, M.m);
  const np = Math.min(FEUILLE_MAX, Math.ceil(side*P.resKoi/64)*64), km = np/side;
  const bx = (x0 + x1)/2 - side/2, by = (y0 + y1)/2 - side/2;
  const R = koi.rect = [bx/WX(), 1 - (by + side)/WY(), (bx + side)/WX(), 1 - by/WY()];
  koi.vis = R[2] > 0 && R[0] < 1 && R[3] > 0 && R[1] < 1;
  if (!koi.vis) return;
  if (np !== koi.n){ koi.n = koi.cv.width = koi.cv.height = np; }
  kx.setTransform(1, 0, 0, 1, 0, 0); kx.clearRect(0, 0, np, np);
  kx.setTransform(km, 0, 0, km, -bx*km, -by*km);
  creatureDraw();
  gl.bindTexture(gl.TEXTURE_2D, koi.tex); gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false); gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true);
  if (koi.texN !== np){ koi.texN = np; gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, koi.cv); }
  else gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, gl.RGBA, gl.UNSIGNED_BYTE, koi.cv);
  gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false);
}
