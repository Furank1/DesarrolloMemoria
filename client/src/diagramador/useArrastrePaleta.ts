import { useReactFlow } from "@xyflow/react";
import { useCallback, type DragEvent } from "react";
import { useAlmacen } from "./contexto";
import { VARIANTES, type AristaDER, type NodoDER, type Variante } from "./modelo";
import { TIPO_ARRASTRE } from "./Paleta";
import { aGrilla } from "./ubicacion";

/**
 * Arrastre desde la paleta al lienzo. Si se suelta sobre un elemento
 * compatible, lo nuevo queda conectado a él; `mostrar` lleva la vista hasta
 * lo creado si quedó fuera.
 */
export function useArrastrePaleta(mostrar: (id: string) => void) {
  const almacen = useAlmacen();
  const rf = useReactFlow<NodoDER, AristaDER>();

  const alArrastrarEncima = useCallback((e: DragEvent) => {
    if (!e.dataTransfer.types.includes(TIPO_ARRASTRE)) return;
    e.preventDefault();
    e.dataTransfer.dropEffect = "copy";
  }, []);

  const alSoltar = useCallback(
    (e: DragEvent) => {
      const variante = e.dataTransfer.getData(TIPO_ARRASTRE) as Variante;
      if (!(variante in VARIANTES)) return;
      e.preventDefault();
      const s = almacen.getState();
      const debajo = document.elementFromPoint(e.clientX, e.clientY)?.closest(".react-flow__node")?.getAttribute("data-id");
      if (debajo) {
        const id = s.agregar(variante, { anclaId: debajo, respaldo: rf.screenToFlowPosition({ x: e.clientX + 60, y: e.clientY + 60 }) });
        mostrar(id);
        return;
      }
      s.agregar(variante, { posicion: aGrilla(rf.screenToFlowPosition({ x: e.clientX, y: e.clientY })) });
    },
    [almacen, mostrar, rf],
  );

  return { alArrastrarEncima, alSoltar };
}
