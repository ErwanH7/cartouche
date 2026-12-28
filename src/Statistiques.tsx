// Les tentatives d'un jeu, dans une page à part.
import { t } from "../electron/lib/langue.cjs";
import { duree, nomPrereglage, quand, type Etat, type Jeu } from "./pont";

export function Statistiques({ etat, jeu, fermer }: { etat: Etat; jeu: Jeu; fermer: () => void }) {
  const l = etat.runs
      .filter((r) => r.jeu === jeu.cle && r.options && r.temps > 0)
      .sort((a, b) => (b.numero ?? 0) - (a.numero ?? 0)),
    somme = l.reduce((s, r) => s + r.temps, 0),
    longue = [...l].sort((a, b) => b.temps - a.temps)[0];
  const limites = l.some((r) => r.limite),
    chiffres: [string, string][] = [
      [String(l.length), t("Tentatives jouées")],
      [duree(somme), t("Temps total")],
      [l.length ? duree(somme / l.length) : "–", t("Durée moyenne")],
      [longue ? duree(longue.temps) : "–", t("La plus longue")],
    ];
  return (
    <section className="page">
      <h1>{t("Statistiques")}</h1>
      {!l.length ? (
        <p>{t("Aucune tentative.")}</p>
      ) : (
        <>
          <div className="chiffres">
            {chiffres.map(([v, n]) => (
              <div key={n}>
                <strong>{v}</strong>
                <span>{n}</span>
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
              {l.map((r) => (
                <tr key={r.id} className={r === longue && l.length > 1 ? "record" : undefined}>
                  <td>
                    <strong>{r.nom}</strong>
                    <small>{quand(r.jouee ?? r.creee)}</small>
                  </td>
                  <td>{r.meneur ? t`${r.meneur.nom}, N. ${r.meneur.niveau}` : "–"}</td>
                  <td>{nomPrereglage(r)}</td>
                  {limites && <td>{r.limite ? `${r.limite.rang}/${r.limite.total}` : "–"}</td>}
                  <td>{r.morts}</td>
                  <td>
                    {duree(r.temps)}
                    {r.finie && <small>{t("Terminée")}</small>}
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
