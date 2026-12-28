// Boucle principale (une image) et démarrage. ?probe dans l'adresse : test automatique sans affichage continu.
// (scripts classiques chargés dans l'ordre par la page : ils partagent leurs déclarations)

let scenePause = false;   // true : rien n'est recalculé ni redessiné, sauf le son (la fiche d'un projet couvre tout, js/fiche.js)
let prev = null, last = performance.now(), ema = 0.016;
function step(now){
  qualiteSuivre((now - last)/1000);   // reglages.js
  const dt = Math.max(1/240, Math.min(1/30, (now - last)/1000)); last = now; ema += (dt - ema)*0.05;
  // menuOuvert, aboutOuvert : le menu mobile ou le panneau About couvre tout (reperes.js, about.js)
  if (scenePause || menuOuvert || aboutOuvert){ sonUpdate(dt); prev = null; requestAnimationFrame(step); return; }
  if (resKey() !== lastRes){ lastRes = resKey(); resize(true); }
  // la souris est mesurée sur la fenêtre visible ; la toile peut être un peu plus haute (barre d'adresse mobile affichée)
  const cur = [mouse.x, 1 - mouse.y*innerHeight/cssH];
  if (prev && (cur[0] !== prev[0] || cur[1] !== prev[1] || mouse.down)) brush(prev, cur, dt, mouse.down);
  prev = cur;
  // le scroll donne un point sur le trajet ; une petite errance le garde vivant quand on ne scrolle pas
  prog = lagTo(prog, scrollRaw(), dt, P.lissageScroll, P.lissageScroll);
  const tg = pathAt(prog);
  tg[0] += P.errance*Math.sin(simT*0.37) + 0.4*P.errance*Math.sin(simT*0.91 + 1.3);
  tg[1] += P.errance*Math.cos(simT*0.29) + 0.4*P.errance*Math.cos(simT*0.73 + 0.4);
  // l'errance ne l'emmène pas hors de l'écran. Virage limité : il tourne autour de son point jusqu'à un DIAMÈTRE de virage,
  // donc marge = 2 × rayon de virage + margeEcran (plafonnée : il reste toujours un peu de place au centre).
  // Seul le trajet lui-même peut sortir (PATH, koi.js), s'il a un point hors de l'écran.
  const pt = pathAt(prog), m = Math.min(2*P.rayonVirage + P.margeEcran, 0.45*Math.min(WX(), WY()));
  const box = (v, p, W) => p < 0 || p > W ? v : Math.min(W - m, Math.max(m, v));
  tg[0] = box(tg[0], pt[0], WX()); tg[1] = box(tg[1], pt[1], WY());
  scrollWorld();
  vScrollUpdate(dt);
  sourisUpdate(dt);
  etatsUpdate();   // les états de la scène (scene.js) avant le décor et les koi qui les lisent
  decorUpdate();
  titresUpdate();
  koiUpdate(koi, dt, reagir(koi, tg, dt));
  koiDraw(koi);
  petitsUpdate(dt);
  pluieUpdate(dt);
  sonUpdate(dt);
  souris.clic = false;
  reveal = Math.min(1.3, reveal + dt*1.3/P.apparition);
  simT += dt;
  simulate(dt);
  show();
  if (keys.stats) status(`${(1/ema).toFixed(0)} fps · cran ${qualiteCran} · écran ${cw}×${ch} · eau ${sw}×${sh} · encre ${dw}×${dh} · koi ${koi.n}×${koi.n} · petits ${petits.filter(k => k.vis).length} · scroll ${(prog*100).toFixed(0)}% · vitesse ${koi.v.toFixed(2)}`);
  else status('');
  if (!PROBE) requestAnimationFrame(step);
}

clear();
if (PROBE){
  setTimeout(() => {
    let tt = performance.now();
    for (let k = 0; k < 120; k++) step(tt += 16);
    const px = new Uint8Array(4*cw); gl.readPixels(0, ch >> 1, cw, 1, gl.RGBA, gl.UNSIGNED_BYTE, px);
    let mn = 255, mx = 0; for (let i = 0; i < px.length; i += 4){ const v = px[i]; mn = Math.min(mn, v); mx = Math.max(mx, v); }
    console.log('PROBE_OK koi ' + koi.x.toFixed(2) + ',' + koi.y.toFixed(2) + ' | ligne centrale min=' + mn + ' max=' + mx + ' | erreur GL=' + gl.getError());
  }, 1500);
} else requestAnimationFrame(step);
