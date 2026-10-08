import { z } from "zod";
import { Diagrama, DiagramaCoherente, type ContenidoDiagrama } from "./diagrama.js";

/*
 * Ejercicios del docente (HU-11, HU-12): un minimundo, su nivel de dificultad
 * y el diagrama de referencia contra el que se compara la solución.
 */

/** Niveles de dificultad, en orden creciente. Son también los niveles de la ruta de un grupo (HU-15). */
export const Dificultad = z.enum(["basico", "intermedio", "avanzado"]);
export type Dificultad = z.infer<typeof Dificultad>;

export const ETIQUETA_DIFICULTAD: Record<Dificultad, string> = {
  basico: "Básico",
  intermedio: "Intermedio",
  avanzado: "Avanzado",
};

export const EstadoEjercicio = z.enum(["borrador", "publicado"]);
export type EstadoEjercicio = z.infer<typeof EstadoEjercicio>;

export const TituloEjercicio = z
  .string()
  .trim()
  .min(1, "Ponle un título al ejercicio.")
  .max(120, "El título no puede superar los 120 caracteres.");

export const Minimundo = z.string().max(10000, "El minimundo no puede superar los 10000 caracteres.");

/** HU-12. Ejercicio tal como aparece en el listado. Fechas en UTC, desde SQLite. */
export const EjercicioResumen = z.object({
  id: z.number().int().positive(),
  titulo: z.string(),
  dificultad: Dificultad.nullable(),
  estado: EstadoEjercicio,
  /** Grupos que lo tienen en su ruta. */
  grupos: z.number().int(),
  /** Soluciones de estudiantes asociadas. */
  soluciones: z.number().int(),
  actualizadoEn: z.string(),
});
export type EjercicioResumen = z.infer<typeof EjercicioResumen>;

/** HU-11. Ejercicio completo, para el editor del docente. */
export const Ejercicio = z.object({
  id: z.number().int().positive(),
  titulo: z.string(),
  minimundo: z.string(),
  dificultad: Dificultad.nullable(),
  referencia: Diagrama,
  estado: EstadoEjercicio,
  actualizadoEn: z.string(),
});
export type Ejercicio = z.infer<typeof Ejercicio>;

/** HU-11. Un ejercicio nace como borrador, solo con su título. */
export const CrearEjercicioEntrada = z.object({
  titulo: TituloEjercicio,
});
export type CrearEjercicioEntrada = z.infer<typeof CrearEjercicioEntrada>;

/** HU-11 y HU-12. Cualquier combinación de campos; el guardado automático envía todos. */
export const ActualizarEjercicioEntrada = z.object({
  titulo: TituloEjercicio.optional(),
  minimundo: Minimundo.optional(),
  dificultad: Dificultad.nullable().optional(),
  referencia: DiagramaCoherente.optional(),
});
export type ActualizarEjercicioEntrada = z.infer<typeof ActualizarEjercicioEntrada>;

/** HU-12. Publicar o despublicar. */
export const CambioEstadoEjercicioEntrada = z.object({
  estado: EstadoEjercicio,
});
export type CambioEstadoEjercicioEntrada = z.infer<typeof CambioEstadoEjercicioEntrada>;

/** HU-12. Lo que está asociado a un ejercicio, para advertirlo antes de eliminarlo. */
export const ImpactoEjercicio = z.object({
  grupos: z.number().int(),
  soluciones: z.number().int(),
  /** Retroalimentaciones de IA recibidas sobre esas soluciones. */
  retroalimentaciones: z.number().int(),
});
export type ImpactoEjercicio = z.infer<typeof ImpactoEjercicio>;

export interface RequisitoPublicacion {
  campo: "minimundo" | "dificultad" | "referencia";
  texto: string;
  cumple: boolean;
}

/**
 * HU-12. Lo que un ejercicio necesita para publicarse. Se muestra en el
 * editor como lista y el servidor lo exige al publicar.
 */
export function requisitosPublicacion(e: { minimundo: string; dificultad: Dificultad | null; referencia: ContenidoDiagrama }): RequisitoPublicacion[] {
  return [
    { campo: "minimundo", texto: "Minimundo redactado", cumple: e.minimundo.trim().length > 0 },
    { campo: "dificultad", texto: "Dificultad indicada", cumple: e.dificultad !== null },
    { campo: "referencia", texto: "Diagrama de referencia con al menos una entidad", cumple: e.referencia.nodos.some((n) => n.tipo === "entidad") },
  ];
}
