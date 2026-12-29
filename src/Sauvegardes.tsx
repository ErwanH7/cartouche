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
const phraseLimite = (limite: Limite) =>
  limite.nom
    ? t`Limite de niveau : ${limite.niveau} avant ${limite.nom}, ${limite.lieu.toLowerCase()}. Boss battus : ${limite.rang} sur ${limite.total}.`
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
  const run = runs.find((x) => x.id === id) ?? runs[0];
  const [seed, setSeed] = useState<string | null>(null);
  useEffect(() => setSeed(null), [run?.id]);
  if (!run)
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
                aria-current={x.id === run.id}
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
          <Nom
            de={run.id}
            nom={run.nom}
            titre={t("Nom de la run")}
            garder={(v) => agir("renommer", run.id, v)}
          />
          <p>
            {t`${nomPrereglage(run)}, créée le ${quand(run.creee)}. Temps de jeu : ${duree(run.temps)}. ${pluriel(run.morts, "mort")}.`}
            {run.strict
              ? " " + t("Mode strict.")
              : run.strictLeve
                ? " " + t("Mode strict levé en cours de route.")
                : ""}
          </p>
          {run.limite && <p>{phraseLimite(run.limite)}</p>}
          <div className="barre">
            <button className="fort" data-start={t("Continuer")} onClick={() => agir("jouer", run.id)}>
              {t("Continuer")}
            </button>
            {run.options && (
              <button
                onClick={() =>
                  demander({
                    titre: t("Ouvrir le journal ?"),
                    texte: t("Il contient tous les spoilers."),
                    oui: t("Ouvrir quand même"),
                    faire: () => agir("ouvrirJournal", run.id),
                  })
                }
              >
                {t("Journal (spoilers)")}
              </button>
            )}
            {run.options && (
              <button onClick={async () => setSeed(String(await agir("seed", run.id)))}>
                {seed ? t`Seed : ${seed}` : t("Voir la seed")}
              </button>
            )}
            {run.strict && (
              <button
                onClick={() =>
                  demander({
                    titre: t("Lever le mode strict ?"),
                    texte: t("Définitif, et noté sur la run."),
                    oui: t("Lever"),
                    faire: () => agir("leverStrict", run.id),
                  })
                }
              >
                {t("Lever le mode strict")}
              </button>
            )}
            {run.options && run.options.portes !== "origine" && (
              <button
                onClick={() =>
                  demander({
                    titre: t("Remettre les bâtiments en place ?"),
                    texte: t(
                      "Ta sauvegarde du jeu est gardée. Les sauvegardes instantanées ne pourront plus être chargées.",
                    ),
                    oui: t("Remettre en place"),
                    faire: () => agir("batimentsOrigine", run.id),
                  })
                }
              >
                {t("Je suis bloqué")}
              </button>
            )}
            <button
              onClick={() =>
                demander({
                  titre: t`Supprimer ${run.nom} ?`,
                  texte: t("Tu peux la restaurer dans Options."),
                  oui: t("Supprimer"),
                  faire: () => agir("supprimerRun", run.id),
                })
              }
            >
              {t("Supprimer")}
            </button>
          </div>
          <div className="etats">
            {run.emplacements.map((emplacement) => (
              <div className="etat" key={emplacement.n}>
                {emplacement.image ? (
                  <img alt="" src={`etat://image/${run.id}/${emplacement.n}?${emplacement.date}`} />
                ) : (
                  <div className="sansimage">{t("Pas d'image")}</div>
                )}
                <Nom
                  de={`${run.id}/${emplacement.n}`}
                  nom={emplacement.nom ?? ""}
                  vide={nomEtat(emplacement.n)}
                  titre={t("Nom de la sauvegarde")}
                  petit
                  garder={(v) => agir("renommerEtat", run.id, emplacement.n, v)}
                />
                <span>{quand(emplacement.date)}</span>
                <span>{t`${duree(emplacement.temps)} de jeu`}</span>
                <div className="barre">
                  <button
                    disabled={run.strict && !(emplacement.n === 10 && run.reprise)}
                    onClick={() => agir("jouer", run.id, emplacement.n)}
                  >
                    {t("Charger")}
                  </button>
                  <button
                    onClick={() =>
                      demander({
                        titre: t("Supprimer cette sauvegarde ?"),
                        texte: t("Elle quitte la liste."),
                        oui: t("Supprimer"),
                        faire: () => agir("supprimerEtat", run.id, emplacement.n),
                      })
                    }
                  >
                    {t("Supprimer")}
                  </button>
                </div>
              </div>
            ))}
            {!run.emplacements.length && <p>{t("Aucune sauvegarde instantanée.")}</p>}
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
  de: quantite,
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
  const [saisi, setV] = useState(nom);
  useEffect(() => setV(nom), [quantite, nom]);
  return (
    <input
      type="text"
      className={petit ? "nom petit" : "nom"}
      aria-label={titre}
      title={titre}
      placeholder={vide}
      value={saisi}
      maxLength={40}
      spellCheck={false}
      onChange={(e) => setV(e.target.value)}
      onBlur={() => saisi !== nom && garder(saisi)}
      onKeyDown={(e) => e.key === "Enter" && e.currentTarget.blur()}
    />
  );
}
