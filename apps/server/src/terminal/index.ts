import type { MuseeService } from "../services/musee.service";
import { creerPagesController } from "./controllers/pages.controller";
import type { OptionsTerminal } from "./models/terminal.model";
import { creerRoutesPages } from "./routes/pages.routes";

export type { OptionsTerminal } from "./models/terminal.model";

/**
 * Module « version terminal » (défi curl-moi ça), séparé de l'API web.
 * Il ne dépend que du service musée : même contenu que le site 3D, autre présentation.
 *
 * - `routes` : à monter sur « / » AVANT le front, les navigateurs passent leur chemin ;
 * - `introuvable` : gestionnaire 404 (texte pour curl, 404 simple sinon).
 */
export function creerModuleTerminal(musee: MuseeService, options: OptionsTerminal = {}) {
  const pages = creerPagesController(musee, options);
  return { routes: creerRoutesPages(pages), introuvable: pages.introuvable };
}
