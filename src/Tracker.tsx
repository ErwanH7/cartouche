// La fiche à côté du jeu. Sa disposition, ses couleurs et ses pages de détails suivent Ironmon-Tracker (Besteon et ses contributeurs, licence MIT).
import { useEffect, useState, type ReactNode } from "react";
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
import { GENRES, IconeType, TYPES } from "./types";

type Regler = <K extends keyof Reglages>(k: K, v: Reglages[K]) => void;
type Moi = Fiche["moi"];
type Ennemi = NonNullable<Fiche["ennemi"]>;
type Page = { genre: "pokemon" } | { genre: "attaque"; attaque: Attaque } | { genre: "reglages" };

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
            <h3>{p.nom}</h3>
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

const Retour = ({ fermer }: { fermer: () => void }) => (
  <button className="retour" onClick={fermer}>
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

function PageReglages({
  reglages: g,
  regler,
  fermer,
}: {
  reglages: Reglages;
  regler: Regler;
  fermer: () => void;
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
      <Case
        nom={t("Montrer l'adversaire en combat")}
        valeur={g.trackerAdversaire}
        changer={(v) => regler("trackerAdversaire", v)}
      />
      <Case
        nom={t("Efficacité des attaques")}
        valeur={g.trackerEffets}
        changer={(v) => regler("trackerEffets", v)}
      />
      <Case
        nom={t("Icônes physique et spéciale")}
        valeur={g.trackerIcones}
        changer={(v) => regler("trackerIcones", v)}
      />
      <Case
        nom={t("Attaques à la couleur du type")}
        valeur={g.trackerCouleurs}
        changer={(v) => regler("trackerCouleurs", v)}
      />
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
      <Retour fermer={fermer} />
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

export function Tracker({ f, etat, regler }: { f: Fiche | null; etat: Etat; regler: Regler }) {
  const { reglages, session, tirage } = etat;
  const r = etat.runs.find((x) => x.id === session?.run);
  const [page, setPage] = useState<Page | null>(null);
  const [echange, setEchange] = useState(false);
  const adversaire = f?.ennemi?.espece;
  // Un nouvel adversaire ferme la page ouverte et remet la vue habituelle.
  useEffect(() => {
    setPage((p) => (p?.genre === "reglages" ? p : null));
    setEchange(false);
  }, [adversaire]);

  const moi = !f?.ennemi || reglages.trackerAdversaire === echange;
  const p = f && (moi ? f.moi : f.ennemi!);
  const fermer = () => setPage(null);
  return (
    <div className={"tracker th-" + reglages.trackerTheme} ref={(d) => cadrer(d)}>
      {page?.genre === "reglages" ? (
        <PageReglages reglages={reglages} regler={regler} fermer={fermer} />
      ) : !f || !p ? (
        <>
          <div className="cadre identite">
            <div className="infos">
              <h3>{`IronMon ${IRONMON[r?.options?.ironmon as string]}`}</h3>
            </div>
            <Roue ouvrir={() => setPage({ genre: "reglages" })} />
          </div>
          {tirage && <Starter x={tirage} />}
        </>
      ) : page?.genre === "pokemon" ? (
        <PagePokemon f={f} p={p} reglages={reglages} fermer={fermer} />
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
      <p className={"cadre pied" + (page || !f ? "" : " soude")}>
        <Chrono temps={session?.temps ?? 0} />
        <span>{r?.numero && r.options ? t`Tentative ${r.numero}` : r?.nom}</span>
        <span>{t`${r?.morts ?? 0} K.O.`}</span>
        {r?.limite?.nom && <span>{t`Niveau max ${r.limite.niveau}`}</span>}
      </p>
    </div>
  );
}
