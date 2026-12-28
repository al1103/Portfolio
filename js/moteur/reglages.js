// Réglages : l'objet P (valeurs par défaut, commentées) et le panneau (touche H).
// Le bouton « copier » du panneau donne les valeurs modifiées : les reporter ici.
// (scripts classiques chargés dans l'ordre par la page : ils partagent leurs déclarations)

const { fail, status, lagTo, PROBE } = Proto;

// ---- réglages (modifiables en direct dans la console : P.taille = 0.5, etc.) ----
const P = { resSim:160,         // finesse des courants (petit côté, en cases) : coût principal du calcul
            resEncre:1024,      // finesse de l'encre (petit côté)
            iterations:24,      // précision de l'eau (incompressibilité)
            volutes:4,          // force des enroulements (vorticité)
            amortiEau:1.75,     // l'eau se calme (par seconde)
            courant:1.2,        // courant de fond : l'encre respire même sans souris
            gravite:-0.1,       // > 0 : l'encre tombe comme dans l'eau
            force:0.2,          // la souris pousse l'eau
            rayonRemous:0.04,   // zone remuée par la souris (fraction de la hauteur)
            rayon:0.049,        // largeur du pinceau
            affine:1.65,        // plus le geste est rapide, plus le trait s'affine
            encre:3,            // quantité d'encre déposée par image
            poils:600,          // finesse des poils du pinceau (0 = pinceau lisse)
            secheEncre:0.5,     // l'encre s'efface très lentement (par seconde)
            vapeur:0.5,         // diffusion : l'encre fine part en fumée
            densite:0.5,        // opacité de l'encre (loi d'absorption : fine = lavis, épaisse = noir)
            lavis:0.21,         // le fond peint à l'aquarelle : force des nuages de couleur
            granulation:0.16,   // granulation du lavis (le pigment se dépose en grains), aussi appliquée aux fibres
            grainPapier:0.235,  // grain + fibres du papier, sous le lavis
            lumiere:0.085,      // lumière inégale sur la feuille
            memoire:6,          // vitesse à laquelle l'encre rejoint le koi (par seconde), sur les zones noires
            memoireBrume:1,     // même chose sur les zones grises / vides (× memoire)
            apparition:3,       // durée de l'éclosion (s)
            memoireTitres:1.8,  // le pigment des titres revient vers les lettres (× memoire) : plus bas = il traîne plus longtemps en volutes
                                // (1.8 : les lettres des phrases se reforment vite après un koi ou une goutte, lisibilité ; plus de pigment = trop de noir)
            pigmentTitres:1,    // quantité de pigment des titres (1 = la couleur CSS --titre exactement)
            pigmentKoi:0,       // taches et nageoires du grand koi : 0 = encre noire, 0 → 1 = fondu vers le pigment (CSS --pigment-koi), > 1 = pigment plus dense
            contraste:1.4,      // contraste du dessin du koi avant conversion en encre
            bords:0, rayonBords:1, fibres:1.5,
            halo:1,             // 1 = l'encre déborde un peu dans les fibres voisines (et « bords » marche) ; 0 = non : affichage presque 2 fois plus léger
            pousseeVideo:0.4,   // le koi en mouvement pousse l'eau (sillage)
            papier:[1, 1, 1],
            pixels:2560*1440,   // plafond de résolution de l'affichage
            densiteMax:4,       // pixels d'affichage par point d'écran, au plus (un iPhone en a 3)
            // ---- le koi ----
            resKoi:768,         // finesse du dessin caché du koi (pixels par petit côté de l'écran ; seul le carré autour du koi est dessiné)
            taille:0.58,        // longueur du koi, queue comprise (fraction du petit côté de l'écran)
            vitesseMax:0.5,     // son allure change au hasard entre 0 et cette vitesse ; plafond aussi quand il rattrape le scroll
            elan:1.6,           // plus il est loin de son point, plus il accélère
            laisse:0.6,         // près de son point il flâne librement ; au-delà de cette distance (petit côté, × sa taille) la laisse le ramène
            virageLibre:0.6,    // quand il flâne : force de ses courbes (radians/s), qui changent de sens toutes seules
            margeBord:0.45,     // le grand koi commence à revenir vers son point à cette distance du bord de l'écran (petit côté)
            rayonVirage:0.2,    // rayon de ses virages (petit côté) : petit = vif, grand = majestueux
            frequence:0.4,      // battements de queue par seconde, en croisière
            ondulation:0.105,   // amplitude de l'ondulation du corps
            onde:1.1,           // nombre de vagues le long du corps
            errance:0.4,        // il tourne doucement autour de son point quand on ne scrolle pas
            lissageScroll:0,
            entrainement:1,     // part du scroll qui emporte le koi (1 = il vit dans la page, comme le décor ; 0 = collé à l'écran)
            sprint:2,           // hors de l'écran : vitesse de pointe de ses impulsions (× vitesse max) pour revenir dans le champ
            impulsions:4,       // hors de l'écran : impulsions par seconde (coup de queue + accélération, puis glisse)
            changement:7.3,    // temps moyen entre deux changements d'allure (s)
            allureMin:0.35,     // allure la plus basse qu'il peut tirer (part de vitesse max) : 0 = il lui arrive de s'arrêter (le dragon : 0,4, voir dragon.js)
                                // (0 jusqu'au 17/12 : trop souvent au ralenti, « trop mou »)
            suiviScroll:0.5,    // le grand koi suit le scroll : vitesse ajoutée (petit côté/s) par hauteur d'écran scrollée par seconde
            acceleration:0.2,   // temps pour prendre de la vitesse (s) : court = il démarre franchement
            glisse:0.9,         // temps pour en perdre (s) : long = il glisse sur son élan
            margeEcran:0.4,     // en plus de 2 rayons de virage : distance minimale entre son point et le bord de l'écran
            taillePetits:0.66,  // petits koi (zones .koi-zone) : taille relative au grand ; virages et vitesse suivent
            errancePetits:2.2,  // jusqu'où leur point se promène : 1 = jusqu'au bord de la zone, 2 = déborde d'une demi-zone
            foule:0.8,          // groupe (data-groupe), hors du cortège : jusqu'où ils flânent autour du grand koi (part de l'écran ; 1 = jusqu'aux bords)
            cortegeDistance:0.25, // groupe (data-groupe) : la 1re rangée du cortège, derrière la queue du grand koi (petit côté)
            cortegeEcart:0.18,  // groupe : écart entre deux rangées
            cortegeLargeur:0.14, // groupe : ouverture du V (écart sur le côté de la 1re rangée ; il s'élargit avec les rangées)
            cortege:0,          // groupe : 0 = ils flânent (la foule), 1 = ils le suivent en cortège. Un état de la scène (data-etat, scene.js)
            // ---- réactions à la souris ----
            attente:0.8,        // souris immobile depuis ce temps (s) : les koi proches viennent flâner autour
            curiosite:0.6,      // portée de la curiosité (petit côté de l'écran)
            seuilPeur:0.9,      // bouton enfoncé, un geste plus rapide que ça (petits côtés/s) près d'un koi lui fait peur (le survol, jamais)
            rayonPeur:0.25,     // portée de la peur : un clic à cette distance d'un koi le fait filer par impulsions
            rayonGoutte:1.06,    // un clic dépose une goutte d'encre : les koi à cette distance viennent la goûter
            // ---- pluie (zone .pluie) : des gouttes d'encre tombent dans l'eau, qu'elles troublent ----
            pluie:18.5,            // gouttes par seconde au cœur de la zone
            encreGoutte:0.6,    // encre d'une goutte (elle fleurit dans l'eau, puis la mémoire la ramène vers le koi)
            tailleGoutte:0.016, // taille d'une goutte (fraction de la hauteur)
            choc:0.45,           // la goutte trouble l'eau autour d'elle
            ronds:1.55,            // encre du petit cercle que fait chaque goutte (tremblé, troué, pris dans l'eau, rendu comme l'encre)
            tailleRonds:0.105,  // rayon final d'un cercle (fraction de la hauteur)
            vieRonds:0.2,       // durée d'un cercle (s)
            ondePluie:0.86,     // l'onde de la goutte : une bosse qui court sur l'eau et déforme ce qu'il y a dessous
            lignes:0.2,         // fines lignes de l'onde (le front et un rond intérieur)
            vitesseOnde:0.19,   // vitesse de l'onde (hauteur d'écran par seconde)
            vieOnde:1.4,        // durée de l'onde (s)
            // ---- son (démarre au premier clic ou à la première touche ; M = couper) ----
            musique:0.35,       // volume du koto, sur toute la page
            retraitMusique:0.5, // sous la pluie, la musique baisse de cette part
            sonPluie:1,         // volume de la pluie au cœur de la zone (suit l'intensité des gouttes)
            sonGoutte:1,        // volume du son de la goutte au clic (0 = muet)
            // ---- ombre portée des koi sur le fond (lumière en haut à gauche) ----
            ombre:0.25,         // opacité
            decalOmbre:0.035,   // décalage des petits koi (petit côté) : la profondeur de l'eau sous eux
            decalOmbreGrand:0.07, // décalage du grand koi : il nage plus haut, son ombre est plus loin
            flouOmbre:0.02,     // flou
            // ---- le décor (éléments .decor dans la page, placés en CSS) ----
            refraction:0.15,    // le décor « dessous » ondule avec le courant, comme vu à travers l'eau
            parallaxeDessous:-0.12, // décor « dessous » (rochers) : < 0 = défile plus lentement que la page, il paraît plus profond
            parallaxeDessus:0.1 };  // décor « dessus » (nénuphars, bambous) : > 0 = défile plus vite, il paraît plus près

// ---- finesse selon l'appareil ----
// Téléphone, tablette : l'écran est petit mais très dense ; les finesses ci-dessus, faites pour un ordinateur, y seraient invisibles et très
// lourdes. L'encre y suit la taille de l'écran (1,4 case par point ; un ordinateur en a environ 1).
// Partout : si l'image reste sous 28 par seconde pendant 4 s, on descend d'un cran (2 au plus) ; l'encre se reforme en un instant.
// Pour essayer : ?qualite=0, 1 ou 2 dans l'adresse impose un cran ; ?stats affiche les images par seconde.
const QUALITE = { seuil:28, patience:4, cran:0.7, dernier:2, departTactile:1 };   // departTactile : cran de départ d'un téléphone ou d'une tablette
const qualiteBase = { resEncre:P.resEncre, densiteMax:P.densiteMax, iterations:P.iterations };
const qualiteTactile = matchMedia('(pointer:coarse)').matches;
if (qualiteTactile){
  Object.assign(qualiteBase, { resEncre:Math.min(P.resEncre, Math.round(1.4*Math.min(innerWidth, innerHeight))), densiteMax:2, iterations:8 });
  Object.assign(P, { resSim:112, halo:0 });   // eau moins fine (donc moins de tours de calcul), encre sans débord : image 2 fois plus vite calculée
}
const qualiteVoulue = new URLSearchParams(location.search).get('qualite');
let qualiteCran = 0, qualiteFixe = qualiteVoulue !== null, qualiteMoy = 1/60, qualiteLent = 0;
function qualiteRegler(n){
  qualiteCran = Math.min(QUALITE.dernier, Math.max(0, n));
  const k = Math.pow(QUALITE.cran, qualiteCran), koi = 768/1024;   // le dessin caché des koi garde sa proportion avec l'encre
  P.resEncre = Math.round(qualiteBase.resEncre*k); P.resKoi = Math.round(P.resEncre*koi);
  P.densiteMax = qualiteCran ? Math.min(qualiteBase.densiteMax, devicePixelRatio || 1)*k : qualiteBase.densiteMax;
  P.iterations = qualiteCran ? Math.min(qualiteBase.iterations, 14) : qualiteBase.iterations;
}
// appelée à chaque image (main.js) avec le temps depuis la précédente (s)
function qualiteSuivre(d){
  if (qualiteFixe || qualiteCran >= QUALITE.dernier || d > 0.25) return;   // > 0,25 s : onglet caché, chargement
  qualiteMoy += (d - qualiteMoy)*0.05;
  qualiteLent = qualiteMoy > 1/QUALITE.seuil ? qualiteLent + d : 0;
  if (qualiteLent < QUALITE.patience) return;
  qualiteLent = 0; qualiteMoy = 1/60; qualiteRegler(qualiteCran + 1);
  console.info('encre allégée, cran ' + qualiteCran);
}
qualiteRegler(qualiteFixe ? +qualiteVoulue || 0 : qualiteTactile ? QUALITE.departTactile : 0);
window.P = P;
Proto.panel(P, [
  ['koi', [['taille', 0.15, 0.9, 0.01, 'taille'], ['vitesseMax', 0.1, 3, 0.05, 'vitesse max'],
           ['elan', 0, 5, 0.1, 'élan'], ['laisse', 0.05, 1, 0.01, 'laisse'], ['virageLibre', 0, 2, 0.05, 'courbes libres'], ['margeBord', 0.1, 0.5, 0.01, 'retour avant le bord'], ['rayonVirage', 0.03, 0.5, 0.01, 'rayon virage'], ['frequence', 0.1, 4, 0.05, 'battements/s'],
           ['ondulation', 0, 0.4, 0.005, 'ondulation'], ['onde', 0.2, 2, 0.05, 'vagues'], ['errance', 0, 0.4, 0.01, 'errance'],
           ['lissageScroll', 0, 1.5, 0.05, 'lissage scroll'], ['changement', 0.5, 10, 0.1, 'changement allure (s)'], ['allureMin', 0, 1, 0.01, 'allure min'], ['suiviScroll', 0, 2, 0.05, 'suivi du scroll'], ['acceleration', 0.02, 1.5, 0.01, 'accélération (s)'], ['glisse', 0.1, 3, 0.05, 'glisse (s)'], ['margeEcran', -0.3, 0.4, 0.01, 'marge écran'],
           ['entrainement', 0, 1, 0.01, 'entraînement scroll'], ['sprint', 1, 5, 0.1, 'sprint hors écran (×)'],
           ['impulsions', 0.3, 4, 0.05, 'impulsions/s']]],
  ['petits koi', [['taillePetits', 0.15, 1, 0.01, 'taille'], ['errancePetits', 0, 3, 0.05, 'errance'],
                  ['foule', 0, 1.5, 0.01, 'groupe : étendue de la foule'], ['cortegeDistance', 0, 1, 0.01, 'cortège : distance'], ['cortegeEcart', 0.05, 0.6, 0.01, 'cortège : écart rangées'],
                  ['cortegeLargeur', 0, 0.6, 0.01, 'cortège : ouverture']]],
  ['réactions', [['attente', 0, 5, 0.1, 'curieux après (s)'], ['curiosite', 0, 1.5, 0.01, 'portée curiosité'],
                 ['seuilPeur', 0.2, 6, 0.1, 'geste qui fait peur'], ['rayonPeur', 0, 1, 0.01, 'portée peur'], ['rayonGoutte', 0, 2, 0.01, 'portée goutte']]],
  ['son', [['musique', 0, 1, 0.01, 'musique (koto)'], ['retraitMusique', 0, 1, 0.01, 'musique sous la pluie (−)'], ['sonPluie', 0, 1, 0.01, 'pluie'],
           ['sonGoutte', 0, 1, 0.01, 'goutte au clic']]],
  ['pluie', [['pluie', 0, 40, 0.5, 'gouttes/s'], ['encreGoutte', 0, 4, 0.05, 'encre'], ['tailleGoutte', 0.002, 0.03, 0.001, 'taille goutte'],
             ['choc', 0, 3, 0.05, 'choc dans l\'eau'], ['ronds', 0, 3, 0.05, 'cercles'], ['tailleRonds', 0.01, 0.15, 0.005, 'taille cercles'],
             ['vieRonds', 0.2, 3, 0.05, 'durée cercles (s)'], ['ondePluie', 0, 2, 0.01, 'onde'], ['lignes', 0, 2, 0.01, 'lignes fines'],
             ['vitesseOnde', 0.03, 0.8, 0.01, 'vitesse onde'], ['vieOnde', 0.3, 5, 0.1, 'durée onde (s)']]],
  ['ombre', [['ombre', 0, 1, 0.01, 'opacité'], ['decalOmbre', 0, 0.15, 0.002, 'décalage petits'], ['decalOmbreGrand', 0, 0.2, 0.002, 'décalage grand'], ['flouOmbre', 0, 0.08, 0.002, 'flou']]],
  ['décor', [['refraction', 0, 1, 0.01, 'ondulation dessous'], ['parallaxeDessous', -0.5, 0.5, 0.01, 'parallaxe dessous'], ['parallaxeDessus', -0.5, 0.5, 0.01, 'parallaxe dessus']]],
  ['eau', [['volutes', 0, 80, 1, 'volutes'], ['courant', 0, 10, 0.1, 'courant de fond'], ['force', 0, 4, 0.05, 'force souris'],
           ['rayonRemous', 0.01, 0.2, 0.005, 'zone remuée'], ['amortiEau', 0, 3, 0.05, 'amorti'], ['vapeur', 0, 0.5, 0.005, 'vapeur'],
           ['gravite', -10, 10, 0.1, 'gravité'], ['pousseeVideo', 0, 5, 0.05, 'sillage']]],
  ['encre ↔ koi', [['memoire', 0, 12, 0.05, 'mémoire (noirs)'], ['memoireBrume', 0, 1, 0.01, 'mémoire (gris)'], ['apparition', 0.5, 15, 0.5, 'apparition (s)'],
             ['memoireTitres', 0, 2, 0.01, 'mémoire titres (×)'], ['pigmentTitres', 0, 3, 0.05, 'pigment titres'], ['pigmentKoi', 0, 3, 0.05, 'pigment koi'],
             ['contraste', 0, 4, 0.05, 'contraste']]],
  ['pinceau', [['rayon', 0.005, 0.08, 0.001, 'largeur'], ['affine', 0, 3, 0.05, 'affinage vitesse'], ['encre', 0, 3, 0.05, 'encre'],
               ['poils', 0, 600, 10, 'poils'], ['secheEncre', 0, 0.5, 0.005, 'séchage']]],
  ['rendu', [['densite', 0.5, 6, 0.05, 'densité'], ['bords', 0, 4, 0.05, 'auréole'], ['rayonBords', 1, 20, 0.5, 'largeur auréole'], ['fibres', 0, 1.5, 0.05, 'grain encre']]],
  ['papier', [['lavis', 0, 0.8, 0.01, 'lavis'], ['granulation', 0, 0.6, 0.01, 'granulation'], ['grainPapier', 0, 0.3, 0.005, 'grain + fibres'], ['lumiere', 0, 0.3, 0.005, 'lumière']]],
]);
