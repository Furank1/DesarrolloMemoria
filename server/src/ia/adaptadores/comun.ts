import type { CodigoErrorIA } from "@der/shared";
import { config } from "../../config.js";
import { ErrorIA } from "../errores.js";

/**
 * Deja constancia de un fallo del proveedor. Solo el proveedor, el estado HTTP
 * y el código: nunca el mensaje del proveedor ni datos de la solicitud.
 */
export function registrarFallo(proveedor: string, estado: number | undefined, codigo: CodigoErrorIA): void {
  if (!config.esPrueba) console.warn(`[ia] ${proveedor}: estado ${estado ?? "sin respuesta"} -> ${codigo}`);
}

export function fallo(proveedor: string, estado: number | undefined, codigo: CodigoErrorIA): ErrorIA {
  registrarFallo(proveedor, estado, codigo);
  return new ErrorIA(codigo);
}

/** Traducción por estado HTTP, para los casos que el proveedor no distingue mejor. */
export function codigoPorEstado(estado: number): CodigoErrorIA {
  if (estado === 401) return "clave-invalida";
  if (estado === 402) return "sin-credito";
  if (estado === 403) return "sin-permiso";
  if (estado === 404) return "modelo-no-disponible";
  if (estado === 408) return "tiempo-agotado";
  if (estado === 429) return "cuota-agotada";
  if (estado >= 500) return "proveedor-no-disponible";
  return "modelo-no-disponible";
}

/** Falla sin respuesta HTTP: cancelación, tiempo agotado o red. */
export function falloSinRespuesta(proveedor: string, error: unknown, senal?: AbortSignal): ErrorIA {
  if (senal?.aborted) return fallo(proveedor, undefined, "cancelada");
  if (error instanceof Error && error.name === "TimeoutError") return fallo(proveedor, undefined, "tiempo-agotado");
  return fallo(proveedor, undefined, "proveedor-no-disponible");
}

/** Combina la cancelación de quien llama con el tiempo máximo de espera. */
export function senalConEspera(tiempoEsperaMs: number, senal?: AbortSignal): AbortSignal {
  const tiempo = AbortSignal.timeout(tiempoEsperaMs);
  return senal ? AbortSignal.any([senal, tiempo]) : tiempo;
}

export const tiempoPorDefecto = () => config.iaTiempoEsperaMs;
