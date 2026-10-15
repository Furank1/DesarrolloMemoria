import { Router } from "express";
import { requiereRol } from "../auth/middleware.js";
import { idDeRuta } from "../parametros.js";
import { grupoDelEstudiante, misGrupos } from "./servicio.js";

/** HU-16. Los grupos del estudiante y su avance por la ruta de cada uno. */
export const rutasProgresion = Router();
rutasProgresion.use(requiereRol("estudiante"));

rutasProgresion.get("/", (req, res) => {
  res.json({ grupos: misGrupos(req.usuario!.id) });
});

rutasProgresion.get("/:grupoId", (req, res) => {
  const grupoId = idDeRuta(req.params.grupoId, "No integras un grupo con ese identificador.");
  res.json({ ruta: grupoDelEstudiante(req.usuario!.id, grupoId) });
});
