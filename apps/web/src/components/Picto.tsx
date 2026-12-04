/** Pictogrammes des salles (charte : trait 2 px, angles vifs, grille 48 px, une seule couleur). */
const TRACES: Record<string, string> = {
  planete:
    '<circle cx="24" cy="24" r="16"/><path d="M8 24h32M24 8c6 5 6 27 0 32M24 8c-6 5-6 27 0 32"/>',
  espace:
    '<circle cx="24" cy="24" r="10"/><ellipse cx="24" cy="24" rx="20" ry="7" transform="rotate(-20 24 24)"/>',
  mobilite:
    '<path d="M6 30h36v-6l-6-8H16l-6 8H6z"/><circle cx="15" cy="32" r="4"/><circle cx="33" cy="32" r="4"/>',
  numerique:
    '<rect x="14" y="14" width="20" height="20"/><path d="M19 14V8M29 14V8M19 40v-6M29 40v-6M14 19H8M14 29H8M40 19h-6M40 29h-6"/>',
  societe: '<path d="M24 8v32M14 40h20M10 14h28M10 14l-5 12h10zM38 14l-5 12h10z"/>',
  loisirs: '<path d="M4 40l14-22 8 12 6-8 12 18z"/><circle cx="34" cy="12" r="4"/>',
  roulette:
    '<circle cx="24" cy="24" r="18"/><circle cx="24" cy="24" r="8"/><path d="M24 6v10M24 32v10M6 24h10M32 24h10"/>',
};

interface Props {
  salle: string;
  taille?: number;
  className?: string;
}

export function Picto({ salle, taille = 24, className }: Props) {
  if (salle === "zero") {
    return (
      <span
        className={`picto-zero ${className ?? ""}`}
        aria-hidden="true"
        style={{ fontSize: taille * 0.95 }}
      >
        0
      </span>
    );
  }
  return (
    <svg
      className={className}
      width={taille}
      height={taille}
      viewBox="0 0 48 48"
      fill="none"
      stroke="currentColor"
      strokeWidth={2}
      strokeLinecap="square"
      aria-hidden="true"
      dangerouslySetInnerHTML={{ __html: TRACES[salle] ?? TRACES.roulette! }}
    />
  );
}

/** Logo de la Machine : la roue sous son arche (variante simplifiée pour la barre). */
export function Logo({ taille = 34 }: { taille?: number }) {
  return (
    <svg width={taille} height={taille * 1.18} viewBox="0 0 34 40" fill="none" aria-hidden="true">
      <path d="M3 36V17a14 14 0 0 1 28 0v19" stroke="currentColor" strokeWidth="2" />
      <circle cx="17" cy="20" r="8" stroke="currentColor" strokeWidth="2" />
      <circle cx="17" cy="20" r="2" fill="currentColor" />
      <path d="M1 37h32" stroke="currentColor" strokeWidth="2" />
    </svg>
  );
}
