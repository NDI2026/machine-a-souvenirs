import { act, renderHook } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { simulerMatchMedia } from "../test/media";
import { curseur, usePrefersReducedMotion } from "./hooks";

describe("usePrefersReducedMotion", () => {
  it.each([true, false])("reflète le réglage système initial (%s)", (reduit) => {
    simulerMatchMedia(reduit);

    const { result } = renderHook(() => usePrefersReducedMotion());

    expect(result.current).toBe(reduit);
  });

  it("suit les changements du réglage système", () => {
    const media = simulerMatchMedia(false);
    const { result } = renderHook(() => usePrefersReducedMotion());

    act(() => media.changer(true));

    expect(result.current).toBe(true);
  });

  it("se désabonne quand le composant est démonté", () => {
    const media = simulerMatchMedia(false);
    const { unmount } = renderHook(() => usePrefersReducedMotion());
    expect(media.auditeurs.size).toBe(1);

    unmount();

    expect(media.auditeurs.size).toBe(0);
  });
});

describe("curseur", () => {
  it.each([
    [true, "pointer"],
    [false, "auto"],
  ])("main=%s donne le curseur %s", (main, attendu) => {
    curseur(main);

    expect(document.body.style.cursor).toBe(attendu);
  });
});
