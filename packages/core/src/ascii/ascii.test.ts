import { describe, expect, it } from "vitest";
import {
  cadre,
  centrer,
  COLONNES,
  completer,
  creerPalette,
  envelopper,
  hexVersAnsi256,
  jauge,
  juxtaposer,
  largeur,
  largeurCaractere,
  sansAnsi,
  separateur,
  tronquer,
} from "./index";

const ESC = String.fromCodePoint(27);

describe("largeur d'affichage", () => {
  it("compte les accents et les caractères de boîte sur une colonne", () => {
    expect(largeur("Écologie")).toBe(8);
    expect(largeur("╔═╗ ░▒▓█ ·")).toBe(10);
  });

  it("compte un emoji sur deux colonnes et un accent combinant sur zéro", () => {
    expect(largeurCaractere("🚀")).toBe(2);
    expect(largeurCaractere("́")).toBe(0);
    expect(largeur("é")).toBe(1);
  });

  it("ignore les codes couleur ANSI", () => {
    const colore = `${ESC}[1;33mMusée${ESC}[0m`;
    expect(sansAnsi(colore)).toBe("Musée");
    expect(largeur(colore)).toBe(5);
  });
});

describe("couleurs ANSI", () => {
  it("convertit une couleur hexadécimale vers la palette 256", () => {
    expect(hexVersAnsi256("#000000")).toBe(16);
    expect(hexVersAnsi256("#ffffff")).toBe(231);
    expect(hexVersAnsi256("#FF0000")).toBe(196);
  });

  it("refuse une couleur mal formée", () => {
    expect(() => hexVersAnsi256("rouge")).toThrow(RangeError);
  });

  it("colore avec la palette active et laisse le texte intact sans couleurs", () => {
    const active = creerPalette(true);
    const neutre = creerPalette(false);
    expect(active.gras("x")).toBe(`${ESC}[1mx${ESC}[0m`);
    expect(active.hex("#ff0000")("x")).toContain("38;5;196");
    for (const pinceau of [
      neutre.gras,
      neutre.attenue,
      neutre.accent,
      neutre.succes,
      neutre.alerte,
    ]) {
      expect(pinceau("x")).toBe("x");
    }
    expect(neutre.hex("#ff0000")("x")).toBe("x");
    expect(sansAnsi(active.attenue(active.succes(active.alerte(active.accent("ok")))))).toBe("ok");
  });
});

describe("mise en page", () => {
  it("complète et centre selon la largeur affichée", () => {
    expect(completer("é", 3)).toBe("é  ");
    expect(completer("trop long", 3)).toBe("trop long");
    expect(centrer("ab", 6)).toBe("  ab  ");
    expect(centrer("abcdefgh", 4)).toBe("abcdefgh");
  });

  it("tronque avec des points de suspension", () => {
    expect(tronquer("court", 10)).toBe("court");
    expect(tronquer("Télescope spatial", 8)).toBe("Télesco…");
    expect(largeur(tronquer("🚀🚀🚀🚀", 5))).toBeLessThanOrEqual(5);
  });

  it("enveloppe le texte sans dépasser la largeur", () => {
    const lignes = envelopper("Le plus grand télescope jamais envoyé dans l'espace", 20);
    expect(lignes).toEqual(["Le plus grand", "télescope jamais", "envoyé dans l'espace"]);
    expect(envelopper("", 10)).toEqual([]);
  });

  it("coupe un mot plus long que la ligne", () => {
    expect(envelopper("anticonstitutionnellement", 10)).toEqual([
      "anticonsti",
      "tutionnell",
      "ement",
    ]);
  });

  it("dessine un séparateur et une jauge bornée", () => {
    expect(separateur()).toHaveLength(COLONNES);
    expect(separateur(3, "=")).toBe("===");
    expect(jauge(7, 10)).toBe("███████░░░");
    expect(jauge(15, 10, 4)).toBe("████");
    expect(jauge(-2, 10, 4)).toBe("░░░░");
  });

  it("encadre des lignes sur exactement 80 colonnes", () => {
    const lignes = cadre(["Machine à Souvenirs", `${ESC}[1mgras${ESC}[0m`]);
    expect(lignes).toHaveLength(4);
    for (const ligne of lignes) expect(largeur(ligne)).toBe(COLONNES);
    expect(lignes[0]).toMatch(/^╔═+╗$/);
  });

  it("colore la bordure du cadre si demandé", () => {
    const [haut] = cadre(["x"], { colonnes: 10, bordure: (t) => `[${t}]` });
    expect(haut).toBe("[╔════════╗]");
  });
});

describe("juxtaposer", () => {
  it("place des blocs de hauteurs différentes aux colonnes demandées", () => {
    expect(
      juxtaposer([
        { colonne: 0, lignes: ["ab", "cd"] },
        { colonne: 4, lignes: ["X"] },
      ]),
    ).toEqual(["ab  X", "cd"]);
  });
});
