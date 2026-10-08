import { z } from "zod";
import type { DiagramaGuardado } from "./diagramas.js";
import type { Dificultad } from "./ejercicios.js";

/*
 * Resolución de ejercicios por el estudiante (HU-13, versión mínima). Por
 * ahora el estudiante ve todos los ejercicios publicados; la ruta por grupo y
 * nivel (HU-15, HU-16) reemplazará ese listado. El diagrama de referencia
 * nunca llega al estudiante.
 */

export const EstadoResolucion = z.enum(["sin-empezar", "en-curso", "terminado"]);
export type EstadoResolucion = z.infer<typeof EstadoResolucion>;

export const ETIQUETA_RESOLUCION: Record<EstadoResolucion, string> = {
  "sin-empezar": "Sin empezar",
  "en-curso": "En curso",
  terminado: "Terminado",
};

/** Un ejercicio publicado, tal como lo ve el estudiante en su listado. */
export interface EjercicioDisponible {
  id: number;
  titulo: string;
  dificultad: Dificultad;
  estado: EstadoResolucion;
  /** Última vez que el estudiante guardó su solución; null si no la ha abierto. */
  actualizadoEn: string | null;
  retroalimentaciones: number;
}

/** Lo que el estudiante necesita para resolver: sin el diagrama de referencia. */
export interface EnunciadoEjercicio {
  id: number;
  titulo: string;
  minimundo: string;
  dificultad: Dificultad;
}

export interface Resolucion {
  ejercicio: EnunciadoEjercicio;
  diagrama: DiagramaGuardado;
  terminadoEn: string | null;
}

/** HU-13. Marcar (o desmarcar) la solución como terminada. La marca la pone el estudiante. */
export const MarcarTerminadoEntrada = z.object({ terminado: z.boolean() });
export type MarcarTerminadoEntrada = z.infer<typeof MarcarTerminadoEntrada>;
