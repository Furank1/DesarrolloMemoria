import { z } from "zod";
import type { Diagrama } from "./diagrama.js";
import { Dificultad, ETIQUETA_DIFICULTAD } from "./ejercicios.js";
import type { EnunciadoEjercicio, EstadoResolucion } from "./resolucion.js";

/*
 * Grupos de trabajo (HU-14): el docente reúne estudiantes de un curso o
 * periodo y les arma una ruta de ejercicios por nivel (HU-15). El nivel de un
 * ejercicio en la ruta es siempre su dificultad.
 */

export const NombreGrupo = z
  .string()
  .trim()
  .min(1, "Ponle un nombre al grupo.")
  .max(80, "El nombre no puede superar los 80 caracteres.");

export const DescripcionGrupo = z.string().trim().max(500, "La descripción no puede superar los 500 caracteres.");

/** HU-14. Grupo tal como aparece en el listado. */
export const GrupoResumen = z.object({
  id: z.number().int().positive(),
  nombre: z.string(),
  descripcion: z.string(),
  integrantes: z.number().int(),
  ejercicios: z.number().int(),
  creadoEn: z.string(),
});
export type GrupoResumen = z.infer<typeof GrupoResumen>;

export const Integrante = z.object({
  id: z.number().int().positive(),
  nombre: z.string(),
  correo: z.string(),
  agregadoEn: z.string(),
});
export type Integrante = z.infer<typeof Integrante>;

/** HU-15. Un ejercicio en la ruta del grupo. */
export const EjercicioEnRuta = z.object({
  id: z.number().int().positive(),
  titulo: z.string(),
  nivel: Dificultad,
  /** Soluciones que ya tienen los integrantes del grupo, para advertirlo antes de quitarlo. */
  soluciones: z.number().int(),
});
export type EjercicioEnRuta = z.infer<typeof EjercicioEnRuta>;

/** HU-15. Un nivel de la ruta, con sus ejercicios en el orden que fijó el docente. */
export const NivelRuta = z.object({
  nivel: Dificultad,
  ejercicios: z.array(EjercicioEnRuta),
});
export type NivelRuta = z.infer<typeof NivelRuta>;

/** HU-14 y HU-15. Grupo con sus integrantes y su ruta (siempre los tres niveles, en orden creciente). */
export const GrupoDetalle = z.object({
  id: z.number().int().positive(),
  nombre: z.string(),
  descripcion: z.string(),
  ejercicios: z.number().int(),
  creadoEn: z.string(),
  integrantes: z.array(Integrante),
  ruta: z.array(NivelRuta),
});
export type GrupoDetalle = z.infer<typeof GrupoDetalle>;

/** HU-14. Crear o editar un grupo. */
export const GrupoEntrada = z.object({
  nombre: NombreGrupo,
  descripcion: DescripcionGrupo.optional(),
});
export type GrupoEntrada = z.infer<typeof GrupoEntrada>;

/** Cuántos elementos se agregan como máximo de una vez: holgado para un curso completo. */
export const MAX_POR_LOTE = 500;

/** Identificadores de un lote: al menos uno, sin repetir. */
const Lote = (falta: string) =>
  z
    .array(z.number().int().positive())
    .min(1, falta)
    .max(MAX_POR_LOTE, `Se agregan a lo más ${MAX_POR_LOTE} de una vez.`)
    .refine((ids) => new Set(ids).size === ids.length, "La lista repite un elemento.");

/** HU-14. Agregar estudiantes registrados, uno o varios de una vez. */
export const AgregarIntegrantesEntrada = z.object({
  usuarioIds: Lote("Elige al menos un estudiante."),
});
export type AgregarIntegrantesEntrada = z.infer<typeof AgregarIntegrantesEntrada>;

/**
 * HU-15. Asignar ejercicios publicados a la ruta, uno o varios de una vez.
 * Dentro de cada nivel quedan al final, en el orden de la lista.
 */
export const AsignarEjerciciosEntrada = z.object({
  ejercicioIds: Lote("Elige al menos un ejercicio."),
});
export type AsignarEjerciciosEntrada = z.infer<typeof AsignarEjerciciosEntrada>;

/** HU-15. Nuevo orden de los ejercicios de un nivel: exactamente los que ya tiene. */
export const ReordenarNivelEntrada = z.object({
  nivel: Dificultad,
  ejercicios: z.array(z.number().int().positive()).min(1, "Indica el orden de los ejercicios del nivel."),
});
export type ReordenarNivelEntrada = z.infer<typeof ReordenarNivelEntrada>;

/**
 * HU-15. Nivel que quedaría vacío entre dos niveles con ejercicios, o null si
 * la ruta no tiene huecos. Un hueco haría que el estudiante pase por un nivel
 * sin nada que resolver, así que el docente no puede dejarlo.
 */
export function huecoEnRuta(cantidades: Record<Dificultad, number>): Dificultad | null {
  const niveles = Dificultad.options;
  const conEjercicios = niveles.map((n) => cantidades[n] > 0);
  const primero = conEjercicios.indexOf(true);
  const ultimo = conEjercicios.lastIndexOf(true);
  for (let i = primero + 1; i < ultimo; i++) if (!conEjercicios[i]) return niveles[i]!;
  return null;
}

/**
 * HU-15. Hueco que dejaría agregar a la ruta ejercicios de estos niveles (uno
 * por ejercicio). Se revisa el lote completo y no cada ejercicio por separado:
 * un Básico y un Intermedio juntos son válidos aunque el Intermedio solo no lo sea.
 */
export function huecoAlAgregar(cantidades: Record<Dificultad, number>, niveles: Dificultad[]): Dificultad | null {
  const final = { ...cantidades };
  for (const n of niveles) final[n] += 1;
  return huecoEnRuta(final);
}

/** HU-15. Por qué un nivel no puede quedar vacío, en palabras del docente. */
export function mensajeHueco(nivel: Dificultad): string {
  return `El nivel ${ETIQUETA_DIFICULTAD[nivel]} no puede quedar vacío entre otros dos niveles con ejercicios.`;
}

/** HU-17. Avance de un integrante por la ruta del grupo. */
export interface AvanceIntegrante {
  id: number;
  nombre: string;
  correo: string;
  /** El nivel más alto que desbloqueó; null si la ruta está vacía. */
  nivel: Dificultad | null;
  completados: number;
  /** Estado de cada ejercicio de la ruta, por id. */
  estados: Record<number, EstadoResolucion>;
  /** La última vez que guardó o terminó una solución de la ruta; null si no la ha empezado. */
  ultimaActividad: string | null;
}

/** HU-17. Un ejercicio de la ruta con cuántos integrantes lo completaron. */
export interface AvanceEjercicio {
  id: number;
  titulo: string;
  nivel: Dificultad;
  completados: number;
}

/** HU-17. Avance del grupo: por integrante y por ejercicio. No incluye retroalimentaciones. */
export interface AvanceGrupo {
  integrantes: AvanceIntegrante[];
  ejercicios: AvanceEjercicio[];
}

/** HU-17. La solución de un integrante, para que el docente la mire sin modificarla. */
export interface SolucionIntegrante {
  grupo: { id: number; nombre: string };
  integrante: { id: number; nombre: string };
  ejercicio: EnunciadoEjercicio;
  contenido: Diagrama;
  terminadoEn: string | null;
  actualizadoEn: string;
}
