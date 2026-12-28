// La fiche affichée à côté du jeu : relie ce qui est lu en mémoire aux données du jeu (types, attaques, évolutions).
// De l'adversaire, elle ne montre que ce qu'un joueur peut savoir : espèce, niveau, types, et les attaques déjà utilisées.
const { langue, t } = require("./langue.cjs");
const { decrire: decrireBadges } = require("./badges.cjs");
const { compter } = require("./objets.cjs");
const { alerte } = require("./interdits.cjs");
const { generation } = require("./familles.cjs");

const TYPES = [
  "NORMAL",
  "FIRE",
  "WATER",
  "ELECTRIC",
  "GRASS",
  "ICE",
  "FIGHTING",
  "POISON",
  "GROUND",
  "FLYING",
  "PSYCHIC",
  "BUG",
  "ROCK",
  "GHOST",
  "DRAGON",
  "DARK",
  "STEEL",
  "FAIRY",
];

/** Efficacité depuis la génération 6. Une ligne par type d'attaque, dans l'ordre de TYPES : 1 normal, 2 double, 5 moitié, 0 nul. */
const TABLE = [
  "111111111111501151",
  "155122111112515121",
  "121151112111215111",
  "112551110211115111",
  "152151152515215151",
  "155125112211112151",
  "211112151555205225",
  "111121155111551102",
  "121251121015211121",
  "111521211112511151",
  "111111221151111051",
  "152121551521151255",
  "121112515212111151",
  "011111111121121511",
  "111111111111112150",
  "111111511121121515",
  "155512111111211152",
  "151111251111112251",
];

const efficacite = (attaque, defense) =>
  defense.reduce(
    (n, d) => n * { 0: 0, 1: 1, 2: 2, 5: 0.5 }[TABLE[TYPES.indexOf(attaque)]?.[TYPES.indexOf(d)] ?? 1],
    1,
  );

const total = (s) => s.reduce((a, b) => a + b, 0);
/** Avant la génération 6, l'Acier résistait aussi au Spectre et aux Ténèbres. Les réglages d'IronMon mettent la table à jour. */
const ancienne = (famille, ironmon) => generation(famille) < 6 && (!ironmon || ironmon === "non");

const efficaciteDe = (vieux) => (a, d) =>
  efficacite(a, d) * (vieux && (a === "GHOST" || a === "DARK") && d.includes("STEEL") ? 0.5 : 1);

/** Nature : statistique montée puis baissée, dans l'ordre atk, def, vit, spa, spd du jeu ; rendu dans l'ordre de la fiche. */
function nature(n) {
  const o = [1, 2, 5, 3, 4];
  const h = o[Math.floor(n / 5)];
  const b = o[n % 5];
  return h === b ? null : { haut: h, bas: b };
}

/** Mémoire d'une partie : qui est au combat, et qui est déjà tombé. */
const nouvelle = () => ({ actifs: [0, 0], signes: [[], []], vus: new Set(), absent: 0, croises: new Set() });

/** Le jeu ne range pas « qui est sur le terrain » au même endroit : c'est le dernier dont les PV, les PP ou les statistiques ont bougé, et jamais un Pokémon K.O. */
function surLeTerrain(m, camp, liste) {
  // Sur DS, le jeu dit lui-même qui est sur le terrain.
  if (liste.actif !== undefined) return (m.actifs[camp] = liste.actif);
  const avant = m.signes[camp];
  const signes = liste.map((p) => JSON.stringify([p.pv, p.boosts, p.attaques]));
  if (avant.length === signes.length)
    signes.forEach((x, i) => {
      if (x !== avant[i]) m.actifs[camp] = i;
    });
  else m.actifs[camp] = 0;
  m.signes[camp] = signes;
  if (!liste[m.actifs[camp]]?.pv) {
    const debout = liste.flatMap((p, i) => (p.pv > 0 ? [i] : []));
    // L'adversaire n'envoie pas toujours le suivant de sa liste : on attend de le voir agir, sauf s'il n'en reste qu'un.
    if (debout.length === 1 || (camp === 0 && debout.length)) m.actifs[camp] = debout[0];
  }
  return m.actifs[camp];
}

/** Ce que la run sait de chaque espèce adverse : { fois, niveau, avant, attaques, marques }. Rend vrai si quelque chose a changé. */
function rencontrer(r, combat, m) {
  // Quelques lectures vides de suite : le combat est bien fini.
  if (!combat) {
    if (++m.absent > 2) m.croises.clear();
    return false;
  }
  m.absent = 0;
  const i = surLeTerrain(m, 1, combat.eux);
  const e = combat.eux[i];
  if (!e) return false;
  const f = (r[e.espece] ??= {
    fois: 0,
    niveau: null,
    avant: null,
    attaques: [],
    marques: [0, 0, 0, 0, 0, 0],
  });
  let change = false;
  if (!m.croises.has(i + ":" + e.espece)) {
    m.croises.add(i + ":" + e.espece);
    if (!e.pid || e.pid !== f.pid || e.niveau !== f.niveau) {
      f.fois++;
      f.avant = f.niveau;
      f.niveau = e.niveau;
      f.pid = e.pid;
    }
    f.debut = [...f.attaques];
    change = true;
  }
  for (const a of e.attaques)
    if (a.pp < a.ppMax && !f.attaques.includes(a.id)) {
      f.attaques.unshift(a.id);
      change = true;
    }
  return change;
}

/** La dernière attaque reçue et ce qu'elle a fait perdre. Une perte sans attaque (poison, météo) ne compte pas. */
function noterCoup(combat, donnees, m) {
  if (!combat) {
    m.coup = null;
    m.suite = null;
    return;
  }
  const i = surLeTerrain(m, 0, combat.moi);
  const j = surLeTerrain(m, 1, combat.eux);
  const e = combat.eux[j];
  const pv = combat.moi[i]?.pv;
  const pp = Object.fromEntries((e?.attaques ?? []).map((a) => [a.id, a.pp]));
  const avant = m.suite;
  const suite = { i, j, pv, pp, lancee: null };
  if (avant && avant.i === i && avant.j === j) {
    const id = Object.keys(pp).find((x) => pp[x] < avant.pp[x]);
    suite.lancee = id && donnees.attaques[id]?.[3] !== "STATUS" ? id : id ? null : avant.lancee;
    if (pv < avant.pv && suite.lancee) {
      m.coup = { id: suite.lancee, degats: avant.pv - pv };
      suite.lancee = null;
    }
  } else if (avant && avant.i !== i) m.coup = null;
  m.suite = suite;
}

/** Vrai une seule fois par combat de dresseur, à la deuxième lecture d'accord. */
function contreDresseur(combat, sauvage, m) {
  m.dresseur = combat && !sauvage ? (m.dresseur ?? 0) + 1 : 0;
  return m.dresseur === 2;
}

/** Note les Pokémon sauvages vus à chaque endroit : { lieu: { espèce: [niveaux] } }. Rend vrai si quelque chose a changé. */
function noterLieu(lieux, nom, combat, sauvage, m) {
  // Au tout début d'un combat, le jeu peut encore montrer le dresseur du combat d'avant : on attend une deuxième lecture.
  m.sauvage = combat && sauvage ? (m.sauvage ?? 0) + 1 : 0;
  if (!nom || m.sauvage < 2) return false;
  const e = combat.eux[surLeTerrain(m, 1, combat.eux)];
  if (!e) return false;
  const niveaux = ((lieux[nom] ??= {})[e.espece] ??= []);
  if (niveaux.includes(e.niveau)) return false;
  niveaux.push(e.niveau);
  return true;
}

/** « donnees » : fiche.json de la run. « sur » : ces données décrivent bien cette run, et pas le jeu d'origine. */
function decrire(
  { equipe, combat, sac },
  donnees,
  sur,
  m,
  { objets, rencontres = {}, famille, ironmon, badges = null, lieu = null, lieux = {} } = {},
) {
  const l = langue() === "en" ? 1 : 0;
  const sp = (p) => donnees.especes[`${p.espece}-${p.forme ?? 0}`] ?? donnees.especes[p.espece];
  const nom = (p) => sp(p)?.n[l] ?? `n° ${p.espece}`;
  const effet = efficaciteDe(ancienne(famille, ironmon));
  const attaque = (a, contre) => {
    const d = donnees.attaques[a.id];
    return {
      nom: d?.[l] ?? "?",
      type: sur ? d?.[2] : null,
      genre: sur ? d?.[3] : null,
      puissance: sur ? (d?.[4] ?? 0) : 0,
      precision: sur ? (d?.[5] ?? 0) : 0,
      pp: a.pp,
      ppMax: a.ppMax ?? (d ? d[6] + Math.floor((d[6] * (a.plus ?? 0)) / 5) : a.pp),
      effet: sur && contre && d && d[3] !== "STATUS" ? effet(d[2], contre) : null,
    };
  };
  const image = (p) => `${p.espece}-${p.forme ?? 0}-${p.femelle ? 1 : 0}-${p.brillant ? 1 : 0}`;
  if (!combat) m.signes = [[], []];
  const i = combat
    ? surLeTerrain(m, 0, combat.moi)
    : Math.max(
        0,
        equipe.findIndex((p) => p.pv > 0 && !p.oeuf),
      );
  const p = equipe[i];
  if (!p) return null;
  const c = combat?.moi[i];
  const e = combat?.eux[surLeTerrain(m, 1, combat.eux)];
  const f = sp(p);
  const fe = e && sp(e);
  const apprend = (x, niveau) =>
    sur && x?.a
      ? {
          apprises: [x.a.filter((a) => a[0] <= niveau).length, x.a.length],
          prochaine:
            x.a
              .map((a) => a[0])
              .filter((n) => n > niveau)
              .sort((a, b) => a - b)[0] ?? null,
        }
      : { apprises: null, prochaine: null };
  const niveauxDe = (x) => (sur ? [...new Set((x?.a ?? []).map((a) => a[0]))].filter((n) => n > 1) : []);
  /** Les types qui font plus ou moins mal que la normale, du pire au plus inoffensif. */
  const defensesDe = (x) =>
    sur && x
      ? TYPES.filter((a) => a !== "FAIRY" || generation(famille) >= 6 || !ancienne(famille, ironmon))
          .map((a) => [a, effet(a, x.t)])
          .filter((d) => d[1] !== 1)
          .sort((a, b) => b[1] - a[1])
      : [];
  const evolue = (x) => (sur ? (x?.e ?? []).map(String).slice(0, 2) : []);
  const pvMax = c?.pvMax ?? p.stats[0];
  const objet = c?.objet ?? p.objet;
  const vu = e && rencontres[e.espece];
  // Attaques de l'adversaire : celles de ce combat, puis celles vues lors des rencontres passées.
  const servies = e ? e.attaques.filter((a) => a.pp < a.ppMax) : [];
  const anciennes = (vu?.debut ?? [])
    .filter((id) => !servies.some((a) => a.id === id))
    .slice(0, 4 - servies.length);
  const sexe = (x) => (x.femelle === undefined || x.sansSexe ? null : x.femelle ? "♀" : "♂");
  return {
    badges: badges && decrireBadges(famille, badges).map((b) => ({ ...b, nom: b.nom && t(b.nom) })),
    lieu: lieu && {
      nom: lieu[l],
      vus: Object.entries(lieux[lieu[0]] ?? {}).map(([espece, niveaux]) => ({
        image: `${espece}-0-0-0`,
        nom: nom({ espece }),
        niveaux: [Math.min(...niveaux), Math.max(...niveaux)],
      })),
    },
    coup: m.coup ? { nom: donnees.attaques[m.coup.id]?.[l] ?? "?", degats: m.coup.degats } : null,
    equipe: equipe
      .filter((x) => !x.oeuf)
      .map((x) => {
        const k = equipe.indexOf(x);
        return {
          image: image(x),
          nom: nom(x),
          niveau: combat?.moi[k]?.niveau ?? x.niveau,
          pv: combat?.moi[k]?.pv ?? x.pv,
          pvMax: combat?.moi[k]?.pvMax ?? x.stats[0],
          actif: k === i,
        };
      }),
    moi: {
      sexe: sexe(p),
      image: image(p),
      nom: nom(p),
      niveau: c?.niveau ?? p.niveau,
      pv: c?.pv ?? p.pv,
      pvMax,
      types: sur ? (f?.t ?? []) : [],
      talent: donnees.talents[c?.talent ?? p.talent]?.[l] ?? "",
      stats: [pvMax, ...p.stats.slice(1)],
      base: sur && f ? f.s : null,
      total: sur && f ? total(f.s) : null,
      nature: nature(p.nature),
      boosts: c?.boosts ?? null,
      attaques: (c?.attaques ?? p.attaques).map((a) => attaque(a, fe?.t)),
      evolution: evolue(f),
      niveaux: niveauxDe(f),
      defenses: defensesDe(f),
      ...apprend(f, c?.niveau ?? p.niveau),
      alerte:
        sur && f
          ? alerte({
              famille,
              niveau: ironmon,
              talent: c?.talent ?? p.talent,
              nomTalent: donnees.talents[c?.talent ?? p.talent]?.[l] ?? "",
              total: total(f.s),
              evolue: !!f.e?.length,
            })
          : null,
      objet: objet ? (objets?.objets[objet]?.[l] ?? null) : null,
      natureNom: objets?.natures[p.nature]?.[l] ?? null,
      soins: sac && objets ? compter(sac, objets.soins, pvMax) : null,
    },
    ennemi: e
      ? {
          image: image(e),
          nom: nom(e),
          niveau: e.niveau,
          types: sur ? (fe?.t ?? []) : [],
          total: sur && fe ? total(fe.s) : null,
          boosts: e.boosts,
          espece: e.espece,
          evolution: evolue(fe),
          niveaux: niveauxDe(fe),
          defenses: defensesDe(fe),
          equipe: combat.eux.map((x) => x.pv > 0),
          vues: (vu?.attaques ?? []).map((id) => donnees.attaques[id]?.[l]).filter(Boolean),
          ...apprend(fe, e.niveau),
          fois: vu?.fois ?? 1,
          avant: vu?.avant ?? null,
          sexe: sexe(e),
          note: vu?.note ?? "",
          marques: vu?.marques ?? [0, 0, 0, 0, 0, 0],
          attaques: [
            ...servies.map((a) => ({ ...attaque(a, sur ? f?.t : null), ancienne: false })),
            ...anciennes.map((id) => {
              const d = donnees.attaques[id];
              return {
                ...attaque({ id, pp: d?.[6] ?? 0, ppMax: d?.[6] ?? 0 }, sur ? f?.t : null),
                ancienne: true,
              };
            }),
          ],
        }
      : null,
  };
}

const nomDe = (p, donnees) =>
  (donnees.especes[`${p.espece}-${p.forme ?? 0}`] ?? donnees.especes[p.espece])?.n[
    langue() === "en" ? 1 : 0
  ] ?? "";

/** Les Pokémon tombés depuis le dernier passage, une seule fois chacun. « deja » : ceux déjà comptés dans la run. */
function tombes({ equipe, combat }, m, deja) {
  const r = [];
  equipe.forEach((p, i) => {
    if (p.oeuf) return;
    const pv = combat?.moi[i]?.pv ?? p.pv;
    if (pv > 0) m.vus.add(p.pid);
    else if (m.vus.has(p.pid) && !deja.includes(p.pid)) {
      m.vus.delete(p.pid);
      r.push(p);
    }
  });
  return r;
}

/** Vrai quand toute l'équipe retrouve d'un coup tous ses PV et tous ses PP, hors combat : un Centre Pokémon, ou quelqu'un qui soigne pareil. Une Potion ne rend pas les PP. */
function soigne({ equipe, combat }, donnees, m) {
  if (combat) return false; // l'équipe n'est remise à jour qu'à la fin du combat
  const l = equipe.filter((p) => !p.oeuf);
  const pp = (a) => {
    const d = donnees.attaques[a.id];
    return d ? d[6] + Math.floor((d[6] * a.plus) / 5) : a.pp;
  };
  const plein = l.length > 0 && l.every((p) => p.pv === p.stats[0] && p.attaques.every((a) => a.pp >= pp(a)));
  const manque = l.some((p) => p.attaques.some((a) => a.pp < pp(a)));
  const qui = JSON.stringify(l.map((p) => [p.pid, p.attaques.map((a) => [a.id, a.plus])]));
  const oui = plein && !!m.sante?.manque && m.sante.qui === qui;
  m.sante = { manque, qui };
  return oui;
}

const fini = ({ equipe, combat }) => {
  const l = equipe.filter((p) => !p.oeuf);
  return l.length > 0 && l.every((p) => (combat?.moi[equipe.indexOf(p)]?.pv ?? p.pv) === 0);
};

module.exports = {
  TYPES,
  TABLE,
  efficacite,
  efficaciteDe,
  ancienne,
  nature,
  nouvelle,
  rencontrer,
  noterCoup,
  contreDresseur,
  noterLieu,
  decrire,
  nomDe,
  tombes,
  soigne,
  fini,
};
