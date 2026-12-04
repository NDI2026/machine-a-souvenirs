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
    expect(svc.definirPalierEroom(session.id, "T2")?.dernierPalier).toBe("T2");
    expect(svc.mesurerEroom(session.id, 12_000)).toEqual({
      dernierPoids: 12_000,
      dernierPalier: "T2",
      poidsTotal: 12_000,
      pages: 1,
    });
    expect(svc.mesurerEroom(session.id, 8_000)).toEqual({
      dernierPoids: 8_000,
      dernierPalier: "T2",
      poidsTotal: 20_000,
      pages: 2,
    });
    expect(svc.mesurerEroom(undefined, 1_000)).toBeUndefined();
    expect(svc.definirPalierEroom(undefined, "T3")).toBeUndefined();
  });
});
