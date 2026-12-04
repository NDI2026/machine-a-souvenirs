import { describe, expect, it } from "vitest";
import { getOeuvre, getSalles } from "@mas/content";
import { COLONNES, creerPalette, largeur } from "@mas/core/ascii";
import type { Contexte } from "../models/terminal.model";
import { boiteSalle, ecranOeuvre, ecranPlan } from "./ecrans.service";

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
