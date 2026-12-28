/** Une ligne de réglage : son nom, puis ses valeurs côte à côte. */
export function Choix({
  premier,
  nom,
  aide,
  valeur,
  choix,
  changer,
}: {
  premier?: boolean;
  nom: string;
  aide?: string;
  valeur: unknown;
  choix: [any, string][];
  changer: (v: any) => void;
}) {
  return (
    <div className="ligne">
      <div>
        <strong>{nom}</strong>
        {aide && <p>{aide}</p>}
      </div>
      <div className="segments" role="radiogroup" aria-label={nom}>
        {choix.map(([v, texte]) => (
          <button
            key={String(v)}
            role="radio"
            aria-checked={valeur === v}
            data-premier={premier && valeur === v ? "" : undefined}
            onClick={() => changer(v)}
          >
            {texte}
          </button>
        ))}
      </div>
    </div>
  );
}
