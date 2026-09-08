import type { ZodError } from "zod";

/** Primer mensaje de error por campo, para mostrarlo bajo cada entrada del formulario. */
export function erroresPorCampo(error: ZodError): Record<string, string> {
  const salida: Record<string, string> = {};
  for (const problema of error.issues) {
    const clave = problema.path.join(".");
    if (clave && !(clave in salida)) salida[clave] = problema.message;
  }
  return salida;
}
