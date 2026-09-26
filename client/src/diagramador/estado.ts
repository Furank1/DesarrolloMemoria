import { validarConexion, type Diagrama, type ResultadoConexion } from "@der/shared";
import { applyEdgeChanges, applyNodeChanges, type EdgeChange, type NodeChange } from "@xyflow/react";
import { createStore } from "zustand/vanilla";
import type { Punto } from "./geometria";
import {
  aDocumento,
  aristaDesde,
  crearNodo,
  desdeDocumento,
  nombreLibre,
  nuevoId,
  VARIANTES,
  type AristaDER,
  type DatosArista,
  type DatosAtributo,
  type DatosEntidad,
  type DatosParticipacion,
  type DatosRelacion,
  type NodoDER,
  type Variante,
} from "./modelo";
import { lugarLibre, posicionJunto } from "./ubicacion";

export interface OpcionesAgregar {
  /** Posición fija (al soltar desde la paleta o elegir en el menú). */
  posicion?: Punto;
  /** Elemento al que conectar lo nuevo, si la notación lo permite. */
  anclaId?: string | null;
  /** Dónde ponerlo si no queda conectado ni tiene posición fija (el centro de la vista). */
  respaldo?: Punto;
}

export interface EstadoDiagrama {
  nodos: NodoDER[];
  aristas: AristaDER[];
  /** Elemento cuyo nombre se está editando en el lienzo. */
  editandoId: string | null;
  /** Elemento desde el que se arrastra una conexión, y a cuáles se puede conectar. */
  conectandoDesde: string | null;
  destinosValidos: ReadonlySet<string> | null;
  /** Mensaje breve sobre el lienzo, por ejemplo al rechazar una conexión. */
  aviso: { id: number; texto: string } | null;

  aplicarCambiosNodos: (cambios: NodeChange<NodoDER>[]) => void;
  aplicarCambiosAristas: (cambios: EdgeChange<AristaDER>[]) => void;
  agregar: (variante: Variante, opciones?: OpcionesAgregar) => string;
  conectar: (a: string, b: string) => ResultadoConexion;
  renombrar: (id: string, nombre: string) => void;
  editar: (id: string | null) => void;
  actualizarNodo: (id: string, datos: Partial<DatosEntidad> | Partial<DatosRelacion> | Partial<DatosAtributo>) => void;
  actualizarArista: (id: string, datos: Partial<Omit<DatosParticipacion, "tipo">>) => void;
  seleccionar: (ids: string[]) => void;
  iniciarConexion: (desde: string) => void;
  terminarConexion: () => void;
  avisar: (texto: string) => void;
  cerrarAviso: () => void;
  documento: () => Diagrama;
}

export type AlmacenDiagrama = ReturnType<typeof crearEstado>;

export function crearEstado(inicial?: Diagrama) {
  const { nodos, aristas } = inicial ? desdeDocumento(inicial) : { nodos: [], aristas: [] };

  return createStore<EstadoDiagrama>()((set, get) => ({
    nodos,
    aristas,
    editandoId: null,
    conectandoDesde: null,
    destinosValidos: null,
    aviso: null,

    aplicarCambiosNodos: (cambios) => set((s) => ({ nodos: applyNodeChanges(cambios, s.nodos) })),
    aplicarCambiosAristas: (cambios) => set((s) => ({ aristas: applyEdgeChanges(cambios, s.aristas) })),

    agregar: (variante, { posicion, anclaId, respaldo } = {}) => {
      const { nodos, aristas } = get();
      const def = VARIANTES[variante];
      const id = nuevoId(def.tipo.slice(0, 3), nodos.map((n) => n.id));
      const nodo = crearNodo(variante, id, nombreLibre(def.nombreBase, nodos), { x: 0, y: 0 });

      let arista: AristaDER | null = null;
      const ancla = anclaId ? nodos.find((n) => n.id === anclaId) : undefined;
      if (ancla) {
        const r = validarConexion(aDocumento([...nodos, nodo], aristas), ancla.id, id);
        if (r.ok) arista = aristaDesde(r.arista, nuevoId("con", aristas.map((a) => a.id)));
      }
      nodo.position = posicion ?? (arista && ancla ? posicionJunto(ancla, def.tipo, nodos, aristas) : lugarLibre(respaldo ?? { x: 0, y: 0 }, def.tipo, nodos));

      // Un atributo agregado a un elemento deja seleccionado a ese elemento, para
      // encadenar varios atributos seguidos; cualquier otra cosa queda seleccionada ella.
      const seleccionado = arista && def.tipo === "atributo" && ancla ? ancla.id : id;
      nodo.selected = seleccionado === id;
      set({
        nodos: [...conSeleccion(nodos, seleccionado), nodo],
        aristas: [...conSeleccion(aristas, null), ...(arista ? [arista] : [])],
        editandoId: id,
      });
      return id;
    },

    conectar: (a, b) => {
      const { nodos, aristas } = get();
      const r = validarConexion(aDocumento(nodos, aristas), a, b);
      if (r.ok) set({ aristas: [...aristas, aristaDesde(r.arista, nuevoId("con", aristas.map((x) => x.id)))] });
      return r;
    },

    renombrar: (id, nombre) =>
      set((s) => ({ nodos: s.nodos.map((n) => (n.id === id ? ({ ...n, data: { ...n.data, nombre } } as NodoDER) : n)) })),

    editar: (id) => set({ editandoId: id }),

    actualizarNodo: (id, datos) =>
      set((s) => ({ nodos: s.nodos.map((n) => (n.id === id ? ({ ...n, data: { ...n.data, ...datos } } as NodoDER) : n)) })),

    actualizarArista: (id, datos) =>
      set((s) => ({
        aristas: s.aristas.map((a) => {
          if (a.id !== id || a.data?.tipo !== "participacion") return a;
          const data: DatosArista = { ...a.data, ...datos };
          if (data.tipo === "participacion" && !data.rol) delete data.rol;
          return { ...a, data };
        }),
      })),

    seleccionar: (ids) => {
      const elegidos = new Set(ids);
      set((s) => ({ nodos: conSeleccion(s.nodos, elegidos), aristas: conSeleccion(s.aristas, elegidos) }));
    },

    iniciarConexion: (desde) => {
      const { nodos, aristas } = get();
      const doc = aDocumento(nodos, aristas);
      const validos = new Set(nodos.filter((n) => validarConexion(doc, desde, n.id).ok).map((n) => n.id));
      set({ conectandoDesde: desde, destinosValidos: validos });
    },

    terminarConexion: () => set({ conectandoDesde: null, destinosValidos: null }),

    avisar: (texto) => set({ aviso: { id: Date.now(), texto } }),
    cerrarAviso: () => set({ aviso: null }),

    documento: () => aDocumento(get().nodos, get().aristas),
  }));
}

/** Marca como seleccionados solo los indicados, sin crear objetos nuevos para los que no cambian. */
function conSeleccion<T extends { id: string; selected?: boolean }>(elementos: readonly T[], elegidos: ReadonlySet<string> | string | null): T[] {
  const esElegido = (id: string) => (typeof elegidos === "string" ? id === elegidos : elegidos ? elegidos.has(id) : false);
  return elementos.map((e) => (!!e.selected === esElegido(e.id) ? e : { ...e, selected: esElegido(e.id) }));
}
