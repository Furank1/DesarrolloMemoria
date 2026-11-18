import { config, type ConfigUniversidad } from "../../config.js";
import { crearAdaptadorCompatible } from "../adaptadores/compatibleOpenAI.js";
import type { AdaptadorIA, OpcionesAdaptador } from "../adaptadores/tipos.js";
import { ErrorIA } from "../errores.js";
import { Cola } from "./cola.js";

/**
 * Adaptador del modelo de la universidad: el compatible con OpenAI, con turnos
 * para no saturar el equipo y con su propio motivo cuando no responde, que
 * sugiere conectar una cuenta propia en vez de revisar una clave que no existe.
 */
export function crearAdaptadorUniversidad(opciones: OpcionesAdaptador = {}): AdaptadorIA {
  const base = crearAdaptadorCompatible("universidad", opciones);
  // Una cola por configuración: las pruebas cambian config.universidad entre casos.
  let cola: { de: ConfigUniversidad; cola: Cola } | null = null;

  function colaActual(): Cola {
    const u = config.universidad;
    if (!u) throw new ErrorIA("universidad-no-disponible");
    if (cola?.de !== u) cola = { de: u, cola: new Cola(u.simultaneas, u.enEspera, u.esperaMs) };
    return cola.cola;
  }

  const traducir = (error: unknown) =>
    error instanceof ErrorIA && error.codigoIA === "proveedor-no-disponible" ? new ErrorIA("universidad-no-disponible") : error;

  return {
    async listarModelos(clave, llamada) {
      try {
        return await base.listarModelos(clave, llamada);
      } catch (error) {
        throw traducir(error);
      }
    },
    async generar(clave, modelo, solicitud, llamada = {}) {
      try {
        return await colaActual().ejecutar(() => base.generar(clave, modelo, solicitud, llamada), llamada.senal);
      } catch (error) {
        throw traducir(error);
      }
    },
  };
}
