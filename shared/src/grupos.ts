import { z } from "zod";

/*
 * Grupos de trabajo (HU-14): el docente reúne estudiantes de un curso o
 * periodo. La ruta de ejercicios de cada grupo llega con HU-15.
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

/** HU-14. Grupo con sus integrantes. */
export const GrupoDetalle = z.object({
  id: z.number().int().positive(),
  nombre: z.string(),
  descripcion: z.string(),
  ejercicios: z.number().int(),
  creadoEn: z.string(),
  integrantes: z.array(Integrante),
});
export type GrupoDetalle = z.infer<typeof GrupoDetalle>;

/** HU-14. Crear o editar un grupo. */
export const GrupoEntrada = z.object({
  nombre: NombreGrupo,
  descripcion: DescripcionGrupo.optional(),
});
export type GrupoEntrada = z.infer<typeof GrupoEntrada>;

/** HU-14. Agregar un estudiante registrado. */
export const AgregarIntegranteEntrada = z.object({
  usuarioId: z.number().int().positive(),
});
export type AgregarIntegranteEntrada = z.infer<typeof AgregarIntegranteEntrada>;
