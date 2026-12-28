// Simulation : eau (courant, volutes), encre, pinceau, mémoire de l'encre vers les koi et le décor.
// (scripts classiques chargés dans l'ordre par la page : ils partagent leurs déclarations)

// ================= SIMULATION (reprise de 05.html) =================
function pass(prog, dst){ gl.useProgram(prog.prog); gl.bindFramebuffer(gl.FRAMEBUFFER, dst ? dst.fb : null); gl.viewport(0, 0, dst ? dst.w : cw, dst ? dst.h : ch); }
function bindTex(prog, name, unit, tex){ gl.activeTexture(gl.TEXTURE0 + unit); gl.bindTexture(gl.TEXTURE_2D, tex); gl.uniform1i(prog.u(name), unit); }
const draw3 = () => gl.drawArrays(gl.TRIANGLES, 0, 3);

function clear(){ [vel.r, vel.w, dye.r, dye.w, prs.r, prs.w].forEach(t => { gl.bindFramebuffer(gl.FRAMEBUFFER, t.fb); gl.viewport(0, 0, t.w, t.h); gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT); }); }

function splat(dst, a, b, dir, val, r, poils, max){
  pass(pSplat, dst.w); bindTex(pSplat, 'sSrc', 0, dst.r.tex);
  gl.uniform2f(pSplat.u('uA'), a[0], a[1]); gl.uniform2f(pSplat.u('uB'), b[0], b[1]); gl.uniform2f(pSplat.u('uDir'), dir[0], dir[1]);
  gl.uniform4f(pSplat.u('uVal'), ...val); gl.uniform4f(pSplat.u('uMax'), ...max);
  gl.uniform1f(pSplat.u('uAsp'), asp); gl.uniform1f(pSplat.u('uR'), r);
  gl.uniform1f(pSplat.u('uPoils'), poils); gl.uniform1f(pSplat.u('uSeed'), seed);
  draw3(); dst.swap();
}

let dir = [1, 0], seed = 0;
function brush(a, b, dt, ink){
  const vx = (b[0] - a[0])/dt, vy = (b[1] - a[1])/dt;
  const speed = Math.hypot(vx*asp, vy);
  if (speed > 0.01){ const l = Math.hypot((b[0] - a[0])*asp, b[1] - a[1]); dir = [(b[0] - a[0])*asp/l, (b[1] - a[1])/l]; }
  if (speed > 0.01) splat(vel, a, b, dir, [vx*sw*P.force, vy*sh*P.force, 0, 0], P.rayonRemous, 0, [1e6, 1e6, 1e6, 1e6]);
  if (ink){
    const r = P.rayon/(1 + speed*P.affine);
    splat(dye, a, b, dir, [P.encre, 0, 0, 0], r, P.poils, [4, 4, 1, 1]);
  }
}

let simT = 0, reveal = 0, deplActif = false;
function simulate(dt){
  const sTx = [1/sw, 1/sh];
  // décor : feuilles dessous / dessus du koi (pour l'encre)
  drawSheet(decU, decors.filter(d => d.dessous), 0, 1);
  drawSheet(decO, decors.filter(d => !d.dessous), 1, 0);
  drawSheet(titresT, titres, 3, 0);
  drawKois(kois, sansDecalage);
  if (P.ombre > 0) drawKois(ombreK, decalOmbre);
  // les koi poussent l'eau (sillage) : ce qui bouge sur la feuille des koi devient du courant
  if (P.pousseeVideo > 0){
    pass(pLum, lum.w); bindTex(pLum, 'sV', 0, kois.tex);
    gl.uniform2f(pLum.u('uTx'), ...sTx); draw3();
    if (lumPrimed){
      pass(pPush, vel.w); bindTex(pPush, 'sCur', 0, lum.w.tex); bindTex(pPush, 'sPrev', 1, lum.r.tex); bindTex(pPush, 'sVel', 2, vel.r.tex);
      gl.uniform2f(pPush.u('uTx'), ...sTx); gl.uniform1f(pPush.u('uGain'), P.pousseeVideo*30); draw3(); vel.swap();
    }
    lum.swap(); lumPrimed = true;
  } else lumPrimed = false;
  pass(pCurl, curl); bindTex(pCurl, 'sVel', 0, vel.r.tex); gl.uniform2f(pCurl.u('uTx'), ...sTx); draw3();
  pass(pForces, vel.w); bindTex(pForces, 'sVel', 0, vel.r.tex); bindTex(pForces, 'sCurl', 1, curl.tex); bindTex(pForces, 'sDye', 2, dye.r.tex);
  gl.uniform2f(pForces.u('uTx'), ...sTx); gl.uniform1f(pForces.u('uDt'), dt); gl.uniform1f(pForces.u('uCurl'), P.volutes);
  gl.uniform1f(pForces.u('uGrav'), P.gravite); gl.uniform1f(pForces.u('uAmb'), P.courant); gl.uniform1f(pForces.u('uT'), simT); gl.uniform1f(pForces.u('uAsp'), asp);
  draw3(); vel.swap();
  pass(pDiv, div); bindTex(pDiv, 'sVel', 0, vel.r.tex); gl.uniform2f(pDiv.u('uTx'), ...sTx); draw3();
  pass(pScale, prs.w); bindTex(pScale, 'sSrc', 0, prs.r.tex); gl.uniform1f(pScale.u('uK'), 0.8); gl.uniform2f(pScale.u('uOff'), 0, 0); draw3(); prs.swap();
  gl.useProgram(pPres.prog); gl.uniform2f(pPres.u('uTx'), ...sTx);
  for (let i = 0; i < P.iterations; i++){ pass(pPres, prs.w); bindTex(pPres, 'sP', 0, prs.r.tex); bindTex(pPres, 'sDiv', 1, div.tex); draw3(); prs.swap(); }
  pass(pGrad, vel.w); bindTex(pGrad, 'sP', 0, prs.r.tex); bindTex(pGrad, 'sVel', 1, vel.r.tex); gl.uniform2f(pGrad.u('uTx'), ...sTx); draw3(); vel.swap();
  const kv = Math.exp(-dt*P.amortiEau);
  pass(pAdv, vel.w); bindTex(pAdv, 'sVel', 0, vel.r.tex); bindTex(pAdv, 'sSrc', 1, vel.r.tex);
  gl.uniform2f(pAdv.u('uVelTx'), ...sTx); gl.uniform2f(pAdv.u('uTx'), ...sTx); gl.uniform1f(pAdv.u('uDt'), dt);
  gl.uniform1f(pAdv.u('uDiff'), 0); gl.uniform4f(pAdv.u('uDiss'), kv, kv, 1, 1); draw3(); vel.swap();
  // photos à l'écran (js/roue.js) : le courant les déforme comme un dessin dans l'encre (FS_DEPL), autant que photosCourant (moteur.js). Repart de zéro à leur apparition.
  if (photosVis && photosCourant > 0){
    if (!deplActif) [deplPhotos.r, deplPhotos.w].forEach(t => { gl.bindFramebuffer(gl.FRAMEBUFFER, t.fb); gl.viewport(0, 0, t.w, t.h); gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT); });
    pass(pDepl, deplPhotos.w); bindTex(pDepl, 'sVel', 0, vel.r.tex); bindTex(pDepl, 'sD', 1, deplPhotos.r.tex);
    gl.uniform2f(pDepl.u('uVelTx'), ...sTx); gl.uniform1f(pDepl.u('uDt'), dt); gl.uniform1f(pDepl.u('uK'), P.memoire);
    draw3(); deplPhotos.swap();
  }
  deplActif = photosVis;
  const ki = Math.exp(-dt*P.secheEncre);
  pass(pAdv, dye.w); bindTex(pAdv, 'sVel', 0, vel.r.tex); bindTex(pAdv, 'sSrc', 1, dye.r.tex);
  gl.uniform2f(pAdv.u('uTx'), 1/dw, 1/dh); gl.uniform1f(pAdv.u('uDiff'), Math.min(1, P.vapeur*dt*60));
  gl.uniform4f(pAdv.u('uDiss'), ki, ki, ki, 1); draw3(); dye.swap();   // r : encre ; g, b : pigments des titres
  // mémoire : l'encre rejoint le koi et le décor ; le pigment des titres (canal g) rejoint les titres
  pass(pMem, dye.w); bindTex(pMem, 'sDye', 0, dye.r.tex); bindTex(pMem, 'sDecor', 1, kois.tex);
  bindTex(pMem, 'sDecU', 2, decU.tex); bindTex(pMem, 'sDecO', 3, decO.tex); bindTex(pMem, 'sVel', 4, vel.r.tex); bindTex(pMem, 'sTitres', 5, titresT.tex);
  gl.uniform2f(pMem.u('uVelTx'), 1/sw, 1/sh); gl.uniform1f(pMem.u('uRefr'), P.refraction);
  gl.uniform1f(pMem.u('uDt'), dt); gl.uniform1f(pMem.u('uK'), P.memoire); gl.uniform1f(pMem.u('uKBrume'), P.memoireBrume);
  gl.uniform1f(pMem.u('uDens'), P.densite); gl.uniform1f(pMem.u('uReveal'), reveal); gl.uniform1f(pMem.u('uCon'), P.contraste);
  gl.uniform1f(pMem.u('uAsp'), asp); gl.uniform1f(pMem.u('uKTitre'), P.memoireTitres); gl.uniform1f(pMem.u('uPigment'), P.pigmentTitres); gl.uniform1f(pMem.u('uPigKoi'), Math.max(1, P.pigmentKoi));   // 0 → 1 : le dessin passe au rouge (koi.js) ; au-delà : pigment plus dense
  draw3(); dye.swap();
}
