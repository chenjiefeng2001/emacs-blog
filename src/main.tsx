import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import "@fontsource/jetbrains-mono/latin-400.css";
import "@fontsource/jetbrains-mono/latin-700.css";
import "@fontsource/jetbrains-mono/latin-400-italic.css";
import "katex/dist/katex.min.css";
import "./styles/themes.css";
import "./styles/global.css";
import "./styles/emacs.css";
import "./styles/emacs-native.css";
import "./styles/tty.css";
import { App } from "./app/App";

const container = document.getElementById("root");
if (!container) throw new Error("#root element is missing");

createRoot(container).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
