import { ETIQUETA_TIPO_NODO, validarDiagrama, type Ancla, type Diagrama, type Observacion } from "@der/shared";
import {
  Background,
  BackgroundVariant,
  ConnectionMode,
  MiniMap,
  ReactFlow,
  ReactFlowProvider,
  useReactFlow,
  ViewportPortal,
  type EdgeTypes,
  type NodeTypes,
} from "@xyflow/react";
import { forwardRef, useCallback, useEffect, useImperativeHandle, useMemo, useRef, useState, type ForwardedRef } from "react";
import { Dialogo } from "../componentes/Dialogo";
import { Boton } from "../componentes/Formulario";
import { Proveedores } from "../componentes/Proveedores";
import { Recorrido, type PasoRecorrido } from "../componentes/Recorrido";
import { usePreferenciasLienzo } from "../estado/preferenciasLienzo";
import { useTema } from "../estado/tema";
import { AristaChen, LineaConexion } from "./AristaChen";
import { BarraInferior, EstadoNotacion, type IndicadorGuardado } from "./Barras";
import { ContextoObservaciones, ProveedorDiagrama, useAlmacen, useDiagrama } from "./contexto";
import type { TonoMarca } from "./estado";
import type { Punto } from "./geometria";
import { Inspector, type PosicionPanel } from "./Inspector";
import { MenuRapido } from "./MenuRapido";
import { aDocumento, decorarAristas, type AristaDER, type NodoDER, type Variante } from "./modelo";
import { Atributo, Entidad, Relacion } from "./nodos/Formas";
import { AvisoLienzo, EstadoVacio, MenuCreacion, type MenuAbierto } from "./Superposiciones";
import { aGrilla } from "./ubicacion";
import { useArrastrePaleta } from "./useArrastrePaleta";
import { useAtajos } from "./useAtajos";
import { useConexiones } from "./useConexiones";
import { useEliminacion } from "./useEliminacion";
import { useGuiasAlineacion } from "./useGuiasAlineacion";
import { useOrdenar } from "./useOrdenar";
import { useRecorrido } from "./useRecorrido";

const tiposNodo: NodeTypes = { entidad: Entidad, relacion: Relacion, atributo: Atributo };
const tiposArista: EdgeTypes = { chen: AristaChen };

export interface PropsDiagramador {
  /** Diagrama con el que se abre; vacío si no se indica. */
  inicial?: Diagrama;
  /** Se llama con el documento cada vez que el diagrama cambia; el guardado automático (HU-09) lo usa. */
  onCambio?: (diagrama: Diagrama) => void;
  /** Se llama con las observaciones de notación (HU-08) cada vez que se recalculan, para no volver a calcularlas fuera. */
  onObservaciones?: (observaciones: Observacion[]) => void;
  /** Estado del guardado automático, si la vista guarda (HU-09). Ctrl+S llama a su onGuardar; el indicador lo muestra la vista. */
  guardado?: IndicadorGuardado;
  /**
   * Clave con que se recuerda que la persona ya vio el recorrido guiado. Si
   * se indica y aún no lo vio, el recorrido comienza al abrir el diagramador.
   */
  recorrido?: string;
  /** Pasos que la vista agrega al final del recorrido, para lo que ella suma (por ejemplo, la retroalimentación). */
  pasosExtra?: PasoRecorrido[];
  /**
   * Dónde flota el panel de propiedades. La vista lo corre cuando pone algo
   * suyo en esa esquina (una ventana o un botón), para no taparlo.
   */
  posicionPropiedades?: PosicionPanel;
  /**
   * HU-17. Solo para mirar, como la solución de un estudiante que abre el
   * docente: se puede desplazar y hacer zoom, pero no seleccionar, mover,
   * conectar, renombrar ni agregar.
   */
  soloLectura?: boolean;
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
  { inicial, onCambio, onObservaciones, guardado, recorrido, pasosExtra, posicionPropiedades, soloLectura = false },
  control,
) {
  // Proveedores propios: el diagramador también se monta fuera de la aplicación (pruebas).
  return (
    <Proveedores>
      <ProveedorDiagrama inicial={inicial}>
        <ReactFlowProvider>
          <Marco
            onCambio={onCambio}
            onObservaciones={onObservaciones}
            guardado={guardado}
            ajustarAlInicio={!!inicial?.nodos.length}
            recorrido={recorrido}
            pasosExtra={pasosExtra}
            posicionPropiedades={posicionPropiedades}
            soloLectura={soloLectura}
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
    lado: "arriba",
    titulo: "Las figuras de Chen",
    texto: "Entidades, relaciones y atributos. Haz clic en una para agregarla o arrástrala al lienzo; su flecha muestra las variantes (débil, identificadora, clave…). Pasa el cursor sobre una para ver qué representa.",
  },
  {
    selector: '[data-recorrido="lienzo"]',
    lado: "dentro",
    titulo: "El lienzo",
    texto: "Pasa el cursor por una figura: un clic en sus flechas crea la siguiente, y arrastrando desde ellas o desde las cruces del borde la unes con otra. Con una figura seleccionada, lo que agregues se conecta a ella. Atajos: E, R, A y K.",
  },
  {
    selector: '[data-recorrido="barra"]',
    lado: "arriba",
    titulo: "Herramientas",
    texto: "Deshacer, zoom, ordenar el diagrama y minimapa. Al seleccionar una figura, a la derecha aparecen sus propiedades: tipo, clave, participación y cardinalidad.",
  },
  {
    selector: '[data-recorrido="estado"]',
    lado: "arriba",
    titulo: "Observaciones",
    texto: "Aquí se cuentan los problemas de notación, como una entidad sin clave. No impiden guardar: elige uno para ver dónde está.",
  },
];

const ANCHO_MENU = 224;
const ALTO_MENU = 360;

interface PropsMarco {
  onCambio?: (d: Diagrama) => void;
  onObservaciones?: (observaciones: Observacion[]) => void;
  guardado?: IndicadorGuardado;
  ajustarAlInicio: boolean;
  recorrido?: string;
  pasosExtra?: PasoRecorrido[];
  posicionPropiedades?: PosicionPanel;
  soloLectura: boolean;
  control: ForwardedRef<ControlDiagramador>;
}

/**
 * El lienzo con todo lo que flota sobre él. Cada interacción vive en su hook
 * (recorrido, arrastre desde la paleta, conexiones, guías, orden, eliminación
 * y atajos); aquí solo se componen.
 */
function Marco({ onCambio, onObservaciones, guardado, ajustarAlInicio, recorrido, pasosExtra, posicionPropiedades, soloLectura, control }: PropsMarco) {
  const almacen = useAlmacen();
  const nodos = useDiagrama((s) => s.nodos);
  const aristas = useDiagrama((s) => s.aristas);
  const conectando = useDiagrama((s) => s.conectandoDesde !== null);
  const aplicarCambiosNodos = useDiagrama((s) => s.aplicarCambiosNodos);
  const aplicarCambiosAristas = useDiagrama((s) => s.aplicarCambiosAristas);
  const anuncio = useDiagrama((s) => s.anuncio);
  const aristasVisibles = useMemo(() => decorarAristas(aristas), [aristas]);
  // Cada figura se anuncia por su tipo y su nombre al recorrerlas con Tab.
  const nodosAccesibles = useMemo(
    () =>
      nodos.map((n) => {
        const etiqueta = `${ETIQUETA_TIPO_NODO[n.type]} «${n.data.nombre}»`;
        return n.ariaLabel === etiqueta ? n : { ...n, ariaLabel: etiqueta };
      }),
    [nodos],
  );
  const rf = useReactFlow<NodoDER, AristaDER>();
  const tema = useTema((s) => s.tema);
  const lienzo = useRef<HTMLDivElement>(null);
  const minimapa = usePreferenciasLienzo((s) => s.minimapa);
  const [menu, setMenu] = useState<MenuAbierto | null>(null);
  const cerrarMenu = useCallback(() => setMenu(null), []);

  // HU-08. Se recalcula con cada cambio; en diagramas del tamaño de un ejercicio toma una fracción de milisegundo.
  const observaciones = useMemo(() => validarDiagrama(aDocumento(nodos, aristas)), [nodos, aristas]);
  const observacionesPorElemento = useMemo(() => {
    const mapa = new Map<string, Observacion[]>();
    for (const o of observaciones) for (const id of o.elementos) mapa.set(id, [...(mapa.get(id) ?? []), o]);
    return mapa;
  }, [observaciones]);
  useEffect(() => onObservaciones?.(observaciones), [observaciones, onObservaciones]);

  // HU-09. Solo se avisa cuando cambia el documento. Seleccionar, o que React Flow mida
  // los nodos al montarse, cambia los nodos pero no el documento; y las anclas que se
  // agregan al abrir un diagrama guardado sin ellas no son una edición: compararlas con
  // lo que guardó el servidor haría que solo abrir un ejercicio lo guardara.
  useEffect(() => {
    if (!onCambio) return;
    let ultimo = JSON.stringify(almacen.getState().documento());
    return almacen.subscribe((s, previo) => {
      if (s.nodos === previo.nodos && s.aristas === previo.aristas) return;
      const documento = s.documento();
      const texto = JSON.stringify(documento);
      if (texto === ultimo) return;
      ultimo = texto;
      onCambio(documento);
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

  const abrirMenu = useCallback(
    (cliente: Punto, origen: string | null, anclaOrigen?: Ancla) => {
      const r = lienzo.current?.getBoundingClientRect();
      if (!r) return;
      setMenu({
        pantalla: {
          x: Math.max(8, Math.min(cliente.x - r.left, r.width - ANCHO_MENU - 8)),
          y: Math.max(8, Math.min(cliente.y - r.top, r.height - ALTO_MENU - 8)),
        },
        flujo: aGrilla(rf.screenToFlowPosition(cliente)),
        origen,
        anclaOrigen,
      });
    },
    [rf],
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

  const { enRecorrido, terminarRecorrido } = useRecorrido(recorrido);
  const { alArrastrarEncima, alSoltar } = useArrastrePaleta(mostrar);
  const { alMoverPuntero, alIniciarConexion, alConectar, esConexionValida, alTerminarConexion } = useConexiones(abrirMenu);
  const { guias, alCambiarNodos } = useGuiasAlineacion(aplicarCambiosNodos);
  const { ordenar, ordenando } = useOrdenar();
  const { antesDeEliminar, alEliminar, confirmacion, responderConfirmacion } = useEliminacion();
  useAtajos(agregar, cerrarMenu, !!menu, guardado?.onGuardar, !soloLectura);

  const cerrarFlotantes = useCallback(() => {
    setMenu(null);
    almacen.getState().cerrarFlecha();
  }, [almacen]);

  return (
    <div className="relative h-full min-h-[420px] overflow-hidden bg-lienzo">
      <div
        ref={lienzo}
        data-recorrido="lienzo"
        className="absolute inset-0"
        onDragOver={soloLectura ? undefined : alArrastrarEncima}
        onDrop={soloLectura ? undefined : alSoltar}
        onPointerMove={soloLectura ? undefined : alMoverPuntero}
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
            onConnectStart={alIniciarConexion}
            onConnect={alConectar}
            onConnectEnd={alTerminarConexion}
            onBeforeDelete={antesDeEliminar}
            onDelete={alEliminar}
            isValidConnection={esConexionValida}
            nodesDraggable={!soloLectura}
            nodesConnectable={!soloLectura}
            elementsSelectable={!soloLectura}
            edgesReconnectable={!soloLectura}
            onNodeDoubleClick={soloLectura ? undefined : (_, n) => almacen.getState().editar(n.id)}
            onDoubleClick={(e) => {
              if (!soloLectura && (e.target as Element).classList.contains("react-flow__pane")) abrirMenu({ x: e.clientX, y: e.clientY }, null);
            }}
            onPaneClick={cerrarFlotantes}
            onMoveStart={cerrarFlotantes}
            onNodeDragStart={() => almacen.getState().cerrarFlecha()}
            snapToGrid
            snapGrid={[10, 10]}
            minZoom={0.3}
            maxZoom={2}
            zoomOnDoubleClick={false}
            deleteKeyCode={soloLectura ? null : ["Delete", "Backspace"]}
            fitView={ajustarAlInicio}
            fitViewOptions={{ padding: 0.25, maxZoom: 1 }}
            proOptions={{ hideAttribution: true }}
            colorMode={tema === "oscuro" ? "dark" : "light"}
            className={`lienzo-der${conectando ? " conectando" : ""}${soloLectura ? " solo-lectura" : ""}`}
          >
            <Background variant={BackgroundVariant.Dots} gap={20} size={1.3} color="var(--color-cuadricula)" />
            {minimapa ? (
              <MiniMap
                position="bottom-right"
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
        {soloLectura ? null : (
          <>
            <EstadoVacio onAgregarEntidad={() => agregar("entidad")} />
            <Inspector posicion={posicionPropiedades} />
            <AvisoLienzo />
            <MenuRapido lienzo={lienzo} />
          </>
        )}
        {menu ? (
          <MenuCreacion
            menu={menu}
            onCerrar={cerrarMenu}
            onElegir={(v) => {
              const id = almacen.getState().agregar(v, { posicion: menu.flujo, anclaId: menu.origen, anclas: { ancla: menu.anclaOrigen } });
              setMenu(null);
              mostrar(id);
            }}
          />
        ) : null}
      </div>
      {soloLectura ? null : <EstadoNotacion observaciones={observaciones} onIrA={irA} />}
      <BarraInferior onAgregar={agregar} onOrdenar={() => void ordenar()} ordenando={ordenando} soloLectura={soloLectura} />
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
          <p>{confirmacion}</p>
          <p className="mt-2 text-tinta-3">Puedes recuperarlo con Deshacer (Ctrl+Z).</p>
        </Dialogo>
      ) : null}
    </div>
  );
}
