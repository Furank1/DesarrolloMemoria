import type { ProveedorIA } from "@der/shared";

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
