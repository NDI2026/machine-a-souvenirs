import { describe, expect, it } from "vitest";
import { getOeuvre, getOeuvres, getSalles } from "@mas/content";
import { COLONNES, creerPalette, largeur } from "@mas/core/ascii";
import type { Contexte } from "../models/terminal.model";
import { boiteSalle, ecranOeuvre, ecranPlan, ecranSalle } from "./ecrans.service";

const BASE = "https://musee.test";

describe("écrans du terminal (cas limites)", () => {
  it("le plan reste dessiné si une salle manque ou porte un nom très long", () => {
    const ctx: Contexte = { base: BASE, palette: creerPalette(false) };
    const [espace] = getSalles().filter((s) => s.id === "espace");
    const plan = ecranPlan(ctx, [espace!]);
    expect(plan).toContain("Espace");
    for (const ligne of plan.split("\n")) expect(largeur(ligne)).toBeLessThanOrEqual(COLONNES);

    const nomLong = { ...espace!, nom: "Une salle au nom vraiment beaucoup trop long" };
    const boite = boiteSalle(ctx, nomLong);
    expect(boite[1]).toMatch(/…/);
    expect(boite[2]).toBe(`│${" ".repeat(16)}│`);
  });

  it("une œuvre dont la salle est inconnue reste lisible", () => {
    const ctx: Contexte = { base: BASE, palette: creerPalette(false) };
    const oeuvre = getOeuvre("trou-noir-2019")!;
    expect(
      ecranOeuvre(ctx, { ...oeuvre, carte: { ...oeuvre.carte, rarete: "commune" } }, undefined),
    ).toContain("salle espace");
  });
});

describe("commandes des œuvres dans une salle", () => {
  const salle = getSalles().find((s) => s.id === "planete")!;
  const oeuvres = getOeuvres("planete");
  const lignesCommande = (base: string) =>
    ecranSalle({ base, palette: creerPalette(false) }, salle, oeuvres)
      .split("\n")
      .filter((l) => l.includes("/oeuvre/"));

  it("restent alignées sous le titre quand elles tiennent", () => {
    for (const ligne of lignesCommande("https://a.fr")) expect(ligne).toMatch(/^ {8}curl -sL /);
  });

  it("se collent à la marge, puis se réduisent au chemin, sans dépasser 80 colonnes", () => {
    const moyenne = lignesCommande(`https://${"m".repeat(30)}.org`);
    expect(moyenne.some((l) => /^ {2}curl -sL /.test(l))).toBe(true);
    const longue = lignesCommande(`https://${"l".repeat(70)}.org`);
    expect(longue.every((l) => /^ {8}→ \/oeuvre\//.test(l))).toBe(true);
    for (const ligne of [...moyenne, ...longue])
      expect(largeur(ligne)).toBeLessThanOrEqual(COLONNES);
  });
});
