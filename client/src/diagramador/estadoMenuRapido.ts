import type { EstadoDiagrama } from "./estado";
import type { Lado } from "./geometria";

type Fijar = (parcial: Partial<EstadoDiagrama>) => void;
type Leer = () => EstadoDiagrama;

/** Espera antes de abrir: pasar de largo por una flecha no hace parpadear el menú. */
const ESPERA_ABRIR_MS = 260;
/** Espera antes de cerrar: da tiempo de ir de la flecha al menú. */
const ESPERA_CERRAR_MS = 280;

/**
 * Menú rápido de las flechas de una figura (como en draw.io). Es estado de la
 * interfaz, no del diagrama: vive aparte del historial y solo se suma al
 * almacén para que las figuras y el menú lo compartan.
 */
export function crearMenuRapido(set: Fijar, get: Leer) {
  let esperaAbrir: ReturnType<typeof setTimeout> | undefined;
  let esperaCerrar: ReturnType<typeof setTimeout> | undefined;
  const cancelarEsperas = () => {
    clearTimeout(esperaAbrir);
    clearTimeout(esperaCerrar);
  };

  return {
    apuntarFlecha: (nodoId: string, lado: Lado) => {
      cancelarEsperas();
      const actual = get().flecha;
      if (actual?.nodoId === nodoId && actual.lado === lado) return;
      // Si el menú ya estaba abierto (otra flecha), cambia de inmediato.
      if (actual) set({ flecha: { nodoId, lado } });
      else esperaAbrir = setTimeout(() => set({ flecha: { nodoId, lado } }), ESPERA_ABRIR_MS);
    },
    soltarFlecha: () => {
      cancelarEsperas();
      esperaCerrar = setTimeout(() => set({ flecha: null }), ESPERA_CERRAR_MS);
    },
    mantenerFlecha: () => clearTimeout(esperaCerrar),
    cerrarFlecha: () => {
      cancelarEsperas();
      if (get().flecha) set({ flecha: null });
    },
  };
}
