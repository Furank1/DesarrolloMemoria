import { create } from "zustand";

/*
 * Tema de la interfaz. La preferencia se guarda en el navegador; "sistema"
 * sigue la configuración del equipo y cambia en vivo si esta cambia.
 * index.html aplica el mismo atributo antes de pintar, para que la página no
 * parpadee en claro al cargar en oscuro.
 */

export type PreferenciaTema = "sistema" | "claro" | "oscuro";
export type Tema = "claro" | "oscuro";

export const CLAVE_TEMA = "der.tema";

const consultaOscuro = () => (typeof window !== "undefined" && window.matchMedia ? window.matchMedia("(prefers-color-scheme: dark)") : null);

function leerPreferencia(): PreferenciaTema {
  try {
    const guardada = localStorage.getItem(CLAVE_TEMA);
    return guardada === "claro" || guardada === "oscuro" ? guardada : "sistema";
  } catch {
    return "sistema";
  }
}

function resolver(preferencia: PreferenciaTema): Tema {
  if (preferencia !== "sistema") return preferencia;
  return consultaOscuro()?.matches ? "oscuro" : "claro";
}

function aplicar(tema: Tema) {
  document.documentElement.dataset.tema = tema;
  document.querySelector('meta[name="theme-color"]')?.setAttribute("content", tema === "oscuro" ? "#1a1918" : "#f5f4ee");
}

/**
 * Cambia de tema con un fundido de toda la página cuando el navegador lo
 * permite. Mientras tanto se apagan las transiciones de color de cada
 * elemento, que de otro modo cambiarían a destiempo, como una ola.
 */
function aplicarConFundido(tema: Tema) {
  const raiz = document.documentElement;
  const reducido = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
  raiz.dataset.cambiandoTema = "";
  const terminar = () => requestAnimationFrame(() => delete raiz.dataset.cambiandoTema);
  const doc = document as Document & { startViewTransition?: (fn: () => void) => { finished: Promise<void> } };
  if (doc.startViewTransition && !reducido) {
    doc.startViewTransition(() => aplicar(tema)).finished.finally(terminar);
  } else {
    aplicar(tema);
    terminar();
  }
}

interface EstadoTema {
  preferencia: PreferenciaTema;
  tema: Tema;
  fijar(preferencia: PreferenciaTema): void;
}

export const useTema = create<EstadoTema>((set) => {
  const preferencia = leerPreferencia();
  const tema = resolver(preferencia);
  if (typeof document !== "undefined") aplicar(tema);

  // Con "sistema", acompaña los cambios del equipo sin recargar.
  consultaOscuro()?.addEventListener?.("change", () => {
    const actual = useTema.getState();
    if (actual.preferencia !== "sistema") return;
    const nuevo = resolver("sistema");
    aplicar(nuevo);
    set({ tema: nuevo });
  });

  return {
    preferencia,
    tema,
    fijar(preferencia) {
      try {
        if (preferencia === "sistema") localStorage.removeItem(CLAVE_TEMA);
        else localStorage.setItem(CLAVE_TEMA, preferencia);
      } catch {
        // Sin almacenamiento (modo privado estricto): el cambio vale para esta sesión.
      }
      const tema = resolver(preferencia);
      if (tema !== useTema.getState().tema) aplicarConFundido(tema);
      else aplicar(tema);
      set({ preferencia, tema });
    },
  };
});
