import { useCallback, useEffect, useState } from "react";
import { EVENTO_RECORRIDO } from "./Barras";

/**
 * Recorrido guiado del diagramador. Comienza solo la primera vez que la
 * persona abre esta vista (y nunca en las pruebas automáticas); después, a
 * pedido desde la guía. `clave` es donde se recuerda que ya lo vio.
 */
export function useRecorrido(clave: string | undefined) {
  const [enRecorrido, setEnRecorrido] = useState(false);

  useEffect(() => {
    if (!clave || import.meta.env.MODE === "test") return;
    let visto = false;
    try {
      visto = localStorage.getItem(clave) === "visto";
    } catch {
      visto = true;
    }
    if (visto) return;
    const t = window.setTimeout(() => setEnRecorrido(true), 700);
    return () => window.clearTimeout(t);
  }, [clave]);

  useEffect(() => {
    const iniciar = () => setEnRecorrido(true);
    window.addEventListener(EVENTO_RECORRIDO, iniciar);
    return () => window.removeEventListener(EVENTO_RECORRIDO, iniciar);
  }, []);

  const terminarRecorrido = useCallback(() => {
    setEnRecorrido(false);
    if (clave) {
      try {
        localStorage.setItem(clave, "visto");
      } catch {
        // Sin almacenamiento: volverá a mostrarse la próxima vez.
      }
    }
  }, [clave]);

  return { enRecorrido, terminarRecorrido };
}
