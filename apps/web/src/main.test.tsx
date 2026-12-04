import { afterEach, describe, expect, it, vi } from "vitest";

// on vérifie seulement ce que chaque page monte, pas les applications elles-mêmes (testées à part)
const racine = vi.hoisted(() => ({ conteneur: null as Element | null, rendu: null as unknown }));
vi.mock("react-dom/client", () => ({
  createRoot: (conteneur: Element) => {
    racine.conteneur = conteneur;
    return { render: (element: unknown) => (racine.rendu = element) };
  },
}));
vi.mock("./HubApp", () => ({ HubApp: () => null }));
vi.mock("./SalleApp", () => ({ SalleApp: () => null }));
vi.mock("./theme/fonts", () => ({}));

/** L'élément monté sous <StrictMode>. */
const application = () =>
  (racine.rendu as { props: { children: { type: { name: string }; props: object } } }).props
    .children;

afterEach(() => {
  document.body.innerHTML = "";
  vi.resetModules();
});

describe("points d'entrée du site", () => {
  it("monte la rotonde dans #root", async () => {
    document.body.innerHTML = '<div id="root"></div>';

    await import("./main-hub");

    expect(racine.conteneur).toBe(document.getElementById("root"));
    expect(application().type.name).toBe("HubApp");
  });

  it("monte la salle demandée par l'adresse", async () => {
    document.body.innerHTML = '<div id="root"></div>';
    vi.spyOn(window, "location", "get").mockReturnValue({
      pathname: "/salle/espace",
    } as Location);

    await import("./main-salle");

    expect(application().type.name).toBe("SalleApp");
    expect(application().props).toEqual({ idSalle: "espace" });
  });
});
