const cris = require("../../lib/cris/index.cjs");
const banque = require("../banque.cjs");
const fichiers = require("../fichiers-pk.cjs");
const { puisPousser } = require("./envoi.cjs");
const transfert = require("../transfert.cjs");

module.exports = {
  ouvrirBanque: banque.ouvrir,
  fermerBanque: cris.oublier,
  copierBanque: banque.copier,
  deplacerBanque: banque.deplacer,
  relacherBanque: banque.relacher,
  nommerBoite: banque.nommer,
  decorerBoite: banque.decorer,
  noticePokemon: banque.notice,
  importerPokemon: fichiers.choisirPuisImporter,
  exporterPokemon: fichiers.choisirPuisExporter,
  ...puisPousser({ envoyerPokemon: transfert.envoyer, annulerEnvoi: transfert.annuler }),
};
