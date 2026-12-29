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
        {choix.map(([id, texte]) => (
          <button
            key={String(id)}
            role="radio"
            aria-checked={valeur === id}
            data-premier={premier && valeur === id ? "" : undefined}
            onClick={() => changer(id)}
          >
            {texte}
          </button>
        ))}
      </div>
    </div>
  );
}
