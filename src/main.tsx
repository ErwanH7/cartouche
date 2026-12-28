import { createRoot } from "react-dom/client";
import "@fontsource-variable/archivo/standard.css";
import "@fontsource/m-plus-rounded-1c/latin-500.css";
import "@fontsource/m-plus-rounded-1c/latin-800.css";
import "./styles.css";
import "./nuit.css";
import "./console.css";
import { App } from "./App";
createRoot(document.getElementById("root")!).render(<App />);
