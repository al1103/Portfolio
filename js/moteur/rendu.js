// Affichage : papier (grain, fibres, lumière), lavis (fond qui défile), encre à l'écran.
// (scripts classiques chargés dans l'ordre par la page : ils partagent leurs déclarations)

// recopie l'image qui vient d'être rendue (w × h) dans une toile 2D ; le GPU lit de bas en haut : on remet les lignes à l'endroit
function readCanvas(w, h, cv){
  const px = new Uint8ClampedArray(4*w*h); gl.readPixels(0, 0, w, h, gl.RGBA, gl.UNSIGNED_BYTE, px);
  const img = new ImageData(w, h), row = 4*w;
  for (let y = 0; y < h; y++) img.data.set(px.subarray((h - 1 - y)*row, (h - y)*row), y*row);
  cv.width = w; cv.height = h; cv.getContext('2d').putImageData(img, 0, 0);
}
function drawFond(){
  pass(pFond, fondT); bindTex(pFond, 'sPaper', 0, paper.tex);
  gl.uniform3f(pFond.u('uPaper'), ...P.papier); gl.uniform1f(pFond.u('uPGrain'), P.grainPapier);
  gl.uniform1f(pFond.u('uLight'), P.lumiere); gl.uniform1f(pFond.u('uAsp'), asp); draw3();
  readCanvas(cw, ch, fondCv);
}
function drawLavis(){
  pass(pLavis, lavisT); gl.uniform2f(pLavis.u('uSize'), LAVIS_W, LAVIS_H); gl.uniform3f(pLavis.u('uPaper'), ...P.papier);
  gl.uniform1f(pLavis.u('uSeed'), lavisSeed); gl.uniform1f(pLavis.u('uLavis'), P.lavis); gl.uniform1f(pLavis.u('uGrain'), P.granulation); draw3();
  readCanvas(LAVIS_W, LAVIS_H, lavisCv);
  lavisCv.toBlob(b => {
    if (lavisURL) URL.revokeObjectURL(lavisURL);
    lavisURL = URL.createObjectURL(b);
    document.body.style.background = `#fff url(${lavisURL}) 0 0 / ${LAVIS_W}px ${LAVIS_H}px repeat`;
  });
}

// brume (voir brumeAt dans shaders.js) : [bord haut, bord bas, largeur de frange, défilement, gris] ; largeur 0 = aucune brume.
// Une page qui en veut une remplit ce tableau à chaque image (aucune pour l'instant : la brume du dragon, plus tard).
const brume = [0, 0, 0, 0, 0];
function show(){
  if (P.granulation !== lastGran){ lastGran = P.granulation; paperDirty = true; }
  if (paperDirty){
    pass(pPaper, paper); gl.uniform1f(pPaper.u('uGrain'), P.granulation); gl.uniform1f(pPaper.u('uPx'), cw/cssW);
    draw3(); paperDirty = false; fondKey = '';
  }
  const fk = cw + '/' + ch + '/' + P.papier + '/' + P.grainPapier + '/' + P.lumiere;
  if (fk !== fondKey){ fondKey = fk; drawFond(); }
  // lavis : refait quand ses réglages n'ont plus bougé depuis 0,2 s (pas à chaque cran du curseur)
  const lk = P.lavis + '/' + P.granulation + '/' + P.papier;
  if (lk !== lavisKey){ lavisKey = lk; lavisAt = simT + 0.2; }
  if (lavisAt && simT >= lavisAt){ lavisAt = 0; drawLavis(); }
  if (P.ombre > 0){
    pass(pOmbre, ombre); bindTex(pOmbre, 'sK', 0, ombreK.tex); bindTex(pOmbre, 'sVel', 1, vel.r.tex);
    gl.uniform2f(pOmbre.u('uS'), 1/WX(), 1/WY());
    gl.uniform2f(pOmbre.u('uVelTx'), 1/sw, 1/sh); gl.uniform1f(pOmbre.u('uRefr'), P.refraction); gl.uniform1f(pOmbre.u('uFlou'), P.flouOmbre);
    draw3();
  }
  drawRonds();
  pass(pShow, null); bindTex(pShow, 'sDye', 0, dye.r.tex); bindTex(pShow, 'sPaper', 1, paper.tex);
  bindTex(pShow, 'sOmbre', 2, ombre.tex); bindTex(pShow, 'sRonds', 4, rondsT.tex); setOndes(pShow); bindTex(pShow, 'sKois', 3, kois.tex); gl.uniform3f(pShow.u('uAbsTitre'), ...absTitre); gl.uniform3f(pShow.u('uAbsTitre2'), ...absTitre2); gl.uniform1f(pShow.u('uOmbre'), P.ombre*Math.min(1, reveal));
  gl.uniform2f(pShow.u('uTx'), 1/dw, 1/dh);
  gl.uniform1f(pShow.u('uDens'), P.densite); gl.uniform1f(pShow.u('uLight'), P.lumiere); gl.uniform1f(pShow.u('uAsp'), asp);
  gl.uniform4f(pShow.u('uBrume'), brume[0], brume[1], brume[2], brume[3]); gl.uniform1f(pShow.u('uBrumeGris'), brume[4]);
  gl.uniform1f(pShow.u('uPhotos'), photosVis ? 1 : 0);
  if (photosVis){
    gl.uniform1f(pShow.u('uPhotosCourant'), photosCourant);
    bindTex(pShow, 'sPhotos', 5, photosT.tex); bindTex(pShow, 'sDepl', 6, deplPhotos.r.tex);
  }
  gl.uniform1f(pShow.u('uRim'), P.bords); gl.uniform1f(pShow.u('uRimR'), P.rayonBords); gl.uniform1f(pShow.u('uFib'), P.fibres); gl.uniform1f(pShow.u('uHalo'), P.halo);
  draw3();
}
