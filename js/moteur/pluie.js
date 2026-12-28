// Pluie (zone .pluie) : gouttes d'encre, choc dans l'eau, cercles d'encre et onde.
// (scripts classiques chargés dans l'ordre par la page : ils partagent leurs déclarations)

// ---- pluie : dans la zone .pluie, des gouttes d'encre tombent au hasard. Chacune passe par la simulation, comme le pinceau :
// un petit choc dans une direction au hasard (l'eau se trouble en volutes) et une goutte d'encre qui fleurit.
const pluieEl = document.querySelector('.pluie');
let pluieAcc = 0, pluieI = 0, ronds = [], rondsVides = false;   // pluieI : intensité de la pluie à l'écran (0..1), lue aussi par le son   // cercles : en petits côtés, y vers le bas, dans la page (ils défilent avec elle)
// p : où elle tombe (fraction de l'écran, y vers le haut) ; au hasard par défaut (la goutte du narrateur la place : reactions.js)
function goutteDePluie(p = [Math.random(), Math.random()]){
  const a = Math.random()*2*Math.PI, dir = [Math.cos(a), Math.sin(a)];
  const q = [p[0] + dir[0]*0.004/asp, p[1] + dir[1]*0.004];
  if (P.choc > 0) splat(vel, p, q, dir, [dir[0]*sw*P.choc, dir[1]*sh*P.choc, 0, 0], P.tailleGoutte*3, 0, [1e6, 1e6, 1e6, 1e6]);
  if (P.encreGoutte > 0) splat(dye, p, p, dir, [P.encreGoutte*(0.6 + 0.8*Math.random()), 0, 0, 0], P.tailleGoutte*(0.6 + 0.8*Math.random()), 0, [4, 4, 1, 1]);
  if (ronds.length < NRONDS) ronds.push({ x: p[0]*WX(), y: (1 - p[1])*WY(), t: 0, s: [0, 1, 2, 3].map(() => Math.random()*6.283) });
}
const rondsR = new Float32Array(4*NRONDS), rondsS = new Float32Array(4*NRONDS), ondesB = new Float32Array(4*NRONDS);
function setOndes(prog){
  const vivants = ronds.filter(d => d.t < P.vieOnde);
  vivants.forEach((d, i) => {
    const a = d.t/P.vieOnde;
    ondesB.set([d.x/WX(), 1 - d.y/WY(), P.vitesseOnde*d.t, (1 - a)*(1 - a)*Math.min(1, d.t*12)], 4*i);
  });
  gl.uniform4fv(prog.u('uOndes'), ondesB); gl.uniform1i(prog.u('uNOndes'), vivants.length);
  gl.uniform1f(prog.u('uOnde'), P.ondePluie); gl.uniform1f(prog.u('uLignes'), P.lignes);
}
function drawRonds(){
  if (!ronds.some(d => d.t < P.vieRonds)){
    if (!rondsVides){ gl.bindFramebuffer(gl.FRAMEBUFFER, rondsT.fb); gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT); rondsVides = true; }
    return;
  }
  rondsVides = false;
  const vivants = ronds.filter(d => d.t < P.vieRonds);
  vivants.forEach((d, i) => {
    const a = Math.min(1, d.t/P.vieRonds);
    // il s'ouvre vite puis ralentit ; il s'efface en s'ouvrant
    rondsR.set([d.x/WX(), 1 - d.y/WY(), P.tailleRonds*(0.15 + 0.85*(1 - Math.pow(1 - a, 3))), P.ronds*Math.pow(1 - a, 1.5)*Math.min(1, d.t*12)], 4*i);
    rondsS.set(d.s, 4*i);
  });
  pass(pRonds, rondsT); bindTex(pRonds, 'sVel', 0, vel.r.tex);
  gl.uniform4fv(pRonds.u('uR'), rondsR); gl.uniform4fv(pRonds.u('uS'), rondsS); gl.uniform1i(pRonds.u('uN'), vivants.length);
  gl.uniform1f(pRonds.u('uAsp'), asp); gl.uniform2f(pRonds.u('uVelTx'), 1/sw, 1/sh);
  draw3();
}
function pluieUpdate(dt){
  const I = pluieI = pluieEl ? presence(pluieEl) : 0;   // intensité (reactions.js)
  pluieAcc += P.pluie*I*dt;
  while (pluieAcc >= 1){ pluieAcc -= 1; goutteDePluie(); }
  for (const d of ronds) d.t += dt;
  ronds = ronds.filter(d => d.t < Math.max(P.vieRonds, P.vieOnde));
}
