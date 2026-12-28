// Shaders (GLSL) : simulation de l'eau et de l'encre, papier, lavis, ombre, pluie, décor, affichage.
// (scripts classiques chargés dans l'ordre par la page : ils partagent leurs déclarations)

// ---- shaders : repris tels quels de 05.html (simulation de fluide, encre, mémoire) ----
const HEAD = `precision highp float;
in vec2 vUV; out vec4 o;`;
const HASH = `
float hash(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7)))*43758.5453); }`;
const NOISE = HASH + `
float vnoise(vec2 p){
  vec2 i = floor(p), f = fract(p); f = f*f*(3.0 - 2.0*f);
  return mix(mix(hash(i), hash(i + vec2(1.0, 0.0)), f.x), mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), f.x), f.y);
}`;

const FS_ADVECT = `${HEAD}
uniform sampler2D sVel, sSrc; uniform vec2 uVelTx, uTx; uniform float uDt, uDiff; uniform vec4 uDiss;
void main(){
  vec2 p = vUV - uDt*texture(sVel, vUV).xy*uVelTx;
  vec4 c = texture(sSrc, p);
  if (uDiff > 0.0){
    vec4 n = (texture(sSrc, p + vec2(uTx.x, 0.0)) + texture(sSrc, p - vec2(uTx.x, 0.0)) +
              texture(sSrc, p + vec2(0.0, uTx.y)) + texture(sSrc, p - vec2(0.0, uTx.y)))*0.25;
    c = mix(c, n, uDiff);
  }
  o = c*uDiss;
}`;

const FS_CURL = `${HEAD}
uniform sampler2D sVel; uniform vec2 uTx;
void main(){
  float L = texture(sVel, vUV - vec2(uTx.x, 0.0)).y, R = texture(sVel, vUV + vec2(uTx.x, 0.0)).y;
  float B = texture(sVel, vUV - vec2(0.0, uTx.y)).x, T = texture(sVel, vUV + vec2(0.0, uTx.y)).x;
  o = vec4(0.5*(R - L - T + B), 0.0, 0.0, 1.0);
}`;

const FS_FORCES = `${HEAD}
uniform sampler2D sVel, sCurl, sDye; uniform vec2 uTx; uniform float uDt, uCurl, uGrav, uAmb, uT, uAsp;
void main(){
  vec2 v = texture(sVel, vUV).xy;
  float L = texture(sCurl, vUV - vec2(uTx.x, 0.0)).x, R = texture(sCurl, vUV + vec2(uTx.x, 0.0)).x;
  float B = texture(sCurl, vUV - vec2(0.0, uTx.y)).x, T = texture(sCurl, vUV + vec2(0.0, uTx.y)).x;
  float C = texture(sCurl, vUV).x;
  vec2 f = 0.5*vec2(abs(T) - abs(B), abs(R) - abs(L));
  f *= uCurl*C/(length(f) + 1e-5); f.y = -f.y;
  v += f*uDt;
  v.y -= uGrav*texture(sDye, vUV).r*uDt;
  vec2 q = vUV*vec2(uAsp, 1.0)*3.0;
  v += uAmb*uDt*vec2(sin(q.y*1.7 + uT*0.31) + 0.5*sin(q.y*4.1 - uT*0.53 + q.x),
                     cos(q.x*1.3 - uT*0.27) + 0.5*cos(q.x*3.7 + uT*0.41 - q.y));
  o = vec4(clamp(v, -2000.0, 2000.0), 0.0, 1.0);
}`;

const FS_DIV = `${HEAD}
uniform sampler2D sVel; uniform vec2 uTx;
void main(){
  vec2 C = texture(sVel, vUV).xy;
  float L = texture(sVel, vUV - vec2(uTx.x, 0.0)).x, R = texture(sVel, vUV + vec2(uTx.x, 0.0)).x;
  float B = texture(sVel, vUV - vec2(0.0, uTx.y)).y, T = texture(sVel, vUV + vec2(0.0, uTx.y)).y;
  if (vUV.x - uTx.x < 0.0) L = -C.x;
  if (vUV.x + uTx.x > 1.0) R = -C.x;
  if (vUV.y - uTx.y < 0.0) B = -C.y;
  if (vUV.y + uTx.y > 1.0) T = -C.y;
  o = vec4(0.5*(R - L + T - B), 0.0, 0.0, 1.0);
}`;

const FS_SCALE = `${HEAD}
uniform sampler2D sSrc; uniform float uK; uniform vec2 uOff;   // uOff : décalage (scroll) ; ce qui entre par le bord arrive vide
void main(){ vec2 p = vUV - uOff; o = texture(sSrc, p)*uK*step(0.0, p.y)*step(p.y, 1.0); }`;

const FS_PRESSURE = `${HEAD}
uniform sampler2D sP, sDiv; uniform vec2 uTx;
void main(){
  float L = texture(sP, vUV - vec2(uTx.x, 0.0)).x, R = texture(sP, vUV + vec2(uTx.x, 0.0)).x;
  float B = texture(sP, vUV - vec2(0.0, uTx.y)).x, T = texture(sP, vUV + vec2(0.0, uTx.y)).x;
  o = vec4((L + R + B + T - texture(sDiv, vUV).x)*0.25, 0.0, 0.0, 1.0);
}`;

const FS_GRAD = `${HEAD}
uniform sampler2D sP, sVel; uniform vec2 uTx;
void main(){
  float L = texture(sP, vUV - vec2(uTx.x, 0.0)).x, R = texture(sP, vUV + vec2(uTx.x, 0.0)).x;
  float B = texture(sP, vUV - vec2(0.0, uTx.y)).x, T = texture(sP, vUV + vec2(0.0, uTx.y)).x;
  o = vec4(texture(sVel, vUV).xy - 0.5*vec2(R - L, T - B), 0.0, 1.0);
}`;

const FS_SPLAT = `${HEAD}
uniform sampler2D sSrc; uniform vec2 uA, uB, uDir; uniform vec4 uVal, uMax;
uniform float uAsp, uR, uPoils, uSeed;
float h1(float x){ return fract(sin(x*127.1)*43758.5453); }
float n1(float x){ float i = floor(x), f = fract(x); f = f*f*(3.0 - 2.0*f); return mix(h1(i), h1(i + 1.0), f); }
void main(){
  vec2 k = vec2(uAsp, 1.0);
  vec2 a = (vUV - uA)*k, b = (uB - uA)*k;
  float h = clamp(dot(a, b)/max(dot(b, b), 1e-10), 0.0, 1.0);
  vec2 d = a - b*h;
  float dd = dot(d, d);
  vec4 add = uVal*exp(-dd/(uR*uR));
  if (uPoils > 0.0){
    float s = dot(a, vec2(-uDir.y, uDir.x))*uPoils + uSeed;
    float n = n1(s)*0.6 + n1(s*2.7 + 7.1)*0.4;
    add.r *= mix(0.12, 1.0, smoothstep(0.38, 0.62, n));
  }
  o = min(texture(sSrc, vUV) + add, uMax);
}`;

// papier : fibres + grain ne dépendent que du pixel -> calculés une seule fois (à chaque redimensionnement), pas à chaque image
// granulation commune au lavis et aux fibres (c en pixels CSS) : grains fins et petits amas dont la proportion varie (mixS),
// répartis en nappes denses et en zones presque vides (dens), plus de rares grains de pigment isolés.
// dens et mixS sont fournis par chaque shader (le lavis doit rester raccordable).
const GRAIN = `
float gh(vec2 p){ return fract(sin(dot(p, vec2(12.9898, 78.233)))*43758.5453); }
float gn(vec2 p){
  vec2 i = floor(p), f = fract(p); f = f*f*(3.0 - 2.0*f);
  return mix(mix(gh(i), gh(i + vec2(1.0, 0.0)), f.x), mix(gh(i + vec2(0.0, 1.0)), gh(i + vec2(1.0, 1.0)), f.x), f.y);
}
float granule(vec2 c, float dens, float mixS){
  float fin = gh(floor(c)) - 0.5;
  float gros = 0.6*(gn(c*0.45) - 0.5) + 0.4*(gn(c*0.18 + 9.1) - 0.5);
  float g = mix(fin, 1.4*gros, mixS)*(0.2 + 1.5*dens);
  return g + 0.9*step(0.993 - 0.03*dens, gh(floor(c*0.7) + 5.3));
}`;

const FS_PAPER = `${HEAD}
${NOISE}
// x : fibres (dans le papier, et dans l'encre où ses lavis sont clairs) · y : grain au pixel
float fibers(vec2 px){
  float f = 0.0;
  for (int i = 0; i < 3; i++){
    float a = float(i)*2.09 + 0.4;
    vec2 q = mat2(cos(a), -sin(a), sin(a), cos(a))*px;
    f = max(f, vnoise(q*vec2(0.03, 0.45) + float(i)*13.7));
  }
  return f;
}
// granulation : la même que celle du lavis (grain au pixel CSS + petits amas), qui casse les fibres en grains
uniform float uGrain, uPx;
${GRAIN}
void main(){
  vec2 c = gl_FragCoord.xy/uPx;
  float dens = smoothstep(0.3, 0.75, 0.6*gn(c*0.012) + 0.4*gn(c*0.05 + 3.7));
  float g = granule(c, dens, gn(c*0.02 + 7.0));
  float fb = fibers(gl_FragCoord.xy);
  o = vec4(clamp(fb*(1.0 + 4.0*uGrain*g), 0.0, 1.0), hash(floor(gl_FragCoord.xy) + 7.3), 0.0, 1.0);
}`;

// lavis : la feuille peinte à l'aquarelle. Une tuile raccordable (nuages tirés à l'horizontale + granulation), calculée une fois,
// posée en fond de la page : elle défile avec le contenu (l'écran survole la feuille, comme l'étang). Le papier (#fond) s'y pose en produit.
const FS_LAVIS = `${HEAD}
uniform vec2 uSize; uniform vec3 uPaper; uniform float uSeed, uLavis, uGrain;
// + 0.5 : des puces de téléphone arrondissent 5/5 à 0,9999 ; avec un simple mod(), le raccord de la tuile se voyait sur iPhone
float hp(vec2 i, vec2 per){ i -= per*floor((i + 0.5)/per); return fract(sin(dot(i + uSeed, vec2(127.1, 311.7)))*43758.5453); }
float pn(vec2 p, vec2 per){
  vec2 i = floor(p), f = fract(p); f = f*f*(3.0 - 2.0*f);
  return mix(mix(hp(i, per), hp(i + vec2(1.0, 0.0), per), f.x), mix(hp(i + vec2(0.0, 1.0), per), hp(i + vec2(1.0, 1.0), per), f.x), f.y);
}
// octaves raccordables : chacune a un nombre entier de cases sur la tuile
float fbm(vec2 uv, vec2 per){
  float s = 0.0, a = 0.5;
  for (int i = 0; i < 6; i++){ s += a*pn(uv*per, per); per *= 2.0; a *= 0.5; }
  return s/0.984;
}
${GRAIN}
void main(){
  vec2 uv = gl_FragCoord.xy/uSize;
  // le pinceau a tiré la couleur à l'horizontale : cases plus larges que hautes, déformées par un autre bruit
  vec2 w = vec2(fbm(uv, vec2(2.0, 5.0)), fbm(uv + 0.5, vec2(3.0, 7.0))) - 0.5;
  float n = fbm(uv + w*vec2(0.18, 0.05), vec2(2.0, 8.0));
  float c = smoothstep(0.3, 0.75, n);                       // 0 = papier nu, 1 = lavis le plus chargé
  // granulation : le pigment se dépose en grains, surtout là où le lavis est chargé
  vec2 px = gl_FragCoord.xy;
  float dens = smoothstep(0.3, 0.75, 0.6*pn(uv*vec2(14.0, 21.0), vec2(14.0, 21.0)) + 0.4*pn(uv*vec2(56.0, 84.0), vec2(56.0, 84.0)));
  float mixS = pn(uv*vec2(24.0, 36.0) + 0.37, vec2(24.0, 36.0));
  float L = 1.0 - uLavis*c*(0.85 + 0.3*(fbm(uv + 0.25, vec2(6.0, 18.0)) - 0.5)) - uGrain*granule(px + uSeed*37.0, dens, mixS)*(0.25 + c);
  o = vec4(uPaper*clamp(L, 0.0, 1.0), 1.0);
}`;

// lumière inégale sur la feuille : commune au papier (fond) et à l'encre (toile)
const LIGHT = `
uniform float uLight, uAsp;
vec3 lightAt(vec2 uv){ return 1.0 - uLight*smoothstep(0.05, 1.3, length((uv - vec2(0.38, 0.68))*vec2(uAsp, 1.0)))*vec3(1.0, 1.15, 1.4); }`;

// le papier : son grain, ses fibres et sa lumière inégale, calculés une fois (toile #fond, posée en produit sur le lavis, sous les titres)
const FS_FOND = `${HEAD}
uniform sampler2D sPaper; uniform vec3 uPaper; uniform float uPGrain;
${LIGHT}
void main(){
  vec2 pp = texelFetch(sPaper, ivec2(gl_FragCoord.xy), 0).xy;
  o = vec4(uPaper*(1.0 - uPGrain*(0.6*pp.y + 0.4*pp.x))*lightAt(vUV), 1.0);
}`;

// l'encre seule, transparente là où il n'y en a pas (couleur prémultipliée par la couverture)
// cercles de pluie, dessinés à l'encre sur une feuille à part (ajoutée à l'encre à l'affichage) :
// chacun tremblé (rayon), d'épaisseur inégale, troué par endroits, et déformé par le courant.
// uR : centre (écran), rayon (hauteur d'écran), force · uS : 4 graines pour sa forme
const NRONDS = 32;
const FS_RONDS = `${HEAD}
uniform vec4 uR[${NRONDS}], uS[${NRONDS}]; uniform int uN; uniform float uAsp; uniform sampler2D sVel; uniform vec2 uVelTx;
void main(){
  vec2 p = vUV - texture(sVel, vUV).xy*uVelTx*0.4;
  float ink = 0.0;
  for (int i = 0; i < ${NRONDS}; i++){
    if (i >= uN) break;
    vec4 r = uR[i], s = uS[i];
    vec2 q = (p - r.xy)*vec2(uAsp, 1.0);
    float d = length(q);
    if (d > 1.3*r.z + 0.01) continue;
    float a = atan(q.y, q.x);
    float R = r.z*(1.0 + 0.12*sin(3.0*a + s.x) + 0.06*sin(7.0*a + s.y));
    float w = 0.0012 + 0.0025*(0.5 + 0.5*sin(5.0*a + s.z));
    float plein = smoothstep(-0.7, 0.1, sin(2.0*a + s.w) + 0.6*sin(5.0*a + 1.7*s.x));
    float e = (d - R)/w;
    ink += r.w*plein*exp(-e*e);
  }
  o = vec4(ink, 0.0, 0.0, 1.0);
}`;

const FS_SHOW = `${HEAD}
uniform sampler2D sDye, sPaper, sOmbre, sKois, sRonds; uniform vec2 uTx; uniform vec3 uAbsTitre, uAbsTitre2;
uniform float uDens, uRim, uRimR, uFib, uOmbre, uHalo;
// ondes de pluie : xy = centre (écran), z = rayon (hauteur d'écran), w = force (1 -> 0 en fin de vie)
uniform vec4 uOndes[${NRONDS}]; uniform int uNOndes; uniform float uOnde, uLignes;
// brume (papier réservé) : x, y = bords haut et bas de la zone de brume (écran, 0 = bas) · z = largeur de la frange (hauteurs d'écran,
// 0 = pas de brume) · w = défilement de la page (hauteurs d'écran) : les volutes sont peintes SUR la feuille, elles défilent avec elle
uniform vec4 uBrume; uniform float uBrumeGris;   // uBrumeGris : teinte de la brume, en lavis gris sur le papier (0 = papier nu)
// photos (feuille prémultipliée, en couleur) : posées par-dessus l'eau (le koi passe derrière), déformées comme le nénuphar
// (sDepl, voir FS_DEPL). uPhotos = 0 : aucune photo à l'écran, la feuille n'est pas lue.
uniform sampler2D sPhotos, sDepl; uniform float uPhotos, uPhotosCourant;
${LIGHT}
${NOISE}
float brumeAt(vec2 uv){
  if (uBrume.z <= 0.0) return 0.0;
  float d = max(uBrume.y - uv.y, uv.y - uBrume.x);            // < 0 dans la zone, sinon distance au bord le plus proche
  vec2 p = vec2(uv.x*uAsp, 1.0 - uv.y + uBrume.w)*vec2(1.3, 3.2);   // coordonnées de la feuille, volutes étirées à l'horizontale
  float n = 0.5*vnoise(p) + 0.25*vnoise(p*2.1 + 3.7) + 0.15*vnoise(p*4.3 + 9.1) + 0.1*vnoise(p*8.7 + 1.3);
  return smoothstep(0.0, 0.4, 1.0 - d/uBrume.z + (n - 0.5)*1.2);   // 1 jusqu'au bord, puis s'effiloche en volutes
}
float inkAt(vec2 p){ return texture(sDye, p).r + texture(sRonds, p).r; }   // l'encre + les cercles de pluie
void main(){
  // chaque onde : une bosse qui court sur l'eau (déforme l'encre, les cercles et les ombres dessous) et deux fines lignes (le front et un rond intérieur)
  vec2 off = vec2(0.0); float ligne = 0.0;
  for (int i = 0; i < ${NRONDS}; i++){
    if (i >= uNOndes) break;
    vec4 d = uOndes[i];
    vec2 q = (vUV - d.xy)*vec2(uAsp, 1.0);
    float r = length(q) + 1e-5, x = r - d.z, w = 0.012 + 0.08*d.z;
    if (abs(x) > 3.0*w && abs(r - 0.6*d.z) > 0.01) continue;
    off += q/r*d.w*(x/w)*exp(-x*x/(w*w))*0.006;
    float x2 = r - 0.6*d.z;
    ligne += d.w*(exp(-x*x/0.0000045) + 0.5*exp(-x2*x2/0.0000035));
  }
  off *= uOnde/vec2(uAsp, 1.0);
  vec2 uv = vUV + off;
  float ink = inkAt(uv);
  vec2 pp = texelFetch(sPaper, ivec2(gl_FragCoord.xy), 0).xy;
  float avg = ink;   // l'encre moyenne autour du point (uHalo = 0 : le point seul, voir P.halo)
  if (uHalo > 0.5){
    avg = 0.0;
    for (int i = 0; i < 8; i++){
      float a = float(i)*0.7854;
      vec2 o = vec2(cos(a), sin(a))*uTx*uRimR;
      avg += inkAt(uv + o) + inkAt(uv + o*0.5);
    }
    avg /= 16.0;
  }
  ink += max(ink - avg, 0.0)*uRim;
  ink += ligne*uLignes;   // les lignes de l'onde passent par le même rendu que l'encre
  float fb = pp.x;
  float thin = 1.0 - smoothstep(0.0, 0.6, 1.0 - exp(-uDens*ink));
  ink = ink*mix(1.0, 0.35 + 1.3*fb, uFib*thin) + avg*smoothstep(0.55, 0.9, fb)*uFib*0.5;
  float cov = 1.0 - exp(-uDens*ink);
  // ombre portée des koi, sous l'encre ; un koi cache sa propre ombre
  float sh = uOmbre*texture(sOmbre, uv).r*(1.0 - texture(sKois, uv).a);
  cov = 1.0 - (1.0 - cov)*(1.0 - sh);
  // les pigments se mélangent comme sur le papier (ils filtrent la lumière l'un après l'autre) : l'encre noire (canal r),
  // le pigment des titres (canal g, couleur CSS --titre) et le second pigment des titres (canal b). T = ce que laisse passer chaque couleur
  vec3 T = vec3(1.0 - cov) + vec3(0.012, 0.012, 0.018)*lightAt(vUV)*cov;
  vec2 pg = max(texture(sDye, uv).gb, 0.0);
  T *= exp(-pg.x*uAbsTitre - pg.y*uAbsTitre2);
  // sortie transparente qui, posée sur le papier, donne T
  float m = min(T.r, min(T.g, T.b));
  // la brume recouvre tout ce que montre l'eau (encre, koi, ombres, titres, pluie) d'un lavis gris uniforme ;
  // le papier (lavis et grain) reste visible à travers
  o = mix(vec4(T - m, 1.0 - m), vec4(0.0, 0.0, 0.0, uBrumeGris), brumeAt(vUV));
  // les photos recouvrent tout (encre, koi, ombres) : le koi passe derrière. Le courant les déforme autant que uPhotosCourant (0 = pas du tout).
  if (uPhotos > 0.5){
    vec4 ph = texture(sPhotos, uv - uPhotosCourant*texture(sDepl, vUV).xy);
    o = ph + (1.0 - ph.a)*o;
  }
}`;

// ombre portée des koi sur le fond : leur silhouette (déjà décalée, voir drawKois), floue, qui ondule avec l'eau
// uS = taille d'un « petit côté » en fraction de l'écran
const FS_OMBRE = `${HEAD}
uniform sampler2D sK, sVel; uniform vec2 uS, uVelTx; uniform float uFlou, uRefr;
void main(){
  vec2 p = vUV - texture(sVel, vUV).xy*uVelTx*uRefr;
  float a = 2.0*texture(sK, p).a;
  for (int i = 0; i < 12; i++){
    vec2 d = vec2(cos(float(i)*0.5236), sin(float(i)*0.5236))*uS*uFlou;
    a += texture(sK, p + d).a + texture(sK, p + d*0.5).a;
  }
  o = vec4(a/26.0, 0.0, 0.0, 1.0);
}`;

// ---- décor : chaque élément est un rectangle (sa place dans la page), dessiné sur des feuilles plein écran ----
// uRect = x0, y0, x1, y1 en fraction de l'écran (y vers le haut) ; vUV = point de l'image (origine en haut, comme le canvas)
const VS_RECT = `
uniform vec4 uRect;
out vec2 vUV;
void main(){
  vec2 c = vec2(float(gl_VertexID & 1), float(gl_VertexID >> 1));
  vUV = vec2(c.x, 1.0 - c.y);
  gl_Position = vec4(mix(uRect.xy, uRect.zw, c)*2.0 - 1.0, 0.0, 1.0);
}`;
// uMode 0 : feuille « dessous » (produit, papier = 1) · 1 : feuille « dessus » (recouvre, prémultipliée) · 2 : petit koi · 3 : titre (en couleur)
const FS_DECOR = `${HEAD}
uniform sampler2D sImg; uniform float uMode, uEncre;   // uEncre : intensité propre à l'élément (data-encre, 1 = telle quelle)
void main(){
  vec4 im = texture(sImg, vUV);
  float L = max(0.0, 1.0 - (1.0 - dot(im.rgb, vec3(0.2126, 0.7152, 0.0722)))*uEncre);
  if (uMode < 0.5) o = vec4(vec3(mix(1.0, L, im.a)), 1.0);
  else if (uMode < 1.5) o = vec4(vec3(L*im.a), im.a);
  else if (uMode < 2.5) o = im;   // 2 : koi (feuille déjà prémultipliée) : sa couleur est gardée, le rouge pur des taches = son pigment (FS_MEMORY)
  else o = vec4(im.rgb*im.a, im.a);   // 3 : titre (seule sa forme sert : la couleur passe par uAbsTitre)
}`;

// ---- photos (couche en couleur, sous l'eau : voir FS_SHOW) : chaque photo est un quadrilatère quelconque, en perspective ----
// uQ = ses 4 coins dans l'ordre du TRIANGLE_STRIP (bas-gauche, bas-droit, haut-gauche, haut-droit) : x, y en coordonnées écran GL (-1..1),
// z = profondeur w (1 = au plan de l'écran, > 1 = plus loin) : l'image est plaquée en perspective correcte
const VS_QUAD = `
uniform vec3 uQ[4];
out vec2 vUV;
void main(){
  vec2 c = vec2(float(gl_VertexID & 1), float(gl_VertexID >> 1));
  vUV = vec2(c.x, 1.0 - c.y);
  vec3 q = uQ[gl_VertexID];
  gl_Position = vec4(q.xy*q.z, 0.0, q.z);
}`;
// uVoile : assombrissement (VOILE, js/roue.js) : x = partout, y = en plus vers les coins de la photo
// uCrop = décalage (xy) et échelle (zw) dans l'image : recadrage « cover » · uCouleur : 0 = noir et blanc, 1 = couleurs · uAlpha : fondu
const FS_PHOTO = `${HEAD}
uniform sampler2D sImg; uniform vec4 uCrop; uniform vec2 uVoile; uniform float uCouleur, uAlpha;
void main(){
  vec3 c = texture(sImg, uCrop.xy + vUV*uCrop.zw).rgb;
  c = mix(vec3(dot(c, vec3(0.2126, 0.7152, 0.0722))), c, uCouleur);
  // le même calcul que le fond de .project__voile (css/fiche.css)
  vec3 encre = vec3(10.0/255.0);
  c = mix(c, encre, uVoile.x);
  c = mix(c, encre, uVoile.y*clamp((length(2.0*vUV - 1.0)/1.41421 - 0.55)/0.45, 0.0, 1.0));
  o = vec4(c*uAlpha, uAlpha);
}`;

// déplacement des photos : même comportement qu'un dessin dans l'encre (le nénuphar) — le courant l'emporte (comme FS_ADVECT
// emporte l'encre), la mémoire le ramène à sa place (uK = P.memoire, comme FS_MEMORY). xy = décalage en fraction de l'écran :
// le point de la photo vu en p vient de p - xy.
const FS_DEPL = `${HEAD}
uniform sampler2D sVel, sD; uniform vec2 uVelTx; uniform float uDt, uK;
void main(){
  vec2 v = uDt*texture(sVel, vUV).xy*uVelTx;
  o = vec4((texture(sD, vUV - v).xy + v)*exp(-uDt*uK), 0.0, 1.0);
}`;

const FS_LUM = `${HEAD}
uniform sampler2D sV; uniform vec2 uTx;
float l(vec2 p){ vec4 k = texture(sV, p); return 1.0 - k.a + dot(k.rgb, vec3(0.2126, 0.7152, 0.0722)); }   // feuille prémultipliée, vide = blanc
void main(){
  o = vec4((2.0*l(vUV) + l(vUV + vec2(uTx.x, 0.0)) + l(vUV - vec2(uTx.x, 0.0)) + l(vUV + vec2(0.0, uTx.y)) + l(vUV - vec2(0.0, uTx.y)))/6.0, 0.0, 0.0, 1.0);
}`;

const FS_PUSH = `${HEAD}
uniform sampler2D sCur, sPrev, sVel; uniform vec2 uTx; uniform float uGain;
void main(){
  float c = texture(sCur, vUV).x, It = c - texture(sPrev, vUV).x;
  vec2 g = 0.5*vec2(texture(sCur, vUV + vec2(uTx.x, 0.0)).x - texture(sCur, vUV - vec2(uTx.x, 0.0)).x,
                    texture(sCur, vUV + vec2(0.0, uTx.y)).x - texture(sCur, vUV - vec2(0.0, uTx.y)).x);
  vec2 v = -It*g/(dot(g, g) + 0.002);
  float m = length(v); if (m > 6.0) v *= 6.0/m;
  v *= smoothstep(0.005, 0.03, length(g));
  o = vec4(texture(sVel, vUV).xy + v*uGain, 0.0, 1.0);
}`;

const FS_MEMORY = `${HEAD}
uniform sampler2D sDye, sDecor, sDecU, sDecO, sVel, sTitres; uniform vec2 uVelTx; uniform float uDt, uK, uKBrume, uDens, uReveal, uAsp, uCon, uRefr, uKTitre, uPigment, uPigKoi;
${NOISE}
void main(){
  vec4 d = texture(sDye, vUV);
  // de bas en haut : décor dessous (vu à travers l'eau : décalé par le courant), les koi qui le recouvrent, décor dessus qui recouvre le tout
  float L = texture(sDecU, vUV - texture(sVel, vUV).xy*uVelTx*uRefr).r;
  vec4 im = texture(sDecor, vUV);    // les koi, sur feuille transparente, couleurs prémultipliées par l'opacité
  // pigment du koi : ses taches en rouge pur (koiDraw, P.pigmentKoi). Là, pas d'encre noire (blanc pour l'encre) : le pigment à la place
  float pk = clamp(im.r - im.g, 0.0, 1.0);
  im.gb += pk;
  L = L*(1.0 - im.a) + dot(im.rgb, vec3(0.2126, 0.7152, 0.0722));
  vec4 ov = texture(sDecO, vUV);
  L = L*(1.0 - ov.a) + ov.r;
  L = clamp((L - 0.5)*uCon + 0.5, 0.0, 1.0);
  float cov = 1.0 - L;
  float target = -log(max(L, 0.004))/uDens;
  float firm = smoothstep(0.15, 0.75, cov);
  // éclosion : ordre d'apparition bruité ; une fois l'apparition finie (uReveal >= 1.2) tout est révélé, inutile de calculer le bruit
  float rev = 1.0;
  if (uReveal < 1.2){
    vec2 q = vUV*vec2(uAsp, 1.0);
    float order = mix(0.6*vnoise(q*3.0) + 0.4*vnoise(q*9.0), 1.0 - cov, 0.45);
    rev = smoothstep(order, order + 0.2, uReveal);
  }
  float a = 1.0 - exp(-uDt*uK*mix(uKBrume, 1.0, firm)*rev);
  // pigments des titres (canal g ; second pigment canal b) : ils sont au plan le plus bas. Le décor « dessous » les cache
  // (selon sa densité), un koi ou le décor « dessus » aussi ; dispersés, ils reviennent vers les lettres.
  // Feuille des titres : forme du premier pigment en r, du second en g.
  vec2 ts = texture(sTitres, vUV).rg*texture(sDecU, vUV).r*(1.0 - im.a)*(1.0 - ov.a);
  float ag = 1.0 - exp(-uDt*uK*uKTitre*mix(uKBrume, 1.0, smoothstep(0.15, 0.75, ts.x))*rev);
  // second pigment (canal b) : celui des titres data-pigment="2" ou celui du koi, qui revient vers lui à la vitesse de l'encre du koi
  float tb = ts.y*uPigment, kb = pk*uPigKoi, koiB = step(tb, kb);
  float ab = 1.0 - exp(-uDt*uK*mix(uKTitre, 1.0, koiB)*mix(uKBrume, 1.0, smoothstep(0.15, 0.75, max(ts.y, pk)))*rev);
  o = vec4(mix(d.r, target, a), mix(d.g, ts.x*uPigment, ag), mix(d.b, max(tb, kb), ab), d.a);
}`;
