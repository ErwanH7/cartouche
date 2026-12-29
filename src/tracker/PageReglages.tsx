import { t } from "../../electron/lib/langue.cjs";
import { Pixels } from "./pictogrammes";
import { type Reglages } from "../pont";
import { Retour, type Regler } from "./commun";

export const Roue = ({ ouvrir }: { ouvrir: () => void }) => (
  <button className="roue" aria-label={t("Réglages du tracker")} onClick={ouvrir}>
    <Pixels nom="roue" />
  </button>
);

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
      ["trackerLieu", "Lieu"],
      ["trackerBadges", "Badges"],
      ["trackerNote", "Note sur l'adversaire"],
      ["trackerCoup", "Dernière attaque reçue"],
      ["trackerEquipe", "Mon équipe"],
      ["trackerTemps", "Chrono et tentative"],
    ],
  ],
];

export function PageReglages({
  reglages,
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
            aria-checked={reglages.trackerTheme === id}
            onClick={() => regler("trackerTheme", id)}
          >
            {t(nom)}
          </button>
        ))}
      </div>
      {CASES.map(([titre, cases], i) => (
        <section key={titre}>
          <h4>{t(titre)}</h4>
          {cases.map(([id, nom]) => (
            <Case key={id} nom={t(nom)} valeur={reglages[id]} changer={(v) => regler(id, v)} />
          ))}
          {i === 0 && (
            <>
              <Case
                nom={t("Soins en pourcentage")}
                valeur={reglages.trackerSoins === "pourcent"}
                changer={(v) => regler("trackerSoins", v ? "pourcent" : "pv")}
              />
              <Case
                nom={t("Pokémon en 3D")}
                valeur={reglages.images === "3d"}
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
