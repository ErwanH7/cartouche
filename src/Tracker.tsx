// La fiche à côté du jeu. Sa disposition, ses couleurs et ses pages de détails suivent Ironmon-Tracker (Besteon et ses contributeurs, licence MIT).
import { useEffect, useRef, useState, type ReactNode } from "react";
import { IRONMON } from "../electron/lib/catalogue.cjs";
import { t } from "../electron/lib/langue.cjs";
import {
  agir,
  chrono,
  type Attaque,
  type Etat,
  type Fiche,
  type Reglages,
  type Run,
  type Tirage,
} from "./pont";
import { chercher, type Espece } from "./Favoris";
import { combien, refus } from "../electron/lib/favoris.cjs";
import { GENRES, IconeType, TYPES } from "./types";

type Regler = <K extends keyof Reglages>(k: K, v: Reglages[K]) => void;
type Moi = Fiche["moi"];
type Ennemi = NonNullable<Fiche["ennemi"]>;
type Page =
  | { genre: "pokemon" }
  | { genre: "attaque"; attaque: Attaque }
  | { genre: "reglages" }
  | { genre: "favoris" }
  | { genre: "lieu" }
  | { genre: "note"; espece: number; nom: string; texte: string };

const STATS = ["PV", "ATQ", "DÉF", "ASP", "DSP", "VIT"];
const PLACES = ["à gauche", "au milieu", "à droite"];
const MARQUES = ["", "+", "–", "="];
const NOMS_MARQUES = ["Sans note", "Forte", "Faible", "Moyenne"];
const RIEN = "—";

/** Les icônes d'Ironmon-Tracker, pixel par pixel. */
const DESSINS: Record<string, string[]> = {
  roue: ["00011000", "01111110", "01111110", "11100111", "11100111", "01111110", "01111110", "00011000"],
  PHYSICAL: ["1001001", "0101010", "0011100", "1111111", "0011100", "0101010", "1001001"],
  SPECIAL: ["0011100", "0100010", "1001001", "1010101", "1001001", "0100010", "0011100"],
  coeur: [
    "00110001100",
    "01221012210",
    "12332122221",
    "12322222221",
    "12222222221",
    "01222222210",
    "00122222100",
    "00012221000",
    "00001210000",
    "00000100000",
  ],
};

function Pixels({ n, texte }: { n: string; texte?: string }) {
  const d = DESSINS[n];
  return (
    <svg
      className={"pixels px-" + n.toLowerCase()}
      viewBox={`0 0 ${d[0].length} ${d.length}`}
      shapeRendering="crispEdges"
      role={texte ? "img" : undefined}
      aria-label={texte}
      aria-hidden={!texte}
    >
      {d.flatMap((l, y) =>
        [...l].map(
          (c, x) => c !== "0" && <path key={x + "," + y} className={"p" + c} d={`M${x} ${y}h1v1h-1z`} />,
        ),
      )}
    </svg>
  );
}

/** Le Pokémon, en 3D ou en petit dessin. L'ancien reste affiché jusqu'à ce que le nouveau soit prêt. */
function Modele({ jeu, nom, texte, style }: { jeu: string; nom: string; texte: string; style: string }) {
  const src = `etat://modele/${jeu}/${nom}${style === "2d" ? "-2d" : ""}`;
  const [vu, setVu] = useState<{ src: string; petit: boolean } | null>(null);
  useEffect(() => {
    let la = true;
    const i = new Image();
    // Un dessin de la console se reconnaît à sa taille : il s'agrandit sans flou.
    i.onload = () => la && setVu({ src, petit: i.naturalWidth <= 128 });
    i.onerror = () => la && setVu(null);
    i.src = src;
    return () => {
      la = false;
    };
  }, [src]);
  return (
    <span className="modele">
      {vu && <img src={vu.src} alt={texte} className={vu.petit ? "dessin" : undefined} />}
    </span>
  );
}

const Types = ({ l }: { l: string[] }) => (
  <span className="types">
    {l.map((x) => (
      <i key={x} className={"type t-" + x.toLowerCase()}>
        <IconeType n={x} />
        {t(TYPES[x] ?? x)}
      </i>
    ))}
  </span>
);

/** De un à trois chevrons, vers le haut ou vers le bas. Au-delà de trois crans, ils changent de couleur. */
function Chevrons({ n, texte }: { n: number; texte: string }) {
  if (!n) return null;
  const nombre = Math.min(3, Math.abs(n));
  return (
    <svg
      className={`chevrons ${n > 0 ? "plus" : "moins"}${Math.abs(n) > 3 ? " intense" : ""}`}
      viewBox="0 0 10 14"
      role="img"
      aria-label={texte}
    >
      {Array.from({ length: nombre }, (_, i) => {
        const y = 7 + (i - (nombre - 1) / 2) * 4;
        return (
          <path
            key={i}
            d={n > 0 ? `M1 ${y + 2} 5 ${y - 2} 9 ${y + 2}` : `M1 ${y - 2} 5 ${y + 2} 9 ${y - 2}`}
          />
        );
      })}
    </svg>
  );
}

function Efficacite({ effet }: { effet: number | null }) {
  if (effet === null || effet === 1) return null;
  if (effet === 0) return <b className="moins sans-effet">X</b>;
  return <Chevrons n={Math.round(Math.log2(effet))} texte={`×${effet}`} />;
}

/** « 16 » : le niveau où il évolue, en vert quand il y est. Sinon, il évolue autrement, ou plus du tout. */
function Evolution({ l, niveau }: { l: string[]; niveau: number }) {
  if (!l.length) return null;
  const n = Number(l[0]);
  const texte = n ? String(n) : t("autre");
  return (
    <>
      {" "}
      (<b className={n && niveau >= n ? "plus" : "moyen"}>{texte}</b>)
    </>
  );
}

function Statistiques({ moi, ennemi, enCombat }: { moi?: Moi; ennemi?: Ennemi; enCombat: boolean }) {
  const boosts = (enCombat && (moi ? moi.boosts : ennemi?.boosts)) || null;
  const precision = boosts?.[5] ?? 0;
  const esquive = boosts?.[6] ?? 0;
  return (
    <dl className="cadre stats">
      {STATS.map((nom, i) => {
        const couleur = moi?.nature?.haut === i ? "plus" : moi?.nature?.bas === i ? "moins" : undefined;
        const boost = i > 0 ? (boosts?.[i - 1] ?? 0) : 0;
        return (
          <div key={nom}>
            <dt className={couleur}>
              {t(nom)}
              {couleur && <sup>{couleur === "plus" ? "+" : "–"}</sup>}
            </dt>
            <dd>
              <Chevrons n={boost} texte={String(boost)} />
              {moi ? (
                <span className={couleur}>{moi.stats[i]}</span>
              ) : (
                <button
                  className={"note m" + ennemi!.marques[i]}
                  aria-label={`${t(nom)} : ${t(NOMS_MARQUES[ennemi!.marques[i]])}`}
                  onClick={() => agir("marquer", ennemi!.espece, i)}
                >
                  {MARQUES[ennemi!.marques[i]]}
                </button>
              )}
            </dd>
          </div>
        );
      })}
      {precision || esquive ? (
        <div className="total">
          <dt>
            {t("Préc.")} <Chevrons n={precision} texte={String(precision)} />
          </dt>
          <dd>
            {t("Esq.")} <Chevrons n={esquive} texte={String(esquive)} />
          </dd>
        </div>
      ) : (
        <div className="total">
          <dt>{t("Total")}</dt>
          <dd>{(moi ?? ennemi)?.total ?? RIEN}</dd>
        </div>
      )}
    </dl>
  );
}

function Attaques({
  p,
  reglages,
  ouvrir,
  proche,
}: {
  p: Moi | Ennemi;
  reglages: Reglages;
  ouvrir: (a: Attaque) => void;
  proche: boolean;
}) {
  const vides = Math.max(0, 4 - p.attaques.length);
  return (
    <table className="attaques">
      <thead>
        <tr>
          <th>
            {t("Attaques")} {p.apprises && `${p.apprises[0]}/${p.apprises[1]}`}
            {!!p.prochaine && (
              <>
                {" "}
                (<b className={proche ? "moyen" : undefined}>{p.prochaine}</b>)
              </>
            )}
          </th>
          <th>{t("PP")}</th>
          <th>{t("Puiss.")}</th>
          <th>{t("Préc.")}</th>
        </tr>
      </thead>
      <tbody className="cadre">
        {p.attaques.map((a, i) => {
          const stab = a.genre !== "STATUS" && !!a.type && p.types.includes(a.type);
          const couleur = reglages.trackerCouleurs && a.type ? " c-" + a.type.toLowerCase() : "";
          return (
            <tr key={i} className={!a.pp && !a.ancienne ? "vide-pp" : undefined}>
              <td>
                <button className={"attaque" + couleur} onClick={() => ouvrir(a)}>
                  {reglages.trackerIcones &&
                    (a.genre && a.genre !== "STATUS" ? (
                      <Pixels n={a.genre} texte={t(GENRES[a.genre])} />
                    ) : (
                      <i className="sans-genre" />
                    ))}
                  <span>
                    {a.nom}
                    {a.ancienne && "*"}
                  </span>
                </button>
              </td>
              <td>{a.ancienne ? a.ppMax : a.pp}</td>
              <td>
                {reglages.trackerEffets && <Efficacite effet={a.effet} />}
                <span className={stab ? "plus" : undefined}>{a.puissance > 1 ? a.puissance : RIEN}</span>
              </td>
              <td>{a.precision > 0 && a.precision <= 100 ? a.precision : RIEN}</td>
            </tr>
          );
        })}
        {Array.from({ length: vides }, (_, i) => (
          <tr key={"vide" + i}>
            <td className="vide-attaque">{RIEN}</td>
            <td />
            <td />
            <td />
          </tr>
        ))}
      </tbody>
    </table>
  );
}

const Roue = ({ ouvrir }: { ouvrir: () => void }) => (
  <button className="roue" aria-label={t("Réglages du tracker")} onClick={ouvrir}>
    <Pixels n="roue" />
  </button>
);

/** Ce que rendraient les soins du sac et, en Survival, les passages au Centre qui restent. */
function Soins({ m, r, reglages }: { m: Moi; r?: Run; reglages: Reglages }) {
  const s = m.soins;
  const reste = r?.soins ? r.soins.max - r.soins.faits : 0;
  const combien = !s
    ? RIEN
    : reglages.trackerSoins === "pv"
      ? t`${s.pv} PV (${s.objets})`
      : t`${Math.round((100 * s.pv) / m.pvMax)} % PV (${s.objets})`;
  return (
    <div className="cadre sous">
      <div>
        <p>{r?.soins ? t("Soins :") : t("Soins dans le sac :")}</p>
        <p>{combien}</p>
      </div>
      {r?.soins && (
        <div className="centre">
          <Pixels n="coeur" texte={t("Centre")} />
          <p>
            <span>
              <button
                className="plus"
                aria-label={t("Un soin de plus")}
                onClick={() => agir("soins", r.id, -1)}
              >
                +
              </button>
              <button
                className="moins"
                aria-label={t("Un soin de moins")}
                onClick={() => agir("soins", r.id, 1)}
              >
                –
              </button>
            </span>
            <b className={reste <= 0 ? "moins" : undefined}>{reste}</b>
          </p>
        </div>
      )}
    </div>
  );
}

/** Une boule par Pokémon du dresseur, vide quand il est K.O. */
const Equipe = ({ l }: { l: boolean[] }) =>
  l.length < 2 ? null : (
    <span
      className="boules"
      role="img"
      aria-label={t`${l.filter(Boolean).length} sur ${l.length} encore debout`}
    >
      {l.map((debout, i) => (
        <i key={i} className={debout ? undefined : "ko"} />
      ))}
    </span>
  );

function Principal({
  f,
  r,
  moi,
  reglages,
  ouvrir,
  echanger,
}: {
  f: Fiche;
  r?: Run;
  moi: boolean;
  reglages: Reglages;
  ouvrir: (p: Page) => void;
  echanger: () => void;
}) {
  const m = f.moi;
  const e = f.ennemi;
  const p = moi || !e ? m : e;
  const part = m.pv / m.pvMax;
  return (
    <>
      <div className="haut">
        <div className="cadre identite">
          <button
            className="portrait"
            aria-label={t`Détails de ${p.nom}`}
            onClick={() => ouvrir({ genre: "pokemon" })}
          >
            <Modele jeu={f.jeu} nom={p.image} texte="" style={reglages.images} />
            <Types l={p.types} />
          </button>
          <div className="infos">
            <h3>
              {p.nom} {reglages.trackerSexe && p.sexe}
            </h3>
            {p === m ? (
              <>
                <p>
                  {t("PV")}{" "}
                  <b className={part <= 0.2 ? "moins" : part <= 0.5 ? "moyen" : undefined}>
                    {m.pv}/{m.pvMax}
                  </b>
                </p>
                <p>
                  {t`N. ${m.niveau}`}
                  <Evolution l={m.evolution} niveau={m.niveau} />
                </p>
                <p className="moyen">{m.objet ?? RIEN}</p>
                <p className={m.alerte ? "moins" : "moyen"}>{m.talent}</p>
              </>
            ) : (
              <>
                <p>
                  {t`N. ${e!.niveau}`}
                  <Evolution l={e!.evolution} niveau={e!.niveau} />
                </p>
                <p className="moyen">
                  {e!.avant ? t`Dernière fois N. ${e!.avant}` : t("Nouvelle rencontre")}
                </p>
              </>
            )}
          </div>
          <Roue ouvrir={() => ouvrir({ genre: "reglages" })} />
          {e && (
            <button className="echanger" aria-label={t("Voir l'autre Pokémon")} onClick={echanger}>
              ⇄
            </button>
          )}
        </div>
        {p === m ? (
          <Soins m={m} r={r} reglages={reglages} />
        ) : (
          <div className="cadre sous">
            <div>
              <p>{t`Déjà vu : ${e!.fois}`}</p>
              <Equipe l={e!.equipe} />
            </div>
          </div>
        )}
        <Statistiques moi={p === m ? m : undefined} ennemi={p === m ? undefined : e!} enCombat={!!e} />
      </div>
      {p === m && m.alerte && (
        <p className="alerte" role="alert">
          {m.alerte}
        </p>
      )}
      <Attaques
        p={p}
        reglages={reglages}
        ouvrir={(attaque) => ouvrir({ genre: "attaque", attaque })}
        proche={p === m && !!m.prochaine && m.niveau + 1 >= m.prochaine}
      />
    </>
  );
}

/** Le lieu, les badges, la note sur l'adversaire et la dernière attaque reçue, chacun son tour. Un clic passe au suivant. */
function Barre({
  f,
  moi,
  reglages,
  ecrire,
  situer,
}: {
  f: Fiche;
  moi: boolean;
  reglages: Reglages;
  ecrire: (e: Ennemi) => void;
  situer: () => void;
}) {
  const [tour, setTour] = useState(0);
  const e = moi ? null : f.ennemi;
  const l: ReactNode[] = [];
  const suivant = () => setTour((n) => n + 1);
  if (f.coup && f.ennemi && reglages.trackerCoup)
    l.push(
      <button key="coup" onClick={suivant} className={f.coup.degats >= f.moi.pv ? "moins" : undefined}>
        {t`${f.coup.nom} : ${f.coup.degats} dégâts`}
      </button>,
    );
  if (e && reglages.trackerNote)
    l.push(
      <button key="note" onClick={() => ecrire(e)} className={e.note ? undefined : "vide"}>
        {e.note || t("Laisser une note")}
      </button>,
    );
  if (f.lieu && moi && reglages.trackerLieu)
    l.push(
      <button key="lieu" onClick={situer} className="lieu">
        <span>{f.lieu.nom}</span>
        {!!f.lieu.vus.length && <span className="moyen">{t`Vus : ${f.lieu.vus.length}`}</span>}
      </button>,
    );
  if (f.badges && reglages.trackerBadges)
    l.push(
      <button key="badges" onClick={suivant} className="badges">
        {f.badges.map((b, i) => (
          <span
            key={i}
            className={b.pris ? undefined : "manque"}
            title={b.nom ?? undefined}
            role="img"
            aria-label={`${b.nom ?? t(TYPES[b.type])} : ${b.pris ? t("gagné") : t("pas encore")}`}
          >
            <IconeType n={b.type} />
          </span>
        ))}
      </button>,
    );
  const nombre = l.length;
  useEffect(() => {
    if (nombre < 2) return;
    const m = setInterval(suivant, 6000);
    return () => clearInterval(m);
  }, [nombre, tour]);
  // Une attaque reçue passe devant tout de suite.
  useEffect(() => setTour(0), [f.coup?.nom, f.coup?.degats]);
  return nombre ? <div className="cadre barre-t">{l[tour % nombre]}</div> : null;
}

/** Toute l'équipe en petit, avec les niveaux. */
const MonEquipe = ({ f, style }: { f: Fiche; style: string }) => (
  <div className="cadre equipe-t">
    {f.equipe.map((x, i) => (
      <span key={i} className={x.pv ? (x.actif ? "actif" : undefined) : "ko"} title={x.nom}>
        <Modele jeu={f.jeu} nom={x.image} texte={x.nom} style={style} />
        {x.niveau}
      </span>
    ))}
  </div>
);

/** Garde le clavier pour la page tant qu'elle est ouverte. */
function useClavier() {
  useEffect(() => {
    agir("saisir", true);
    return () => {
      agir("saisir", false);
    };
  }, []);
}

function PageNote({
  espece,
  nom,
  texte,
  fermer,
}: {
  espece: number;
  nom: string;
  texte: string;
  fermer: () => void;
}) {
  const [v, setV] = useState(texte);
  useClavier();
  const garder = () => {
    agir("noter", espece, v);
    fermer();
  };
  return (
    <div className="cadre page-t">
      <h3>{t`Note sur ${nom}`}</h3>
      <input
        type="text"
        maxLength={80}
        aria-label={t("Note")}
        value={v}
        autoFocus
        onChange={(e) => setV(e.target.value)}
        onKeyDown={(e) => {
          if (e.key !== "Enter") return;
          e.stopPropagation();
          garder();
        }}
      />
      <div className="boutons-t">
        <Retour fermer={fermer} />
        <button className="retour" onClick={garder}>
          {t("Garder")}
        </button>
      </div>
    </div>
  );
}

/** La liste des Pokémon ne change pas pendant une partie : une seule lecture suffit. */
let toutes: { jeu: string; l: Espece[] } | null = null;

function useEspeces() {
  const [x, setX] = useState(toutes);
  useEffect(() => {
    if (!toutes)
      agir("especes").then((r) => {
        if (r?.l) setX((toutes = r));
      });
  }, []);
  return x;
}

const famille = (etat: Etat) => {
  const run = etat.runs.find((x) => x.id === etat.session?.run);
  return { run, famille: etat.jeux.find((j) => j.cle === run?.jeu)?.famille ?? "usum" };
};

/** Sur l'écran de départ, comme dans Ironmon-Tracker : un clic les change. */
function MesFavoris({ etat, ouvrir }: { etat: Etat; ouvrir: () => void }) {
  const tout = useEspeces();
  const l = etat.reglages.favoris.slice(0, combien(famille(etat).famille));
  return (
    <button className="cadre favoris-t" onClick={ouvrir}>
      {t("Mes favoris")}
      <span>
        {tout && l.map((n) => <Modele key={n} jeu={tout.jeu} nom={`${n}-0-0-0`} texte="" style="3d" />)}
        {!l.length && <i>+</i>}
      </span>
    </button>
  );
}

function PageFavoris({ etat, fermer }: { etat: Etat; fermer: () => void }) {
  const tout = useEspeces();
  const [v, setV] = useState("");
  const champ = useRef<HTMLInputElement>(null);
  useClavier();
  const x = famille(etat);
  const niveau = String(x.run?.options?.ironmon);
  const choisis = etat.reglages.favoris;
  const max = combien(x.famille);
  const par = new Map(tout?.l.map((e) => [e.id, e]));
  const legendaire = choisis.some((n) => par.get(n)?.legendaire);
  const poser = (l: number[]) => {
    agir("reglerFavoris", l);
    setV("");
    champ.current?.focus();
  };
  return (
    <div className="cadre page-t">
      <h3>{t`Mes favoris (${Math.min(choisis.length, max)} sur ${max})`}</h3>
      {choisis.map((n, i) => {
        const e = par.get(n);
        const non = e && refus(x.famille, niveau, i, e);
        return (
          e && (
            <p className="detail" key={n}>
              <b>{e.nom}</b>
              {non && <span className="moins">{t(non)}</span>}
              <button
                aria-label={t`Retirer ${e.nom} des favoris`}
                onClick={() => poser(choisis.filter((y) => y !== n))}
              >
                ×
              </button>
            </p>
          )
        );
      })}
      {choisis.length < max && (
        <input
          ref={champ}
          type="text"
          aria-label={t("Chercher un Pokémon")}
          placeholder={t("Chercher un Pokémon")}
          value={v}
          spellCheck={false}
          autoFocus
          onChange={(e) => setV(e.target.value)}
        />
      )}
      {tout && choisis.length < max && (
        <div className="trouves-t">
          {chercher(tout.l, v, choisis).map((e) => (
            <button
              key={e.id}
              disabled={e.legendaire && legendaire}
              onClick={() => poser([...choisis, e.id])}
            >
              {e.nom}
            </button>
          ))}
        </div>
      )}
      <Retour fermer={fermer} />
    </div>
  );
}

const Retour = ({ fermer }: { fermer: () => void }) => (
  <button className="retour" data-retour onClick={fermer}>
    {t("Retour")}
  </button>
);

const Ligne = ({ nom, children }: { nom: string; children: ReactNode }) => (
  <p className="detail">
    <span>{nom}</span>
    <b>{children}</b>
  </p>
);

const MULTIPLES: [number, string][] = [
  [4, "×4"],
  [2, "×2"],
  [0.5, "×½"],
  [0.25, "×¼"],
  [0, "×0"],
];

/** Faiblesses, résistances et niveaux où il apprend une attaque. */
function PagePokemon({
  f,
  p,
  reglages,
  fermer,
}: {
  f: Fiche;
  p: Moi | Ennemi;
  reglages: Reglages;
  fermer: () => void;
}) {
  const evolue = p.evolution.map((x) => (Number(x) ? t`au niveau ${x}` : t("autrement")));
  return (
    <div className="cadre page-t">
      <div className="entete">
        <div>
          <h3>{p.nom}</h3>
          <Ligne nom={t("Total")}>{p.total ?? RIEN}</Ligne>
          <Ligne nom={t("Évolue")}>{evolue[0] ?? RIEN}</Ligne>
          {"natureNom" in p && (
            <>
              <Ligne nom={t("Nature")}>{p.natureNom ?? RIEN}</Ligne>
              {p.soins && <Ligne nom={t("Contre les statuts")}>{p.soins.etats}</Ligne>}
            </>
          )}
        </div>
        <div className="portrait">
          <Modele jeu={f.jeu} nom={p.image} texte="" style={reglages.images} />
          <Types l={p.types} />
        </div>
      </div>
      {!!p.niveaux.length && (
        <>
          <h4>{t("Apprend une attaque au niveau")}</h4>
          <p className="niveaux">
            {p.niveaux.map((n, i) => (
              <i key={i} className={n <= p.niveau ? "moins" : undefined}>
                {n}
              </i>
            ))}
          </p>
        </>
      )}
      {!!p.types.length && (
        <>
          <h4>{t("Dégâts reçus")}</h4>
          {MULTIPLES.map(([v, texte]) => {
            const l = p.defenses.filter((d) => d[1] === v);
            return l.length ? (
              <div className="defense" key={v}>
                <b>{texte}</b>
                <Types l={l.map((d) => d[0])} />
              </div>
            ) : null;
          })}
        </>
      )}
      {"vues" in p && !!p.vues.length && (
        <>
          <h4>{t("Attaques déjà vues")}</h4>
          <p>{p.vues.join(", ")}</p>
        </>
      )}
      <Retour fermer={fermer} />
    </div>
  );
}

/** Les Pokémon sauvages déjà vus à cet endroit pendant la run. */
function PageLieu({ f, style, fermer }: { f: Fiche; style: string; fermer: () => void }) {
  return (
    <div className="cadre page-t">
      <h3>{f.lieu!.nom}</h3>
      {!f.lieu!.vus.length && <p>{t("Aucun Pokémon sauvage vu ici.")}</p>}
      <div className="vus-t">
        {f.lieu!.vus.map((x) => (
          <p key={x.image}>
            <Modele jeu={f.jeu} nom={x.image} texte="" style={style} />
            <span>{x.nom}</span>
            <b>{t`N. ${[...new Set(x.niveaux)].join("–")}`}</b>
          </p>
        ))}
      </div>
      <Retour fermer={fermer} />
    </div>
  );
}

function PageAttaque({ a, stab, fermer }: { a: Attaque; stab: boolean; fermer: () => void }) {
  return (
    <div className="cadre page-t">
      <div className="entete">
        <h3>{a.nom}</h3>
        {a.type && <Types l={[a.type]} />}
      </div>
      <Ligne nom={t("Catégorie")}>
        {a.genre ? t(GENRES[a.genre]) : RIEN} {a.genre && a.genre !== "STATUS" && <Pixels n={a.genre} />}
      </Ligne>
      <Ligne nom={t("PP")}>{a.ppMax}</Ligne>
      <Ligne nom={t("Puissance")}>
        {a.puissance > 1 ? a.puissance : RIEN}
        {stab && a.puissance > 1 && (
          <span className="plus"> {t`${Math.round(a.puissance * 1.5)} avec son type`}</span>
        )}
      </Ligne>
      <Ligne nom={t("Précision")}>{a.precision > 0 && a.precision <= 100 ? `${a.precision} %` : RIEN}</Ligne>
      {a.effet !== null && <Ligne nom={t("Contre l'autre Pokémon")}>{`×${a.effet}`}</Ligne>}
      <Retour fermer={fermer} />
    </div>
  );
}

const Case = ({ nom, valeur, changer }: { nom: string; valeur: boolean; changer: (v: boolean) => void }) => (
  <button className="case-t" role="checkbox" aria-checked={valeur} onClick={() => changer(!valeur)}>
    <i>{valeur && "✓"}</i>
    {nom}
  </button>
);

export const THEMES: [Reglages["trackerTheme"], string][] = [
  ["classique", "Classique"],
  ["violet", "Violet"],
  ["clair", "Clair"],
];

type Oui = { [K in keyof Reglages]: Reglages[K] extends boolean ? K : never }[keyof Reglages];

const CASES: [string, [Oui, string][]][] = [
  [
    "Affichage",
    [
      ["trackerAdversaire", "Montrer l'adversaire en combat"],
      ["trackerTypes", "Types de l'adversaire"],
      ["trackerEffets", "Efficacité des attaques"],
      ["trackerIcones", "Icônes physique et spéciale"],
      ["trackerCouleurs", "Attaques à la couleur du type"],
      ["trackerSexe", "Sexe du Pokémon"],
    ],
  ],
  [
    "En bas",
    [
      ["trackerLieu", "Lieu (jeux DS)"],
      ["trackerBadges", "Badges"],
      ["trackerNote", "Note sur l'adversaire"],
      ["trackerCoup", "Dernière attaque reçue"],
      ["trackerEquipe", "Mon équipe"],
      ["trackerTemps", "Chrono et tentative"],
    ],
  ],
];

function PageReglages({
  reglages: g,
  regler,
  fermer,
  favoris,
}: {
  reglages: Reglages;
  regler: Regler;
  fermer: () => void;
  favoris: () => void;
}) {
  return (
    <div className="cadre page-t">
      <h3>{t("Réglages du tracker")}</h3>
      <div className="themes-t" role="radiogroup" aria-label={t("Couleurs")}>
        {THEMES.map(([id, nom]) => (
          <button
            key={id}
            role="radio"
            aria-checked={g.trackerTheme === id}
            onClick={() => regler("trackerTheme", id)}
          >
            {t(nom)}
          </button>
        ))}
      </div>
      {CASES.map(([titre, l], i) => (
        <section key={titre}>
          <h4>{t(titre)}</h4>
          {l.map(([id, nom]) => (
            <Case key={id} nom={t(nom)} valeur={g[id]} changer={(v) => regler(id, v)} />
          ))}
          {i === 0 && (
            <>
              <Case
                nom={t("Soins en pourcentage")}
                valeur={g.trackerSoins === "pourcent"}
                changer={(v) => regler("trackerSoins", v ? "pourcent" : "pv")}
              />
              <Case
                nom={t("Pokémon en 3D")}
                valeur={g.images === "3d"}
                changer={(v) => regler("images", v ? "3d" : "2d")}
              />
            </>
          )}
        </section>
      ))}
      <div className="boutons-t">
        <button className="retour" onClick={favoris}>
          {t("Mes favoris")}
        </button>
        <Retour fermer={fermer} />
      </div>
    </div>
  );
}

/** Avant le premier Pokémon : la Ball à prendre d'après les règles, sans dire ce qu'elle contient. */
export function Starter({ x }: { x: Tirage }) {
  const place = x.favoris[0]?.place ?? x.hasard.place;
  return (
    <div className="cadre starter">
      <span className="boules grandes" aria-hidden="true">
        {PLACES.map((p, i) => (
          <i key={p} className={i === place ? "choisie" : "ko"} />
        ))}
      </span>
      {x.favoris.map((f) => (
        <p key={f.place}>{t`Favori : ${f.nom}, ${t(PLACES[f.place])}`}</p>
      ))}
      <p>
        {x.favoris.length
          ? t`Sinon : ${t(PLACES[x.hasard.place])}`
          : t`Starter : ${t(PLACES[x.hasard.place])}`}
      </p>
    </div>
  );
}

/** Le chrono avance ici seconde par seconde ; chaque nouvel état le remet à l'heure exacte. */
function Chrono({ temps }: { temps: number }) {
  const [plus, setPlus] = useState(0);
  useEffect(() => {
    const debut = Date.now();
    setPlus(0);
    const m = setInterval(() => setPlus(Date.now() - debut), 1000);
    return () => clearInterval(m);
  }, [temps]);
  return <span>{chrono(temps + plus)}</span>;
}

/** Réduit le texte juste ce qu'il faut quand la fiche dépasse sa place. */
function cadrer(d: HTMLDivElement | null) {
  if (!d) return;
  d.style.fontSize = "";
  for (let n = 97; n >= 60 && d.scrollHeight > d.clientHeight; n -= 3) d.style.fontSize = n + "%";
}

/** L'adversaire sans ses types : on ne les connaît pas, ni ce qui en découle. */
const sansTypes = (f: Fiche): Fiche => ({
  ...f,
  moi: { ...f.moi, attaques: f.moi.attaques.map((a) => ({ ...a, effet: null })) },
  ennemi: f.ennemi && { ...f.ennemi, types: [], defenses: [] },
});

export function Tracker({ f: lue, etat, regler }: { f: Fiche | null; etat: Etat; regler: Regler }) {
  const { reglages, session, tirage } = etat;
  const f = lue && !reglages.trackerTypes ? sansTypes(lue) : lue;
  const r = etat.runs.find((x) => x.id === session?.run);
  const [page, setPage] = useState<Page | null>(null);
  const [echange, setEchange] = useState(false);
  const adversaire = f?.ennemi?.espece;
  // Un nouvel adversaire ferme la page ouverte et remet la vue habituelle.
  useEffect(() => {
    setPage((p) => (p?.genre === "pokemon" || p?.genre === "attaque" || p?.genre === "lieu" ? null : p));
    setEchange(false);
  }, [adversaire]);

  const moi = !f?.ennemi || reglages.trackerAdversaire === echange;
  const p = f && (moi ? f.moi : f.ennemi!);
  const fermer = () => setPage(null);
  return (
    <div className={"tracker th-" + reglages.trackerTheme} ref={(d) => cadrer(d)}>
      {page?.genre === "reglages" ? (
        <PageReglages
          reglages={reglages}
          regler={regler}
          fermer={fermer}
          favoris={() => setPage({ genre: "favoris" })}
        />
      ) : page?.genre === "favoris" ? (
        <PageFavoris etat={etat} fermer={fermer} />
      ) : page?.genre === "note" ? (
        <PageNote {...page} fermer={fermer} />
      ) : !f || !p ? (
        <>
          <div className="cadre identite">
            <div className="infos">
              <h3>{`IronMon ${IRONMON[r?.options?.ironmon as string]}`}</h3>
            </div>
            <Roue ouvrir={() => setPage({ genre: "reglages" })} />
          </div>
          {tirage && <Starter x={tirage} />}
          <MesFavoris etat={etat} ouvrir={() => setPage({ genre: "favoris" })} />
        </>
      ) : page?.genre === "pokemon" ? (
        <PagePokemon f={f} p={p} reglages={reglages} fermer={fermer} />
      ) : page?.genre === "lieu" && f.lieu ? (
        <PageLieu f={f} style={reglages.images} fermer={fermer} />
      ) : page?.genre === "attaque" ? (
        <PageAttaque
          a={page.attaque}
          stab={page.attaque.genre !== "STATUS" && p.types.includes(page.attaque.type ?? "")}
          fermer={fermer}
        />
      ) : (
        <Principal
          f={f}
          r={r}
          moi={moi}
          reglages={reglages}
          ouvrir={setPage}
          echanger={() => setEchange(!echange)}
        />
      )}
      {f && p && !page && (
        <>
          <Barre
            f={f}
            moi={moi}
            reglages={reglages}
            situer={() => setPage({ genre: "lieu" })}
            ecrire={(e) => setPage({ genre: "note", espece: e.espece, nom: e.nom, texte: e.note })}
          />
          {reglages.trackerEquipe && f.equipe.length > 1 && <MonEquipe f={f} style={reglages.images} />}
        </>
      )}
      {reglages.trackerTemps && (
        <p className="pied">
          <Chrono temps={session?.temps ?? 0} />
          <span>{r?.numero && r.options ? t`Tentative ${r.numero}` : r?.nom}</span>
          <span>{t`${r?.morts ?? 0} K.O.`}</span>
          {r?.limite?.nom && <span>{t`Niveau max ${r.limite.niveau}`}</span>}
        </p>
      )}
    </div>
  );
}
