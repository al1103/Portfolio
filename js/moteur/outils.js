// Outils communs : raccourcis, WebGL2 (contexte, shaders, textures, images intermédiaires), souris, touches, panneau de réglages.
// Repris de proto-commun.js (base des prototypes), réduit à ce que la page utilise.
window.Proto = (() => {
const $ = id => document.getElementById(id);
const PROBE = location.search.includes('probe');
function fail(msg){ const e = $('err'); if (e){ e.style.display = 'block'; e.textContent = msg; } console.error(msg); }
function status(t){ const e = $('status'); if (e) e.textContent = t; }

// lissage façon Lag CHOP : temps d'attaque quand ça monte, de relâchement quand ça descend (0 = instantané)
const lagTo = (cur, target, dt, att, rel) => {
  const tc = target > cur ? att : rel;
  return tc > 0 ? cur + (target - cur)*(1 - Math.exp(-dt/tc)) : target;
};

// ---- WebGL2 ----
// triangle plein écran, vUV de 0 à 1 (origine en bas à gauche, comme dans TD)
const VS = `#version 300 es
out vec2 vUV;
void main(){ vec2 p = vec2(float((gl_VertexID << 1) & 2), float(gl_VertexID & 2)); vUV = p; gl_Position = vec4(p*2.0 - 1.0, 0.0, 1.0); }`;

// alpha (facultatif) : toile transparente (couleurs prémultipliées), pour laisser voir la page dessous
function context(canvas, alpha){
  const gl = canvas.getContext('webgl2', {alpha:!!alpha, antialias:false});
  if (!gl) throw new Error('WebGL2 indisponible sur ce navigateur.');
  gl.bindVertexArray(gl.createVertexArray());
  gl.getExtension('EXT_color_buffer_float');   // permet d'écrire dans des images "flottantes" (target(..., half)) : simulation de fluide
  return gl;
}
function compile(gl, type, src){
  const s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s);
  if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s));
  return s;
}
// fs = corps du fragment shader, sans la ligne #version. Renvoie { prog, u(nom) -> emplacement }
// vs (facultatif) : un vertex shader à soi, sans #version (géométrie 3D) ; sinon le triangle plein écran
function program(gl, fs, name, vs){
  const prog = gl.createProgram();
  try {
    gl.attachShader(prog, compile(gl, gl.VERTEX_SHADER, vs ? '#version 300 es\n' + vs : VS));
    gl.attachShader(prog, compile(gl, gl.FRAGMENT_SHADER, '#version 300 es\n' + fs));
    gl.linkProgram(prog);
    if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(prog));
  } catch(e){ throw new Error('Erreur shader' + (name ? ' (' + name + ')' : '') + ' :\n' + e.message); }
  const cache = {};
  return { prog, u: n => (n in cache ? cache[n] : (cache[n] = gl.getUniformLocation(prog, n))) };
}
function texture(gl, filter){
  const t = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, t);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array([0,0,0,255]));
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, filter || gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, filter || gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  return t;
}
// image intermédiaire (équivalent d'un TOP) : texture + framebuffer, redimensionnable
// filter : gl.NEAREST par défaut ; gl.LINEAR quand on la relit zoomée ou à une autre taille (feedback, flou à mi-résolution)
// depth : true pour une image de rendu 3D (Render TOP) : ajoute un tampon de profondeur
// half : true pour une image en virgule flottante 16 bits (valeurs négatives ou > 1 : vitesses, pression, densité d'encre)
function target(gl, filter, depth, half){
  const t = { tex: texture(gl, filter || gl.NEAREST), fb: gl.createFramebuffer(), w: 0, h: 0,
              rb: depth ? gl.createRenderbuffer() : null };
  t.size = (w, h) => {
    if (w === t.w && h === t.h) return;
    t.w = w; t.h = h;
    gl.bindTexture(gl.TEXTURE_2D, t.tex);
    gl.texImage2D(gl.TEXTURE_2D, 0, half ? gl.RGBA16F : gl.RGBA8, w, h, 0, gl.RGBA, half ? gl.HALF_FLOAT : gl.UNSIGNED_BYTE, null);
    gl.bindFramebuffer(gl.FRAMEBUFFER, t.fb);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, t.tex, 0);
    if (t.rb){
      gl.bindRenderbuffer(gl.RENDERBUFFER, t.rb);
      gl.renderbufferStorage(gl.RENDERBUFFER, gl.DEPTH_COMPONENT24, w, h);
      gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.RENDERBUFFER, t.rb);
    }
  };
  return t;
}

// ---- souris : position (0-1 sur la fenêtre visible) et bouton enfoncé ----
function mouse(){
  const m = { x:.5, y:.5, down:false };
  addEventListener('pointermove', e => { m.x = e.clientX/innerWidth; m.y = e.clientY/innerHeight; });
  addEventListener('pointerdown', e => { m.down = true; m.x = e.clientX/innerWidth; m.y = e.clientY/innerHeight; });
  addEventListener('pointerup', () => { m.down = false; });
  addEventListener('pointercancel', () => { m.down = false; });
  return m;
}

// ---- touches communes : F = plein écran, D = stats ----
function keys(onKey){
  const k = { stats:new URLSearchParams(location.search).has('stats') };   // ?stats : sur un téléphone, pas de touche D
  addEventListener('keydown', e => {
    if (e.key === 'd' || e.key === 'D') k.stats = !k.stats;
    if (e.key === 'f' || e.key === 'F') document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen();
    if (onKey) onKey(e);
  });
  return k;
}

// ---- panneau de réglages (coin haut droit) : un curseur par paramètre de P, H = afficher / masquer ----
// groupes : [['Titre', [[clé, min, max, pas, 'libellé'], ...]], ...]
// « copier » met dans le presse-papiers les valeurs modifiées, à coller dans la console ou à me transmettre
function panel(P, groups){
  const def = JSON.parse(JSON.stringify(P));
  const box = document.createElement('div'); box.id = 'panel';
  box.innerHTML = '<div class="ph"><b>réglages</b><span><button data-a="copy">copier</button><button data-a="reset">défaut</button><button data-a="fold">–</button></span></div><div class="pb"></div>';
  const body = box.querySelector('.pb'), rows = [];
  const fmt = (v, st) => st >= 1 ? String(Math.round(v)) : v.toFixed(Math.min(3, Math.ceil(-Math.log10(st))));
  groups.forEach(([title, items]) => {
    const h = document.createElement('div'); h.className = 'pg'; h.textContent = title; body.appendChild(h);
    items.forEach(([k, min, max, st, label]) => {
      const r = document.createElement('label'); r.className = 'pr';
      r.innerHTML = `<span>${label || k}</span><input type="range" min="${min}" max="${max}" step="${st}"><i></i>`;
      const inp = r.querySelector('input'), out = r.querySelector('i');
      const sync = () => { inp.value = P[k]; out.textContent = fmt(P[k], st); r.classList.toggle('mod', P[k] !== def[k]); };
      inp.addEventListener('input', () => { P[k] = +inp.value; sync(); });
      inp.addEventListener('dblclick', () => { P[k] = def[k]; sync(); });   // double-clic = valeur par défaut
      rows.push(sync); sync(); body.appendChild(r);
    });
  });
  box.addEventListener('click', e => {
    const a = e.target.dataset && e.target.dataset.a;
    if (a === 'fold') box.classList.toggle('folded');
    if (a === 'reset'){ groups.forEach(([, items]) => items.forEach(([k]) => { P[k] = def[k]; })); rows.forEach(f => f()); }
    if (a === 'copy'){
      const ch = {}; groups.forEach(([, items]) => items.forEach(([k]) => { if (P[k] !== def[k]) ch[k] = P[k]; }));
      const txt = 'Object.assign(P, ' + JSON.stringify(ch) + ');';
      navigator.clipboard.writeText(txt).then(() => { e.target.textContent = 'copié'; setTimeout(() => { e.target.textContent = 'copier'; }, 1200); }, () => prompt('Copier :', txt));
    }
  });
  // les gestes dans le panneau ne touchent pas la scène (pas de pinceau, pas de son)
  ['pointerdown', 'pointermove', 'wheel'].forEach(t => box.addEventListener(t, e => e.stopPropagation()));
  addEventListener('keydown', e => { if ((e.key === 'h' || e.key === 'H') && e.target.tagName !== 'INPUT') box.hidden = !box.hidden; });
  box.hidden = true;   // masqué au départ : H pour l'ouvrir
  document.body.appendChild(box);
  return box;
}

return { $, PROBE, fail, status, lagTo, context, program, texture, target, mouse, keys, panel };
})();
