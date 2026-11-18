import type { PROVEEDOR_UNIVERSIDAD, ProveedorIA } from "@der/shared";
import { crearAdaptadorAnthropic } from "./adaptadores/anthropic.js";
import { crearAdaptadorCompatible } from "./adaptadores/compatibleOpenAI.js";
import type { AdaptadorIA } from "./adaptadores/tipos.js";
import { crearAdaptadorUniversidad } from "./universidad/adaptador.js";

/** Quién atiende una solicitud: un proveedor con la clave del usuario, o el modelo de la universidad. */
export type OrigenIA = ProveedorIA | typeof PROVEEDOR_UNIVERSIDAD;

/**
 * Un adaptador por proveedor. Es un objeto mutable a propósito: las pruebas
 * reemplazan sus métodos con vi.spyOn para no llamar a ningún servicio real.
 */
export const adaptadores: Record<OrigenIA, AdaptadorIA> = {
  openrouter: crearAdaptadorCompatible("openrouter"),
  gemini: crearAdaptadorCompatible("gemini"),
  openai: crearAdaptadorCompatible("openai"),
  anthropic: crearAdaptadorAnthropic(),
  universidad: crearAdaptadorUniversidad(),
};
