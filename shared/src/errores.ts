import type { ZodError } from "zod";

/**
 * Primer mensaje de error por campo de un ZodError. El servidor lo envía como
 * `campos` y el cliente lo usa para validar los formularios antes de enviarlos.
 * Un problema sin ruta (del objeto completo) queda bajo la clave "_".
 */
export function camposDeZod(error: ZodError): Record<string, string> {
  const campos: Record<string, string> = {};
  for (const problema of error.issues) {
    const clave = problema.path.join(".") || "_";
    if (!(clave in campos)) campos[clave] = problema.message;
  }
  return campos;
}
