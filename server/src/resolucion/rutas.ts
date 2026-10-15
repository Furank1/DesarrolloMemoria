import { Router } from "express";
import { MarcarTerminadoEntrada } from "@der/shared";
import { requiereRol } from "../auth/middleware.js";
import { idDeRuta } from "../parametros.js";
import { abrirResolucion, marcarTerminado } from "./servicio.js";

/** HU-13. Resolución de ejercicios por el estudiante; el listado está en /api/progresion (HU-16). */
export const rutasResolucion = Router();
rutasResolucion.use(requiereRol("estudiante"));

const idDe = (valor: string | undefined) => idDeRuta(valor, "Ese ejercicio no existe o ya no está disponible.");

/** Abre (y la primera vez crea) la solución del estudiante. */
rutasResolucion.post("/:ejercicioId", (req, res) => {
  res.json(abrirResolucion(req.usuario!.id, idDe(req.params.ejercicioId)));
});

rutasResolucion.put("/:ejercicioId/terminado", (req, res) => {
  const { terminado } = MarcarTerminadoEntrada.parse(req.body);
  res.json(marcarTerminado(req.usuario!.id, idDe(req.params.ejercicioId), terminado));
});
