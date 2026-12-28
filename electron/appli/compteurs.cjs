// Morts, boss battus et soins, comptés en jeu ou corrigés dans le menu.
const runs = require("../lib/runs.cjs");
const langue = require("../lib/langue.cjs");
const { t } = require("../lib/langue.cjs");
const { Souci } = require("../lib/util.cjs");
const { soinsDe, limiteDe, phraseLimite } = require("./defi.cjs");
const { pousser } = require("./etat.cjs");

function soins(id, de) {
  const r = runs.modifier(id, { soins: Math.max(0, (runs.obtenir(id).soins ?? 0) + (de > 0 ? 1 : -1)) });
  const s = soinsDe(r) ?? { faits: r.soins, max: 10 };
  pousser();
  return s.faits > s.max
    ? t`Soin ${s.faits} : la limite de ${s.max} est dépassée`
    : t`Soin ${s.faits} sur ${s.max}`;
}

function soinPlus(id, quoi) {
  const k = quoi === "ligue" ? "soinLigue" : "soinPlus";
  runs.modifier(id, { [k]: !runs.obtenir(id)[k] });
  pousser();
}

function morts(id, de) {
  const r = runs.obtenir(id);
  const v = Math.max(0, (r.morts ?? 0) + (de > 0 ? 1 : -1));
  runs.modifier(id, { morts: v });
  pousser();
  return langue.compter(v, "mort");
}

function boss(id, de) {
  const r = runs.obtenir(id);
  const l = limiteDe(r);
  if (!l) throw new Souci("Cette run n'a pas de limites de niveau.");
  runs.modifier(id, { boss: Math.min(l.total, Math.max(0, l.rang + (de > 0 ? 1 : -1))) });
  pousser();
  return phraseLimite(limiteDe(runs.obtenir(id)));
}

module.exports = { morts, boss, soins, soinPlus };
