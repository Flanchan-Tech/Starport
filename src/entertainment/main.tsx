import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { EntertainmentBar } from "./EntertainmentBar";
import "../styles/entertainment.css";

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <EntertainmentBar />
  </StrictMode>,
);
