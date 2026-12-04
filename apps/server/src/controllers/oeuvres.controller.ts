import type { Context } from "hono";
import { versPublique } from "@mas/content";
import type { MuseeService } from "../services/musee.service";

export function creerOeuvresController(musee: MuseeService) {
  return {
    /** GET /api/oeuvres/:id */
    detail: (c: Context) => {
      const oeuvre = musee.trouverOeuvre(String(c.req.param("id")));
      if (!oeuvre) return c.json({ erreur: "Œuvre introuvable" }, 404);
      return c.json(versPublique(oeuvre));
    },
  };
}

export type OeuvresController = ReturnType<typeof creerOeuvresController>;
