import { vi } from "vitest";

/**
 * jsdom n'implémente pas matchMedia : on le simule pour piloter
 * le réglage « réduire les animations » depuis les tests.
 */
export function simulerMatchMedia(reduit: boolean) {
  const auditeurs = new Set<() => void>();
  const requete = {
    matches: reduit,
    addEventListener: (_: string, f: () => void) => auditeurs.add(f),
    removeEventListener: (_: string, f: () => void) => auditeurs.delete(f),
  };
  vi.stubGlobal(
    "matchMedia",
    vi.fn(() => requete),
  );
  return {
    auditeurs,
    /** Simule un changement du réglage système. */
    changer(valeur: boolean) {
      requete.matches = valeur;
      auditeurs.forEach((f) => f());
    },
  };
}
