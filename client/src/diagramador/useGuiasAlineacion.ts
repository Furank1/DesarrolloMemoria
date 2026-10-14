import { useReactFlow, type NodeChange } from "@xyflow/react";
import { useCallback, useState } from "react";
import { useAlmacen } from "./contexto";
import { alinear, type Caja } from "./geometria";
import type { AristaDER, NodoDER } from "./modelo";

export interface Guias {
  x: number | null;
  y: number | null;
}

/**
 * Guías de alineación: al arrastrar una sola figura, se ajusta a los centros
 * y bordes de las demás que queden cerca, y se muestran las líneas guía.
 * Devuelve el manejador de cambios de nodos que reemplaza al del almacén.
 */
export function useGuiasAlineacion(aplicarCambiosNodos: (cambios: NodeChange<NodoDER>[]) => void) {
  const almacen = useAlmacen();
  const rf = useReactFlow<NodoDER, AristaDER>();
  const [guias, setGuias] = useState<Guias>({ x: null, y: null });

  const alCambiarNodos = useCallback(
    (cambios: NodeChange<NodoDER>[]) => {
      const arrastres = cambios.filter((c) => c.type === "position" && c.dragging && c.position);
      if (arrastres.length === 1) {
        const c = arrastres[0] as Extract<NodeChange<NodoDER>, { type: "position" }>;
        const nodos = almacen.getState().nodos;
        const movido = nodos.find((n) => n.id === c.id);
        const cajaDe = (n: NodoDER, centro = n.position): Caja => ({ x: centro.x, y: centro.y, ancho: n.measured?.width ?? 0, alto: n.measured?.height ?? 0 });
        if (movido && c.position) {
          const otras = nodos.filter((n) => n.id !== c.id && !n.selected && n.measured?.width).map((n) => cajaDe(n));
          const r = alinear(cajaDe(movido, c.position), otras, 6 / rf.getZoom());
          setGuias((g) => (g.x === r.guiaX && g.y === r.guiaY ? g : { x: r.guiaX, y: r.guiaY }));
          aplicarCambiosNodos(cambios.map((x) => (x === c ? { ...c, position: { x: r.x, y: r.y } } : x)));
          return;
        }
      }
      if (cambios.some((c) => c.type === "position" && c.dragging === false)) setGuias({ x: null, y: null });
      aplicarCambiosNodos(cambios);
    },
    [almacen, aplicarCambiosNodos, rf],
  );

  return { guias, alCambiarNodos };
}
