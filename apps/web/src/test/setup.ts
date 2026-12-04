import { cleanup } from "@testing-library/react";
import { afterEach, beforeEach, vi } from "vitest";
import { simulerMatchMedia } from "./media";

// Par défaut : aucune préférence système (animations complètes)
beforeEach(() => {
  simulerMatchMedia(false);
  // jsdom ne sait pas lire de son : on simule une lecture acceptée.
  vi.spyOn(HTMLMediaElement.prototype, "play").mockResolvedValue();
  vi.spyOn(HTMLMediaElement.prototype, "pause").mockImplementation(() => {});
});

afterEach(() => {
  cleanup();
  vi.useRealTimers();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  sessionStorage.clear();
  localStorage.clear();
  document.body.style.cursor = "";
});
