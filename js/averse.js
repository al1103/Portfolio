// L'averse : sur le site, la pluie tombe tant que sa zone (.pluie) est à l'écran. Ici rien ne défile : elle va et vient d'elle-même.
// Sans zone .pluie dans le tableau, ce fichier ne change rien. Durées (s) dans SCENE.averse ; force de la pluie : P.pluie (panneau, touche H).
const averse = { pleut: false, depuis: -1e3, fin: 0, ...SCENE.averse };   // { premiere, duree: [min, max], calme: [min, max], fondu }
averse.fin = averse.premiere;
function averseForce(){
  if (simT >= averse.fin){
    averse.pleut = !averse.pleut; averse.depuis = simT;
    averse.fin = simT + hasard(...(averse.pleut ? averse.duree : averse.calme));
  }
  const s = sstep(0, averse.fondu, simT - averse.depuis);   // elle monte et s'éteint en douceur
  return averse.pleut ? s : 1 - s;
}
const presenceZone = presence;   // reactions.js
presence = el => el === pluieEl ? averseForce() : presenceZone(el);
