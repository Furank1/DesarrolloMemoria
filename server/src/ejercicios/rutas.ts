import { Router } from "express";
import { z } from "zod";
import { ActualizarEjercicioEntrada, CambioEstadoEjercicioEntrada, CrearEjercicioEntrada } from "@der/shared";
import { requiereRol } from "../auth/middleware.js";
import { ErrorHttp } from "../errores.js";
import {
  actualizarEjercicio,
  cambiarEstadoEjercicio,
  crearEjercicio,
  eliminarEjercicio,
  impactoEjercicio,
  listarEjercicios,
  obtenerEjercicio,
} from "./servicio.js";

export const rutasEjercicios = Router();

// La resolución por parte del estudiante (HU-13) tendrá sus propias rutas; estas son del docente.
rutasEjercicios.use(requiereRol("docente"));

const Id = z.coerce.number().int().positive();

function idDe(valor: string): number {
  const id = Id.safeParse(valor);
  if (!id.success) throw new ErrorHttp(404, "No existe un ejercicio con ese identificador.");
  return id.data;
}

/** HU-12. Listado; la búsqueda y los filtros se aplican en el cliente. */
rutasEjercicios.get("/", (_req, res) => {
  res.json({ ejercicios: listarEjercicios() });
});

/** HU-11. Nuevo ejercicio en borrador. */
rutasEjercicios.post("/", (req, res) => {
  const { titulo } = CrearEjercicioEntrada.parse(req.body);
  res.status(201).json({ ejercicio: crearEjercicio(titulo) });
});

/** HU-11. */
rutasEjercicios.get("/:id", (req, res) => {
  res.json({ ejercicio: obtenerEjercicio(idDe(req.params.id)) });
});

/** HU-11 y HU-12. Guardar cambios. */
rutasEjercicios.put("/:id", (req, res) => {
  res.json({ ejercicio: actualizarEjercicio(idDe(req.params.id), ActualizarEjercicioEntrada.parse(req.body)) });
});

/** HU-12. Publicar o despublicar. */
rutasEjercicios.patch("/:id/estado", (req, res) => {
  const { estado } = CambioEstadoEjercicioEntrada.parse(req.body);
  res.json({ ejercicio: cambiarEstadoEjercicio(idDe(req.params.id), estado) });
});

/** HU-12. Lo que se pierde al eliminar. */
rutasEjercicios.get("/:id/impacto", (req, res) => {
  res.json(impactoEjercicio(idDe(req.params.id)));
});

/** HU-12. */
rutasEjercicios.delete("/:id", (req, res) => {
  eliminarEjercicio(idDe(req.params.id));
  res.status(204).end();
});
