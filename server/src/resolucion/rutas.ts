import { Router } from "express";
import { z } from "zod";
import { MarcarTerminadoEntrada } from "@der/shared";
import { requiereRol } from "../auth/middleware.js";
import { ErrorHttp } from "../errores.js";
import { abrirResolucion, listarDisponibles, marcarTerminado } from "./servicio.js";

/** HU-13. Resolución de ejercicios por el estudiante. */
export const rutasResolucion = Router();
rutasResolucion.use(requiereRol("estudiante"));

const Id = z.coerce.number().int().positive();

function idDe(valor: string): number {
  const id = Id.safeParse(valor);
  if (!id.success) throw new ErrorHttp(404, "Ese ejercicio no existe o ya no está disponible.");
  return id.data;
}

rutasResolucion.get("/", (req, res) => {
  res.json({ ejercicios: listarDisponibles(req.usuario!.id) });
});

/** Abre (y la primera vez crea) la solución del estudiante. */
rutasResolucion.post("/:ejercicioId", (req, res) => {
  res.json(abrirResolucion(req.usuario!.id, idDe(req.params.ejercicioId)));
});

rutasResolucion.put("/:ejercicioId/terminado", (req, res) => {
  const { terminado } = MarcarTerminadoEntrada.parse(req.body);
  res.json(marcarTerminado(req.usuario!.id, idDe(req.params.ejercicioId), terminado));
});
