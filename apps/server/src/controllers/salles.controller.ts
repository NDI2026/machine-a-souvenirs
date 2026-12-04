import type { Context } from "hono";
import { versPublique } from "@mas/content";
import type { MuseeService } from "../services/musee.service";

export function creerSallesController(musee: MuseeService) {
  return {
    /** GET /api/salles */
    lister: (c: Context) => c.json(musee.listerSalles()),

    /** GET /api/salles/:id : la salle et ses œuvres. */
    detail: (c: Context) => {
      const salle = musee.trouverSalle(String(c.req.param("id")));
      if (!salle) return c.json({ erreur: "Salle introuvable" }, 404);
      return c.json({
        ...salle,
        oeuvres: musee.oeuvresDeSalle(salle.id).map((oeuvre) => versPublique(oeuvre)),
      });
    },
  };
}

export type SallesController = ReturnType<typeof creerSallesController>;
