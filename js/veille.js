// Commun à tous les tableaux : réglages, gouttes, et ce que le site faisait et qui n'existe pas ici (son, menus, scroll).
// Chargé juste après outils.js et avant reglages.js (js/charger.js).

// ---- réglages : ils remplacent ceux de js/moteur/reglages.js (liste commentée là-bas). Dans l'ordre : VEILLE, puis SCENE.reglages (la page),
// puis, si le tableau s'étale sur plusieurs écrans, VEILLE_LARGE et SCENE.large.
// Posés avant le panneau (touche H) : il les affiche, et son bouton « copier » donne ce qu'on a changé depuis.
const VEILLE = {
  parallaxeDessous: 0,      // rien ne défile : les dessins restent exactement où la page les place
  parallaxeDessus: 0,
  // la nage : sur le site, le scroll change le rythme. Ici on le contemple : de vraies lenteurs, quelques élans.
  allureMin: 0.05,          // l'allure la plus basse (site : 0,35) : il lui arrive de presque s'arrêter
  laisse: 1,                // il flâne plus loin de son point avant d'y revenir (site : 0,6) : le rattraper le ferait nager à fond
};
const VEILLE_LARGE = {
  margeEcran: -0.1,         // il va plus près des bords
  pixels: 3840*2160,        // une seule grande toile au lieu d'une par écran : on lui donne les pixels des trois
};
// vitesseMax se règle dans chaque tableau, AVEC la taille : un koi deux fois plus petit à la même vitesse paraît deux fois plus pressé
const LARGE = innerWidth/innerHeight >= 2.5;   // le même seuil que css/veille.css
const REGLAGES = { ...VEILLE, ...SCENE.reglages, ...(LARGE ? { ...VEILLE_LARGE, ...SCENE.large } : {}) };
// l'écran principal, en parts du tableau (x, y, largeur, hauteur) : donné par le .scr (scr/Ecran.cs, window.ECRAN_PRINCIPAL).
// Sans lui (dans un navigateur) : tout le tableau, ou, s'il est étalé, un 16:9 au milieu — les installations pour lesquelles les dessins sont placés
const part = 16/9*innerHeight/innerWidth, PREVU = LARGE ? { x: (1 - part)/2, y: 0, l: part, h: 1 } : { x: 0, y: 0, l: 1, h: 1 };
const ECRAN = window.ECRAN_PRINCIPAL || PREVU, ECRAN_PREVU = Object.keys(PREVU).every(k => Math.abs(ECRAN[k] - PREVU[k]) < 0.01);
for (const k in ECRAN) document.documentElement.style.setProperty('--e' + k, ECRAN[k]);

// le nombre de petits koi : [un écran, plusieurs écrans]
const groupe = document.querySelector('.koi-zone'), nPetits = (SCENE.petits || [0, 0])[LARGE ? 1 : 0];
if (nPetits) groupe.dataset.groupe = nPetits; else groupe?.remove();

const panneau = Proto.panel;
Proto.panel = (P, groupes) => { Object.assign(P, REGLAGES); panneau(P, groupes); };

// ---- les gouttes : il en tombe une de temps en temps, les koi viennent la goûter ----
const GOUTTES = { premiere: 8, min: 20, max: 50, bord: 0.18 };   // secondes ; bord : distance au bord (part du petit côté)
const hasard = (a, b) => a + (b - a)*Math.random();
function goutteSuivante(delai){
  setTimeout(() => {
    const m = GOUTTES.bord*Math.min(innerWidth, innerHeight);
    if (!document.hidden) goutteNarrateur(hasard(m, innerWidth - m), hasard(m, innerHeight - m));
    goutteSuivante(hasard(GOUTTES.min, GOUTTES.max));
  }, delai*1000);
}
if (SCENE.gouttes !== false) goutteSuivante(GOUTTES.premiere);   // gouttes: false = seule l'heure en fait tomber (js/heure.js)

// ---- pas de souris : dans un écran de veille, le moindre geste le ferme ----
for (const t of ['pointermove', 'pointerdown', 'pointerup'])
  addEventListener(t, e => e.stopImmediatePropagation(), true);

// ---- ce que le moteur attend du site ----
const sonCoupe = true, menuOuvert = false, aboutOuvert = false;
function sonUpdate(){}
function etatsUpdate(){}   // les réglages ne changent pas au fil d'un scroll
