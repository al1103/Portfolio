// Commun à tous les tableaux : pose les toiles et la signature, puis charge le moteur du site et ce qui est propre à l'écran de veille, dans l'ordre.
// Un tableau = une page (koi-rouge.html, pluie.html, dragon.html, bambou.html) : ses dessins dans <main>, ses réglages dans SCENE, puis ce fichier.
document.body.insertAdjacentHTML('afterbegin', '<canvas id="fond"></canvas><canvas id="c"></canvas>');
document.body.insertAdjacentHTML('beforeend', '<div id="status"></div><pre id="err"></pre>');
// la signature, dans l'encre (js/signature.js). Elle est noire : si l'heure est rouge (le dragon), elle prend le second pigment du moteur
const pigment2 = document.querySelector('.heure:not(.coin)') ? ' data-pigment="2"' : '';
document.querySelector('main').insertAdjacentHTML('beforeend', `<div class="titre signature"${pigment2}><img src="img/logo_nh-bw.png" alt="Not Human"><span>nothuman.be</span></div>`);
for (const f of ['moteur/outils', 'veille', 'moteur/reglages', 'moteur/shaders', 'moteur/moteur', 'moteur/koi', 'moteur/decor', 'moteur/eau', 'moteur/rendu',
                 'moteur/entrees', 'moteur/reactions', 'moteur/pluie', ...(SCENE.dragon ? ['moteur/dragon', 'moteur/dragon-encre', 'scene'] : []), 'averse', 'heure', 'signature', 'ecran', 'libres', 'main']){
  const s = document.createElement('script'); s.src = 'js/' + f + '.js'; s.async = false;   // async = false : exécutés dans l'ordre
  document.body.append(s);
}
