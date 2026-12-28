// Pendant une partie : la fiche à côté du jeu, et le menu qui s'ouvre par-dessus avec Échap.
import { useEffect, useState } from "react";
import { plan, planDs } from "../electron/lib/plan.cjs";
import { IRONMON } from "../electron/lib/catalogue.cjs";
import { t } from "../electron/lib/langue.cjs";
import { nomEtat } from "./Sauvegardes";
import { phraseEffacer, type Question } from "./pont";
import { agir, chrono, type Attaque, type Etat, type Fiche, type Tirage, type Reglages } from "./pont";
import { Choix } from "./Choix";
import { nomBouton, premier } from "./navigation";
import { IconeGenre, IconeType, TYPES } from "./types";

const STATS = ["PV", "Atq", "Déf", "A.Spé", "D.Spé", "Vit"];
/** Les boosts viennent dans l'ordre du jeu, sans les PV ; la précision et l'esquive ferment la liste. */
const signe = (n: number) => (n > 0 ? `+${n}` : String(n));
const EFFETS: Record<string, string> = { "0": "×0", "0.25": "×¼", "0.5": "×½", "2": "×2", "4": "×4" };

/** Taille de la page : la fiche se place exactement dans le trou laissé par la fenêtre du jeu. */
function useTaille() {
  const lire = () => [innerWidth, innerHeight] as const;
  const [x, setX] = useState(lire);
  useEffect(() => {
    const f = () => setX(lire());
    addEventListener("resize", f);
    return () => removeEventListener("resize", f);
  }, []);
  return x;
}

export function Partie({
  etat,
  regler,
  demander,
  dire,
}: {
  etat: Etat;
  regler: <K extends keyof Reglages>(k: K, v: Reglages[K]) => void;
  demander: (q: Question) => void;
  dire: (x: string) => void;
}) {
  const s = etat.session!;
  const [fiche, setFiche] = useState<Fiche | null>(null);
  const [l, h] = useTaille();
  const p =
    s.console === "ds" ? planDs(l, h, s.disposition, s.fiche, s.inverse) : plan(l, h, s.disposition, s.fiche);
  useEffect(() => {
    window.cartouche.surFiche(setFiche);
  }, []);
  return (
    <div className="partie" data-couche>
      {!s.menu && s.integre && p.fiche && (
        <aside
          style={{
            left: p.fiche.x,
            top: p.fiche.y,
            width: p.fiche.l,
            height: p.fiche.h,
            fontSize: Math.max(11.5, Math.min(p.fiche.l / 31, p.fiche.h / 34)),
          }}
        >
          <LaFiche f={fiche} etat={etat} />
        </aside>
      )}
      {(s.menu || !s.integre) && <Menu etat={etat} regler={regler} demander={demander} dire={dire} />}
    </div>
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

const Boost = ({ n }: { n?: number }) => (n ? <b className={n > 0 ? "plus" : "moins"}>{signe(n)}</b> : null);

/** Une ligne par attaque : type, nom, efficacité, puis PP, puissance et précision en colonnes. */
function Attaques({
  l,
  apprises,
  prochaine,
}: {
  l: Attaque[];
  apprises?: [number, number] | null;
  prochaine?: number | null;
}) {
  return (
    <table className="attaques">
      <thead>
        <tr>
          <th>
            {apprises ? t`Attaques ${apprises[0]}/${apprises[1]}` : t("Attaques")}
            {!!prochaine && <small> {t`suivante N. ${prochaine}`}</small>}
          </th>
          <th>{t("PP")}</th>
          <th>{t("Puiss.")}</th>
          <th>{t("Préc.")}</th>
        </tr>
      </thead>
      <tbody>
        {l.map((a, i) => (
          <tr key={i} className={a.ancienne ? "ancienne" : a.pp ? undefined : "vide-pp"}>
            <td>
              <span>
                {a.type && <IconeType n={a.type} />}
                <strong>
                  {a.nom}
                  {a.ancienne && "*"}
                </strong>
                {a.genre && <IconeGenre n={a.genre} />}
                {a.effet !== null && a.effet !== 1 && (
                  <b className={a.effet > 1 ? "fort-effet" : "faible-effet"}>
                    {EFFETS[a.effet] ?? `×${a.effet}`}
                  </b>
                )}
              </span>
            </td>
            <td>
              {a.ancienne ? (
                a.ppMax
              ) : (
                <>
                  {a.pp}
                  <small>/{a.ppMax}</small>
                </>
              )}
            </td>
            <td>{a.puissance > 1 ? a.puissance : "–"}</td>
            <td>{a.precision > 0 && a.precision <= 100 ? a.precision : "–"}</td>
          </tr>
        ))}
      </tbody>
    </table>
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

/** Le Pokémon, en 3D ou en petit dessin. L'ancien reste affiché jusqu'à ce que le nouveau soit prêt ; rien ne s'affiche si le jeu ne le donne pas. */
function Modele({
  jeu,
  nom,
  texte,
  style,
}: {
  jeu: string;
  nom: string;
  texte: string;
  style: Reglages["images"];
}) {
  const src = `etat://modele/${jeu}/${nom}${style === "2d" ? "-2d" : ""}`;
  const [vu, setVu] = useState<string | null>(null);
  const [petit, setPetit] = useState(false);
  // Un dessin de la console se reconnaît à sa taille : il s'agrandit sans flou.
  useEffect(() => {
    let la = true;
    const i = new Image();
    i.onload = () => {
      if (la) {
        setVu(src);
        setPetit(i.naturalWidth <= 128);
      }
    };
    i.onerror = () => la && setVu(null);
    i.src = src;
    return () => {
      la = false;
    };
  }, [src]);
  return (
    <div className="modele">
      {vu && <img src={vu} alt={texte} className={petit ? "dessin" : undefined} />}
    </div>
  );
}

/** Réduit le texte juste ce qu'il faut quand une fiche chargée (équipe complète, noms longs) dépasse sa place. */
function cadrer(d: HTMLDivElement | null) {
  if (!d) return;
  d.style.fontSize = "";
  for (let n = 97; n >= 60 && d.scrollHeight > d.clientHeight; n -= 3) d.style.fontSize = n + "%";
}

const Niveau = ({ n, evolution }: { n: number; evolution: string[] }) => (
  <p className="niv">
    <b>{t`N. ${n}`}</b>
    {!!evolution.length && (
      <span>{/^\d+$/.test(evolution[0]) ? t`évolue au ${evolution[0]}` : t("évolue autrement")}</span>
    )}
  </p>
);

const MARQUES = ["", "+", "–", "="];
const NOMS_MARQUES = ["Sans note", "Forte", "Faible", "Moyenne"];

function Adversaire({
  f,
  e,
  style,
}: {
  f: Fiche;
  e: NonNullable<Fiche["ennemi"]>;
  style: Reglages["images"];
}) {
  return (
    <section className="ennemi">
      <div className="carte">
        <div>
          <Modele jeu={f.jeu} nom={e.image} texte={e.nom} style={style} />
          <Types l={e.types} />
        </div>
        <div>
          <h3>{e.nom}</h3>
          <Niveau n={e.niveau} evolution={e.evolution} />
          <p className="carnet">
            {e.avant ? t`Vu ${e.fois} fois, dernier N. ${e.avant}` : t("Première rencontre")}
          </p>
          {!!(e.boosts[5] || e.boosts[6]) && (
            <p className="ligne-infos">
              <span>
                {t("Préc.")} <b>{signe(e.boosts[5])}</b>
              </span>
              <span>
                {t("Esq.")} <b>{signe(e.boosts[6])}</b>
              </span>
            </p>
          )}
        </div>
        <dl>
          {STATS.map((s, i) => (
            <div key={s}>
              <dt>{t(s)}</dt>
              <dd>
                {i > 0 && <Boost n={e.boosts[i - 1]} />}
                <button
                  className={"note m" + e.marques[i]}
                  aria-label={`${t(s)} : ${t(NOMS_MARQUES[e.marques[i]])}`}
                  onClick={() => agir("marquer", e.espece, i)}
                >
                  {MARQUES[e.marques[i]]}
                </button>
              </dd>
            </div>
          ))}
          <div className="total">
            <dt>{t("Total")}</dt>
            <dd>{e.total ?? "–"}</dd>
          </div>
        </dl>
      </div>
      <Attaques l={e.attaques} apprises={e.apprises} prochaine={e.prochaine} />
      {e.attaques.some((a) => a.ancienne) && <p className="ligne-infos renvoi">{t("* déjà vue avant")}</p>}
    </section>
  );
}

const PLACES = ["à gauche", "au milieu", "à droite"];

/** Quel starter prendre d'après les règles, sans dire lequel c'est. */
function Starter({ x }: { x: Tirage }) {
  return (
    <div className="starter">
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

function LaFiche({ f, etat }: { f: Fiche | null; etat: Etat }) {
  const r = etat.runs.find((x) => x.id === etat.session?.run);
  const style = etat.reglages.images;
  const bas = (
    <p className="pied">
      <Chrono temps={etat.session?.temps ?? 0} />
      <span>{r?.numero && r.options ? t`Tentative ${r.numero}` : r?.nom}</span>
      {r?.limite?.nom && <span>{t`Niveau max ${r.limite.niveau}`}</span>}
      <span>
        <kbd>{t("Échap")}</kbd> {t("Menu")}
      </span>
    </p>
  );
  if (!f)
    return (
      <div className="fiche">
        <h3>{`IronMon ${IRONMON[r?.options?.ironmon as string]}`}</h3>
        {etat.tirage && <Starter x={etat.tirage} />}
        {bas}
      </div>
    );
  // En combat, l'adversaire prend toute la place : mes PV et mes PP sont déjà à l'écran du jeu.
  if (f.ennemi)
    return (
      <div key="ennemi" className="fiche" ref={(d) => cadrer(d)}>
        <Adversaire f={f} e={f.ennemi} style={style} />
        {bas}
      </div>
    );
  const m = f.moi;
  return (
    <div key="moi" className="fiche" ref={(d) => cadrer(d)}>
      <section className="moi">
        <div className="carte">
          <div>
            <Modele jeu={f.jeu} nom={m.image} texte={m.nom} style={style} />
            <Types l={m.types} />
          </div>
          <div>
            <h3>{m.nom}</h3>
            <Niveau n={m.niveau} evolution={m.evolution} />
            <div className="vie">
              <i
                style={{ width: `${(100 * m.pv) / m.pvMax}%` }}
                className={m.pv * 5 <= m.pvMax ? "bas" : undefined}
              />
            </div>
            <p className="pv">
              <b>
                {m.pv}/{m.pvMax}
              </b>
              {t("PV")}
            </p>
            <p className="objet">{m.objet ?? t("Sans objet")}</p>
            <p className={m.alerte ? "interdit" : undefined}>{m.talent}</p>
            <p>{m.natureNom}</p>
          </div>
          <dl>
            {m.stats.map((v, i) => (
              <div key={i}>
                <dt>{t(STATS[i])}</dt>
                <dd className={m.nature?.haut === i ? "haut" : m.nature?.bas === i ? "bas" : undefined}>
                  {v}
                </dd>
              </div>
            ))}
            <div className="total">
              <dt>{t("Total")}</dt>
              <dd>{m.total ?? "–"}</dd>
            </div>
          </dl>
        </div>
        {m.alerte && (
          <p className="alerte" role="alert">
            {m.alerte}
          </p>
        )}
        {(m.soins || r?.soins) && (
          <p className="ligne-infos soins">
            {m.soins && (
              <>
                <span>
                  {t("Soins")} <b>{t`${m.soins.pv} PV (${m.soins.objets})`}</b>
                </span>
                <span>
                  {t("Contre les statuts")} <b>{m.soins.etats}</b>
                </span>
              </>
            )}
            {r?.soins && (
              <span className={r.soins.faits > r.soins.max ? "interdit" : undefined}>
                {t("Centre")}{" "}
                <b>
                  {r.soins.faits}/{r.soins.max}
                </b>
              </span>
            )}
          </p>
        )}
        <Attaques l={m.attaques} apprises={m.apprises} prochaine={m.prochaine} />
        {f.equipe.length > 1 && (
          <p className="equipe">
            {f.equipe.map((x, i) => (
              <span key={i} className={x.pv ? (x.actif ? "actif" : undefined) : "ko"}>
                {x.nom} {x.niveau}
              </span>
            ))}
          </p>
        )}
      </section>
      {bas}
    </div>
  );
}

/** Les pages des créateurs du défi, en anglais : tout y est, avec les cas particuliers. */
export const LiensRegles = () => (
  <p className="liens">
    {t("Règles complètes :")}{" "}
    <button className="lien" onClick={() => agir("ouvrirRegles", 0)}>
      {t("générales")}
    </button>{" "}
    <button className="lien" onClick={() => agir("ouvrirRegles", 1)}>
      {t("propres à chaque jeu")}
    </button>
  </p>
);

const EMPLACEMENTS = [1, 2, 3, 4, 5, 6, 7, 8, 9];
const premierLibre = (pris: { n: number }[]) => EMPLACEMENTS.find((n) => !pris.some((e) => e.n === n)) ?? 1;

/** Les réglages qui changent tout de suite, sans quitter la partie. */
function Parametres({
  etat,
  regler,
  fermer,
}: {
  etat: Etat;
  regler: <K extends keyof Reglages>(k: K, v: Reglages[K]) => void;
  fermer: () => void;
}) {
  const session = etat.session!;
  const { reglages } = etat;
  useEffect(premier, []);
  const enIronmon = !!etat.runs.find((r) => r.id === session.run)?.regles;
  const ecrans: [string, string][] = [
    ["large", t("Grand et petit")],
    ["cote", t("Côte à côte")],
    ["hybride", session.console === "ds" ? t("L'un sur l'autre") : t("Hybride")],
    ["unique", t("Un seul")],
  ];
  return (
    <>
      <div>
        <h2>{t("Paramètres")}</h2>
        <Choix
          premier
          nom={t("Son")}
          valeur={reglages.son}
          choix={[
            [true, t("Activé")],
            [false, t("Coupé")],
          ]}
          changer={(v) => regler("son", v)}
        />
        <Choix
          nom={t("Volume")}
          valeur={reglages.volume}
          choix={[
            ["faible", t("Faible")],
            ["moyen", t("Moyen")],
            ["fort", t("Fort")],
          ]}
          changer={(v) => regler("volume", v)}
        />
        <Choix
          nom={t("Vitesse")}
          valeur={session.vitesse}
          choix={[
            [1, "x1"],
            [2, "x2"],
            [3, "x3"],
          ]}
          changer={(v) => agir("vitesse", v)}
        />
        <Choix
          nom={t("Écrans du jeu")}
          valeur={session.disposition}
          choix={ecrans}
          changer={(v) => regler("disposition", v)}
        />
        {enIronmon && (
          <Choix
            nom={t("Fiche du Pokémon")}
            valeur={reglages.fiche}
            choix={[
              [true, t("Affichée")],
              [false, t("Cachée")],
            ]}
            changer={(v) => regler("fiche", v)}
          />
        )}
        {enIronmon && (
          <Choix
            nom={t("Images des Pokémon")}
            valeur={reglages.images}
            choix={[
              ["3d", "3D"],
              ["2d", "2D"],
            ]}
            changer={(v) => regler("images", v)}
          />
        )}
        <div className="barre">
          <button data-retour onClick={fermer}>
            {t("Retour")}
          </button>
        </div>
      </div>
      <Raccourcis />
    </>
  );
}

/** Le menu de pause : l'image figée du jeu derrière, Échap ou B pour reprendre. */
function Menu({
  etat,
  regler,
  demander,
  dire,
}: {
  etat: Etat;
  regler: <K extends keyof Reglages>(k: K, v: Reglages[K]) => void;
  demander: (q: Question) => void;
  dire: (x: string) => void;
}) {
  const s = etat.session!;
  const r = etat.runs.find((x) => x.id === s.run);
  const j = etat.jeux.find((x) => x.cle === r?.jeu);
  const g = etat.reglages;
  const [n, setN] = useState(() => premierLibre(r?.emplacements ?? []));
  const [parametres, setParametres] = useState(false);
  const [image] = useState(() => `etat://ecran/${Date.now()}`);
  const [vu, setVu] = useState(false);
  const enregistrer = async () => {
    if (await agir("sauver", n)) dire(t("Partie sauvegardée."));
  };
  const sauvegarder = () =>
    plein
      ? demander({
          titre: t("Remplacer cette sauvegarde ?"),
          texte: `${occupe(n)}. ${t("L'ancienne sera perdue.")}`,
          oui: t("Remplacer"),
          faire: enregistrer,
        })
      : enregistrer();
  const occupe = (x: number) => {
    const e = r?.emplacements.find((y) => y.n === x);
    return !e ? nomEtat(x) : e.nom ? `${x}. ${e.nom}` : nomEtat(x);
  };
  const plein = r?.emplacements.some((e) => e.n === n);
  const relancer = () => {
    const lancer = () => agir("relancer");
    if (r?.ephemere ? !g.prevenir : r?.finie) return lancer();
    demander({
      titre: t("Lancer une nouvelle tentative ?"),
      texte: r?.ephemere ? phraseEffacer(r.nom) : t("Cette run est gardée dans Sauvegardes."),
      oui: t("Nouvelle tentative"),
      faire: lancer,
      nePlus: r?.ephemere ? () => regler("prevenir", false) : undefined,
    });
  };
  return (
    <div className="pause">
      <img alt="" src={image} onLoad={() => setVu(true)} style={{ opacity: vu ? undefined : 0 }} />
      {parametres && (
        <div className="boite large-boite parametres">
          <Parametres
            etat={etat}
            regler={regler}
            fermer={() => {
              setParametres(false);
              requestAnimationFrame(premier);
            }}
          />
        </div>
      )}
      {!parametres && (
        <div className={"boite" + (r?.regles ? " large-boite" : "")}>
          <div>
            <h2>{r?.finie ? t`${r.nom} est terminée` : r?.nom}</h2>
            <div className="menu-jeu">
              {r?.finie && (
                <button className="fort" data-premier onClick={relancer}>
                  {t("Nouvelle tentative")}
                </button>
              )}
              {s.integre && (
                <button
                  className={r?.finie ? undefined : "fort"}
                  data-retour
                  data-premier={r?.finie ? undefined : ""}
                  onClick={() => agir("reprendre")}
                >
                  {t("Reprendre")}
                </button>
              )}
              {!r?.finie && r?.options && <button onClick={relancer}>{t("Nouvelle tentative")}</button>}
              <button onClick={() => setParametres(true)}>{t("Paramètres")}</button>
              <button onClick={() => agir("quitter")}>{t("Retour à l'accueil")}</button>
            </div>
            <div className="compteurs">
              <div>
                <strong>{chrono(s.temps)}</strong>
                <span>{t("Temps de jeu")}</span>
              </div>
              <div>
                <strong>{r?.morts}</strong>
                <span>{(r?.morts ?? 0) > 1 ? t("Morts") : t("Mort")}</span>
              </div>
              <div className="commandes">
                <button
                  aria-label={t("Enlever une mort")}
                  disabled={!r?.morts}
                  onClick={() => agir("morts", s.run, -1)}
                >
                  −1
                </button>
                <button aria-label={t("Ajouter une mort")} onClick={() => agir("morts", s.run, 1)}>
                  {t("+1 mort")}
                </button>
              </div>
            </div>
            {r?.limite && (
              <div className="compteurs">
                <div>
                  <strong>{r.limite.nom ? t`Niveau ${r.limite.niveau}` : t("Terminé")}</strong>
                  <span>
                    {r.limite.nom
                      ? t`Maximum avant ${r.limite.nom}, ${r.limite.lieu.toLowerCase()}`
                      : t("Dernier boss battu")}
                  </span>
                </div>
                <div className="commandes">
                  <button
                    aria-label={t("Revenir au boss précédent")}
                    disabled={!r.limite.rang}
                    onClick={() => agir("boss", s.run, -1)}
                  >
                    −1
                  </button>
                  <button disabled={!r.limite.nom} onClick={() => agir("boss", s.run, 1)}>
                    {t("Boss battu")}
                  </button>
                </div>
              </div>
            )}
            {r?.soins && (
              <div className="compteurs">
                <div>
                  <strong>
                    {r.soins.faits}/{r.soins.max}
                  </strong>
                  <span>{t("Soins au Centre")}</span>
                </div>
                <div className="commandes">
                  <button
                    aria-label={t("Enlever un soin")}
                    disabled={!r.soins.faits}
                    onClick={() => agir("soins", s.run, -1)}
                  >
                    −1
                  </button>
                  <button aria-label={t("Ajouter un soin")} onClick={() => agir("soins", s.run, 1)}>
                    +1
                  </button>
                  <button aria-pressed={r.soins.plus} onClick={() => agir("soinPlus", s.run)}>
                    {t("8e badge")}
                  </button>
                  {r.soins.ligue !== null && (
                    <button aria-pressed={r.soins.ligue} onClick={() => agir("soinPlus", s.run, "ligue")}>
                      {t("Ligue battue")}
                    </button>
                  )}
                </div>
              </div>
            )}
            <div className="commandes">
              <div className="segments gauche emplacements" role="radiogroup" aria-label={t("Emplacement")}>
                {EMPLACEMENTS.map((x) => (
                  <button
                    key={x}
                    role="radio"
                    aria-checked={x === n}
                    className={r?.emplacements.some((e) => e.n === x) ? "plein" : undefined}
                    title={occupe(x)}
                    onClick={() => setN(x)}
                  >
                    {x}
                  </button>
                ))}
              </div>
              <button onClick={sauvegarder}>{t("Sauvegarder")}</button>
              <button disabled={!plein || r?.strict} onClick={() => agir("charger", n)}>
                {t("Charger")}
              </button>
            </div>
            {r?.strict && <p>{t("Mode strict")}</p>}
            {r?.options && (
              <div className="depart">
                <p>
                  {j?.depart
                    ? t("Départ gardé")
                    : t("Sauter l'intro : sauvegarde dans le jeu avant le starter.")}
                </p>
                <div className="commandes">
                  <button
                    onClick={async () => {
                      if (await agir("garderDepart")) dire(t("Départ gardé."));
                    }}
                  >
                    {j?.depart ? t("Remplacer le départ") : t("Garder ce départ")}
                  </button>
                  {j?.depart && <button onClick={() => agir("oublierDepart", j.cle)}>{t("Oublier")}</button>}
                </div>
              </div>
            )}
          </div>
          {r?.regles && (
            <div className="regles">
              {etat.tirage && <Starter x={etat.tirage} />}
              <LiensRegles />
              {r.regles.map((x) => (
                <section key={x.nom}>
                  <h3>{t`Règles ${x.nom}`}</h3>
                  <ul>
                    {x.regles.map((y) => (
                      <li key={y}>{y}</li>
                    ))}
                  </ul>
                </section>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
}

/** Clavier, bouton de manette à tenir avec Select, action. */
const LISTE: [string, number | null, string][] = [
  ["Échap", 9, "Menu du jeu"],
  ["F5", 5, "Sauvegarde rapide"],
  ["F9", 4, "Chargement rapide"],
  ["F6", 3, "Vitesse x1, x2, x3"],
  ["F4", 0, "Pause"],
  ["F3", 1, "Son"],
  ["F8", 2, "Capture"],
  ["F2", 13, "Compter une mort"],
  ["Maj + F2", 12, "Boss battu, limite suivante"],
  ["Maj + F1", 15, "Nouvelle tentative (deux fois)"],
  ["F1", null, "Retour à l'accueil"],
  ["F10", null, "Changer la disposition"],
  ["F7", null, "Inverser les écrans"],
  ["F11", null, "Plein écran"],
];

export const Raccourcis = () => (
  <table>
    <thead>
      <tr>
        <th>{t("En jeu")}</th>
        <th>{t("Clavier")}</th>
        <th>{t("Manette")}</th>
      </tr>
    </thead>
    <tbody>
      {LISTE.map(([k, m, nom]) => (
        <tr key={k}>
          <td>{t(nom)}</td>
          <td>
            <kbd>{t(k)}</kbd>
          </td>
          <td>
            {m !== null && (
              <>
                <kbd>{nomBouton(8)}</kbd> + <kbd>{nomBouton(m)}</kbd>
              </>
            )}
          </td>
        </tr>
      ))}
    </tbody>
  </table>
);
