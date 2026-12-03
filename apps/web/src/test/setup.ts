import { cleanup } from "@testing-library/react";
import { afterEach, beforeEach, vi } from "vitest";
import { simulerMatchMedia } from "./media";

// Par défaut : aucune préférence système (animations complètes)
beforeEach(() => {
  simulerMatchMedia(false);
});

afterEach(() => {
  cleanup();
  vi.useRealTimers();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  sessionStorage.clear();
  document.body.style.cursor = "";
});
