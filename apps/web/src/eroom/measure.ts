export interface RessourceEroom {
  nom: string;
  octets: number;
  type: string;
}

export interface MesureEroom {
  octets: number;
  ressources: RessourceEroom[];
}

function tailleCompressee(entree: PerformanceResourceTiming): number {
  return entree.encodedBodySize || entree.transferSize || entree.decodedBodySize;
}

export function mesurerPage(): MesureEroom {
  const navigation = performance.getEntriesByType("navigation")[0] as
    PerformanceNavigationTiming | undefined;
  const ressources = performance
    .getEntriesByType("resource")
    .filter((entree) => entree.entryType === "resource")
    .map((entree) => entree as PerformanceResourceTiming)
    .filter(
      (entree) =>
        !new URL(entree.name, window.location.href).pathname.endsWith("/api/eroom/mesure"),
    )
    .map((entree) => ({
      nom: new URL(entree.name, window.location.href).pathname,
      octets: tailleCompressee(entree),
      type: entree.initiatorType || "ressource",
    }))
    .filter((ressource) => ressource.octets > 0);

  const tailleDocument =
    navigation?.encodedBodySize || navigation?.transferSize || navigation?.decodedBodySize || 0;
  const lignes = [
    ...(tailleDocument > 0
      ? [{ nom: window.location.pathname, octets: tailleDocument, type: "document" }]
      : []),
    ...ressources,
  ];
  return {
    octets: lignes.reduce((total, ressource) => total + ressource.octets, 0),
    ressources: lignes,
  };
}

/**
 * Corps JSON de POST /api/eroom/mesure : le poids et le numéro que le serveur a inscrit
 * dans la page (`data-eroom-numero`). Le numéro évite qu'une mesure tardive soit imputée
 * à une autre page.
 */
export function corpsMesure(poids: number): string {
  const numero = Number(document.documentElement.dataset.eroomNumero);
  return JSON.stringify(
    Number.isSafeInteger(numero) && numero >= 1 ? { poids, numero } : { poids },
  );
}
