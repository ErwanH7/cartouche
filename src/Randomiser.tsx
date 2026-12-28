import { useEffect, useMemo, useRef, useState } from "react";
import { active, conflits, defaut, DEFAUTS, pourJeu, PREREGLAGES, reglesIronmon, TOUTES, type Option } from "../electron/lib/catalogue.cjs";
import { agir, pluriel, type Etat, type Jeu, type Options } from "./pont";
import { t } from "../electron/lib/langue.cjs";
import type { Question } from "./App";
import { EntrerCode, MontrerCode, type Partage } from "./Codes";

const FOURNIS = [
  { id: "leger", nom: "Léger", aide: "De nouvelles rencontres, une difficulté normale." },
  { id: "nuzlocke", nom: "Nuzlocke", aide: "Rencontres et dresseurs au hasard, limites de niveau, pas de retour en arrière." },
  { id: "hardcore", nom: "Hardcore", aide: "Presque tout change mais reste juste. Adversaires 30 % plus hauts." },
  { id: "chaos", nom: "Chaos", aide: "Aucune règle : types, attaques, bâtiments et dialogues compris." },
].map((p) => ({ ...p, options: PREREGLAGES[p.id] }));
const AIDES_IRONMON: Record<string, string> = {
  standard: "Une capture par route, la mort est définitive, adversaires bien plus forts.",
  ultimate: "Standard, avec 6 Pokémon pour toute la run et des arènes sans retour.",
  kaizo: "Un seul Pokémon à la fois, aucun K.O. sauvage. Très dur.",
  survie: "Kaizo, avec 10 soins au Centre Pokémon en tout.",
};
const egales = (a: Options, b: Options) => TOUTES.every((d) => a[d.id] === b[d.id]);

export function Randomiser({ etat, jeu, lancer, fermer, demander }: { etat: Etat; jeu: Jeu; lancer: (prereglage: string, o: Options) => void; fermer: () => void; demander: (q: Question) => void }) {
  const [o, setO] = useState<Options>(() => etat.runs.find((r) => r.jeu === jeu.cle && r.options)?.options ?? PREREGLAGES.hardcore);
  const [base, setBase] = useState(""), [cat, setCat] = useState("starters"), [nommer, setNommer] = useState<{ id?: string; nom: string } | null>(null);
  const cats = useMemo(() => pourJeu(jeu.famille), [jeu.famille]);
  const ironmon = useMemo(() => reglesIronmon(jeu.famille).map((p) => ({ ...p, aide: AIDES_IRONMON[p.niveau] })), [jeu.famille]);
  // Une version à moi d'un préréglage fourni prend sa place dans la liste.
  const fournis = FOURNIS.map((p) => { const a = etat.mesPrereglages.find((x) => x.id === p.id); return a ? { ...a, aide: t("Ma version") } : p; }), estFourni = (id?: string) => FOURNIS.some((p) => p.id === id);
  const tous = [...fournis, ...ironmon, ...etat.mesPrereglages.filter((p) => !estFourni(p.id)).map((p) => ({ ...p, aide: t("Mon préréglage") }))];
  const choisi = tous.find((p) => egales(p.options, o)), mien = etat.mesPrereglages.find((p) => p.id === choisi?.id), modifie = !choisi && [...fournis, ...etat.mesPrereglages].find((p) => p.id === base);
  const soucis = conflits(o, jeu.famille), c = cats.find((x) => x.id === cat) ?? cats[0];
  const changes = (x: typeof c) => x.options.filter((d) => active(d, o, jeu.famille) && o[d.id] !== defaut(d)).length, n = changes(c);
  const changer = (id: string, v: Options[string]) => setO({ ...o, [id]: v });
  const [partage, setPartage] = useState<Partage | null>(null), [entrer, setEntrer] = useState(false);
  const partager = async () => { const nom = choisi?.nom ?? t("Personnalisé"), code = await agir("codePrereglage", { nom, options: o }); if (typeof code === "string") setPartage({ titre: t`Partager « ${nom} »`, aide: t("Ton ami ouvre Randomiser, « Entrer un code », et retrouve les mêmes réglages, qu'il peut changer. Le hasard reste différent : pas les mêmes starters, ni les mêmes Pokémon."), code }); };

  return (
    <section className="page large">
      <h1>{t("Randomiser")}</h1>
      <div className="presets" role="radiogroup" aria-label={t("Préréglage")}>
        {tous.map((p, i) => <button key={p.id} role="radio" aria-checked={p === choisi} data-premier={(choisi ? p === choisi : !i) ? "" : undefined} className={"preset p-" + (i < FOURNIS.length ? p.id : i < FOURNIS.length + ironmon.length ? "ironmon" : "mien")} onClick={() => { setO(p.options); setBase(p.id); }}><strong>{t(p.nom)}</strong><span>{t(p.aide)}</span></button>)}
        <button className="preset p-mien" onClick={() => setNommer({ nom: "" })}><strong>{t("Créer le mien")}</strong><span>{t("Part des réglages affichés. Tu les changes ensuite.")}</span></button>
      </div>
      <div className="barre fine">
                {modifie && <button onClick={() => agir("garderPrereglage", { id: modifie.id, options: o })}>{t`Enregistrer dans « ${t(modifie.nom)} »`}</button>}
        {!choisi && <button onClick={() => setNommer({ nom: "" })}>{t("Garder comme nouveau")}</button>}
        {mien && <><button onClick={() => setNommer({ id: mien.id, nom: mien.nom })}>{t("Renommer")}</button>{estFourni(mien.id) ? <button onClick={() => { agir("supprimerPrereglage", mien.id); setO(PREREGLAGES[mien.id]); }}>{t("Rendre l'original")}</button> : <button onClick={() => demander({ titre: t`Supprimer « ${mien.nom} » ?`, texte: t("Tes runs créées avec ce préréglage ne changent pas."), oui: t("Supprimer"), faire: () => agir("supprimerPrereglage", mien.id) })}>{t("Supprimer")}</button>}</>}
        <button onClick={partager}>{t("Partager un code")}</button><button onClick={() => setEntrer(true)}>{t("Entrer un code")}</button>
        <span>{choisi ? t("Change ce que tu veux plus bas, puis enregistre.") : t("Réglages personnalisés, pas encore gardés.")}</span>
      </div>
      <div className="deux cats">
        <ul className="runs">{cats.map((x) => { const k = changes(x); return <li key={x.id}><button aria-current={x.id === c.id} onFocus={() => setCat(x.id)} onClick={() => setCat(x.id)}><strong>{t(x.nom)}</strong>{!!k && <span aria-label={pluriel(k, "changement")}>{k}</span>}</button></li>; })}</ul>
        <div className="reglages" key={c.id}>
          <div className="entete"><div><h2>{t(c.nom)}</h2><p>{t(c.aide)}</p></div><button disabled={!n} onClick={() => setO({ ...o, ...Object.fromEntries(c.options.map((d) => [d.id, DEFAUTS[d.id]])) })}>{t("Remettre d'origine")}</button></div>
          {c.options.filter((d) => active(d, o, jeu.famille)).map((d) => <Ligne key={d.id} d={d} v={o[d.id]} changer={(v) => changer(d.id, v)} />)}
        </div>
      </div>
      <div className="barre fixe">
        <button className="fort" disabled={!!soucis.length} onClick={() => lancer(choisi?.nom ?? "Personnalisé", o)}>{t("Créer la run et jouer")}</button><button data-retour onClick={fermer}>{t("Retour")}</button>
        <p role="status">{(soucis[0] && t(soucis[0])) ?? t`${pluriel(cats.reduce((s, x) => s + changes(x), 0), "changement")} sur ${jeu.nom}. Préréglage : ${t(choisi?.nom ?? "Personnalisé")}.`}</p>
      </div>
      {partage && <MontrerCode {...partage} fermer={() => setPartage(null)} />}
      {entrer && <EntrerCode fermer={() => setEntrer(false)} prereglage={(p) => { setO(p.options); setBase(p.id); }} />}
      {nommer && <Nommer {...nommer} fermer={() => setNommer(null)} valider={async (nom) => { const id = await agir("garderPrereglage", nommer.id ? { id: nommer.id, nom } : { nom, options: o }); if (id) { setBase(id); setNommer(null); } }} />}
    </section>
  );
}

function Ligne({ d, v, changer }: { d: Option; v: Options[string]; changer: (v: Options[string]) => void }) {
  return (
    <div className={"ligne" + (d.si ? " sous" : "")}>
      <div><strong>{t(d.nom)}</strong>{d.aide && <p>{t(d.aide)}</p>}</div>
      {d.type === "oui" ? <button role="switch" aria-checked={!!v} aria-label={t(d.nom)} onClick={() => changer(!v)}>{v ? t("Oui") : t("Non")}</button>
        : d.type === "choix" ? <div className="segments" role="radiogroup" aria-label={t(d.nom)}>{d.choix!.map(([x, texte]) => <button key={x} role="radio" aria-checked={v === x} onClick={() => changer(x)}>{t(texte)}</button>)}</div>
        : <div className="niveau"><input type="range" aria-label={t(d.nom)} min={d.min} max={d.max} step={d.pas} value={Number(v)} onChange={(e) => changer(Number(e.target.value))} /><output>{d.min! < 0 && Number(v) > 0 ? "+" : ""}{String(v)}{d.unite}</output></div>}
    </div>
  );
}
function Nommer({ id, nom, valider, fermer }: { id?: string; nom: string; valider: (nom: string) => void; fermer: () => void }) {
  const [v, setV] = useState(nom), d = useRef<HTMLDialogElement>(null);
  useEffect(() => { d.current?.showModal(); }, []);
  return (
    <dialog ref={d} onClose={fermer}>
      <form onSubmit={(e) => { e.preventDefault(); if (v.trim()) valider(v); }}>
        <h2>{id ? t("Renommer le préréglage") : t("Garder ces réglages")}</h2><p>{t("Tu le retrouveras ici pour tous tes jeux.")}</p>
        <input type="text" className="champ" aria-label={t("Nom du préréglage")} placeholder={t("Exemple : Run vidéo")} value={v} maxLength={30} autoFocus onChange={(e) => setV(e.target.value)} />
        <div className="barre"><button className="fort" disabled={!v.trim()}>{t("Garder")}</button><button type="button" data-retour onClick={() => d.current?.close()}>{t("Annuler")}</button></div>
      </form>
    </dialog>
  );
}
