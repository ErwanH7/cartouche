import { useEffect, useState } from "react";
import { region, t } from "../electron/lib/langue.cjs";
import { agir, type Jeu, type Question, type Succes } from "./pont";
import { court } from "./Vignette";

const jour = (d: number) => new Date(d).toLocaleDateString(region(), { dateStyle: "medium" });

export function PageSucces({
  jeu,
  fermer,
  demander,
}: {
  jeu: Jeu;
  fermer: () => void;
  demander: (q: Question) => void;
}) {
  const [listes, setListes] = useState<[Succes[], Succes[]] | null>(null);
  const [onglet, setOnglet] = useState(0);
  const lire = () => agir("succes", jeu.cle).then((l) => l && setListes(l));
  useEffect(() => {
    lire();
  }, [jeu.cle]);
  const effacer = () =>
    demander({
      titre: onglet ? t("Effacer les succès de tous les jeux ?") : t`Effacer les succès de ${court(jeu)} ?`,
      texte: t("C'est définitif. Tes parties restent, mais seules les nouvelles compteront."),
      oui: t("Effacer"),
      faire: async () => {
        await agir("effacerSucces", onglet ? null : jeu.cle);
        lire();
      },
    });
  const liste = listes?.[onglet] ?? [];
  const faits = liste.filter((s) => s.date).length;
  const groupes = [...new Set(liste.map((s) => s.groupe))];
  return (
    <section className="page large succes">
      <h1>{t("Succès")}</h1>
      <div className="entete">
        <div className="segments gauche" data-pages={t("Liste")} role="radiogroup" aria-label={t("Succès")}>
          {[court(jeu), t("Tous les jeux")].map((nom, i) => (
            <button
              key={i}
              role="radio"
              aria-checked={onglet === i}
              data-premier={onglet === i ? "" : undefined}
              onClick={() => setOnglet(i)}
            >
              {nom}
            </button>
          ))}
        </div>
        {liste.length > 0 && (
          <div className="total">
            <strong>{t`${faits} sur ${liste.length}`}</strong>
            <progress max={liste.length} value={faits} aria-hidden />
          </div>
        )}
      </div>
      {groupes.map((groupe) => (
        <div key={groupe}>
          {groupes.length > 1 && <h2>{groupe}</h2>}
          <ul className="medailles">
            {liste
              .filter((s) => s.groupe === groupe)
              .map((trophee) => (
                <li
                  key={trophee.id}
                  data-parcours
                  tabIndex={-1}
                  className={trophee.date ? `rang-${trophee.rang}` : "ferme"}
                >
                  <i className="trophee" />
                  <div>
                    <strong>{trophee.titre}</strong>
                    <span>{trophee.texte}</span>
                    {!trophee.date && trophee.but > 1 && (
                      <span className="avance">
                        <progress max={trophee.but} value={trophee.fait} aria-hidden />
                        {trophee.fait}/{trophee.but}
                      </span>
                    )}
                    {trophee.date && <small>{jour(trophee.date)}</small>}
                  </div>
                </li>
              ))}
          </ul>
        </div>
      ))}
      <div className="barre">
        <button data-retour onClick={fermer}>
          {t("Retour")}
        </button>
        <button onClick={effacer}>{t("Repartir de zéro")}</button>
      </div>
    </section>
  );
}
