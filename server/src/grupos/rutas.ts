import { Router } from "express";
import { z } from "zod";
import { AgregarIntegranteEntrada, GrupoEntrada } from "@der/shared";
import { requiereRol } from "../auth/middleware.js";
import { ErrorHttp } from "../errores.js";
import { actualizarGrupo, agregarIntegrante, crearGrupo, eliminarGrupo, listarGrupos, obtenerGrupo, quitarIntegrante } from "./servicio.js";

export const rutasGrupos = Router();

// La vista del estudiante sobre sus grupos (HU-16) tendrá sus propias rutas; estas son del docente.
rutasGrupos.use(requiereRol("docente"));

const Id = z.coerce.number().int().positive();

function idDe(valor: string, mensaje = "No existe un grupo con ese identificador."): number {
  const id = Id.safeParse(valor);
  if (!id.success) throw new ErrorHttp(404, mensaje);
  return id.data;
}

/** HU-14. */
rutasGrupos.get("/", (_req, res) => {
  res.json({ grupos: listarGrupos() });
});

/** HU-14. */
rutasGrupos.post("/", (req, res) => {
  res.status(201).json({ grupo: crearGrupo(GrupoEntrada.parse(req.body)) });
});

/** HU-14. Grupo con sus integrantes. */
rutasGrupos.get("/:id", (req, res) => {
  res.json({ grupo: obtenerGrupo(idDe(req.params.id)) });
});

/** HU-14. Nombre y descripción. */
rutasGrupos.put("/:id", (req, res) => {
  res.json({ grupo: actualizarGrupo(idDe(req.params.id), GrupoEntrada.parse(req.body)) });
});

/** HU-14. */
rutasGrupos.delete("/:id", (req, res) => {
  eliminarGrupo(idDe(req.params.id));
  res.status(204).end();
});

/** HU-14. Agregar un integrante. */
rutasGrupos.post("/:id/integrantes", (req, res) => {
  const { usuarioId } = AgregarIntegranteEntrada.parse(req.body);
  res.status(201).json({ grupo: agregarIntegrante(idDe(req.params.id), usuarioId) });
});

/** HU-14. Quitar un integrante. */
rutasGrupos.delete("/:id/integrantes/:usuarioId", (req, res) => {
  const usuarioId = idDe(req.params.usuarioId, "Ese estudiante no integra este grupo.");
  res.json({ grupo: quitarIntegrante(idDe(req.params.id), usuarioId) });
});
