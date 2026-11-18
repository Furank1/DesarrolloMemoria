import type { ProveedorIA } from "@der/shared";
import { config } from "../../config.js";
import { puertoTunel } from "../universidad/conexion.js";

/**
 * Direcciones de cada proveedor. Viven solo en el servidor: el usuario elige un
 * proveedor de la lista, nunca una dirección, así que el servidor no puede ser
 * usado para hacer peticiones a sitios arbitrarios.
 */
export const URL_BASE: Record<ProveedorIA, string> = {
  openrouter: "https://openrouter.ai/api/v1",
  // Gemini ofrece un endpoint compatible con el formato de OpenAI.
  gemini: "https://generativelanguage.googleapis.com/v1beta/openai",
  openai: "https://api.openai.com/v1",
  anthropic: "https://api.anthropic.com",
};

/**
 * Dirección del modelo de la universidad. La fija quien despliega, nunca el
 * usuario: con el túnel SSH es el puerto local que abre el propio servidor;
 * sin él, IA_UNIVERSIDAD_URL. Es null mientras el túnel está caído.
 */
export function urlUniversidad(): string | null {
  const u = config.universidad;
  if (!u) return null;
  if (!u.ssh) return u.url;
  const puerto = puertoTunel();
  return puerto === null ? null : `http://127.0.0.1:${puerto}/v1`;
}
