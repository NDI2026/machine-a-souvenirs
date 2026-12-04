import { describe, expect, it, vi } from "vitest";
import { FONDU_MS, SON_LANCER, SON_ROULETTE, arreterSon, jouerSon } from "./sons";

describe("jouerSon", () => {
  it("joue le son depuis le début, en réutilisant le même lecteur", () => {
    const play = vi.mocked(HTMLMediaElement.prototype.play);
    jouerSon("/sons/essai-a.mp3");
    jouerSon("/sons/essai-a.mp3");
    expect(play).toHaveBeenCalledTimes(2);
    const [premier, second] = play.mock.contexts as HTMLAudioElement[];
    expect(premier).toBe(second);
    expect(premier?.src).toMatch(/\/sons\/essai-a\.mp3$/);
    expect(premier?.currentTime).toBe(0);
  });

  it("reste silencieux si le navigateur refuse la lecture", async () => {
    vi.mocked(HTMLMediaElement.prototype.play).mockRejectedValue(new DOMException("refus"));
    expect(() => jouerSon("/sons/essai-b.mp3")).not.toThrow();
    await Promise.resolve();
  });

  it("reste silencieux si la lecture lève une erreur", () => {
    vi.mocked(HTMLMediaElement.prototype.play).mockImplementation(() => {
      throw new Error("pas d'audio");
    });
    expect(() => jouerSon("/sons/essai-c.mp3")).not.toThrow();
  });

  it("pointe vers les sons de la roulette", () => {
    expect(SON_LANCER).toBe("/sons/faites-vos-jeux.mp3");
    expect(SON_ROULETTE).toBe("/sons/roulette.mp3");
  });
});

describe("arreterSon", () => {
  const lecteur = () =>
    vi.mocked(HTMLMediaElement.prototype.play).mock.contexts.at(-1) as HTMLAudioElement;
  const pause = () => vi.mocked(HTMLMediaElement.prototype.pause);

  it("baisse le volume en fondu, puis met en pause et rembobine", () => {
    vi.useFakeTimers();
    jouerSon("/sons/essai-d.mp3");
    const son = lecteur();
    const volume = son.volume;
    son.currentTime = 3;

    arreterSon("/sons/essai-d.mp3");
    vi.advanceTimersByTime(FONDU_MS / 2);
    expect(son.volume).toBeLessThan(volume);
    expect(son.volume).toBeGreaterThan(0);
    expect(pause()).not.toHaveBeenCalled();

    vi.advanceTimersByTime(FONDU_MS);
    expect(pause()).toHaveBeenCalledOnce();
    expect(son.currentTime).toBe(0);
    expect(son.volume).toBe(volume); // prêt pour le lancer suivant
  });

  it("un nouveau lancer pendant le fondu repart à plein volume, sans être coupé", () => {
    vi.useFakeTimers();
    jouerSon("/sons/essai-e.mp3");
    const son = lecteur();
    const volume = son.volume;

    arreterSon("/sons/essai-e.mp3");
    vi.advanceTimersByTime(FONDU_MS / 2);
    jouerSon("/sons/essai-e.mp3");
    vi.advanceTimersByTime(FONDU_MS * 2);

    expect(son.volume).toBe(volume);
    expect(pause()).not.toHaveBeenCalled();
  });

  it("ne fait rien pour un son jamais joué", () => {
    expect(() => arreterSon("/sons/jamais.mp3")).not.toThrow();
    expect(pause()).not.toHaveBeenCalled();
  });
});
