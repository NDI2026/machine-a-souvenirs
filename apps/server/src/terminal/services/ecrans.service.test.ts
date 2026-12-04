import { describe, expect, it } from "vitest";
import { getOeuvre, getOeuvres, getSalles } from "@mas/content";
import { COLONNES, creerPalette, largeur } from "@mas/core/ascii";
import type { Contexte } from "../models/terminal.model";
import { boiteSalle, commandeCurl, ecranOeuvre, ecranSalle, planRotonde } from "./ecrans.service";

const BASE = "https://musee.test";
const ctx: Contexte = { base: BASE, palette: creerPalette(false) };

describe("écrans du terminal (cas limites)", () => {
  it("le plan reste dessiné si une salle manque ou porte un nom très long", () => {
    const [espace] = getSalles().filter((s) => s.id === "espace");
    const plan = planRotonde(ctx, [espace!]);
    expect(plan.join("\n")).toContain("Espace");
    expect(plan.join("\n")).toContain("/salle/espace");
    for (const ligne of plan) expect(largeur(ligne)).toBeLessThanOrEqual(COLONNES);

    const nomLong = { ...espace!, nom: "Une salle au nom vraiment beaucoup trop long" };
    const boite = boiteSalle(ctx, nomLong);
    expect(boite[1]).toMatch(/…/);
    expect(boite[2]).toBe(`│${" ".repeat(16)}│`);
    expect(boite[3]).toContain("/salle/espace");
  });

  it("la salle secrète n'affiche pas son adresse sur le plan", () => {
    const zero = getSalles().find((s) => s.secrete)!;
    expect(boiteSalle(ctx, zero).join("")).not.toContain("/salle/");
  });

  it("une œuvre dont la salle est inconnue reste lisible", () => {
    const oeuvre = getOeuvre("trou-noir-2019")!;
    expect(
      ecranOeuvre(ctx, { ...oeuvre, carte: { ...oeuvre.carte, rarete: "commune" } }, undefined),
    ).toContain("salle espace");
  });

  it("la dernière œuvre d'une salle n'a pas de suivante, la première pas de précédente", () => {
    const salle = getSalles().find((s) => s.id === "espace")!;
    const oeuvres = getOeuvres("espace");
    expect(ecranOeuvre(ctx, oeuvres[0]!, salle, oeuvres)).not.toContain("œuvre précédente");
    expect(ecranOeuvre(ctx, oeuvres.at(-1)!, salle, oeuvres)).not.toContain("œuvre suivante");
  });
});

describe("commandeCurl : une URL du site, copiable, en 80 colonnes", () => {
  it("met entre guillemets une URL avec paramètres (zsh)", () => {
    expect(commandeCurl(ctx, "/?roulette", 4)).toBe(`curl -sL "${BASE}/?roulette"`);
    expect(commandeCurl(ctx, "/salle/espace", 4)).toBe(`curl -sL ${BASE}/salle/espace`);
  });

  it("trop longue : la même URL, recollée par curl -G, sur deux lignes", () => {
    expect(commandeCurl(ctx, "/salle/espace?oeuvre=trou-noir-2019", 30)).toEqual([
      `curl -sLG ${BASE}/salle/espace \\`,
      "  -d oeuvre=trou-noir-2019",
    ]);
  });

  it("rien ne tient : null (jamais d'URL coupée)", () => {
    expect(commandeCurl(ctx, "/salle/espace", 70)).toBeNull();
  });
});

describe("commandes des œuvres dans une salle", () => {
  const lignes = (base: string, id = "societe") =>
    ecranSalle(
      { base, palette: creerPalette(false) },
      getSalles().find((s) => s.id === id)!,
      getOeuvres(id),
    ).split("\n");
  const commandes = (base: string, id = "societe") =>
    lignes(base, id).filter((l) => /^ {8}\S/.test(l));

  it("restent alignées sous le titre, sur une ligne quand elles tiennent", () => {
    const espace = commandes("https://a.fr", "espace");
    expect(espace).toHaveLength(getOeuvres("espace").length);
    for (const ligne of espace) {
      expect(ligne).toMatch(/^ {8}curl -sL "https:\/\/a\.fr\/salle\/espace\?oeuvre=[a-z0-9-]+"$/);
    }
  });

  it("toutes sur deux lignes dès qu'une ne tient pas sur une seule", () => {
    const societe = commandes("https://a.fr");
    expect(societe.filter((l) => l.includes("curl -sLG"))).toHaveLength(
      getOeuvres("societe").length,
    );
    expect(societe.some((l) => l.includes('curl -sL "'))).toBe(false);
  });

  it("passent sur deux lignes (curl -G), puis se réduisent au paramètre, sans dépasser 80 colonnes", () => {
    const moyenne = lignes(`https://${"m".repeat(30)}.org`);
    expect(moyenne.some((l) => /^ {8}curl -sLG \S+\/salle\/societe \\$/.test(l))).toBe(true);
    expect(moyenne.some((l) => /^ {10}-d oeuvre=[a-z0-9-]+$/.test(l))).toBe(true);
    const longue = commandes(`https://${"l".repeat(70)}.org`);
    expect(longue.every((l) => /^ {8}→ \?oeuvre=/.test(l))).toBe(true);
    for (const ligne of [...moyenne, ...longue]) {
      expect(largeur(ligne)).toBeLessThanOrEqual(COLONNES);
    }
  });
});
