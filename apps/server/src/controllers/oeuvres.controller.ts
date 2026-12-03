import type { Context } from "hono";
import type { MuseeService } from "../services/musee.service";

export function creerOeuvresController(musee: MuseeService) {
  return {
    /** GET /api/oeuvres/:id */
    detail: (c: Context) => {
      const oeuvre = musee.trouverOeuvre(String(c.req.param("id")));
      if (!oeuvre) return c.json({ erreur: "Œuvre introuvable" }, 404);
      return c.json(oeuvre);
    },
  };
}

export type OeuvresController = ReturnType<typeof creerOeuvresController>;
