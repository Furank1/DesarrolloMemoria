import { z } from "zod";
import { EstadoCuenta } from "./roles.js";

/** HU-05. Cuenta de estudiante tal como la ve el docente. Las fechas vienen de SQLite, en UTC. */
export const CuentaEstudiante = z.object({
  id: z.number().int().positive(),
  nombre: z.string(),
  correo: z.string(),
  estado: EstadoCuenta,
  creadoEn: z.string(),
  desactivadoEn: z.string().nullable(),
  grupos: z.array(z.object({ id: z.number().int(), nombre: z.string() })),
});
export type CuentaEstudiante = z.infer<typeof CuentaEstudiante>;

/** HU-05. Constancia de una cuenta eliminada. */
export const CuentaEliminada = z.object({
  id: z.number().int().positive(),
  nombre: z.string(),
  correo: z.string(),
  registradoEn: z.string(),
  eliminadoEn: z.string(),
});
export type CuentaEliminada = z.infer<typeof CuentaEliminada>;

/** HU-05. Lo que se pierde al eliminar una cuenta, para advertirlo antes. */
export const ImpactoEliminacion = z.object({
  diagramas: z.number().int(),
  retroalimentaciones: z.number().int(),
  grupos: z.number().int(),
});
export type ImpactoEliminacion = z.infer<typeof ImpactoEliminacion>;

/** HU-05. Desactivar o reactivar una cuenta. */
export const CambioEstadoEntrada = z.object({
  estado: EstadoCuenta,
});
export type CambioEstadoEntrada = z.infer<typeof CambioEstadoEntrada>;
