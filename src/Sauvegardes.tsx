// Les runs d'un jeu et leurs sauvegardes.
import { useEffect, useState } from "react";
import {
  agir,
  duree,
  nomPrereglage,
  pluriel,
  quand,
  type Etat,
  type Jeu,
  type Limite,
  type Question,
} from "./pont";
import { t } from "../electron/lib/langue.cjs";

/** « Y » tout seul ne se lit pas comme un titre. */
const phraseLimite = (l: Limite) =>
  l.nom
    ? t`Limite de niveau : ${l.niveau} avant ${l.nom}, ${l.lieu.toLowerCase()}. Boss battus : ${l.rang} sur ${l.total}.`
    : t("Tous les boss sont battus.");

export const nomEtat = (n: number, nom?: string) =>
  nom || (n === 0 ? t("Rapide") : n === 10 ? t("Reprise") : t`Emplacement ${n}`);

export function Sauvegardes({
  etat,
  jeu,
  fermer,
  demander,
  statistiques,
}: {
  statistiques: () => void;
  etat: Etat;
  jeu: Jeu;
  fermer: () => void;
  demander: (q: Question) => void;
}) {
  const runs = etat.runs.filter((r) => r.jeu === jeu.cle && !r.allegee);
  const [id, setId] = useState(runs[0]?.id);
  const r = runs.find((x) => x.id === id) ?? runs[0];
  const [seed, setSeed] = useState<string | null>(null);
  useEffect(() => setSeed(null), [r?.id]);
  if (!r)
    return (
      <section className="page">
        <h1>{t("Sauvegardes")}</h1>
        <p>{t("Aucune run.")}</p>
        <div className="barre">
          <button data-retour onClick={fermer}>
            {t("Retour")}
          </button>
        </div>
      </section>
    );
  return (
    <section className="page">
      <h1>{t("Sauvegardes")}</h1>
      <div className="deux">
        <ul className="runs">
          {runs.map((x, i) => (
            <li key={x.id}>
              <button
                data-premier={i === 0 ? "" : undefined}
                aria-current={x.id === r.id}
                onFocus={() => setId(x.id)}
                onClick={() => setId(x.id)}
              >
                <strong>{x.nom}</strong>
                <span>
                  {nomPrereglage(x)}, {duree(x.temps)}
                </span>
              </button>
            </li>
          ))}
        </ul>
        <div>
          <Nom de={r.id} nom={r.nom} titre={t("Nom de la run")} garder={(v) => agir("renommer", r.id, v)} />
          <p>
            {t`${nomPrereglage(r)}, créée le ${quand(r.creee)}. Temps de jeu : ${duree(r.temps)}. ${pluriel(r.morts, "mort")}.`}
            {r.strict
              ? " " + t("Mode strict.")
              : r.strictLeve
                ? " " + t("Mode strict levé en cours de route.")
                : ""}
          </p>
          {r.limite && <p>{phraseLimite(r.limite)}</p>}
          <div className="barre">
            <button className="fort" data-start={t("Continuer")} onClick={() => agir("jouer", r.id)}>
              {t("Continuer")}
            </button>
            {r.options && (
              <button
                onClick={() =>
                  demander({
                    titre: t("Ouvrir le journal ?"),
                    texte: t("Il contient tous les spoilers."),
                    oui: t("Ouvrir quand même"),
                    faire: () => agir("ouvrirJournal", r.id),
                  })
                }
              >
                {t("Journal (spoilers)")}
              </button>
            )}
            {r.options && (
              <button onClick={async () => setSeed(String(await agir("seed", r.id)))}>
                {seed ? t`Seed : ${seed}` : t("Voir la seed")}
              </button>
            )}
            {r.strict && (
              <button
                onClick={() =>
                  demander({
                    titre: t("Lever le mode strict ?"),
                    texte: t("Définitif, et noté sur la run."),
                    oui: t("Lever"),
                    faire: () => agir("leverStrict", r.id),
                  })
                }
              >
                {t("Lever le mode strict")}
              </button>
            )}
            {r.options && r.options.portes !== "origine" && (
              <button
                onClick={() =>
                  demander({
                    titre: t("Remettre les bâtiments en place ?"),
                    texte: t(
                      "Ta sauvegarde du jeu est gardée. Les sauvegardes instantanées ne pourront plus être chargées.",
                    ),
                    oui: t("Remettre en place"),
                    faire: () => agir("batimentsOrigine", r.id),
                  })
                }
              >
                {t("Je suis bloqué")}
              </button>
            )}
            <button
              onClick={() =>
                demander({
                  titre: t`Supprimer ${r.nom} ?`,
                  texte: t("Tu peux la restaurer dans Options."),
                  oui: t("Supprimer"),
                  faire: () => agir("supprimerRun", r.id),
                })
              }
            >
              {t("Supprimer")}
            </button>
          </div>
          <div className="etats">
            {r.emplacements.map((e) => (
              <div className="etat" key={e.n}>
                {e.image ? (
                  <img alt="" src={`etat://image/${r.id}/${e.n}?${e.date}`} />
                ) : (
                  <div className="sansimage">{t("Pas d'image")}</div>
                )}
                <Nom
                  de={`${r.id}/${e.n}`}
                  nom={e.nom ?? ""}
                  vide={nomEtat(e.n)}
                  titre={t("Nom de la sauvegarde")}
                  petit
                  garder={(v) => agir("renommerEtat", r.id, e.n, v)}
                />
                <span>{quand(e.date)}</span>
                <span>{t`${duree(e.temps)} de jeu`}</span>
                <div className="barre">
                  <button
                    disabled={r.strict && !(e.n === 10 && r.reprise)}
                    onClick={() => agir("jouer", r.id, e.n)}
                  >
                    {t("Charger")}
                  </button>
                  <button
                    onClick={() =>
                      demander({
                        titre: t("Supprimer cette sauvegarde ?"),
                        texte: t("Elle quitte la liste."),
                        oui: t("Supprimer"),
                        faire: () => agir("supprimerEtat", r.id, e.n),
                      })
                    }
                  >
                    {t("Supprimer")}
                  </button>
                </div>
              </div>
            ))}
            {!r.emplacements.length && <p>{t("Aucune sauvegarde instantanée. F5 en jeu.")}</p>}
          </div>
        </div>
      </div>
      <div className="barre">
        <button data-retour onClick={fermer}>
          {t("Retour")}
        </button>
        <button data-y={t("Statistiques")} onClick={statistiques}>
          {t("Statistiques")}
        </button>
      </div>
    </section>
  );
}

/** Un nom qui se change sur place. « vide » : nom affiché tant que rien n'est écrit. */
function Nom({
  de,
  nom,
  vide,
  titre,
  petit,
  garder,
}: {
  de: string;
  nom: string;
  vide?: string;
  titre: string;
  petit?: boolean;
  garder: (v: string) => void;
}) {
  const [v, setV] = useState(nom);
  useEffect(() => setV(nom), [de, nom]);
  return (
    <input
      type="text"
      className={petit ? "nom petit" : "nom"}
      aria-label={titre}
      title={titre}
      placeholder={vide}
      value={v}
      maxLength={40}
      spellCheck={false}
      onChange={(e) => setV(e.target.value)}
      onBlur={() => v !== nom && garder(v)}
      onKeyDown={(e) => e.key === "Enter" && e.currentTarget.blur()}
    />
  );
}
