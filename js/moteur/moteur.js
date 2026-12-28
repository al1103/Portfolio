// Moteur WebGL : contexte, programmes, images intermédiaires (eau, encre, feuilles), tailles.
// (scripts classiques chargés dans l'ordre par la page : ils partagent leurs déclarations)

const canvas = Proto.$('c');
let gl;
try { gl = Proto.context(canvas, true); } catch(e){ fail(e.message); throw e; }
if (!gl.getExtension('EXT_color_buffer_float')){ const m = 'Ce navigateur ne sait pas écrire dans des images flottantes (EXT_color_buffer_float).'; fail(m); throw new Error(m); }

let pRonds, pLavis, pOmbre, pLum, pPush, pMem, pAdv, pCurl, pForces, pDiv, pScale, pPres, pGrad, pSplat, pShow, pPaper, pFond, pDecor, pPhoto, pDepl;
try {
  pPaper = Proto.program(gl, FS_PAPER, 'paper');
  pAdv = Proto.program(gl, FS_ADVECT, 'advect'); pCurl = Proto.program(gl, FS_CURL, 'curl');
  pForces = Proto.program(gl, FS_FORCES, 'forces'); pDiv = Proto.program(gl, FS_DIV, 'div');
  pScale = Proto.program(gl, FS_SCALE, 'scale'); pPres = Proto.program(gl, FS_PRESSURE, 'pressure');
  pGrad = Proto.program(gl, FS_GRAD, 'grad'); pSplat = Proto.program(gl, FS_SPLAT, 'splat');
  pShow = Proto.program(gl, FS_SHOW, 'show'); pMem = Proto.program(gl, FS_MEMORY, 'memory');
  pLum = Proto.program(gl, FS_LUM, 'lum'); pPush = Proto.program(gl, FS_PUSH, 'push');
  pOmbre = Proto.program(gl, FS_OMBRE, 'ombre'); pRonds = Proto.program(gl, FS_RONDS, 'ronds');
  pFond = Proto.program(gl, FS_FOND, 'fond'); pLavis = Proto.program(gl, FS_LAVIS, 'lavis'); pDecor = Proto.program(gl, FS_DECOR, 'decor', VS_RECT);
  pPhoto = Proto.program(gl, FS_PHOTO, 'photo', VS_QUAD); pDepl = Proto.program(gl, FS_DEPL, 'depl');
} catch(e){ fail(e.message); throw e; }

const half = filter => Proto.target(gl, filter, false, true);
function pingpong(filter){ const d = { r: half(filter), w: half(filter) }; d.swap = () => { [d.r, d.w] = [d.w, d.r]; }; d.size = (w, h) => { d.r.size(w, h); d.w.size(w, h); }; return d; }
const vel = pingpong(gl.LINEAR), dye = pingpong(gl.LINEAR), prs = pingpong(gl.NEAREST);
const curl = half(gl.NEAREST), div = half(gl.NEAREST);
const lum = pingpong(gl.LINEAR);   // luminance du koi : image actuelle / précédente (sillage)
// feuilles de décor, recalculées à chaque image (les éléments défilent avec la page)
const decU = Proto.target(gl, gl.LINEAR), decO = Proto.target(gl, gl.LINEAR);   // dessous / dessus du koi, à la résolution de l'encre
const ombre = Proto.target(gl, gl.LINEAR);   // ombre portée des koi (résolution de l'eau : elle est floue de toute façon)
const ombreK = Proto.target(gl, gl.LINEAR);
const rondsT = Proto.target(gl, gl.LINEAR);  // cercles de pluie (résolution de l'encre)  // les koi posés à la place de leur ombre (chacun son décalage), avant le flou
const titresT = Proto.target(gl, gl.LINEAR);   // les grands titres (leur forme) : la mémoire y ramène le pigment des titres
const kois = Proto.target(gl, gl.LINEAR);   // les trois koi sur une feuille transparente (même traitement pour tous : sillage, mémoire)
// photos en couleur, sous l'eau (résolution de l'affichage : ce sont de vraies images). Une page qui en montre (js/roue.js)
// les dessine sur cette feuille à chaque image et met photosVis à true ; sinon l'affichage ne la lit pas.
const photosT = Proto.target(gl, gl.LINEAR);
let photosVis = false;
const photosCourant = 0;   // déformation des photos en couleur par le courant (dragon, souris) : 0 = nettes et immobiles, 1 = comme un dessin dans l'encre
const deplPhotos = pingpong(gl.LINEAR);   // leur déplacement par le courant (résolution de l'eau, voir FS_DEPL)
const paper = half(gl.NEAREST);    // fibres + grain du papier, figés
let paperDirty = true, lastGran = -1;
// papier = rendu une fois (8 bits) puis recopié dans la toile #fond. Recalculé seulement si la taille, la couleur, le grain ou la lumière changent.
const fondT = Proto.target(gl, gl.NEAREST), fondCv = Proto.$('fond');
let fondKey = '';
// lavis = tuile rendue une fois, posée en fond de page (elle se répète). Un tirage différent à chaque chargement.
const LAVIS_W = 1200, LAVIS_H = 1800, lavisSeed = Math.random()*50;
const lavisT = Proto.target(gl, gl.NEAREST), lavisCv = document.createElement('canvas');
lavisT.size(LAVIS_W, LAVIS_H);
let lavisKey = '', lavisAt = 0, lavisURL = null;

// ---- le koi est dessiné en gris sur une feuille cachée ; l'encre « se rappelle » cette feuille ----
// La feuille ne couvre qu'un carré qui suit le koi (au lieu de tout l'écran) : beaucoup moins de pixels à peindre et à envoyer au GPU.
// Chaque koi a sa feuille (voir makeKoi) : cv/cx = feuille, tex = texture, n = côté (px), rect = sa place à l'écran.
let kx = null, cur = null;   // feuille et koi en cours de dessin

// ---- tailles ----
let lumPrimed = false;
let cw = 0, ch = 0, sw = 0, sh = 0, dw = 0, dh = 0, asp = 1, cssW = 0, cssH = 0;
const grid = (res) => asp >= 1 ? [Math.round(res*asp), res] : [res, Math.round(res/asp)];
function resize(force){
  // taille réelle de la toile (CSS : 100vw × 100lvh). Sur mobile, la barre d'adresse qui bouge au scroll ne la change pas :
  // on ne recrée rien (recréer l'eau et l'encre les viderait).
  const W = canvas.clientWidth, H = canvas.clientHeight;
  if (!force && W === cssW && H === cssH) return;
  cssW = W; cssH = H;
  const k = Math.min(devicePixelRatio || 1, P.densiteMax, Math.sqrt(P.pixels/(W*H)));
  cw = Math.max(64, Math.round(W*k)); ch = Math.max(64, Math.round(H*k));
  canvas.width = cw; canvas.height = ch;
  asp = cw/ch;
  [sw, sh] = grid(P.resSim); [dw, dh] = grid(P.resEncre);
  vel.size(sw, sh); deplPhotos.size(sw, sh); prs.size(sw, sh); curl.size(sw, sh); div.size(sw, sh); lum.size(sw, sh); dye.size(dw, dh); decU.size(dw, dh); decO.size(dw, dh); kois.size(dw, dh); ombre.size(sw, sh); ombreK.size(dw, dh); rondsT.size(dw, dh);
  paper.size(cw, ch); fondT.size(cw, ch); photosT.size(cw, ch); titresT.size(dw, dh); paperDirty = true;
  lumPrimed = false;
}
addEventListener('resize', () => resize()); resize(true);
const resKey = () => P.resSim + '/' + P.resEncre + '/' + P.pixels + '/' + P.densiteMax;
let lastRes = resKey();
