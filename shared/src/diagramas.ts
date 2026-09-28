import { z } from "zod";
import { Diagrama, DiagramaCoherente } from "./diagrama.js";

/*
 * API de diagramas guardados (HU-09) y de la práctica libre (HU-10). Un
 * diagrama es de su dueño: nadie más puede verlo ni modificarlo.
 */

export const TituloDiagrama = z
  .string()
  .trim()
  .min(1, "Ponle un título al diagrama.")
  .max(120, "El título no puede superar los 120 caracteres.");

export const Enunciado = z.string().max(5000, "El enunciado no puede superar los 5000 caracteres.");

/** HU-10. Diagrama de práctica libre, tal como aparece en el listado. Fechas en UTC, desde SQLite. */
export const DiagramaResumen = z.object({
  id: z.number().int().positive(),
  titulo: z.string(),
  elementos: z.number().int(),
  creadoEn: z.string(),
  actualizadoEn: z.string(),
});
export type DiagramaResumen = z.infer<typeof DiagramaResumen>;

/** HU-09. Diagrama completo, para abrirlo en el diagramador. */
export const DiagramaGuardado = z.object({
  id: z.number().int().positive(),
  titulo: z.string(),
  enunciado: z.string(),
  ejercicioId: z.number().int().nullable(),
  contenido: Diagrama,
  actualizadoEn: z.string(),
});
export type DiagramaGuardado = z.infer<typeof DiagramaGuardado>;

/** HU-10. Nuevo diagrama de práctica libre; el enunciado es una nota opcional. */
export const CrearDiagramaEntrada = z.object({
  titulo: TituloDiagrama,
  enunciado: Enunciado.optional(),
});
export type CrearDiagramaEntrada = z.infer<typeof CrearDiagramaEntrada>;

/** HU-09. Cualquier combinación de campos; el guardado automático envía solo el contenido. */
export const ActualizarDiagramaEntrada = z.object({
  titulo: TituloDiagrama.optional(),
  enunciado: Enunciado.optional(),
  contenido: DiagramaCoherente.optional(),
});
export type ActualizarDiagramaEntrada = z.infer<typeof ActualizarDiagramaEntrada>;
