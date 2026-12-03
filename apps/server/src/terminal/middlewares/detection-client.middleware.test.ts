import { describe, expect, it } from "vitest";
import { veutDuTexte } from "./detection-client.middleware";

describe("détection du client (port du middleware cURL_me)", () => {
  it.each([
    ["curl/8.5.0", "*/*", true],
    ["Wget/1.21", "", true],
    ["HTTPie/3.2", "application/json, */*", true],
    ["curl/8.5.0", "text/html", false],
    ["curl/8.5.0", "text/plain, text/html", true],
    ["Mozilla/5.0", "*/*", false],
    [undefined, undefined, false],
  ])("UA %s, Accept %s → texte : %s", (ua, accept, attendu) => {
    expect(veutDuTexte(ua, accept)).toBe(attendu);
  });
});
