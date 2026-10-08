import type { ProveedorIA } from "@der/shared";
import { crearAdaptadorAnthropic } from "./adaptadores/anthropic.js";
import { crearAdaptadorCompatible } from "./adaptadores/compatibleOpenAI.js";
import type { AdaptadorIA } from "./adaptadores/tipos.js";

/**
 * Un adaptador por proveedor. Es un objeto mutable a propósito: las pruebas
 * reemplazan sus métodos con vi.spyOn para no llamar a ningún servicio real.
 */
export const adaptadores: Record<ProveedorIA, AdaptadorIA> = {
  openrouter: crearAdaptadorCompatible("openrouter"),
  gemini: crearAdaptadorCompatible("gemini"),
  openai: crearAdaptadorCompatible("openai"),
  anthropic: crearAdaptadorAnthropic(),
};
