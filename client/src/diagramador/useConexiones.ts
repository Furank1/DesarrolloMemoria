import { validarConexion, type Ancla } from "@der/shared";
import { useReactFlow, type Connection, type FinalConnectionState, type IsValidConnection, type OnConnectStart } from "@xyflow/react";
import { useCallback, useRef, type PointerEvent } from "react";
import { useAlmacen } from "./contexto";
import { anclaDeHandle, anclaMasCercana, type Punto } from "./geometria";
import { aDocumento, type AristaDER, type NodoDER } from "./modelo";
import { cajaDeNodo } from "./ubicacion";

/**
 * Conexiones arrastradas en el lienzo: cuáles se permiten, en qué cruz se
 * ancla cada extremo y qué pasa al soltar. Soltar en un espacio vacío abre el
 * menú de creación (`abrirMenu`) para crear algo ya conectado.
 */
export function useConexiones(abrirMenu: (cliente: Punto, origen: string | null, anclaOrigen?: Ancla) => void) {
  const almacen = useAlmacen();
  const rf = useReactFlow<NodoDER, AristaDER>();

  // Última posición del puntero sobre el lienzo: al soltar una conexión sobre el cuerpo de una figura, decide la cruz.
  const puntero = useRef<Punto | null>(null);
  const alMoverPuntero = useCallback((e: PointerEvent) => {
    puntero.current = { x: e.clientX, y: e.clientY };
  }, []);

  /**
   * Cruz donde se ancla una conexión en un elemento: la del punto de conexión
   * `handle` (cruz o flecha) o, si se soltó sobre el cuerpo, la más cercana al
   * puntero. Las líneas nunca llegan al centro de una figura.
   */
  const anclaDe = useCallback(
    (nodoId: string, handle: string | null | undefined, cliente?: Punto | null) => {
      const nodo = almacen.getState().nodos.find((n) => n.id === nodoId);
      if (!nodo) return undefined;
      const fija = anclaDeHandle(nodo.type, handle);
      if (fija || !cliente) return fija;
      return anclaMasCercana(nodo.type, cajaDeNodo(nodo), rf.screenToFlowPosition(cliente));
    },
    [almacen, rf],
  );

  const alIniciarConexion: OnConnectStart = useCallback(
    (_, p) => {
      almacen.getState().cerrarFlecha();
      if (p.nodeId) almacen.getState().iniciarConexion(p.nodeId);
    },
    [almacen],
  );

  const alConectar = useCallback(
    (c: Connection) => {
      const r = almacen.getState().conectar(c.source, c.target, { a: anclaDe(c.source, c.sourceHandle), b: anclaDe(c.target, c.targetHandle, puntero.current) });
      if (!r.ok) almacen.getState().avisar(r.motivo);
    },
    [almacen, anclaDe],
  );

  const esConexionValida: IsValidConnection<AristaDER> = useCallback(
    (c) => {
      const s = almacen.getState();
      return validarConexion(aDocumento(s.nodos, s.aristas), c.source, c.target).ok;
    },
    [almacen],
  );

  const alTerminarConexion = useCallback(
    (evento: MouseEvent | TouchEvent, estado: FinalConnectionState) => {
      const s = almacen.getState();
      const desde = s.conectandoDesde;
      s.terminarConexion();
      if (!desde || estado.isValid) return;
      const hacia = estado.toNode?.id;
      const anclaOrigen = anclaDe(desde, estado.fromHandle?.id);
      const p = "changedTouches" in evento ? evento.changedTouches[0] : evento;
      const cliente = p ? { x: p.clientX, y: p.clientY } : null;
      if (hacia && hacia !== desde) {
        // Soltó sobre un elemento: o se conecta (si solo erró el punto exacto) o se explica por qué no.
        const r = s.conectar(desde, hacia, { a: anclaOrigen, b: anclaDe(hacia, estado.toHandle?.id, cliente) });
        if (!r.ok) s.avisar(r.motivo);
        return;
      }
      if (!hacia && cliente) abrirMenu(cliente, desde, anclaOrigen);
    },
    [almacen, abrirMenu, anclaDe],
  );

  return { alMoverPuntero, alIniciarConexion, alConectar, esConexionValida, alTerminarConexion };
}
