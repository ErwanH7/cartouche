import { useEffect, useRef, type CSSProperties, type ReactNode } from "react";
import { type Autre, type Bilan, type Etat } from "./pont";
import { Icone } from "./icones";
import { adresseLogo, Vignette } from "./Vignette";
import { t } from "../electron/lib/langue.cjs";

export const CONSOLES: [string, string][] = [
  ["3ds", "3DS"],
  ["switch", "Switch"],
  ["ds", "DS"],
  ["gba", "GBA"],
  ["gb", "Game Boy"],
];

export const nomConsole = (c: string) => CONSOLES.find((x) => x[0] === c)?.[1] ?? c;
/** Seulement les consoles qui ont au moins un jeu. */
export const jeuxDe = (e: Etat, c: string) => e.jeux.filter((x) => x.console === c);

export const consolesDe = (e: Etat) =>
  CONSOLES.map(([id, nom]) => ({
    id,
    nom,
    n: jeuxDe(e, id).length || e.autres.filter((x) => x.console === id).length,
  })).filter((x) => x.n);

export function Onglets({
  etat,
  valeur,
  changer,
}: {
  etat: Etat;
  valeur: string;
  changer: (c: string) => void;
}) {
  const l = consolesDe(etat);
  if (l.length < 2) return null;
  return (
    <nav className="consoles" data-pages={t("Console")} aria-label={t("Consoles")}>
      {l.map((c) => (
        <button key={c.id} aria-current={c.id === valeur} onClick={() => changer(c.id)}>
          {c.nom}
          <small>{c.n}</small>
        </button>
      ))}
    </nav>
  );
}

/** Les jeux reconnus mais que Cartouche ne sait pas encore lancer. */
export function Reconnus({
  etat,
  console: c,
  cle,
  setCle,
  ajouter,
  options,
}: {
  etat: Etat;
  console: string;
  cle: string;
  setCle: (c: string) => void;
  ajouter: () => void;
  options: () => void;
}) {
  const l = etat.autres.filter((x) => x.console === c);
  const x: Autre = l.find((y) => y.cle === cle) ?? l[0];
  return (
    <section className="accueil">
      <div className="titre" key={x.cle}>
        <h1 className={x.logo ? "avec-logo" : undefined}>
          {x.logo && <img alt="" src={adresseLogo(x)} />}
          <span>{x.nom.replace("Pokémon ", "")}</span>
        </h1>
        <p>{t`Pas encore jouable (${nomConsole(c)})`}</p>
      </div>
      <div className="tuiles">
        {l.map((y, i) => (
          <button
            key={y.cle}
            className="tuile"
            style={{ "--teinte": `${(i * 47) % 360}deg` } as CSSProperties}
            data-premier={y.cle === x.cle ? "" : undefined}
            aria-current={y.cle === x.cle}
            aria-label={y.nom}
            onFocus={() => setCle(y.cle)}
            onClick={() => setCle(y.cle)}
          >
            <Vignette jeu={y} decor={i % 2 ? "y" : "x"} theme={etat.reglages.theme} />
          </button>
        ))}
        <button className="tuile ajout" onClick={ajouter}>
          <Icone n="nouvelle" />
          <span>{t("Ajouter des jeux")}</span>
        </button>
      </div>
      <div className="actions">
        <button className="action a-options" data-y={t("Options")} onClick={options}>
          <i>
            <Icone n="options" />
          </i>
          <span>{t("Options")}</span>
        </button>
      </div>
    </section>
  );
}

export function Dialogue({
  fermer,
  children,
}: {
  fermer: () => void;
  children: (d: () => void) => ReactNode;
}) {
  const d = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    d.current?.showModal();
    d.current?.querySelector<HTMLElement>("[data-premier]")?.focus();
  }, []);
  return (
    <dialog ref={d} onClose={fermer}>
      {children(() => d.current?.close())}
    </dialog>
  );
}

export function AjouterJeux({
  fermer,
  dossier,
  fichier,
}: {
  fermer: () => void;
  dossier: () => void;
  fichier: () => void;
}) {
  return (
    <Dialogue fermer={fermer}>
      {(clore) => (
        <>
          <h2>{t("Ajouter des jeux")}</h2>
          <p>{t("Sous-dossiers compris. Tes fichiers ne sont pas modifiés.")}</p>
          <div className="barre">
            <button
              data-premier
              className="fort"
              onClick={() => {
                clore();
                dossier();
              }}
            >
              {t("Choisir un dossier")}
            </button>
            <button
              onClick={() => {
                clore();
                fichier();
              }}
            >
              {t("Choisir un seul fichier")}
            </button>
            <button data-retour onClick={clore}>
              {t("Annuler")}
            </button>
          </div>
        </>
      )}
    </Dialogue>
  );
}

export function BilanDossier({ b, fermer }: { b: Bilan; fermer: () => void }) {
  return (
    <Dialogue fermer={fermer}>
      {(clore) => (
        <>
          <h2>{b.trouves.length ? t("Voici tes jeux") : t("Aucun jeu Pokémon trouvé")}</h2>
          {b.trouves.length > 0 && (
            <table className="bilan">
              <tbody>
                {b.trouves.map((x) => (
                  <tr key={x.console}>
                    <th>{nomConsole(x.console)}</th>
                    <td>{x.noms.map((n) => n.replace("Pokémon ", "")).join(", ")}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
          {b.soucis.length > 0 && (
            <div className="soucis">
              <h3>{t("Impossibles à ajouter")}</h3>
              <ul>
                {b.soucis.map((x) => (
                  <li key={x.fichier}>
                    <strong>{x.fichier}</strong>
                    <br />
                    {x.texte}
                  </li>
                ))}
              </ul>
            </div>
          )}
          {b.doubles > 0 && <p>{t`Doublons : ${b.doubles}`}</p>}

          {b.archives > 0 && <p>{t`Archives à décompresser : ${b.archives}`}</p>}
          <div className="barre">
            <button data-premier data-retour className="fort" onClick={clore}>
              {t("Fermer")}
            </button>
          </div>
        </>
      )}
    </Dialogue>
  );
}

export function LigneDossier({
  etat,
  choisir,
  relire,
}: {
  etat: Etat;
  choisir: () => void;
  relire: () => void;
}) {
  return (
    <div className="ligne">
      <div>
        <strong>{t("Dossier de jeux")}</strong>
        <p className="chemin">{etat.dossier ?? t("Aucun dossier choisi.")}</p>
        {etat.absents.length > 0 && <p>{t`ROM introuvable : ${etat.absents.join(", ")}`}</p>}
      </div>
      <div className="barre">
        {etat.dossier && <button onClick={relire}>{t("Chercher maintenant")}</button>}
        <button onClick={choisir}>{etat.dossier ? t("Changer de dossier") : t("Choisir un dossier")}</button>
      </div>
    </div>
  );
}
