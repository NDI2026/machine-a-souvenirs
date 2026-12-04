import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { SalleApp } from "./SalleApp";
import { salleIdDepuisChemin } from "./logic/navigation";
import "./theme/fonts";
import "./theme/tokens.css";

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <SalleApp idSalle={salleIdDepuisChemin(window.location.pathname)} />
  </StrictMode>,
);
