// Liste les textes de l'appli qui n'ont pas de traduction anglaise. Utilisé par les tests ; à la main : node scripts/textes.cjs
const fs = require("fs");
const path = require("path");
const racine = path.join(__dirname, "..");
const lire = (f) => fs.readFileSync(path.join(racine, f), "utf8").replaceAll("\r\n", "\n");

const fichiers = (d, r) =>
  !fs.existsSync(path.join(racine, d))
    ? []
    : fs
        .readdirSync(path.join(racine, d))
        .filter((f) => r.test(f))
        .map((f) => `${d}/${f}`);

/** Le code tient sur plusieurs lignes : on le remet à la suite pour y chercher les textes. */
const aplatir = (s) => s.replace(/\s*\n\s*/g, " ").replace(/([([]) /g, "$1");

/** Clé d'un gabarit t`…` : chaque ${…} devient {0}, {1}… Les gabarits imbriqués sont relevés à part. */
function gabarits(s) {
  const cles = [];
  const un = (i) => {
    let cle = "";
    let n = 0;
    for (; s[i] !== "`"; i++) {
      if (s[i] === "$" && s[i + 1] === "{") {
        cle += `{${n++}}`;
        let p = 1;
        i += 2;
        for (; p; i++) {
          if (s[i] === "`") i = un(i + 1);
          else if (s[i] === "{") p++;
          else if (s[i] === "}") p--;
        }
        i--;
      } else cle += s[i];
    }
    cles.push(cle);
    return i;
  };
  for (const m of s.matchAll(/(?<![\w$.])(?:t|dire)`/g)) {
    const avant = cles.length;
    un(m.index + m[0].length);
    cles.splice(avant, cles.length - avant - 1);
  }
  return cles;
}

const chaine = (x) => JSON.parse(`"${x}"`);
const relever = (s, r) => [...s.matchAll(r)].map((m) => chaine(m[1]));
const STR = '"((?:[^"\\\\]|\\\\.)*)"';

function textes() {
  const o = new Set();
  const voir = (x) => {
    if (x && /[A-Za-zÀ-ÿ]{2}/.test(x) && !/^(Texte|Texte \{0\}|clavier|manette)$/.test(x)) o.add(x);
  };
  for (const f of [
    ...fichiers("src", /\.tsx?$/),
    ...fichiers("electron", /^main\.cjs$/),
    ...fichiers("electron/appli", /\.cjs$/),
    ...fichiers("electron/lib", /\.cjs$/),
  ]) {
    const s = aplatir(lire(f));
    gabarits(s).forEach(voir);
    for (const debut of [
      "\\bt\\(",
      "Souci\\(",
      "dire\\(",
      "direEnJeu\\(",
      "travail\\(",
      "texte: ",
      "NEUF = ",
      "panne = ",
      'emit\\("souci", ',
      "finir\\(moi, ",
      "moi\\.finVoulue \\? null : ",
      "\\|\\| ",
      "=> ",
    ])
      relever(s, new RegExp(debut + STR, "g"))
        .filter((x) => !/^(=>|..\|)/.test(debut) || /^[A-Z].* /.test(x))
        .forEach(voir);
  }
  for (const m of lire("electron/lib/fvx.cjs").match(
    /const REFUS[\s\S]*?\n};|const CONTRADICTIONS[\s\S]*?\n];/g,
  ))
    relever(m, new RegExp(STR, "g"))
      .filter((x) => /[a-zà-ÿ] /.test(x) && !/^(Could|available)/.test(x))
      .forEach(voir);
  const app = lire("src/App.tsx");
  const partie = lire("src/Partie.tsx");
  const tracker = lire("src/Tracker.tsx");
  for (const m of (partie + tracker).match(
    /const (LISTE|TYPES|STATS|PLACES|NOMS_MARQUES|THEMES|CASES)\b[\s\S]*?;\n/g,
  ))
    relever(m, new RegExp(STR, "g"))
      .filter((x) => !/^(F\d+|Start|[A-Z]+|tracker\w+|classique|violet|clair)$/.test(x))
      .forEach(voir);
  relever(aplatir(app), /(?:\? "|: ")(Son [^"]+)"/g).forEach(voir);
  relever(
    lire("src/Randomiser.tsx").match(/const FOURNIS[\s\S]*?\n\]/)[0],
    new RegExp(`(?:nom|aide): ${STR}`, "g"),
  ).forEach(voir);
  relever(lire("src/pont.ts").match(/const ANCIENS[\s\S]*?;\n/)[0], new RegExp(`: ${STR}`, "g")).forEach(
    voir,
  );
  const c = JSON.parse(lire("electron/lib/catalogue.json"));
  c.conflits.forEach((x) => voir(x.texte));
  for (const g of c.categories) {
    voir(g.nom);
    voir(g.aide);
    for (const d of g.options) {
      voir(d.nom);
      voir(d.aide);
      d.choix?.forEach(([, a, b]) => {
        voir(a);
        voir(b);
      });
    }
  }
  const T = require("../electron/lib/touches.cjs");
  T.GROUPES.forEach((g) => {
    voir(g.nom);
    g.touches.forEach((x) => voir(x[1]));
  });
  T.DEPLACER.forEach((x) => voir(x[1]));
  Object.values(T.NOMS_MANETTE)
    .flat()
    .filter((x) => /[a-zà-ÿ]/.test(x))
    .forEach(voir);
  T.NOMS.forEach((x) => voir(x));
  relever(
    lire("src/Randomiser.tsx").match(/const AIDES_IRONMON[\s\S]*?\n}/)[0],
    new RegExp(`: ${STR}`, "g"),
  ).forEach(voir);
  const R = require("../electron/lib/regles.json");
  ["standard", "ultimate", "kaizo", "survie"].forEach((k) => R[k].forEach(voir));
  Object.values(R.jeux).forEach((x) => Object.values(x).flat().forEach(voir));
  relever(lire("electron/lib/favoris.cjs"), new RegExp(`return ${STR}`, "g")).forEach(voir);
  for (const l of Object.values(require("../electron/lib/boss.cjs").BOSS))
    l.forEach((b) => {
      voir(b.nom);
      voir(b.lieu[0]);
    });
  for (const j of Object.values(require("../electron/lib/rom.cjs").JEUX)) voir(j.nom);
  const D = require("../electron/lib/dossier.cjs");
  [...Object.values(D.CODES).flatMap((x) => Object.values(x)), ...D.TITRES.map((x) => x[1])].forEach(voir);
  require("../electron/lib/credits.json").forEach((x) => voir(x.role));
  ["mort", "run", "changement"].forEach(voir);
  return [...o];
}

const manquants = () => {
  const en = JSON.parse(lire("electron/lib/en.json"));
  return textes().filter((x) => !Object.hasOwn(en, x));
};

module.exports = { textes, manquants };

if (require.main === module)
  console.log(
    manquants()
      .map((x) => JSON.stringify(x))
      .join("\n"),
  );
