import { create } from "zustand";

/*
 * Preferencias de visualización del diagramador, recordadas en el navegador.
 * Son solo de presentación: no cambian el diagrama guardado.
 */

interface PreferenciasLienzo {
  /** Minimapa en la esquina del lienzo. */
  minimapa: boolean;
  alternar(opcion: "minimapa"): void;
}

const CLAVE = "der.lienzo";

function leer(): Pick<PreferenciasLienzo, "minimapa"> {
  try {
    const guardado = JSON.parse(localStorage.getItem(CLAVE) ?? "{}") as Partial<PreferenciasLienzo>;
    return { minimapa: guardado.minimapa === true };
  } catch {
    return { minimapa: false };
  }
}

export const usePreferenciasLienzo = create<PreferenciasLienzo>((set, get) => ({
  ...leer(),
  alternar(opcion) {
    set({ [opcion]: !get()[opcion] } as Pick<PreferenciasLienzo, typeof opcion>);
    try {
      const { minimapa } = get();
      localStorage.setItem(CLAVE, JSON.stringify({ minimapa }));
    } catch {
      // Sin almacenamiento: la preferencia dura hasta recargar.
    }
  },
}));
