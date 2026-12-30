const amis = require("../../lib/amis.cjs");
const echange = require("../echange.cjs");
const page = require("../banque.cjs");
const { puisPousser } = require("./envoi.cjs");

module.exports = {
  ...puisPousser({
    choisirPseudo: amis.nommer,
    seMontrer: amis.montrer,
    noterAmi: amis.noter,
    saluerAmi: amis.saluer,
    oublierAmi: amis.oublier,
  }),
  ouvrirBoites: page.relire,
  emballerPokemon: echange.emballer,
  regarderPokemon: echange.regarder,
  preparerEchange: echange.preparer,
  conclureEchange: echange.conclure,
  abandonnerEchange: echange.abandonner,
  reprendreEchange: echange.reprendre,
};
