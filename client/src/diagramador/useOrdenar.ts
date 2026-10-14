import { useReactFlow } from "@xyflow/react";
import { useCallback, useState } from "react";
import { useAlmacen } from "./contexto";
import type { Punto } from "./geometria";
import type { AristaDER, NodoDER } from "./modelo";
import { calcularOrden, suavizar } from "./ordenar";

/** Ordena el diagrama con ELK y anima cada figura hasta su lugar; se deshace en un paso. */
export function useOrdenar() {
  const almacen = useAlmacen();
  const rf = useReactFlow<NodoDER, AristaDER>();
  const [ordenando, setOrdenando] = useState(false);

  const ordenar = useCallback(async () => {
    const s = almacen.getState();
    if (s.nodos.length < 2 || ordenando) return;
    setOrdenando(true);
    try {
      const elementos = s.nodos.map((n) => ({ id: n.id, x: n.position.x, y: n.position.y, ancho: n.measured?.width ?? 120, alto: n.measured?.height ?? 46 }));
      const destino = await calcularOrden(elementos, s.aristas);
      const origen = new Map(s.nodos.map((n) => [n.id, n.position]));
      const reducido = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
      // Durante el reacomodo las conexiones siguen a las figuras como flotantes; al final se anclan de nuevo.
      almacen.getState().reubicar(origen, { registrar: true, flotantes: true });
      await new Promise<void>((listo) => {
        const inicio = performance.now();
        const duracion = reducido ? 0 : 650;
        const paso = (ahora: number) => {
          const t = duracion ? Math.min(1, (ahora - inicio) / duracion) : 1;
          const k = suavizar(t);
          const intermedias = new Map<string, Punto>();
          for (const [id, d] of destino) {
            const o = origen.get(id) ?? d;
            intermedias.set(id, { x: o.x + (d.x - o.x) * k, y: o.y + (d.y - o.y) * k });
          }
          almacen.getState().reubicar(intermedias);
          if (t < 1) requestAnimationFrame(paso);
          else listo();
        };
        requestAnimationFrame(paso);
      });
      // Ya en su lugar, cada conexión vuelve a una cruz: la enfrentada a la otra figura.
      almacen.getState().anclarTodas();
      void rf.fitView({ padding: 0.2, maxZoom: 1.1, duration: 400 });
    } finally {
      setOrdenando(false);
    }
  }, [almacen, ordenando, rf]);

  return { ordenar, ordenando };
}
