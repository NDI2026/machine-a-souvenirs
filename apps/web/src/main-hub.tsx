import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { HubApp } from "./HubApp";
import "./theme/fonts";
import "./theme/tokens.css";

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <HubApp />
  </StrictMode>,
);
