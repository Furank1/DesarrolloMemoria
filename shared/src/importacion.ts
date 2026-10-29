import { z } from "zod";
import type { Diagrama } from "./diagrama.js";

/*
 * Importación de imágenes (HU-23, HU-24). El docente sube la imagen de un DER
 * y el servidor la convierte, con el modelo de su acceso a IA, en un borrador
 * del diagrama de referencia. Aquí viven las reglas que cliente y servidor
 * comparten sobre qué imagen se admite.
 */

/** Formatos que admiten los cuatro proveedores. */
export const FORMATOS_IMAGEN = ["image/png", "image/jpeg", "image/webp"] as const;
export type FormatoImagen = (typeof FORMATOS_IMAGEN)[number];

/** Nombre de cada formato, para los mensajes. */
export const NOMBRE_FORMATO: Record<FormatoImagen, string> = { "image/png": "PNG", "image/jpeg": "JPG", "image/webp": "WEBP" };

/** Tamaño máximo del archivo. Anthropic rechaza imágenes de más de 5 MB; se deja margen. */
export const TAMANO_MAX_IMAGEN = 4 * 1024 * 1024;

/** Tamaño mínimo: algo menor no es una imagen legible de un diagrama. */
export const TAMANO_MIN_IMAGEN = 100;

const FORMATOS_TEXTO = FORMATOS_IMAGEN.map((f) => NOMBRE_FORMATO[f]).join(", ");

/** HU-24. Por qué no se admite una imagen, o null si se admite. */
export function problemaDeImagen({ tipo, tamano }: { tipo: string; tamano: number }): string | null {
  if (!(FORMATOS_IMAGEN as readonly string[]).includes(tipo)) return `El formato de la imagen no se admite. Usa una imagen ${FORMATOS_TEXTO}.`;
  if (tamano > TAMANO_MAX_IMAGEN) return `La imagen pesa más de ${TAMANO_MAX_IMAGEN / 1024 / 1024} MB. Recórtala o guárdala con menor resolución.`;
  if (tamano < TAMANO_MIN_IMAGEN) return "La imagen está vacía o dañada.";
  return null;
}

/** La imagen viaja en base64 dentro del JSON: el largo máximo corresponde al tamaño máximo del archivo. */
export const ImportarImagenEntrada = z.object({
  tipo: z.enum(FORMATOS_IMAGEN, { errorMap: () => ({ message: `El formato de la imagen no se admite. Usa una imagen ${FORMATOS_TEXTO}.` }) }),
  datos: z
    .string({ required_error: "Falta la imagen." })
    .max(Math.ceil(TAMANO_MAX_IMAGEN / 3) * 4, "La imagen supera el tamaño máximo.")
    .regex(/^[A-Za-z0-9+/]+={0,2}$/, "La imagen no está codificada correctamente."),
});
export type ImportarImagenEntrada = z.infer<typeof ImportarImagenEntrada>;

/** Resultado de una conversión: un borrador, que no se guarda hasta que el docente lo confirma. */
export interface ResultadoImportacion {
  diagrama: Diagrama;
  /** Modelo que respondió, según el proveedor. */
  modelo: string;
  /** Lo que reconoció el modelo, para el aviso del editor. */
  entidades: number;
  relaciones: number;
  atributos: number;
  /** Elementos que el modelo describió pero no se pudieron incorporar (por ejemplo, una relación con una entidad que no existe). */
  omitidos: number;
}
