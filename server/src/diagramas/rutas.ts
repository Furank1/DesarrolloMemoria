import { Router } from "express";
import { z } from "zod";
import { ActualizarDiagramaEntrada, CrearDiagramaEntrada } from "@der/shared";
import { requiereRol } from "../auth/middleware.js";
import { ErrorHttp } from "../errores.js";
import { actualizar, crearPractica, eliminarPractica, listarPractica, obtener } from "./servicio.js";

export const rutasDiagramas = Router();

// El docente construye sus diagramas dentro de los ejercicios (HU-11), no aquí.
rutasDiagramas.use(requiereRol("estudiante"));

const Id = z.coerce.number().int().positive();

function idDe(valor: string): number {
  const id = Id.safeParse(valor);
  if (!id.success) throw new ErrorHttp(404, "No existe un diagrama tuyo con ese identificador.");
  return id.data;
}

/** HU-10. Listado de práctica libre. */
rutasDiagramas.get("/", (req, res) => {
  res.json({ diagramas: listarPractica(req.usuario!.id) });
});

/** HU-10. Nuevo diagrama de práctica libre. */
rutasDiagramas.post("/", (req, res) => {
  res.status(201).json({ diagrama: crearPractica(req.usuario!.id, CrearDiagramaEntrada.parse(req.body)) });
});

/** HU-09. Abrir un diagrama guardado. */
rutasDiagramas.get("/:id", (req, res) => {
  res.json({ diagrama: obtener(req.usuario!.id, idDe(req.params.id)) });
});

/** HU-09. Guardar. */
rutasDiagramas.put("/:id", (req, res) => {
  res.json({ diagrama: actualizar(req.usuario!.id, idDe(req.params.id), ActualizarDiagramaEntrada.parse(req.body)) });
});

/** HU-10. Eliminar un diagrama de práctica libre. */
rutasDiagramas.delete("/:id", (req, res) => {
  eliminarPractica(req.usuario!.id, idDe(req.params.id));
  res.status(204).end();
});
