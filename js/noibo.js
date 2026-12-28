/* Bản thử NỘI BỘ: chạy bộ máy của Not Human (bản quyền của họ). Chỉ lưu repo private, không deploy. */
document.body.insertAdjacentHTML('afterbegin', '<canvas id="fond"></canvas><canvas id="c"></canvas>');
document.body.insertAdjacentHTML('beforeend', '<div id="status"></div><pre id="err"></pre>');
const SCENE = { dragon: true };
for (const f of ['moteur/outils', 'moignons', 'moteur/reglages', 'moteur/shaders', 'moteur/moteur', 'moteur/koi', 'moteur/decor', 'moteur/eau', 'moteur/rendu',
                 'moteur/entrees', 'moteur/reactions', 'moteur/pluie', 'moteur/dragon', 'moteur/dragon-encre', 'scene', 'main']) {
  const s = document.createElement('script'); s.src = 'js/' + f + '.js'; s.async = false;
  document.body.append(s);
}
