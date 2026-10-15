import { Router } from "express";
import { requiereRol } from "../auth/middleware.js";
import { panelDocente } from "./servicio.js";

/** Panel de la página de inicio del docente (mejora sin historia). */
export const rutasPanel = Router();
rutasPanel.use(requiereRol("docente"));

rutasPanel.get("/", (_req, res) => {
  res.json({ panel: panelDocente() });
});
