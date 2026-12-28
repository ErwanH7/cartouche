// Applique un réglage dès qu'il change.
const session = require("../lib/session.cjs");
const cadre = require("../lib/cadre.cjs");
const langue = require("../lib/langue.cjs");
const obs = require("../lib/obs.cjs");
const runs = require("../lib/runs.cjs");
const { Souci, ecrire, lire } = require("../lib/util.cjs");
const { t } = require("../lib/langue.cjs");
const { PERMIS, fReglages, DEFAUTS, langueVoulue, reglages } = require("./reglages.cjs");
const { pousser } = require("./etat.cjs");
const { limiteDe } = require("./defi.cjs");
const { dire } = require("./messages.cjs");
const commun = require("./commun.cjs");

function regler(k, v) {
  if (!PERMIS[k]?.includes(v)) throw new Souci("Ce réglage n'existe pas.");
  ecrire(fReglages, { ...DEFAUTS, ...lire(fReglages, {}), [k]: v });
  if (k === "son") session.mettreSon(v);
  if (k === "volume") session.mettreVolume(v);
  if (k === "disposition") session.choisirDisposition(v);
  if (k === "fiche") cadre.poser(true);
  if (k === "fenetre") commun.fen.setFullScreen(!v);
  if (k === "obs") lancerObs();
  if (k === "langue") langue.definir(langueVoulue());
  pousser();
}

const basculerPleinEcran = () => regler("fenetre", commun.fen.isFullScreen());

const lancerObs = () =>
  obs.regler(
    reglages().obs,
    () => {
      const c = session.courante();
      const x = c && runs.obtenir(c.run);
      return {
        theme: reglages().theme,
        run: x && {
          titre: x.options && x.numero ? t`Tentative ${x.numero}` : x.nom,
          temps: c.temps,
          morts: langue.compter(x.morts ?? 0, "mort"),
          limite: limiteDe(x) ? t`Niveau max ${limiteDe(x).niveau}` : "",
        },
      };
    },
    (x) => dire(x, "erreur"),
  );

module.exports = { basculerPleinEcran, lancerObs, regler };
