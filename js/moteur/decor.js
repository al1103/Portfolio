// Le décor : éléments .decor de la page rendus dans l'encre, et les feuilles des koi (koi + ombres).
// (scripts classiques chargés dans l'ordre par la page : ils partagent leurs déclarations)

// ================= DÉCOR =================
// Dans la page : <div class="decor" data-img="NOM" data-niveau="dessus|dessous">, placé et dimensionné en CSS
// (la hauteur suit les proportions de l'image). Il défile avec le contenu ; son dessin est rendu dans l'encre, à cet endroit.
//   dessous  : sous le koi, dans l'eau (brassé par le courant, légèrement déformé comme vu à travers l'eau)
//   dessus   : au-dessus du koi (nénuphar) : le koi passe dessous
// Images : decor/NOM.svg, chargées depuis le serveur (le prototype les emballait dans un gros decor-images.js, pour s'ouvrir sans serveur).
const DECOR_RES = 1400;   // un SVG est dessiné à cette taille (grand côté, px) avant d'aller au GPU
const decorImgs = {};
// srcDirect (facultatif) : l'adresse de l'image, quand elle n'est pas dans decor/ (photos des projets, js/roue.js)
// envoie une toile au GPU dans la texture de I (une image, ou la première image d'une vidéo, js/roue.js)
function decorTexture(I, c){
  gl.bindTexture(gl.TEXTURE_2D, I.tex); gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, c);
  gl.generateMipmap(gl.TEXTURE_2D);   // réductions préparées : les traits fins ne scintillent pas quand l'image est affichée petite
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
  I.w = c.width; I.h = c.height; I.ready = true;
}
function decorImage(name, srcDirect){
  if (decorImgs[name]) return decorImgs[name];
  const I = decorImgs[name] = { tex: Proto.texture(gl), ready: false, w: 1, h: 1 };
  const src = srcDirect || 'decor/' + name + '.svg';
  const im = new Image();
  // un SVG exporté sans largeur/hauteur (juste une viewBox, comme ceux d'Illustrator) : le navigateur lui donnerait un format
  // par défaut -> on lit d'abord le fichier pour y trouver la viewBox (ses proportions)
  const svg = /\.svg$/i.test(src);
  let vb = null;
  im.onload = () => {
    let w = vb ? vb[0] : im.naturalWidth || 1000, h = vb ? vb[1] : im.naturalHeight || 1000;
    const k = svg ? DECOR_RES/Math.max(w, h) : 1;
    w = Math.round(w*k); h = Math.round(h*k);
    const c = document.createElement('canvas'); c.width = w; c.height = h; c.getContext('2d').drawImage(im, 0, 0, w, h);
    decorTexture(I, c);
  };
  const introuvable = () => fail('Image introuvable : ' + src);
  im.onerror = introuvable;
  if (!svg){ im.src = src; return I; }
  fetch(src).then(r => { if (!r.ok) throw 0; return r.text(); }).then(txt => {
    const m = txt.match(/viewBox\s*=\s*["']\s*[-\d.]+[\s,]+[-\d.]+[\s,]+([\d.]+)[\s,]+([\d.]+)/);
    if (m) vb = [+m[1], +m[2]];
    im.src = URL.createObjectURL(new Blob([txt], { type: 'image/svg+xml' }));
  }).catch(introuvable);
  return I;
}
// data-parallaxe (facultatif) : parallaxe propre à l'élément, à la place de celle de son niveau (0 = suit exactement la page)
const decors = [...document.querySelectorAll('.decor')].map(el => ({
  el, img: decorImage(el.dataset.img), dessous: el.dataset.niveau === 'dessous', retourne: 'retourne' in el.dataset,
  renverse: 'renverse' in el.dataset,   // data-renverse (facultatif) : image retournée de haut en bas
  par: 'parallaxe' in el.dataset ? +el.dataset.parallaxe : null,
  encre: +(el.dataset.encre || 1),   // data-encre (facultatif) : fonce (> 1) ou éclaircit (< 1) le dessin. Utile pour un dessin très clair,
                                     // dont les gris passeraient au blanc avec le réglage « contraste »
  vis: false, rect: [0, 0, 0, 0], sized: false }));

// place d'un élément à l'écran (agrandie de m px de chaque côté) : visible ? et son rectangle en fraction de l'écran (y vers le haut)
function placeEcran(d, r, m){
  d.vis = r.bottom + m > -0.1*cssH && r.top - m < 1.1*cssH && r.right + m > 0 && r.left - m < cssW;
  if (d.vis) d.rect = [(r.left - m)/cssW, 1 - (r.bottom + m)/cssH, (r.right + m)/cssW, 1 - (r.top - m)/cssH];
  return d.vis;
}
function decorUpdate(){
  for (const d of decors){
    if (!d.img.ready){ d.vis = false; continue; }
    if (!d.sized){ d.el.style.aspectRatio = d.img.w + '/' + d.img.h; d.sized = true; }
    // parallaxe : plus il est loin du milieu de l'écran, plus il est décalé ; < 0 = plus lent que la page (profond), > 0 = plus rapide (surface)
    const r = d.el.getBoundingClientRect(), p = d.par ?? (d.dessous ? P.parallaxeDessous : P.parallaxeDessus);
    const dy = ((r.top + r.bottom)/2 - innerHeight/2)*p;
    if (!placeEcran(d, { left: r.left, right: r.right, top: r.top + dy, bottom: r.bottom + dy }, 0)) continue;
    if (d.retourne) d.rect = [d.rect[2], d.rect[1], d.rect[0], d.rect[3]];   // data-retourne : image en miroir (gauche <-> droite)
    if (d.renverse) d.rect = [d.rect[0], d.rect[3], d.rect[2], d.rect[1]];   // data-renverse : image retournée (haut <-> bas)
  }
}

// une feuille = les éléments de la liste (visibles), chacun dessiné dans son rectangle, mélangés selon le mode
function drawSheet(dst, list, mode, clear){
  gl.bindFramebuffer(gl.FRAMEBUFFER, dst.fb); gl.viewport(0, 0, dst.w, dst.h);
  gl.clearColor(clear, clear, clear, clear); gl.clear(gl.COLOR_BUFFER_BIT);
  list = list.filter(d => d.vis);
  if (!list.length) return;
  gl.useProgram(pDecor.prog); gl.uniform1f(pDecor.u('uMode'), mode);
  gl.enable(gl.BLEND);
  if (mode === 0) gl.blendFunc(gl.DST_COLOR, gl.ZERO);   // produit
  else gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);     // recouvre
  for (const d of list){ bindTex(pDecor, 'sImg', 0, d.img.tex); gl.uniform1f(pDecor.u('uEncre'), d.encre ?? 1); gl.uniform4f(pDecor.u('uRect'), ...d.rect); gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4); }
  gl.disable(gl.BLEND);
}

// ================= TITRES =================
// Les grands titres (.titre) deviennent un pigment dans l'eau (canal g de l'encre), de la couleur CSS --titre : le koi les traverse et les emporte,
// le pinceau les mélange au noir, puis la mémoire ramène le pigment et les lettres se reforment. Un koi qui passe dessus les cache.
// Le texte HTML reste en place (mise en page, lecture, référencement) mais devient transparent.
// Chaque titre devient une image (mot par mot, à la place exacte que lui donne le navigateur), refaite si sa taille ou celle de la toile change.
// Si WebGL ne démarre pas, ce code ne tourne pas : les titres HTML restent visibles.
// Deux pigments de titres possibles : le premier (canal g de l'encre) ; le second (canal b), pour un titre marqué data-pigment="2"
// (le prototype de la légende : des kanji rouges). Chacun prend la couleur CSS de ses titres. Sur la feuille des titres, la forme
// d'un titre du premier pigment est dessinée dans le rouge, celle du second dans le vert.
const titres = [...document.querySelectorAll('main .titre')].map(el => ({ el, p2: el.dataset.pigment === '2', img: { tex: Proto.texture(gl), ready: false }, vis: false, rect: [0, 0, 0, 0], cle: '', marge: 0, couleur: '' }));
// pigment pur d'une couleur CSS calculée (« rgb(r, g, b) ») : il laisse passer c de chaque couleur, donc il en absorbe -log(c)
const absDe = couleur => (couleur.match(/[\d.]+/g) || [0, 0, 0]).slice(0, 3).map(v => -Math.log(Math.max(0.02, v/255)));
// second pigment (canal b) : d'abord la couleur du koi (CSS --pigment-koi, voir P.pigmentKoi) ; un titre data-pigment="2" la remplace
const absPigmentKoi = (() => { const e = document.createElement('i'); e.style.color = 'var(--pigment-koi, #000)'; document.body.append(e);
                               const c = getComputedStyle(e).color; e.remove(); return absDe(c); })();
let policesPretes = false, absTitre = [0, 0, 0], absTitre2 = absPigmentKoi;   // ce que chaque pigment absorbe de chaque couleur (rouge, vert, bleu)
document.fonts.ready.then(() => { policesPretes = true; });
function titreImage(t, r){
  const el = t.el, cs = getComputedStyle(el), k = cw/cssW;
  if (!t.couleur){
    t.couleur = cs.color; el.style.color = 'transparent';
    if (t.p2) absTitre2 = absDe(t.couleur); else absTitre = absDe(t.couleur);
  }
  t.marge = 0.4*parseFloat(cs.fontSize);   // les lettres peuvent déborder de leur boîte
  const m = t.marge, c = document.createElement('canvas');
  c.width = Math.ceil((r.width + 2*m)*k); c.height = Math.ceil((r.height + 2*m)*k);
  const x = c.getContext('2d');
  x.scale(k, k);
  x.font = `${cs.fontStyle} ${cs.fontWeight} ${cs.fontSize} ${cs.fontFamily}`;
  if (cs.letterSpacing !== 'normal') x.letterSpacing = cs.letterSpacing;
  x.fillStyle = t.p2 ? '#0f0' : '#f00';   // la forme seulement (voir plus haut) : la couleur passe par absTitre / absTitre2
  const maj = cs.textTransform === 'uppercase', rg = document.createRange(), w = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
  for (let n; (n = w.nextNode());){
    for (const mot of n.data.matchAll(/\S+/g)){
      rg.setStart(n, mot.index); rg.setEnd(n, mot.index + mot[0].length);
      const b = rg.getBoundingClientRect(), txt = maj ? mot[0].toUpperCase() : mot[0];
      x.fillText(txt, b.left - r.left + m, b.top - r.top + m + x.measureText(txt).fontBoundingBoxAscent);
    }
  }
  gl.bindTexture(gl.TEXTURE_2D, t.img.tex); gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, c);
  t.img.ready = true;
}
function titresUpdate(){
  if (!policesPretes) return;
  for (const t of titres){
    const r = t.el.getBoundingClientRect(), cle = r.width + 'x' + r.height + '/' + cw + '/' + cssW;
    if (cle !== t.cle){ t.cle = cle; titreImage(t, r); }
    placeEcran(t, r, t.marge);
  }
}

// une feuille de koi : chaque koi (sa feuille carrée, prémultipliée) posé à sa place, décalé de off(k) ; de bas en haut : petits « dessous », grand, petits « dessus »
// kois = les koi eux-mêmes ; ombreK = leurs ombres (lumière en haut à gauche : décalées en bas à droite, plus loin pour le grand)
const sansDecalage = () => [0, 0];
const decalOmbre = k => { const d = k.main ? P.decalOmbreGrand : P.decalOmbre; return [0.6*d/WX(), -0.8*d/WY()]; };
function drawKois(dst, off){
  gl.bindFramebuffer(gl.FRAMEBUFFER, dst.fb); gl.viewport(0, 0, dst.w, dst.h);
  gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT);
  const list = [...petits.filter(k => k.dessous), koi, ...petits.filter(k => !k.dessous)].filter(k => k.vis);
  if (!list.length) return;
  gl.useProgram(pDecor.prog); gl.uniform1f(pDecor.u('uMode'), 2); gl.uniform1f(pDecor.u('uEncre'), 1);
  gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);   // chacun recouvre (opaque)
  for (const k of list){
    const [ox, oy] = off(k), r = k.rect;
    bindTex(pDecor, 'sImg', 0, k.tex); gl.uniform4f(pDecor.u('uRect'), r[0] + ox, r[1] + oy, r[2] + ox, r[3] + oy); gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
  }
  gl.disable(gl.BLEND);
}
