import { describe, expect, it } from "vitest";
import { REPONSE_MAX, validerReponse } from "./reponse";
import { compacterEspaces, longueur, nettoyerTexteIA, retirerInvisibles, tronquer } from "./texte";

const ESC = String.fromCodePoint(0x1b);
const BEL = String.fromCodePoint(0x07);

describe("retirerInvisibles", () => {
  it("retire les séquences de couleur ANSI (CSI)", () => {
    expect(retirerInvisibles(`${ESC}[31mrouge${ESC}[0m`)).toBe("rouge");
  });

  it("retire les séquences OSC terminées par BEL ou par ST", () => {
    expect(retirerInvisibles(`a${ESC}]0;titre piégé${BEL}b`)).toBe("ab");
    expect(retirerInvisibles(`a${ESC}]8;;http://x${ESC}\\lien${ESC}]8;;${ESC}\\b`)).toBe("alienb");
    expect(retirerInvisibles(`a${ESC}]0;sans fin`)).toBe("a");
    expect(retirerInvisibles(`a${ESC}P données${String.fromCodePoint(0x9c)}b`)).toBe("ab");
  });

  it("retire les CSI sur un octet (C1), les séquences courtes et un ESC final", () => {
    expect(retirerInvisibles(`a${String.fromCodePoint(0x9b)}2Jb`)).toBe("ab");
    expect(retirerInvisibles(`a${ESC}cb${ESC}`)).toBe("ab");
  });

  it("retire les caractères de contrôle, garde les sauts de ligne, change les tabulations", () => {
    const nul = String.fromCodePoint(0);
    const del = String.fromCodePoint(0x7f);
    expect(retirerInvisibles(`a${nul}b${del}c\r\nd\te`)).toBe("abc\nd e");
  });

  it("retire les caractères invisibles et bidirectionnels", () => {
    const pieges = [0x200b, 0x202e, 0x2066, 0xfeff, 0x00ad, 0x2060].map((c) =>
      String.fromCodePoint(c),
    );
    expect(retirerInvisibles(`ju${pieges.join("")}ste`)).toBe("juste");
  });

  it("retire les demi-paires UTF-16 isolées mais garde les emojis", () => {
    expect(retirerInvisibles("a\uD800b🚀")).toBe("ab🚀");
  });
});

describe("compacterEspaces, longueur, tronquer", () => {
  it("compacte les espaces et les lignes vides", () => {
    expect(compacterEspaces("  a   b \n\n\n\n\n c  ")).toBe("a b\n\nc");
  });

  it("compte les caractères visibles", () => {
    expect(longueur("🚀é")).toBe(2);
  });

  it("tronque avec des points de suspension", () => {
    expect(tronquer("abcdef", 4)).toBe("abc…");
    expect(tronquer("abc", 4)).toBe("abc");
  });

  it("nettoie un texte d'IA avant affichage", () => {
    expect(nettoyerTexteIA(`  Bravo${ESC}[2J  !  `, 50)).toBe("Bravo !");
  });
});

describe("validerReponse", () => {
  it("accepte une réponse normale, nettoyée", () => {
    expect(validerReponse("  Le   télescope James Webb ")).toEqual({
      ok: true,
      texte: "Le télescope James Webb",
    });
  });

  it.each([
    ["vide", ""],
    ["espaces seuls", "   \n\t "],
    ["contrôles seuls", `${ESC}[31m${String.fromCodePoint(0)}`],
  ])("refuse une réponse vide (%s)", (_cas, brut) => {
    const r = validerReponse(brut);
    expect(r).toMatchObject({ ok: false, erreur: "vide" });
  });

  it("refuse une réponse trop longue, en le disant simplement", () => {
    const r = validerReponse("a".repeat(REPONSE_MAX + 1));
    expect(r).toMatchObject({ ok: false, erreur: "trop_longue" });
    expect(!r.ok && r.message).toMatch(/500 caractères/);
  });

  it("refuse 10 000 caractères sans même les nettoyer", () => {
    expect(validerReponse("é".repeat(10_000))).toMatchObject({ erreur: "trop_longue" });
  });

  it("accepte exactement 500 caractères, emojis compris", () => {
    expect(validerReponse("🎰".repeat(REPONSE_MAX)).ok).toBe(true);
  });

  it("refuse ce qui n'est pas du texte", () => {
    expect(validerReponse(42)).toMatchObject({ ok: false, erreur: "invalide" });
    expect(validerReponse({ texte: "x" })).toMatchObject({ erreur: "invalide" });
  });

  it("garde le HTML tel quel (il sera échappé à l'affichage, jamais interprété)", () => {
    expect(validerReponse("<script>alert(1)</script>")).toEqual({
      ok: true,
      texte: "<script>alert(1)</script>",
    });
  });
});
