// L'échange de deux Pokémon entre deux banques. L'ordre des étapes garantit que personne ne perd le
// sien : on ne donne son Pokémon qu'une fois sûr que l'autre l'a enregistré.
const fs = require("fs");
const path = require("path");
const amis = require("../lib/amis.cjs");
const banque = require("../lib/banque.cjs");
const chemins = require("../lib/chemins.cjs");
const colis = require("../lib/colis.cjs");
const copies = require("../lib/copies.cjs");
const { Souci, lire, ecrire } = require("../lib/util.cjs");
const page = require("./banque.cjs");

/** L'échange en cours, écrit sur le disque : il survit à une coupure ou à une fermeture. */
const journal = path.join(chemins.base, "echange.json");
const enCours = () => lire(journal, null);
const finir = () => fs.rmSync(journal, { force: true });

function rangeA({ boite, place }) {
  const range = banque.boites()[boite]?.places[place];
  if (!range) throw new Souci("Cette place est vide.");
  return range;
}

const emballer = (boite, place) => colis.emballer(rangeA({ boite, place }));

/** Contrôle le Pokémon reçu, et le décrit pour la page. */
async function regarder(recu) {
  const range = colis.deballer(recu);
  const pokemon = await page.apercu(range).catch((erreur) => {
    console.error("Pokémon reçu :", erreur.message);
    return null;
  });
  if (!pokemon) throw new Souci("Ce Pokémon est abîmé. L'échange est annulé.");
  return pokemon;
}

/** Première étape : le Pokémon reçu est à l'abri, rien n'a encore quitté la banque. */
async function preparer({ boite, place, octets, recu, pseudo }) {
  if (enCours()) reprendre();
  if (rangeA({ boite, place }).octets !== octets) throw new Souci("Ce Pokémon a changé de place.");
  await regarder(recu);
  const range = { ...colis.deballer(recu), ami: amis.nettoyer(pseudo), date: Date.now() };
  copies.copier(banque.fichier, "banque", "echanges");
  ecrire(journal, { donne: octets, recu: range });
}

/** Deuxième étape, quand l'autre a dit que le sien est à l'abri aussi. */
async function conclure() {
  const echange = enCours();
  if (!echange) throw new Souci("Cet échange n'existe plus.");
  banque.echanger(echange.donne, echange.recu);
  finir();
  return page.relire();
}

/**
 * La liaison a coupé après la première étape : l'autre a peut-être déjà conclu. On prend le sien sans
 * rendre le nôtre. Au pire, les deux joueurs ont les deux.
 */
function reprendre() {
  const echange = enCours();
  if (!echange) return false;
  banque.ranger([echange.recu]);
  finir();
  return true;
}

module.exports = { emballer, regarder, preparer, conclure, abandonner: finir, reprendre };
