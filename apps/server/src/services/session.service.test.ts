import { describe, expect, it } from "vitest";
import { LIMITES_PAR_DEFAUT, type Session } from "../models";
import { creerSessionService } from "./session.service";

const JOUR_MS = 24 * 60 * 60 * 1000;

function service(sessionsMax = 10) {
  const sessions = new Map<string, Session>();
  const horloge = { t: 0 };
  let n = 0;
  const svc = creerSessionService({
    sessions,
    genererId: () => `s${n++}`,
    maintenant: () => horloge.t,
    limites: { ...LIMITES_PAR_DEFAUT, sessionsMax },
  });
  return { svc, sessions, horloge };
}

describe("service de sessions", () => {
  it("oublie une session expirée (24 h)", () => {
    const { svc, sessions, horloge } = service();
    const s = svc.creer();
    horloge.t = JOUR_MS - 1;
    expect(svc.lire(s.id)).toEqual({
      id: "s0",
      creeeLe: 0,
      eroom: { dernierPoids: null, dernierPalier: null, poidsTotal: 0, pages: 0 },
    });
    horloge.t = JOUR_MS;
    expect(svc.lire(s.id)).toBeUndefined();
    expect(sessions.size).toBe(0);
  });

  it("ne dépasse jamais sessionsMax : purge les expirées d'abord", () => {
    const { svc, sessions, horloge } = service(2);
    svc.creer(); // s0
    horloge.t = 1000;
    svc.creer(); // s1
    horloge.t = JOUR_MS + 500; // s0 a expiré, pas s1
    svc.creer(); // s2
    expect([...sessions.keys()]).toEqual(["s1", "s2"]);
  });

  it("à défaut, oublie la plus ancienne", () => {
    const { svc, sessions } = service(2);
    svc.creer();
    svc.creer();
    svc.creer();
    expect(sessions.size).toBe(2);
    expect(svc.lire("s0")).toBeUndefined();
    expect(svc.lire("s2")?.id).toBe("s2");
  });

  it("renvoie undefined sans identifiant", () => {
    expect(service().svc.lire(undefined)).toBeUndefined();
  });

  it("cumule les mesures EROOM et conserve le poids de la dernière page", () => {
    const { svc } = service();
    const session = svc.creer();
    expect(svc.lireEroom(session.id)).toEqual({
      dernierPoids: null,
      dernierPalier: null,
      poidsTotal: 0,
      pages: 0,
    });
    expect(svc.mesurerEroom(session.id, 12_000)).toEqual({
      dernierPoids: 12_000,
      dernierPalier: null,
      poidsTotal: 12_000,
      pages: 1,
    });
    expect(svc.mesurerEroom(undefined, 1_000)).toBeUndefined();
    expect(svc.ouvrirPageEroom(undefined, "T3", 1_000)).toBeUndefined();
  });

  describe("page ouverte par le serveur", () => {
    it("n'enregistre jamais moins que les ressources nécessaires à la page", () => {
      const { svc } = service();
      const { id } = svc.creer();
      // Clic pendant le téléchargement de la scène : la page n'a vu que 550 Ko arriver.
      expect(svc.ouvrirPageEroom(id, "T0", 4_400_000)).toBe(1);
      expect(svc.mesurerEroom(id, 550_000, 1)).toEqual({
        dernierPoids: 4_400_000,
        dernierPalier: "T0",
        poidsTotal: 4_400_000,
        pages: 1,
      });
      // Une ressource chargée en plus (favicon, données) est comptée par la mesure du client.
      expect(svc.ouvrirPageEroom(id, "T2", 3_900)).toBe(2);
      expect(svc.mesurerEroom(id, 4_100, 2)?.dernierPoids).toBe(4_100);
    });

    it("ignore la mesure d'une page déjà close ou d'une autre page", () => {
      const { svc } = service();
      const { id } = svc.creer();
      svc.ouvrirPageEroom(id, "T1", 130_000);
      svc.mesurerEroom(id, 135_000, 1);
      svc.ouvrirPageEroom(id, "T2", 4_000);

      const attendu = { dernierPoids: 135_000, dernierPalier: "T2", poidsTotal: 135_000, pages: 1 };
      expect(svc.mesurerEroom(id, 135_000, 1)).toEqual(attendu); // balise tardive de T1
      expect(svc.mesurerEroom(id, 9_000, 7)).toEqual(attendu); // numéro inconnu
      svc.mesurerEroom(id, 4_000, 2);
      expect(svc.mesurerEroom(id, 4_000, 2)?.pages).toBe(2); // pas deux fois la même page
      expect(svc.mesurerEroom(id, 4_000)?.pages).toBe(2); // ni sans numéro
    });

    it("clôt une page quittée sans mesure avec ses ressources nécessaires", () => {
      const { svc } = service();
      const { id } = svc.creer();
      svc.ouvrirPageEroom(id, "T0", 4_400_000);
      expect(svc.cloturerPageEroom(id)).toEqual({
        dernierPoids: 4_400_000,
        dernierPalier: "T0",
        poidsTotal: 4_400_000,
        pages: 1,
      });
      expect(svc.cloturerPageEroom(id)?.pages).toBe(1);
      expect(svc.mesurerEroom(id, 4_400_000, 1)?.pages).toBe(1);
      expect(svc.cloturerPageEroom(undefined)).toBeUndefined();
    });
  });

  it("cumule les mesures de pages successives", () => {
    const { svc } = service();
    const { id } = svc.creer();
    svc.ouvrirPageEroom(id, "T2", 1_000);
    svc.mesurerEroom(id, 12_000, 1);
    svc.ouvrirPageEroom(id, "T2", 1_000);
    expect(svc.mesurerEroom(id, 8_000, 2)).toEqual({
      dernierPoids: 8_000,
      dernierPalier: "T2",
      poidsTotal: 20_000,
      pages: 2,
    });
  });
});
