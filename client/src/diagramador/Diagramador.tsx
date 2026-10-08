import { validarConexion, validarDiagrama, type Ancla, type Diagrama, type Observacion } from "@der/shared";
import {
  Background,
  BackgroundVariant,
  ConnectionMode,
  MiniMap,
  ReactFlow,
  ReactFlowProvider,
  useReactFlow,
  ViewportPortal,
  type Connection,
  type EdgeTypes,
  type FinalConnectionState,
  type IsValidConnection,
  type NodeChange,
  type NodeTypes,
  type OnBeforeDelete,
} from "@xyflow/react";
import { forwardRef, useCallback, useEffect, useImperativeHandle, useMemo, useRef, useState, type ForwardedRef, type ReactNode } from "react";
import { avisar } from "../componentes/Avisos";
import { useComandos, type Comando } from "../componentes/Comandos";
import { Dialogo } from "../componentes/Dialogo";
import { Boton } from "../componentes/Formulario";
import { Proveedores } from "../componentes/Proveedores";
import { Recorrido, type PasoRecorrido } from "../componentes/Recorrido";
import { usePreferenciasLienzo } from "../estado/preferenciasLienzo";
import { useTema } from "../estado/tema";
import { AristaChen, LineaConexion } from "./AristaChen";
import { BarraEstado, BarraHerramientas, EVENTO_GUIA, EVENTO_RECORRIDO, type IndicadorGuardado } from "./Barras";
import { ContextoObservaciones, ProveedorDiagrama, useAlmacen, useDiagrama } from "./contexto";
import { confirmacionEliminar } from "./eliminacion";
import type { TonoMarca } from "./estado";
import { alinear, anclaDeHandle, anclaMasCercana, type Caja, type Punto } from "./geometria";
import { Icono, IconoVariante } from "./Iconos";
import { Inspector } from "./Inspector";
import { MenuRapido } from "./MenuRapido";
import { calcularOrden, suavizar } from "./ordenar";
import { aDocumento, decorarAristas, VARIANTES, type AristaDER, type NodoDER, type Variante } from "./modelo";
import { Atributo, Entidad, Relacion } from "./nodos/Formas";
import { Paleta, TIPO_ARRASTRE } from "./Paleta";
import { AvisoLienzo, EstadoVacio, MenuCreacion, type MenuAbierto } from "./Superposiciones";
import { cajaDeNodo } from "./ubicacion";

const tiposNodo: NodeTypes = { entidad: Entidad, relacion: Relacion, atributo: Atributo };
const tiposArista: EdgeTypes = { chen: AristaChen };

export interface PropsDiagramador {
  /** Diagrama con el que se abre; vacío si no se indica. */
  inicial?: Diagrama;
  /** Se llama con el documento cada vez que el diagrama cambia; el guardado automático (HU-09) lo usa. */
  onCambio?: (diagrama: Diagrama) => void;
  /** Texto a la izquierda de la barra superior. */
  titulo?: ReactNode;
  /** Estado del guardado automático, si la vista guarda (HU-09). Ctrl+S llama a su onGuardar. */
  guardado?: IndicadorGuardado;
  /**
   * Clave con que se recuerda que la persona ya vio el recorrido guiado. Si
   * se indica y aún no lo vio, el recorrido comienza al abrir el diagramador.
   */
  recorrido?: string;
  /** Pasos que la vista agrega al final del recorrido, para lo que ella suma (por ejemplo, la retroalimentación). */
  pasosExtra?: PasoRecorrido[];
  /** Acciones propias de la vista, al final de la barra de herramientas. */
  acciones?: ReactNode;
}

/**
 * Lo que una vista puede hacer con el diagramador desde fuera, por ejemplo el
 * panel de retroalimentación al señalar los elementos de una observación.
 */
export interface ControlDiagramador {
  /** Marca elementos (figuras o conexiones) con un tono; null quita las marcas. No cambia la selección. */
  marcar: (ids: string[] | null, tono?: TonoMarca) => void;
  /** Selecciona los elementos y los encuadra en la vista. */
  irA: (ids: string[]) => void;
}

/**
 * Diagramador de Chen (HU-06). Reutilizable: práctica libre, resolución de
 * ejercicios y editor del diagrama de referencia del docente.
 */
export const Diagramador = forwardRef<ControlDiagramador, PropsDiagramador>(function Diagramador(
  { inicial, onCambio, titulo, guardado, recorrido, pasosExtra, acciones },
  control,
) {
  // Proveedores propios: el diagramador también se monta fuera de la aplicación (pruebas).
  return (
    <Proveedores>
      <ProveedorDiagrama inicial={inicial}>
        <ReactFlowProvider>
          <Marco
            titulo={titulo}
            onCambio={onCambio}
            guardado={guardado}
            ajustarAlInicio={!!inicial?.nodos.length}
            recorrido={recorrido}
            pasosExtra={pasosExtra}
            acciones={acciones}
            control={control}
          />
        </ReactFlowProvider>
      </ProveedorDiagrama>
    </Proveedores>
  );
});

/** Textos accesibles de React Flow, en español. */
const DIRECCIONES: Record<string, string> = { left: "izquierda", right: "derecha", up: "arriba", down: "abajo" };
const ETIQUETAS_ACCESIBLES = {
  "node.a11yDescription.default": "Enter o Espacio para seleccionar la figura. Supr para eliminarla. Con las flechas se mueve.",
  "node.a11yDescription.keyboardDisabled": "Enter o Espacio para seleccionar la figura. Supr para eliminarla.",
  "node.a11yDescription.ariaLiveMessage": ({ direction, x, y }: { direction: string; x: number; y: number }) =>
    `Figura movida hacia ${DIRECCIONES[direction] ?? direction}. Nueva posición: x ${Math.round(x)}, y ${Math.round(y)}.`,
  "edge.a11yDescription.default": "Enter o Espacio para seleccionar la conexión. Supr para eliminarla.",
  "minimap.ariaLabel": "Minimapa del diagrama",
  "handle.ariaLabel": "Punto de conexión",
};

/** Los cuatro pasos del recorrido guiado por el diagramador. */
const PASOS_RECORRIDO: PasoRecorrido[] = [
  {
    selector: '[data-recorrido="paleta"]',
    lado: "derecha",
    titulo: "Las figuras de Chen",
    texto: "Entidades, relaciones y atributos. Haz clic en una para agregarla o arrástrala al lienzo; pasa el cursor sobre ella para ver qué representa.",
  },
  {
    selector: '[data-recorrido="lienzo"]',
    lado: "dentro",
    titulo: "El lienzo",
    texto: "Pasa el cursor por una figura: un clic en sus flechas crea la siguiente, y arrastrando desde ellas o desde las cruces del borde la unes con otra. Con una figura seleccionada, lo que agregues se conecta a ella. Atajos: E, R, A y K.",
  },
  {
    selector: '[data-recorrido="barra"]',
    lado: "abajo",
    titulo: "Herramientas",
    texto: "Deshacer, zoom, ordenar el diagrama, minimapa y trazo a mano. Al seleccionar una figura, a la derecha aparecen sus propiedades: tipo, clave, participación y cardinalidad.",
  },
  {
    selector: '[data-recorrido="estado"]',
    lado: "arriba",
    titulo: "Observaciones",
    texto: "Aquí se cuentan los problemas de notación, como una entidad sin clave. No impiden guardar: elige uno para ver dónde está. Con Ctrl+K encuentras cualquier acción.",
  },
];

const ANCHO_MENU = 224;
const ALTO_MENU = 360;

interface PropsMarco {
  titulo?: ReactNode;
  onCambio?: (d: Diagrama) => void;
  guardado?: IndicadorGuardado;
  ajustarAlInicio: boolean;
  recorrido?: string;
  pasosExtra?: PasoRecorrido[];
  acciones?: ReactNode;
  control: ForwardedRef<ControlDiagramador>;
}

function Marco({ titulo, onCambio, guardado, ajustarAlInicio, recorrido, pasosExtra, acciones, control }: PropsMarco) {
  const almacen = useAlmacen();
  const nodos = useDiagrama((s) => s.nodos);
  const aristas = useDiagrama((s) => s.aristas);
  const conectando = useDiagrama((s) => s.conectandoDesde !== null);
  const aplicarCambiosNodos = useDiagrama((s) => s.aplicarCambiosNodos);
  const aplicarCambiosAristas = useDiagrama((s) => s.aplicarCambiosAristas);
  const aristasVisibles = useMemo(() => decorarAristas(aristas), [aristas]);
  const anuncio = useDiagrama((s) => s.anuncio);
  // Cada figura se anuncia por su tipo y su nombre al recorrerlas con Tab.
  const nodosAccesibles = useMemo(
    () =>
      nodos.map((n) => {
        const etiqueta = `${n.type === "entidad" ? "Entidad" : n.type === "relacion" ? "Relación" : "Atributo"} «${n.data.nombre}»`;
        return n.ariaLabel === etiqueta ? n : { ...n, ariaLabel: etiqueta };
      }),
    [nodos],
  );
  const rf = useReactFlow<NodoDER, AristaDER>();
  const tema = useTema((s) => s.tema);
  const lienzo = useRef<HTMLDivElement>(null);
  const minimapa = usePreferenciasLienzo((s) => s.minimapa);
  const [menu, setMenu] = useState<MenuAbierto | null>(null);
  const [guias, setGuias] = useState<{ x: number | null; y: number | null }>({ x: null, y: null });
  const [ordenando, setOrdenando] = useState(false);
  const [enRecorrido, setEnRecorrido] = useState(false);

  // El recorrido comienza solo la primera vez (y nunca en las pruebas automáticas); luego, a pedido.
  useEffect(() => {
    if (!recorrido || import.meta.env.MODE === "test") return;
    let visto = false;
    try {
      visto = localStorage.getItem(recorrido) === "visto";
    } catch {
      visto = true;
    }
    if (visto) return;
    const t = window.setTimeout(() => setEnRecorrido(true), 700);
    return () => window.clearTimeout(t);
  }, [recorrido]);
  useEffect(() => {
    const iniciar = () => setEnRecorrido(true);
    window.addEventListener(EVENTO_RECORRIDO, iniciar);
    return () => window.removeEventListener(EVENTO_RECORRIDO, iniciar);
  }, []);
  const terminarRecorrido = useCallback(() => {
    setEnRecorrido(false);
    if (recorrido) {
      try {
        localStorage.setItem(recorrido, "visto");
      } catch {
        // Sin almacenamiento: volverá a mostrarse la próxima vez.
      }
    }
  }, [recorrido]);
  const [confirmacion, setConfirmacion] = useState<{ mensaje: string; responder: (si: boolean) => void } | null>(null);

  // HU-08. Se recalcula con cada cambio; en diagramas del tamaño de un ejercicio toma una fracción de milisegundo.
  const observaciones = useMemo(() => validarDiagrama(aDocumento(nodos, aristas)), [nodos, aristas]);
  const observacionesPorElemento = useMemo(() => {
    const mapa = new Map<string, Observacion[]>();
    for (const o of observaciones) for (const id of o.elementos) mapa.set(id, [...(mapa.get(id) ?? []), o]);
    return mapa;
  }, [observaciones]);

  useEffect(() => {
    if (!onCambio) return;
    return almacen.subscribe((s, previo) => {
      if (s.nodos !== previo.nodos || s.aristas !== previo.aristas) onCambio(s.documento());
    });
  }, [almacen, onCambio]);

  const centroVista = useCallback((): Punto => {
    const r = lienzo.current?.getBoundingClientRect();
    if (!r) return { x: 0, y: 0 };
    return rf.screenToFlowPosition({ x: r.left + r.width / 2, y: r.top + r.height / 2 });
  }, [rf]);

  /** Si el elemento quedó fuera de la vista, la desplaza suavemente hasta él. */
  const mostrar = useCallback(
    (id: string) => {
      requestAnimationFrame(() => {
        const n = almacen.getState().nodos.find((x) => x.id === id);
        const r = lienzo.current?.getBoundingClientRect();
        if (!n || !r) return;
        const p = rf.flowToScreenPosition(n.position);
        const margen = 90;
        const fuera = p.x < r.left + margen || p.x > r.right - margen - 280 || p.y < r.top + margen || p.y > r.bottom - margen;
        if (fuera) void rf.setCenter(n.position.x, n.position.y, { zoom: rf.getZoom(), duration: 300 });
      });
    },
    [almacen, rf],
  );

  /** Clic en la paleta o atajo: conectado a la selección si la notación lo permite, si no al centro. */
  const agregar = useCallback(
    (variante: Variante) => {
      const s = almacen.getState();
      const nodosSel = s.nodos.filter((n) => n.selected);
      const unico = nodosSel.length === 1 && !s.aristas.some((a) => a.selected) ? nodosSel[0] : undefined;
      const anclaId = unico?.id ?? null;
      const id = s.agregar(variante, { anclaId, respaldo: centroVista() });
      mostrar(id);
    },
    [almacen, centroVista, mostrar],
  );

  // Arrastre desde la paleta. Si se suelta sobre un elemento compatible, queda conectado a él.
  function alArrastrarEncima(e: React.DragEvent) {
    if (!e.dataTransfer.types.includes(TIPO_ARRASTRE)) return;
    e.preventDefault();
    e.dataTransfer.dropEffect = "copy";
  }
  function alSoltar(e: React.DragEvent) {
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
    s.agregar(variante, { posicion: ajustarAGrilla(rf.screenToFlowPosition({ x: e.clientX, y: e.clientY })) });
  }

  const abrirMenu = useCallback(
    (cliente: Punto, origen: string | null, anclaOrigen?: Ancla) => {
      const r = lienzo.current?.getBoundingClientRect();
      if (!r) return;
      setMenu({
        pantalla: {
          x: Math.max(8, Math.min(cliente.x - r.left, r.width - ANCHO_MENU - 8)),
          y: Math.max(8, Math.min(cliente.y - r.top, r.height - ALTO_MENU - 8)),
        },
        flujo: ajustarAGrilla(rf.screenToFlowPosition(cliente)),
        origen,
        anclaOrigen,
      });
    },
    [rf],
  );

  // Última posición del puntero sobre el lienzo: al soltar una conexión sobre el cuerpo de una figura, decide la cruz.
  const puntero = useRef<Punto | null>(null);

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

  /**
   * HU-08. Selecciona los elementos de una observación, los encuadra con una
   * transición (también si son conexiones: por sus extremos) y los señala con
   * un pulso breve.
   */
  const resalteVigente = useRef<number | undefined>(undefined);
  const irA = useCallback(
    (ids: string[]) => {
      const s = almacen.getState();
      s.seleccionar(ids);
      const involucrados = new Set<string>();
      for (const id of ids) {
        const arista = s.aristas.find((a) => a.id === id);
        if (arista) {
          involucrados.add(arista.source);
          involucrados.add(arista.target);
        } else involucrados.add(id);
      }
      if (involucrados.size) void rf.fitView({ nodes: [...involucrados].map((id) => ({ id })), padding: 0.5, maxZoom: 1.1, duration: 450 });
      window.clearTimeout(resalteVigente.current);
      s.resaltar(ids);
      resalteVigente.current = window.setTimeout(() => almacen.getState().resaltar([]), 1500);
    },
    [almacen, rf],
  );
  useEffect(() => () => window.clearTimeout(resalteVigente.current), []);

  useImperativeHandle(
    control,
    () => ({
      marcar: (ids, tono = "acento") => almacen.getState().marcar(ids?.length ? new Map(ids.map((id) => [id, tono])) : null),
      irA,
    }),
    [almacen, irA],
  );

  /**
   * Guías de alineación: al arrastrar una sola figura, se ajusta a los centros
   * y bordes de las demás que queden cerca, y se muestran las líneas guía.
   */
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

  /** Ordena el diagrama con ELK y anima cada figura hasta su lugar; se deshace en un paso. */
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

  /**
   * Tras eliminar, un aviso lo confirma y ofrece deshacer. Solo deshace si la
   * eliminación sigue siendo el último paso (si después se hizo otra cosa, el
   * botón ya no aplica y se ignora).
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

  /** HU-07. Pide confirmación solo cuando se pierde más de lo seleccionado. */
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

  useAtajos(agregar, () => setMenu(null), !!menu, guardado?.onGuardar);

  // Acciones del diagramador en la paleta de comandos (Ctrl+K).
  const alternarPreferencia = usePreferenciasLienzo((s) => s.alternar);
  const comandos = useMemo<Comando[]>(() => {
    const icono = (v: Variante) => <IconoVariante variante={v} className="h-4 w-[26px]" />;
    const g = "Diagrama";
    return [
      { id: "d-entidad", grupo: g, texto: "Agregar entidad", atajo: "E", icono: icono("entidad"), ejecutar: () => agregar("entidad") },
      { id: "d-relacion", grupo: g, texto: "Agregar relación", atajo: "R", icono: icono("relacion"), ejecutar: () => agregar("relacion") },
      { id: "d-atributo", grupo: g, texto: "Agregar atributo", atajo: "A", icono: icono("atributo"), ejecutar: () => agregar("atributo") },
      { id: "d-clave", grupo: g, texto: "Agregar atributo clave", atajo: "K", icono: icono("atributo-clave"), ejecutar: () => agregar("atributo-clave") },
      { id: "d-ordenar", grupo: g, texto: "Ordenar el diagrama automáticamente", palabras: "acomodar distribuir", icono: <Icono nombre="ordenar" className="h-4 w-4 text-tinta-3" />, ejecutar: () => void ordenar() },
      { id: "d-ajustar", grupo: g, texto: "Ajustar a la vista", palabras: "encuadrar zoom", icono: <Icono nombre="ajustar" className="h-4 w-4 text-tinta-3" />, ejecutar: () => void rf.fitView({ padding: 0.2, maxZoom: 1.2, duration: 300 }) },
      { id: "d-deshacer", grupo: g, texto: "Deshacer", atajo: "Ctrl+Z", icono: <Icono nombre="deshacer" className="h-4 w-4 text-tinta-3" />, ejecutar: () => almacen.getState().deshacer() },
      { id: "d-rehacer", grupo: g, texto: "Rehacer", atajo: "Ctrl+Y", icono: <Icono nombre="rehacer" className="h-4 w-4 text-tinta-3" />, ejecutar: () => almacen.getState().rehacer() },
      { id: "d-minimapa", grupo: g, texto: "Mostrar u ocultar el minimapa", icono: <Icono nombre="mapa" className="h-4 w-4 text-tinta-3" />, ejecutar: () => alternarPreferencia("minimapa") },
      { id: "d-trazo", grupo: g, texto: "Alternar el trazo a mano", palabras: "pizarra boceto", icono: <Icono nombre="trazo" className="h-4 w-4 text-tinta-3" />, ejecutar: () => alternarPreferencia("trazoMano") },
      { id: "d-recorrido", grupo: g, texto: "Ver el recorrido guiado", palabras: "tutorial ayuda introducción", icono: <Icono nombre="ayuda" className="h-4 w-4 text-tinta-3" />, ejecutar: () => setEnRecorrido(true) },
      { id: "d-guia", grupo: g, texto: "Abrir la guía de uso", palabras: "ayuda atajos", icono: <Icono nombre="ayuda" className="h-4 w-4 text-tinta-3" />, ejecutar: () => window.dispatchEvent(new CustomEvent(EVENTO_GUIA)) },
    ];
  }, [agregar, ordenar, rf, almacen, alternarPreferencia]);
  useComandos("diagramador", comandos);

  return (
    <div className="flex h-full min-h-[420px] flex-col overflow-hidden rounded-lg border border-linea bg-superficie shadow-hoja">
      <BarraHerramientas titulo={titulo} guardado={guardado} onOrdenar={() => void ordenar()} ordenando={ordenando} acciones={acciones} />
      <div className="flex min-h-0 flex-1">
        <Paleta onAgregar={agregar} />
        <div
          ref={lienzo}
          data-recorrido="lienzo"
          className="relative min-w-0 flex-1"
          onDragOver={alArrastrarEncima}
          onDrop={alSoltar}
          onPointerMove={(e) => (puntero.current = { x: e.clientX, y: e.clientY })}
        >
          <ContextoObservaciones.Provider value={observacionesPorElemento}>
            <ReactFlow<NodoDER, AristaDER>
              nodes={nodosAccesibles}
              ariaLabelConfig={ETIQUETAS_ACCESIBLES}
              edges={aristasVisibles}
              onNodesChange={alCambiarNodos}
              onEdgesChange={aplicarCambiosAristas}
              nodeTypes={tiposNodo}
              edgeTypes={tiposArista}
              nodeOrigin={[0.5, 0.5]}
              connectionLineComponent={LineaConexion}
              // Cualquier punto "x" o flecha sirve de inicio o de destino. Un clic (sin arrastrar
              // unos píxeles) no conecta: en una flecha crea la figura siguiente.
              connectionMode={ConnectionMode.Loose}
              connectOnClick={false}
              connectionDragThreshold={4}
              onConnectStart={(_, p) => {
                almacen.getState().cerrarFlecha();
                if (p.nodeId) almacen.getState().iniciarConexion(p.nodeId);
              }}
              onConnect={alConectar}
              onConnectEnd={alTerminarConexion}
              onBeforeDelete={antesDeEliminar}
              onDelete={alEliminar}
              isValidConnection={esConexionValida}
              onNodeDoubleClick={(_, n) => almacen.getState().editar(n.id)}
              onDoubleClick={(e) => {
                if ((e.target as Element).classList.contains("react-flow__pane")) abrirMenu({ x: e.clientX, y: e.clientY }, null);
              }}
              onPaneClick={() => {
                setMenu(null);
                almacen.getState().cerrarFlecha();
              }}
              onMoveStart={() => {
                setMenu(null);
                almacen.getState().cerrarFlecha();
              }}
              onNodeDragStart={() => almacen.getState().cerrarFlecha()}
              snapToGrid
              snapGrid={[10, 10]}
              minZoom={0.3}
              maxZoom={2}
              zoomOnDoubleClick={false}
              deleteKeyCode={["Delete", "Backspace"]}
              fitView={ajustarAlInicio}
              fitViewOptions={{ padding: 0.25, maxZoom: 1 }}
              proOptions={{ hideAttribution: true }}
              colorMode={tema === "oscuro" ? "dark" : "light"}
              className={`lienzo-der${conectando ? " conectando" : ""}`}
            >
              <Background variant={BackgroundVariant.Dots} gap={20} size={1.3} color="var(--color-cuadricula)" />
              {minimapa ? (
                <MiniMap
                  position="bottom-left"
                  pannable
                  zoomable
                  ariaLabel="Minimapa del diagrama"
                  nodeBorderRadius={3}
                  nodeStrokeWidth={2}
                  nodeColor={(n) => `var(--color-${n.type}-fondo)`}
                  nodeStrokeColor={(n) => `var(--color-${n.type})`}
                  maskColor="color-mix(in oklab, var(--color-fondo) 70%, transparent)"
                  bgColor="var(--color-superficie)"
                />
              ) : null}
              {guias.x !== null || guias.y !== null ? (
                <ViewportPortal>
                  <svg aria-hidden="true" className="pointer-events-none absolute left-0 top-0 overflow-visible" width={1} height={1}>
                    {guias.x !== null ? <line x1={guias.x} y1={-100000} x2={guias.x} y2={100000} className="guia-alineacion" vectorEffect="non-scaling-stroke" /> : null}
                    {guias.y !== null ? <line x1={-100000} y1={guias.y} x2={100000} y2={guias.y} className="guia-alineacion" vectorEffect="non-scaling-stroke" /> : null}
                  </svg>
                </ViewportPortal>
              ) : null}
            </ReactFlow>
          </ContextoObservaciones.Provider>
          <EstadoVacio onAgregarEntidad={() => agregar("entidad")} />
          <Inspector />
          <AvisoLienzo />
          <MenuRapido lienzo={lienzo} />
          {menu ? (
            <MenuCreacion
              menu={menu}
              onCerrar={() => setMenu(null)}
              onElegir={(v) => {
                const id = almacen.getState().agregar(v, { posicion: menu.flujo, anclaId: menu.origen, anclas: { ancla: menu.anclaOrigen } });
                setMenu(null);
                mostrar(id);
              }}
            />
          ) : null}
        </div>
      </div>
      <BarraEstado observaciones={observaciones} onIrA={irA} />
      {enRecorrido ? <Recorrido pasos={pasosExtra?.length ? [...PASOS_RECORRIDO, ...pasosExtra] : PASOS_RECORRIDO} onCerrar={terminarRecorrido} /> : null}
      <div role="status" aria-live="polite" className="sr-only">
        {anuncio ? <span key={anuncio.id}>{anuncio.texto}</span> : null}
      </div>
      {confirmacion ? (
        <Dialogo
          titulo="¿Eliminar?"
          onCerrar={() => responderConfirmacion(false)}
          acciones={
            <>
              <Boton variante="normal" onClick={() => responderConfirmacion(false)}>
                Cancelar
              </Boton>
              <Boton variante="peligro" autoFocus onClick={() => responderConfirmacion(true)}>
                Eliminar
              </Boton>
            </>
          }
        >
          <p>{confirmacion.mensaje}</p>
          <p className="mt-2 text-tinta-3">Puedes recuperarlo con Deshacer (Ctrl+Z).</p>
        </Dialogo>
      ) : null}
    </div>
  );
}

function ajustarAGrilla(p: Punto): Punto {
  return { x: Math.round(p.x / 10) * 10, y: Math.round(p.y / 10) * 10 };
}

function escribiendo(objetivo: EventTarget | null): boolean {
  const el = objetivo as HTMLElement | null;
  return !!el?.closest?.("input, textarea, select, [contenteditable='true']");
}

/**
 * Atajos de teclado: E entidad, R relación, A atributo, K atributo clave
 * (Mayús + E o R para débil o identificadora), Enter o F2 renombrar, Esc
 * cancelar, Ctrl+Z deshacer, Ctrl+Y o Ctrl+Mayús+Z rehacer y Ctrl+S guardar.
 * No actúan mientras se escribe en un campo, salvo Ctrl+S.
 */
function useAtajos(agregar: (v: Variante) => void, cerrarMenu: () => void, menuAbierto: boolean, guardar?: () => void) {
  const almacen = useAlmacen();
  useEffect(() => {
    function alPresionar(e: KeyboardEvent) {
      if (e.defaultPrevented) return;
      if ((e.ctrlKey || e.metaKey) && !e.altKey) {
        const tecla = e.key.toLowerCase();
        if (tecla === "s") {
          // Siempre se intercepta: el guardado del navegador descargaría la página.
          e.preventDefault();
          guardar?.();
          return;
        }
        if (escribiendo(e.target)) return;
        if (tecla === "z" && !e.shiftKey) {
          e.preventDefault();
          almacen.getState().deshacer();
        } else if (tecla === "y" || (tecla === "z" && e.shiftKey)) {
          e.preventDefault();
          almacen.getState().rehacer();
        }
        return;
      }
      if (e.ctrlKey || e.metaKey || e.altKey || escribiendo(e.target)) return;
      const s = almacen.getState();
      if (e.key === "Escape") {
        if (menuAbierto) cerrarMenu();
        else s.seleccionar([]);
        return;
      }
      if (e.key === "Enter" || e.key === "F2") {
        // Enter sobre un botón lo activa; solo renombra si el foco está en el lienzo o en ninguna parte.
        if ((e.target as HTMLElement).closest?.("button, a")) return;
        const sel = s.nodos.filter((n) => n.selected);
        const unico = sel.length === 1 ? sel[0] : undefined;
        if (unico) {
          e.preventDefault();
          s.editar(unico.id);
        }
        return;
      }
      const atajos: Record<string, Variante> = {
        e: e.shiftKey ? "entidad-debil" : "entidad",
        r: e.shiftKey ? "relacion-identificadora" : "relacion",
        a: "atributo",
        k: "atributo-clave",
      };
      const variante = atajos[e.key.toLowerCase()];
      if (variante) {
        e.preventDefault();
        agregar(variante);
      }
    }
    document.addEventListener("keydown", alPresionar);
    return () => document.removeEventListener("keydown", alPresionar);
  }, [almacen, agregar, cerrarMenu, menuAbierto, guardar]);
}
