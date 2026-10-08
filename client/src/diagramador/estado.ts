import { validarConexion, type Ancla, type Diagrama, type ResultadoConexion } from "@der/shared";
import { applyEdgeChanges, applyNodeChanges, type EdgeChange, type NodeChange } from "@xyflow/react";
import { createStore } from "zustand/vanilla";
import { ANCLA_LADO, anclasEnfrentadas, OPUESTO, type Lado, type Punto } from "./geometria";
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
import { cajaDeNodo, lugarLibre, posicionEnDireccion, posicionJunto } from "./ubicacion";

export interface OpcionesAgregar {
  /** Posición fija (al soltar desde la paleta o elegir en el menú). */
  posicion?: Punto;
  /** Elemento al que conectar lo nuevo, si la notación lo permite. */
  anclaId?: string | null;
  /** Dónde ponerlo si no queda conectado ni tiene posición fija (el centro de la vista). */
  respaldo?: Punto;
  /** Cruces de la conexión con `anclaId`: en ese elemento y en el nuevo. Las que falten se eligen enfrentadas. */
  anclas?: { ancla?: Ancla; nuevo?: Ancla };
}

/**
 * Ancla los dos extremos de una arista: en la cruz indicada para cada nodo o,
 * si no se indicó, en la cruz enfrentada al otro. Las conexiones nunca quedan
 * flotantes: siempre llegan a una cruz del borde. Si otra conexión ya une las
 * mismas figuras (relación recursiva), se eligen cruces distintas de las suyas.
 */
function completarAnclas(
  arista: AristaDER,
  nodos: readonly NodoDER[],
  dadas: ReadonlyMap<string, Ancla | undefined>,
  aristas: readonly AristaDER[] = [],
): AristaDER {
  const origen = nodos.find((n) => n.id === arista.source);
  const destino = nodos.find((n) => n.id === arista.target);
  if (!origen || !destino) return conAnclas(arista, dadas);
  const ocupadas = aristas
    .filter((x) => x.id !== arista.id && x.source === arista.source && x.target === arista.target && x.data?.anclaOrigen && x.data.anclaDestino)
    .map((x) => ({ a: x.data!.anclaOrigen!, b: x.data!.anclaDestino! }));
  const enfrentadas = anclasEnfrentadas(origen.type, cajaDeNodo(origen), destino.type, cajaDeNodo(destino), ocupadas);
  return conAnclas(
    arista,
    new Map([
      [origen.id, dadas.get(origen.id) ?? enfrentadas.a],
      [destino.id, dadas.get(destino.id) ?? enfrentadas.b],
    ]),
  );
}

/**
 * Ancla en sus cruces enfrentadas cada conexión con un extremo flotante,
 * conservando los extremos que ya tenían cruz. Se usa al abrir un diagrama
 * guardado antes de que existieran las cruces y al terminar de ordenar.
 */
function anclarFlotantes(nodos: readonly NodoDER[], aristas: readonly AristaDER[]): AristaDER[] {
  if (aristas.every((a) => !a.data || (a.data.anclaOrigen && a.data.anclaDestino))) return [...aristas];
  // Una por una, para que la segunda línea de una relación recursiva vea las cruces de la primera.
  const resultado = [...aristas];
  resultado.forEach((a, i) => {
    if (!a.data || (a.data.anclaOrigen && a.data.anclaDestino)) return;
    resultado[i] = completarAnclas(a, nodos, new Map([[a.source, a.data.anclaOrigen], [a.target, a.data.anclaDestino]]), resultado);
  });
  return resultado;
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
  /**
   * Elementos marcados mientras se los señala desde fuera del lienzo, por
   * ejemplo al pasar el cursor por una observación de la retroalimentación.
   * A diferencia del resaltado, la marca es estática y dura lo que dure el gesto.
   */
  marcados: ReadonlyMap<string, TonoMarca>;
  /** Último cambio para anunciar a lectores de pantalla (deshacer, rehacer). */
  anuncio: { id: number; texto: string } | null;
  /** Flecha de una figura bajo el cursor: muestra el menú rápido junto a ella. */
  flecha: { nodoId: string; lado: Lado } | null;

  aplicarCambiosNodos: (cambios: NodeChange<NodoDER>[]) => void;
  aplicarCambiosAristas: (cambios: EdgeChange<AristaDER>[]) => void;
  agregar: (variante: Variante, opciones?: OpcionesAgregar) => string;
  /**
   * Crea un elemento junto a otro, en la dirección de una de sus flechas, y lo
   * conecta anclado a ese lado y al lado opuesto del nuevo (como en draw.io).
   */
  agregarEnDireccion: (nodoId: string, lado: Lado, variante: Variante) => string;
  /** El cursor entró a una flecha: el menú rápido se abre tras una breve espera. */
  apuntarFlecha: (nodoId: string, lado: Lado) => void;
  /** El cursor salió de la flecha o del menú: se cierra tras una breve espera, por si va de uno al otro. */
  soltarFlecha: () => void;
  /** El cursor llegó al menú: no se cierra. */
  mantenerFlecha: () => void;
  cerrarFlecha: () => void;
  /** Conecta dos elementos; `anclas` indica la cruz de cada extremo (si falta, la enfrentada al otro). */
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
  /**
   * Ancla en las cruces enfrentadas cada conexión que tenga un extremo
   * flotante. Es parte del paso en curso (por ejemplo, el de ordenar): no
   * registra uno nuevo.
   */
  anclarTodas: () => void;
  resaltar: (ids: string[]) => void;
  marcar: (marcas: ReadonlyMap<string, TonoMarca> | null) => void;
  documento: () => Diagrama;
}

export type AlmacenDiagrama = ReturnType<typeof crearEstado>;

/** Tono de una marca, según lo que se señala: algo bien resuelto, algo que falta o algo para revisar. */
export type TonoMarca = "ok" | "aviso" | "acento";

export function crearEstado(inicial?: Diagrama) {
  const cargado = inicial ? desdeDocumento(inicial) : { nodos: [], aristas: [] };
  const nodos = cargado.nodos;
  // Un diagrama guardado antes de las cruces trae conexiones flotantes: se anclan al abrirlo.
  // No cuenta como cambio: se guarda junto con la siguiente edición.
  const aristas = anclarFlotantes(nodos, cargado.aristas);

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
  // Como `arrastre`, pero al cambiar el tamaño con los puntos de la selección.
  let redimension: Instantanea | null = null;

  // Esperas del menú rápido: abrir sin parpadeos al pasar de largo, cerrar con margen para llegar a él.
  let esperaAbrir: ReturnType<typeof setTimeout> | undefined;
  let esperaCerrar: ReturnType<typeof setTimeout> | undefined;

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
      redimension = null;
      set({ nodos: destino.nodos, aristas: destino.aristas, editandoId: null, conectandoDesde: null, destinosValidos: null });
    }

    /** Registra el paso guardado al empezar un arrastre o un cambio de tamaño, si algo cambió de verdad. */
    function registrarSiCambio(antes: Instantanea) {
      const previos = new Map(antes.nodos.map((n) => [n.id, n]));
      const cambio = get().nodos.some((n) => {
        const p = previos.get(n.id);
        return p && (p.position.x !== n.position.x || p.position.y !== n.position.y || p.data.ancho !== n.data.ancho || p.data.alto !== n.data.alto);
      });
      if (cambio) registrar(null, antes);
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
      marcados: new Map(),
      anuncio: null,
      flecha: null,

      aplicarCambiosNodos: (cambios) => {
        if (cambios.some((c) => c.type === "remove")) registrarEliminacion();
        let antesDeMover: Instantanea | null = null;
        let antesDeRedimensionar: Instantanea | null = null;
        // El tamaño elegido con los puntos de la selección se guarda en los datos del
        // nodo (como mínimo de la forma), no como medida fija de React Flow: así la
        // forma sigue creciendo si el nombre no cabe.
        const tamanos = new Map<string, { width: number; height: number }>();
        const resto: NodeChange<NodoDER>[] = [];
        for (const c of cambios) {
          if (c.type === "dimensions" && c.resizing !== undefined) {
            if (c.resizing && !redimension) redimension = instantanea();
            if (c.dimensions) tamanos.set(c.id, c.dimensions);
            if (!c.resizing && redimension) {
              antesDeRedimensionar = redimension;
              redimension = null;
            }
            continue;
          }
          if (c.type === "position") {
            if (c.dragging && !arrastre) arrastre = instantanea();
            else if (c.dragging === false && arrastre) {
              antesDeMover = arrastre;
              arrastre = null;
            }
          }
          resto.push(c);
        }
        set((s) => {
          let nodos = applyNodeChanges(resto, s.nodos);
          if (tamanos.size) {
            nodos = nodos.map((n) => {
              const t = tamanos.get(n.id);
              return t ? ({ ...n, data: { ...n.data, ancho: Math.round(t.width), alto: Math.round(t.height) } } as NodoDER) : n;
            });
          }
          return { nodos };
        });
        // Un clic sin desplazamiento también avisa el fin de un arrastre: solo cuenta si algo cambió.
        if (antesDeMover) registrarSiCambio(antesDeMover);
        if (antesDeRedimensionar) registrarSiCambio(antesDeRedimensionar);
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
          if (r.ok) arista = aristaDesde(r.arista, nuevoId("con", aristas.map((a) => a.id)));
        }
        nodo.position = posicion ?? (arista && ancla ? posicionJunto(ancla, def.tipo, nodos, aristas) : lugarLibre(respaldo ?? { x: 0, y: 0 }, def.tipo, nodos));
        // Ya ubicado, la conexión se ancla en las cruces pedidas o, si no se pidieron, en las enfrentadas.
        if (arista && ancla) arista = completarAnclas(arista, [ancla, nodo], new Map([[ancla.id, anclas?.ancla], [id, anclas?.nuevo]]));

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

      agregarEnDireccion: (nodoId, lado, variante) => {
        clearTimeout(esperaAbrir);
        clearTimeout(esperaCerrar);
        set({ flecha: null });
        const s = get();
        const origen = s.nodos.find((n) => n.id === nodoId);
        if (!origen) return "";
        return s.agregar(variante, {
          anclaId: nodoId,
          posicion: posicionEnDireccion(origen, lado, VARIANTES[variante].tipo, s.nodos),
          anclas: { ancla: ANCLA_LADO[lado], nuevo: ANCLA_LADO[OPUESTO[lado]] },
        });
      },

      apuntarFlecha: (nodoId, lado) => {
        clearTimeout(esperaCerrar);
        clearTimeout(esperaAbrir);
        const actual = get().flecha;
        if (actual?.nodoId === nodoId && actual.lado === lado) return;
        // Si el menú ya estaba abierto (otra flecha), cambia de inmediato.
        if (actual) set({ flecha: { nodoId, lado } });
        else esperaAbrir = setTimeout(() => set({ flecha: { nodoId, lado } }), 260);
      },
      soltarFlecha: () => {
        clearTimeout(esperaAbrir);
        clearTimeout(esperaCerrar);
        esperaCerrar = setTimeout(() => set({ flecha: null }), 280);
      },
      mantenerFlecha: () => clearTimeout(esperaCerrar),
      cerrarFlecha: () => {
        clearTimeout(esperaAbrir);
        clearTimeout(esperaCerrar);
        if (get().flecha) set({ flecha: null });
      },

      conectar: (a, b, anclas) => {
        const { nodos, aristas } = get();
        const r = validarConexion(aDocumento(nodos, aristas), a, b);
        if (r.ok) {
          registrar();
          // La arista queda normalizada (relación o dueño como origen): cada ancla va con su nodo.
          let nueva = aristaDesde(r.arista, nuevoId("con", aristas.map((x) => x.id)));
          nueva = completarAnclas(nueva, nodos, new Map([[a, anclas?.a], [b, anclas?.b]]), aristas);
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

      anclarTodas: () => set((s) => ({ aristas: anclarFlotantes(s.nodos, s.aristas) })),

      resaltar: (ids) => set({ resaltados: new Set(ids) }),

      marcar: (marcas) => set({ marcados: marcas ?? new Map() }),

      documento: () => aDocumento(get().nodos, get().aristas),
    };
  });
}

/** Marca como seleccionados solo los indicados, sin crear objetos nuevos para los que no cambian. */
function conSeleccion<T extends { id: string; selected?: boolean }>(elementos: readonly T[], elegidos: ReadonlySet<string> | string | null): T[] {
  const esElegido = (id: string) => (typeof elegidos === "string" ? id === elegidos : elegidos ? elegidos.has(id) : false);
  return elementos.map((e) => (!!e.selected === esElegido(e.id) ? e : { ...e, selected: esElegido(e.id) }));
}
