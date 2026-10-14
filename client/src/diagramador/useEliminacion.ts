import type { OnBeforeDelete } from "@xyflow/react";
import { useCallback, useState } from "react";
import { avisar } from "../componentes/Avisos";
import { useAlmacen } from "./contexto";
import { confirmacionEliminar } from "./eliminacion";
import type { AristaDER, NodoDER } from "./modelo";

/**
 * HU-07. Eliminar: pide confirmación solo cuando se pierde más de lo
 * seleccionado y, ya eliminado, un aviso lo confirma y ofrece deshacer.
 * `confirmacion` es el diálogo pendiente, si lo hay.
 */
export function useEliminacion() {
  const almacen = useAlmacen();
  const [confirmacion, setConfirmacion] = useState<{ mensaje: string; responder: (si: boolean) => void } | null>(null);

  const antesDeEliminar: OnBeforeDelete<NodoDER, AristaDER> = useCallback(({ nodes, edges }) => {
    const mensaje = confirmacionEliminar(nodes, edges);
    if (!mensaje) return Promise.resolve(true);
    return new Promise<boolean>((responder) => setConfirmacion({ mensaje, responder }));
  }, []);

  const responderConfirmacion = useCallback(
    (si: boolean) => {
      confirmacion?.responder(si);
      setConfirmacion(null);
    },
    [confirmacion],
  );

  /**
   * Solo deshace si la eliminación sigue siendo el último paso (si después se
   * hizo otra cosa, el botón ya no aplica y se ignora).
   */
  const alEliminar = useCallback(
    ({ nodes, edges }: { nodes: NodoDER[]; edges: AristaDER[] }) => {
      const paso = almacen.getState().pasado.length;
      const texto =
        nodes.length === 1
          ? `Se eliminó «${nodes[0]!.data.nombre}».`
          : nodes.length > 1
            ? `Se eliminaron ${nodes.length} elementos.`
            : edges.length === 1
              ? "Se eliminó una conexión."
              : `Se eliminaron ${edges.length} conexiones.`;
      avisar.conAccion(texto, {
        etiqueta: "Deshacer",
        alElegir: () => {
          if (almacen.getState().pasado.length === paso) almacen.getState().deshacer();
        },
      });
    },
    [almacen],
  );

  return { antesDeEliminar, alEliminar, confirmacion: confirmacion?.mensaje ?? null, responderConfirmacion };
}
