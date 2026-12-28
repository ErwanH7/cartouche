// Préréglages du joueur. Ils ne contiennent que des options : ils servent pour tous les jeux et toutes les versions.
const path = require("path");
const crypto = require("crypto");
const chemins = require("./chemins.cjs");
const options = require("./options.cjs");
const { Souci, lire, ecrire } = require("./util.cjs");
const { t } = require("./langue.cjs");
const F = path.join(chemins.base, "prereglages.json");
const lister = () => lire(F, []).map((p) => ({ ...p, options: options.completer(p.options) }));

const propre = (nom) => {
  nom = String(nom ?? "")
    .trim()
    .slice(0, 30);
  if (!nom) throw new Souci("Donne un nom au préréglage.");
  return nom;
};

const obtenir = (id) => {
  const p = lister().find((x) => x.id === id);
  if (!p) throw new Souci("Ce préréglage n'existe plus.");
  return p;
};

/** Les préréglages fournis se modifient aussi : ma version prend leur place sous le même identifiant, et la supprimer rend l'originale. */
const FOURNIS = { leger: "Léger", nuzlocke: "Nuzlocke", hardcore: "Hardcore", chaos: "Chaos" };

/** Sans id : en crée un. Avec id : change son nom ou ses options. Le nom reste unique, sinon on ne les distingue plus. */
function garder({ id, nom, options: o }) {
  const neuf =
    Object.hasOwn(FOURNIS, id ?? "") && !lister().some((x) => x.id === id)
      ? [{ id, nom: t(FOURNIS[id]), options: options.PREREGLAGES[id] }]
      : [];
  const liste = [...lister(), ...neuf];
  const avant = id ? (neuf[0] ?? obtenir(id)) : null;
  const p = {
    id: id ?? crypto.randomBytes(4).toString("hex"),
    nom: nom === undefined && avant ? avant.nom : propre(nom),
    options: o === undefined && avant ? avant.options : options.valider(o),
  };
  if (liste.some((x) => x.id !== p.id && x.nom.toLowerCase() === p.nom.toLowerCase()))
    throw new Souci(t`Tu as déjà un préréglage « ${p.nom} ». Choisis un autre nom.`);
  ecrire(F, avant ? liste.map((x) => (x.id === id ? p : x)) : [...liste, p]);
  return p.id;
}

const supprimer = (id) =>
  ecrire(
    F,
    lister().filter((x) => x.id !== id),
  );

/** Prend le premier nom libre : « Vidéo », « Vidéo 2 »… */
function ajouter({ nom, options: o }) {
  const l = lister();
  const meme = l.find(
    (x) =>
      x.nom.toLowerCase() === nom.toLowerCase() && options.TOUTES.every((d) => x.options[d.id] === o[d.id]),
  );
  if (meme) return meme.id;
  const noms = new Set(l.map((x) => x.nom.toLowerCase()));
  const base = propre(nom).slice(0, 26);
  let n = base;
  for (let i = 2; noms.has(n.toLowerCase()); i++) n = `${base} ${i}`;
  return garder({ nom: n, options: o });
}

module.exports = { lister, garder, supprimer, ajouter };
