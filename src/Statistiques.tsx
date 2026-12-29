import { t } from "../electron/lib/langue.cjs";
import { duree, nomPrereglage, quand, type Etat, type Jeu } from "./pont";

export function Statistiques({ etat, jeu, fermer }: { etat: Etat; jeu: Jeu; fermer: () => void }) {
  const runs = etat.runs
    .filter((r) => r.jeu === jeu.cle && r.options && r.temps > 0)
    .sort((a, b) => (b.numero ?? 0) - (a.numero ?? 0));
  const somme = runs.reduce((s, r) => s + r.temps, 0);
  const longue = [...runs].sort((a, b) => b.temps - a.temps)[0];
  const limites = runs.some((r) => r.limite);
  const chiffres: [string, string][] = [
    [String(runs.length), t("Tentatives jouées")],
    [duree(somme), t("Temps total")],
    [runs.length ? duree(somme / runs.length) : "–", t("Durée moyenne")],
    [longue ? duree(longue.temps) : "–", t("La plus longue")],
  ];
  return (
    <section className="page">
      <h1>{t("Statistiques")}</h1>
      {!runs.length ? (
        <p>{t("Aucune tentative.")}</p>
      ) : (
        <>
          <div className="chiffres">
            {chiffres.map(([valeur, nom]) => (
              <div key={nom}>
                <strong>{valeur}</strong>
                <span>{nom}</span>
              </div>
            ))}
          </div>
          <table className="tentatives">
            <thead>
              <tr>
                <th>{t("Tentative")}</th>
                <th>{t("Dernier Pokémon")}</th>
                <th>{t("Réglages")}</th>
                {limites && <th>{t("Boss battus")}</th>}
                <th>{t("Morts")}</th>
                <th>{t("Temps")}</th>
              </tr>
            </thead>
            <tbody>
              {runs.map((run) => (
                <tr key={run.id} className={run === longue && runs.length > 1 ? "record" : undefined}>
                  <td>
                    <strong>{run.nom}</strong>
                    <small>{quand(run.jouee ?? run.creee)}</small>
                  </td>
                  <td>{run.meneur ? t`${run.meneur.nom}, N. ${run.meneur.niveau}` : "–"}</td>
                  <td>{nomPrereglage(run)}</td>
                  {limites && <td>{run.limite ? `${run.limite.rang}/${run.limite.total}` : "–"}</td>}
                  <td>{run.morts}</td>
                  <td>
                    {duree(run.temps)}
                    {run.finie && <small>{t("Terminée")}</small>}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </>
      )}
      <div className="barre">
        <button data-premier data-retour onClick={fermer}>
          {t("Retour")}
        </button>
      </div>
    </section>
  );
}
