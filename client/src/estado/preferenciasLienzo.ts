import { create } from "zustand";

/*
 * Preferencias de visualización del diagramador, recordadas en el navegador.
 * Son solo de presentación: no cambian el diagrama guardado.
 */

interface PreferenciasLienzo {
  /** Minimapa en la esquina del lienzo. */
  minimapa: boolean;
  /** Figuras y líneas con trazo a mano, como en una pizarra. */
  trazoMano: boolean;
  alternar(opcion: "minimapa" | "trazoMano"): void;
}

const CLAVE = "der.lienzo";

function leer(): Pick<PreferenciasLienzo, "minimapa" | "trazoMano"> {
  try {
    const guardado = JSON.parse(localStorage.getItem(CLAVE) ?? "{}") as Partial<PreferenciasLienzo>;
    return { minimapa: guardado.minimapa === true, trazoMano: guardado.trazoMano === true };
  } catch {
    return { minimapa: false, trazoMano: false };
  }
}

export const usePreferenciasLienzo = create<PreferenciasLienzo>((set, get) => ({
  ...leer(),
  alternar(opcion) {
    set({ [opcion]: !get()[opcion] } as Pick<PreferenciasLienzo, typeof opcion>);
    try {
      const { minimapa, trazoMano } = get();
      localStorage.setItem(CLAVE, JSON.stringify({ minimapa, trazoMano }));
    } catch {
      // Sin almacenamiento: la preferencia dura hasta recargar.
    }
  },
}));
