import { validarConexion, type Ancla, type Diagrama, type ResultadoConexion } from "@der/shared";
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
  /** Anclas de la conexión con `anclaId`: en ese elemento y en el nuevo. Sin ellas, la conexión es flotante. */
  anclas?: { ancla?: Ancla; nuevo?: Ancla };
}

/** Pone en una arista las anclas indicadas para cada uno de sus nodos (las que falten quedan flotantes). */
function conAnclas(arista: AristaDER, porNodo: ReadonlyMap<string, Ancla | undefined>): AristaDER {
  if (!arista.data) return arista;
  const data: DatosArista = { ...arista.data };
  const origen = porNodo.get(arista.source);
  const destino = porNodo.get(arista.target);
  if (origen) data.anclaOrigen = origen;
  else delete data.anclaOrigen;
  if (destino) data.anclaDestino = destino;
  else delete data.anclaDestino;
  return { ...arista, data };
}

/** Lo que se guarda en el historial: el diagrama sin selección. */
interface Instantanea {
  nodos: NodoDER[];
  aristas: AristaDER[];
}

/** Cuántos pasos se pueden deshacer (HU-07). */
export const LIMITE_HISTORIAL = 100;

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
  /** HU-07. Estados anteriores y posteriores al actual, del más antiguo al más reciente. */
  pasado: Instantanea[];
  futuro: Instantanea[];
  /** Elementos creados en esta sesión: aparecen con una animación (los del diagrama cargado, no). */
  recientes: ReadonlySet<string>;
  /** Elementos señalados por un momento, por ejemplo al elegir una observación. */
  resaltados: ReadonlySet<string>;
  /** Último cambio para anunciar a lectores de pantalla (deshacer, rehacer). */
  anuncio: { id: number; texto: string } | null;

  aplicarCambiosNodos: (cambios: NodeChange<NodoDER>[]) => void;
  aplicarCambiosAristas: (cambios: EdgeChange<AristaDER>[]) => void;
  agregar: (variante: Variante, opciones?: OpcionesAgregar) => string;
  /** Conecta dos elementos; `anclas` indica dónde se ancla cada extremo (sin ancla, flotante). */
  conectar: (a: string, b: string, anclas?: { a?: Ancla; b?: Ancla }) => ResultadoConexion;
  /** Cambia dónde se ancla un extremo de una conexión; `null` lo deja flotante. */
  reanclar: (id: string, extremo: "origen" | "destino", ancla: Ancla | null) => void;
  renombrar: (id: string, nombre: string) => void;
  editar: (id: string | null) => void;
  actualizarNodo: (id: string, datos: Partial<DatosEntidad> | Partial<DatosRelacion> | Partial<DatosAtributo>) => void;
  actualizarArista: (id: string, datos: Partial<Omit<DatosParticipacion, "tipo">>) => void;
  seleccionar: (ids: string[]) => void;
  iniciarConexion: (desde: string) => void;
  terminarConexion: () => void;
  avisar: (texto: string) => void;
  cerrarAviso: () => void;
  deshacer: () => void;
  rehacer: () => void;
  /**
   * Cambia la posición de varios elementos; con `registrar`, antes guarda un
   * paso de deshacer, y con `flotantes`, deja todas las conexiones sin ancla.
   */
  reubicar: (posiciones: ReadonlyMap<string, Punto>, opciones?: { registrar?: boolean; flotantes?: boolean }) => void;
  resaltar: (ids: string[]) => void;
  documento: () => Diagrama;
}

export type AlmacenDiagrama = ReturnType<typeof crearEstado>;

export function crearEstado(inicial?: Diagrama) {
  const { nodos, aristas } = inicial ? desdeDocumento(inicial) : { nodos: [], aristas: [] };

  /*
   * Agrupación del historial. Un paso de deshacer corresponde a una acción de
   * la persona, no a cada cambio interno:
   * - `clave`: cambios seguidos sobre lo mismo (escribir un nombre letra por
   *   letra) se deshacen de una vez;
   * - `lote`: lo que ocurre en el mismo instante (React Flow elimina un nodo y
   *   sus conexiones en dos avisos seguidos) cuenta como un solo paso;
   * - `arrastre`: la posición antes de mover, que se descarta si no cambió.
   */
  let ultimaClave: string | null = null;
  let lote = false;
  let arrastre: Instantanea | null = null;

  return createStore<EstadoDiagrama>()((set, get) => {
    const instantanea = (): Instantanea => ({ nodos: conSeleccion(get().nodos, null), aristas: conSeleccion(get().aristas, null) });

    /** Guarda el estado actual antes de modificarlo. */
    function registrar(clave: string | null = null, previo: Instantanea = instantanea()) {
      if (clave !== null && clave === ultimaClave) return;
      ultimaClave = clave;
      set((s) => ({ pasado: [...s.pasado, previo].slice(-LIMITE_HISTORIAL), futuro: [] }));
    }

    /** Una eliminación llega como cambios de nodos y de aristas en el mismo instante: un solo paso. */
    function registrarEliminacion() {
      if (lote) return;
      registrar();
      lote = true;
      queueMicrotask(() => (lote = false));
    }

    function restaurar(destino: Instantanea) {
      ultimaClave = null;
      arrastre = null;
      set({ nodos: destino.nodos, aristas: destino.aristas, editandoId: null, conectandoDesde: null, destinosValidos: null });
    }

    return {
      nodos,
      aristas,
      editandoId: null,
      conectandoDesde: null,
      destinosValidos: null,
      aviso: null,
      pasado: [],
      futuro: [],
      recientes: new Set(),
      resaltados: new Set(),
      anuncio: null,

      aplicarCambiosNodos: (cambios) => {
        if (cambios.some((c) => c.type === "remove")) registrarEliminacion();
        let antesDeMover: Instantanea | null = null;
        for (const c of cambios) {
          if (c.type !== "position") continue;
          if (c.dragging && !arrastre) arrastre = instantanea();
          else if (c.dragging === false && arrastre) {
            antesDeMover = arrastre;
            arrastre = null;
          }
        }
        set((s) => ({ nodos: applyNodeChanges(cambios, s.nodos) }));
        // Un clic sin desplazamiento también avisa el fin de un arrastre: solo cuenta si algo se movió.
        if (antesDeMover) {
          const previas = new Map(antesDeMover.nodos.map((n) => [n.id, n.position]));
          const movido = get().nodos.some((n) => {
            const p = previas.get(n.id);
            return p && (p.x !== n.position.x || p.y !== n.position.y);
          });
          if (movido) registrar(null, antesDeMover);
        }
      },
      aplicarCambiosAristas: (cambios) => {
        if (cambios.some((c) => c.type === "remove")) registrarEliminacion();
        set((s) => ({ aristas: applyEdgeChanges(cambios, s.aristas) }));
      },

      agregar: (variante, { posicion, anclaId, respaldo, anclas } = {}) => {
        const { nodos, aristas } = get();
        const def = VARIANTES[variante];
        const id = nuevoId(def.tipo.slice(0, 3), nodos.map((n) => n.id));
        const nodo = crearNodo(variante, id, nombreLibre(def.nombreBase, nodos), { x: 0, y: 0 });

        let arista: AristaDER | null = null;
        const ancla = anclaId ? nodos.find((n) => n.id === anclaId) : undefined;
        if (ancla) {
          const r = validarConexion(aDocumento([...nodos, nodo], aristas), ancla.id, id);
          if (r.ok) {
            arista = aristaDesde(r.arista, nuevoId("con", aristas.map((a) => a.id)));
            if (anclas) arista = conAnclas(arista, new Map([[ancla.id, anclas.ancla], [id, anclas.nuevo]]));
          }
        }
        nodo.position = posicion ?? (arista && ancla ? posicionJunto(ancla, def.tipo, nodos, aristas) : lugarLibre(respaldo ?? { x: 0, y: 0 }, def.tipo, nodos));

        registrar();
        // Nombrar lo recién creado es parte de crearlo: se deshace junto.
        ultimaClave = `nombre:${id}`;

        // Un atributo agregado a un elemento deja seleccionado a ese elemento, para
        // encadenar varios atributos seguidos; cualquier otra cosa queda seleccionada ella.
        const seleccionado = arista && def.tipo === "atributo" && ancla ? ancla.id : id;
        nodo.selected = seleccionado === id;
        set((s) => ({
          nodos: [...conSeleccion(nodos, seleccionado), nodo],
          aristas: [...conSeleccion(aristas, null), ...(arista ? [arista] : [])],
          editandoId: id,
          recientes: new Set([...s.recientes, id, ...(arista ? [arista.id] : [])]),
        }));
        return id;
      },

      conectar: (a, b, anclas) => {
        const { nodos, aristas } = get();
        const r = validarConexion(aDocumento(nodos, aristas), a, b);
        if (r.ok) {
          registrar();
          // La arista queda normalizada (relación o dueño como origen): cada ancla va con su nodo.
          let nueva = aristaDesde(r.arista, nuevoId("con", aristas.map((x) => x.id)));
          if (anclas) nueva = conAnclas(nueva, new Map([[a, anclas.a], [b, anclas.b]]));
          set((s) => ({ aristas: [...aristas, nueva], recientes: new Set([...s.recientes, nueva.id]) }));
        }
        return r;
      },

      reanclar: (id, extremo, ancla) => {
        const arista = get().aristas.find((a) => a.id === id);
        if (!arista?.data) return;
        const clave = extremo === "origen" ? "anclaOrigen" : "anclaDestino";
        const actual = arista.data[clave];
        if (actual?.x === ancla?.x && actual?.y === ancla?.y) return;
        registrar();
        set((s) => ({
          aristas: s.aristas.map((a) => {
            if (a.id !== id || !a.data) return a;
            const data: DatosArista = { ...a.data };
            if (ancla) data[clave] = ancla;
            else delete data[clave];
            return { ...a, data };
          }),
        }));
      },

      renombrar: (id, nombre) => {
        const actual = get().nodos.find((n) => n.id === id);
        if (!actual || actual.data.nombre === nombre) return;
        registrar(`nombre:${id}`);
        set((s) => ({ nodos: s.nodos.map((n) => (n.id === id ? ({ ...n, data: { ...n.data, nombre } } as NodoDER) : n)) }));
      },

      editar: (id) => set({ editandoId: id }),

      actualizarNodo: (id, datos) => {
        registrar();
        set((s) => ({ nodos: s.nodos.map((n) => (n.id === id ? ({ ...n, data: { ...n.data, ...datos } } as NodoDER) : n)) }));
      },

      actualizarArista: (id, datos) => {
        // El rol se escribe letra por letra; el resto son elecciones sueltas.
        const soloRol = Object.keys(datos).length === 1 && "rol" in datos;
        registrar(soloRol ? `rol:${id}` : null);
        set((s) => ({
          aristas: s.aristas.map((a) => {
            if (a.id !== id || a.data?.tipo !== "participacion") return a;
            const data: DatosArista = { ...a.data, ...datos };
            if (data.tipo === "participacion" && !data.rol) delete data.rol;
            return { ...a, data };
          }),
        }));
      },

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

      deshacer: () => {
        const { pasado, futuro } = get();
        const anterior = pasado[pasado.length - 1];
        if (!anterior) return;
        const actual = instantanea();
        restaurar(anterior);
        set({ pasado: pasado.slice(0, -1), futuro: [actual, ...futuro], anuncio: { id: Date.now(), texto: "Se deshizo el último cambio." } });
      },

      rehacer: () => {
        const { pasado, futuro } = get();
        const siguiente = futuro[0];
        if (!siguiente) return;
        const actual = instantanea();
        restaurar(siguiente);
        set({ pasado: [...pasado, actual], futuro: futuro.slice(1), anuncio: { id: Date.now(), texto: "Se rehízo el cambio." } });
      },

      reubicar: (posiciones, { registrar: conHistorial = false, flotantes = false } = {}) => {
        if (conHistorial) registrar();
        set((s) => ({
          nodos: s.nodos.map((n) => (posiciones.has(n.id) ? { ...n, position: posiciones.get(n.id)! } : n)),
          aristas: flotantes ? s.aristas.map((a) => (a.data?.anclaOrigen || a.data?.anclaDestino ? conAnclas(a, new Map()) : a)) : s.aristas,
        }));
      },

      resaltar: (ids) => set({ resaltados: new Set(ids) }),

      documento: () => aDocumento(get().nodos, get().aristas),
    };
  });
}

/** Marca como seleccionados solo los indicados, sin crear objetos nuevos para los que no cambian. */
function conSeleccion<T extends { id: string; selected?: boolean }>(elementos: readonly T[], elegidos: ReadonlySet<string> | string | null): T[] {
  const esElegido = (id: string) => (typeof elegidos === "string" ? id === elegidos : elegidos ? elegidos.has(id) : false);
  return elementos.map((e) => (!!e.selected === esElegido(e.id) ? e : { ...e, selected: esElegido(e.id) }));
}
