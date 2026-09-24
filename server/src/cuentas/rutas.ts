import { Router } from "express";
import { z } from "zod";
import { CambioEstadoEntrada } from "@der/shared";
import { requiereRol } from "../auth/middleware.js";
import { ErrorHttp } from "../errores.js";
import { cambiarEstado, eliminarCuenta, impactoEliminacion, listarCuentas, listarEliminadas } from "./servicio.js";

export const rutasCuentas = Router();

rutasCuentas.use(requiereRol("docente"));

const Id = z.coerce.number().int().positive();

function idDe(valor: string): number {
  const id = Id.safeParse(valor);
  if (!id.success) throw new ErrorHttp(404, "No existe una cuenta de estudiante con ese identificador.");
  return id.data;
}

/** HU-05. Listado; la búsqueda y el filtro por estado se aplican en el cliente. */
rutasCuentas.get("/", (_req, res) => {
  res.json({ cuentas: listarCuentas() });
});

/** HU-05. Constancias de cuentas eliminadas. */
rutasCuentas.get("/eliminadas", (_req, res) => {
  res.json({ eliminadas: listarEliminadas() });
});

/** HU-05. Lo que se pierde al eliminar, para advertirlo antes. */
rutasCuentas.get("/:id/impacto", (req, res) => {
  res.json(impactoEliminacion(idDe(req.params.id)));
});

/** HU-05. Desactivar o reactivar. */
rutasCuentas.patch("/:id/estado", (req, res) => {
  const { estado } = CambioEstadoEntrada.parse(req.body);
  res.json({ cuenta: cambiarEstado(idDe(req.params.id), estado) });
});

/** HU-05. Eliminación definitiva. */
rutasCuentas.delete("/:id", (req, res) => {
  eliminarCuenta(idDe(req.params.id));
  res.status(204).end();
});
