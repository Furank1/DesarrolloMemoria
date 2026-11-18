import { Router } from "express";
import { AgregarIntegrantesEntrada, AsignarEjerciciosEntrada, GrupoEntrada, ReordenarNivelEntrada } from "@der/shared";
import { requiereRol } from "../auth/middleware.js";
import { idDeRuta } from "../parametros.js";
import { avanceGrupo, solucionDeIntegrante } from "./avance.js";
import { asignarEjercicios, quitarEjercicio, reordenarNivel } from "./ruta.js";
import { actualizarGrupo, agregarIntegrantes, crearGrupo, eliminarGrupo, listarGrupos, obtenerGrupo, quitarIntegrante } from "./servicio.js";

export const rutasGrupos = Router();

// Estas rutas son del docente; el estudiante ve sus grupos en /api/progresion (HU-16).
rutasGrupos.use(requiereRol("docente"));

const idDe = (valor: string | undefined, mensaje = "No existe un grupo con ese identificador.") => idDeRuta(valor, mensaje);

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

/** HU-14. Agregar integrantes, uno o varios de una vez. */
rutasGrupos.post("/:id/integrantes", (req, res) => {
  const { usuarioIds } = AgregarIntegrantesEntrada.parse(req.body);
  res.status(201).json({ grupo: agregarIntegrantes(idDe(req.params.id), usuarioIds) });
});

/** HU-14. Quitar un integrante. */
rutasGrupos.delete("/:id/integrantes/:usuarioId", (req, res) => {
  const usuarioId = idDe(req.params.usuarioId, "Ese estudiante no integra este grupo.");
  res.json({ grupo: quitarIntegrante(idDe(req.params.id), usuarioId) });
});

/** HU-15. Asignar ejercicios publicados a la ruta del grupo, uno o varios de una vez. */
rutasGrupos.post("/:id/ruta", (req, res) => {
  const id = idDe(req.params.id);
  asignarEjercicios(id, AsignarEjerciciosEntrada.parse(req.body).ejercicioIds);
  res.status(201).json({ grupo: obtenerGrupo(id) });
});

/** HU-15. Reordenar los ejercicios de un nivel. */
rutasGrupos.put("/:id/ruta/orden", (req, res) => {
  const id = idDe(req.params.id);
  const { nivel, ejercicios } = ReordenarNivelEntrada.parse(req.body);
  reordenarNivel(id, nivel, ejercicios);
  res.json({ grupo: obtenerGrupo(id) });
});

/** HU-15. Quitar un ejercicio de la ruta; las soluciones se conservan. */
rutasGrupos.delete("/:id/ruta/:ejercicioId", (req, res) => {
  const id = idDe(req.params.id);
  quitarEjercicio(id, idDe(req.params.ejercicioId, "Ese ejercicio no está en la ruta de este grupo."));
  res.json({ grupo: obtenerGrupo(id) });
});

/** HU-17. Avance de los integrantes por la ruta del grupo. */
rutasGrupos.get("/:id/avance", (req, res) => {
  res.json({ avance: avanceGrupo(idDe(req.params.id)) });
});

/** HU-17. La solución de un integrante en un ejercicio de la ruta, solo para mirarla. */
rutasGrupos.get("/:id/integrantes/:usuarioId/soluciones/:ejercicioId", (req, res) => {
  const usuarioId = idDe(req.params.usuarioId, "Ese estudiante no integra este grupo.");
  const ejercicioId = idDe(req.params.ejercicioId, "Ese ejercicio no está en la ruta de este grupo.");
  res.json({ solucion: solucionDeIntegrante(idDe(req.params.id), usuarioId, ejercicioId) });
});
