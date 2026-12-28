import { useEffect, useRef, type CSSProperties, type ReactNode } from "react";
import { agir, type Autre, type Bilan, type Etat } from "./pont";
import { Icone } from "./icones";
import { Vignette } from "./App";
import { t } from "../electron/lib/langue.cjs";

export const CONSOLES: [string, string][] = [["3ds", "3DS"], ["switch", "Switch"], ["ds", "DS"], ["gba", "GBA"], ["gb", "Game Boy"]];
export const nomConsole = (c: string) => CONSOLES.find((x) => x[0] === c)?.[1] ?? c;
/** Seulement les consoles qui ont au moins un jeu. */
export const consolesDe = (e: Etat) => CONSOLES.map(([id, nom]) => ({ id, nom, n: id === "3ds" ? e.jeux.length : e.autres.filter((x) => x.console === id).length })).filter((x) => x.n);

export function Onglets({ etat, valeur, changer }: { etat: Etat; valeur: string; changer: (c: string) => void }) {
  const l = consolesDe(etat); if (l.length < 2) return null;
  return <nav className="consoles" aria-label={t("Consoles")}>{l.map((c) => <button key={c.id} aria-current={c.id === valeur} onClick={() => changer(c.id)}>{c.nom}<small>{c.n}</small></button>)}</nav>;
}
/** Les jeux reconnus mais que Cartouche ne sait pas encore lancer. */
export function Reconnus({ etat, console: c, cle, setCle, ajouter, options }: { etat: Etat; console: string; cle: string; setCle: (c: string) => void; ajouter: () => void; options: () => void }) {
  const l = etat.autres.filter((x) => x.console === c), x: Autre = l.find((y) => y.cle === cle) ?? l[0];
  return (
    <section className="accueil">
      <div className="titre" key={x.cle}><h1><span>{x.nom.replace("Pokémon ", "")}</span></h1><p>{t`Trouvé dans ton dossier. Cartouche ne sait pas encore lancer les jeux ${nomConsole(c)}.`}</p></div>
      <div className="tuiles">
        {l.map((y, i) => <button key={y.cle} className="tuile" style={{ "--teinte": `${(i * 47) % 360}deg` } as CSSProperties} data-premier={y.cle === x.cle ? "" : undefined} aria-current={y.cle === x.cle} aria-label={y.nom} onFocus={() => setCle(y.cle)} onClick={() => setCle(y.cle)}><Vignette jeu={{ cle: i % 2 ? "y" : "x", nom: y.nom }} theme={etat.reglages.theme} /></button>)}
        <button className="tuile ajout" onClick={ajouter}><Icone n="nouvelle" /><span>{t("Ajouter des jeux")}</span></button>
      </div>
      <div className="actions"><button className="action a-options" onClick={options}><i><Icone n="options" /></i><span>{t("Options")}</span></button></div>
    </section>
  );
}
function Dialogue({ fermer, children }: { fermer: () => void; children: (d: () => void) => ReactNode }) {
  const d = useRef<HTMLDialogElement>(null); useEffect(() => { d.current?.showModal(); d.current?.querySelector<HTMLElement>("[data-premier]")?.focus(); }, []);
  return <dialog ref={d} onClose={fermer}>{children(() => d.current?.close())}</dialog>;
}
export function AjouterJeux({ fermer, dossier, fichier }: { fermer: () => void; dossier: () => void; fichier: () => void }) {
  return <Dialogue fermer={fermer}>{(clore) => <>
    <h2>{t("Ajouter des jeux")}</h2><p>{t("Choisis le dossier où tu ranges tes jeux. Cartouche cherche aussi dans les sous-dossiers et range tout par console. Tes fichiers sont seulement lus.")}</p>
    <div className="barre"><button data-premier className="fort" onClick={() => { clore(); dossier(); }}>{t("Choisir un dossier")}</button><button onClick={() => { clore(); fichier(); }}>{t("Choisir un seul fichier")}</button><button data-retour onClick={clore}>{t("Annuler")}</button></div>
  </>}</Dialogue>;
}
export function BilanDossier({ b, fermer }: { b: Bilan; fermer: () => void }) {
  return <Dialogue fermer={fermer}>{(clore) => <>
    <h2>{b.trouves.length ? t("Voici tes jeux") : t("Aucun jeu Pokémon trouvé")}</h2>
    {b.trouves.length > 0 && <table className="bilan"><tbody>{b.trouves.map((x) => <tr key={x.console}><th>{nomConsole(x.console)}</th><td>{x.noms.map((n) => n.replace("Pokémon ", "")).join(", ")}</td></tr>)}</tbody></table>}
    {b.soucis.length > 0 && <div className="soucis"><h3>{t("Impossibles à ajouter")}</h3><ul>{b.soucis.map((x) => <li key={x.fichier}><strong>{x.fichier}</strong><br />{x.texte}</li>)}</ul></div>}
    {b.doubles > 0 && <p>{t`Copies en double laissées de côté : ${b.doubles}.`}</p>}
    {b.ignores > 0 && <p>{t`Autres jeux, sans Pokémon : ${b.ignores}.`}</p>}
    {b.archives > 0 && <p>{t`Archives zip, 7z ou rar : ${b.archives}. Si un jeu s'y trouve, décompresse-le d'abord.`}</p>}
    <div className="barre"><button data-premier data-retour className="fort" onClick={clore}>{t("Fermer")}</button></div>
  </>}</Dialogue>;
}
export function LigneDossier({ etat, choisir, relire }: { etat: Etat; choisir: () => void; relire: () => void }) {
  return <div className="ligne"><div><strong>{t("Dossier de jeux")}</strong><p className="chemin">{etat.dossier ?? t("Aucun dossier choisi.")}</p><p>{t("Les nouveaux jeux de ce dossier s'ajoutent quand Cartouche démarre.")}</p>{etat.absents.length > 0 && <p>{t`ROM introuvable, donc absents du menu : ${etat.absents.join(", ")}. Leurs runs sont gardées.`}</p>}</div>
    <div className="barre">{etat.dossier && <button onClick={relire}>{t("Chercher maintenant")}</button>}<button onClick={choisir}>{etat.dossier ? t("Changer de dossier") : t("Choisir un dossier")}</button></div></div>;
}
