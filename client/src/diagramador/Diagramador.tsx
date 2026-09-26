import { validarConexion, type Diagrama } from "@der/shared";
import {
  Background,
  BackgroundVariant,
  ReactFlow,
  ReactFlowProvider,
  useReactFlow,
  type Connection,
  type EdgeTypes,
  type FinalConnectionState,
  type IsValidConnection,
  type NodeTypes,
} from "@xyflow/react";
import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { AristaChen, LineaConexion } from "./AristaChen";
import { BarraEstado, BarraHerramientas } from "./Barras";
import { ProveedorDiagrama, useAlmacen, useDiagrama } from "./contexto";
import type { Punto } from "./geometria";
import { Inspector } from "./Inspector";
import { aDocumento, decorarAristas, VARIANTES, type AristaDER, type NodoDER, type Variante } from "./modelo";
import { Atributo, Entidad, Relacion } from "./nodos/Formas";
import { Paleta, TIPO_ARRASTRE } from "./Paleta";
import { AvisoLienzo, EstadoVacio, MenuCreacion, type MenuAbierto } from "./Superposiciones";

const tiposNodo: NodeTypes = { entidad: Entidad, relacion: Relacion, atributo: Atributo };
const tiposArista: EdgeTypes = { chen: AristaChen };

export interface PropsDiagramador {
  /** Diagrama con el que se abre; vacío si no se indica. */
  inicial?: Diagrama;
  /** Se llama con el documento cada vez que el diagrama cambia (HU-09 lo usará para guardar). */
  onCambio?: (diagrama: Diagrama) => void;
  /** Texto a la izquierda de la barra superior. */
  titulo?: ReactNode;
}

/**
 * Diagramador de Chen (HU-06). Reutilizable: práctica libre, resolución de
 * ejercicios y editor del diagrama de referencia del docente.
 */
export function Diagramador({ inicial, onCambio, titulo }: PropsDiagramador) {
  return (
    <ProveedorDiagrama inicial={inicial}>
      <ReactFlowProvider>
        <Marco titulo={titulo} onCambio={onCambio} ajustarAlInicio={!!inicial?.nodos.length} />
      </ReactFlowProvider>
    </ProveedorDiagrama>
  );
}

const ANCHO_MENU = 224;
const ALTO_MENU = 360;

function Marco({ titulo, onCambio, ajustarAlInicio }: { titulo?: ReactNode; onCambio?: (d: Diagrama) => void; ajustarAlInicio: boolean }) {
  const almacen = useAlmacen();
  const nodos = useDiagrama((s) => s.nodos);
  const aristas = useDiagrama((s) => s.aristas);
  const conectando = useDiagrama((s) => s.conectandoDesde !== null);
  const aplicarCambiosNodos = useDiagrama((s) => s.aplicarCambiosNodos);
  const aplicarCambiosAristas = useDiagrama((s) => s.aplicarCambiosAristas);
  const aristasVisibles = useMemo(() => decorarAristas(aristas), [aristas]);
  const rf = useReactFlow<NodoDER, AristaDER>();
  const lienzo = useRef<HTMLDivElement>(null);
  const [menu, setMenu] = useState<MenuAbierto | null>(null);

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
    (cliente: Punto, origen: string | null) => {
      const r = lienzo.current?.getBoundingClientRect();
      if (!r) return;
      setMenu({
        pantalla: {
          x: Math.max(8, Math.min(cliente.x - r.left, r.width - ANCHO_MENU - 8)),
          y: Math.max(8, Math.min(cliente.y - r.top, r.height - ALTO_MENU - 8)),
        },
        flujo: ajustarAGrilla(rf.screenToFlowPosition(cliente)),
        origen,
      });
    },
    [rf],
  );

  const alConectar = useCallback(
    (c: Connection) => {
      const r = almacen.getState().conectar(c.source, c.target);
      if (!r.ok) almacen.getState().avisar(r.motivo);
    },
    [almacen],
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
      if (hacia && hacia !== desde) {
        // Soltó sobre un elemento: o se conecta (si solo erró el punto exacto) o se explica por qué no.
        const r = s.conectar(desde, hacia);
        if (!r.ok) s.avisar(r.motivo);
        return;
      }
      if (!hacia) {
        const p = "changedTouches" in evento ? evento.changedTouches[0] : evento;
        if (p) abrirMenu({ x: p.clientX, y: p.clientY }, desde);
      }
    },
    [almacen, abrirMenu],
  );

  useAtajos(agregar, () => setMenu(null), !!menu);

  return (
    <div className="flex h-full min-h-[420px] flex-col overflow-hidden rounded-lg border border-linea bg-superficie">
      <BarraHerramientas titulo={titulo} />
      <div className="flex min-h-0 flex-1">
        <Paleta onAgregar={agregar} />
        <div ref={lienzo} className="relative min-w-0 flex-1" onDragOver={alArrastrarEncima} onDrop={alSoltar}>
          <ReactFlow<NodoDER, AristaDER>
            nodes={nodos}
            edges={aristasVisibles}
            onNodesChange={aplicarCambiosNodos}
            onEdgesChange={aplicarCambiosAristas}
            nodeTypes={tiposNodo}
            edgeTypes={tiposArista}
            nodeOrigin={[0.5, 0.5]}
            connectionLineComponent={LineaConexion}
            onConnectStart={(_, p) => p.nodeId && almacen.getState().iniciarConexion(p.nodeId)}
            onConnect={alConectar}
            onConnectEnd={alTerminarConexion}
            isValidConnection={esConexionValida}
            onNodeDoubleClick={(_, n) => almacen.getState().editar(n.id)}
            onDoubleClick={(e) => {
              if ((e.target as Element).classList.contains("react-flow__pane")) abrirMenu({ x: e.clientX, y: e.clientY }, null);
            }}
            onPaneClick={() => setMenu(null)}
            onMoveStart={() => setMenu(null)}
            snapToGrid
            snapGrid={[10, 10]}
            minZoom={0.3}
            maxZoom={2}
            zoomOnDoubleClick={false}
            deleteKeyCode={["Delete", "Backspace"]}
            fitView={ajustarAlInicio}
            fitViewOptions={{ padding: 0.25, maxZoom: 1 }}
            proOptions={{ hideAttribution: true }}
            className={`lienzo-der${conectando ? " conectando" : ""}`}
          >
            <Background variant={BackgroundVariant.Dots} gap={20} size={1.3} color="var(--color-cuadricula)" />
          </ReactFlow>
          <EstadoVacio onAgregarEntidad={() => agregar("entidad")} />
          <Inspector />
          <AvisoLienzo />
          {menu ? (
            <MenuCreacion
              menu={menu}
              onCerrar={() => setMenu(null)}
              onElegir={(v) => {
                const id = almacen.getState().agregar(v, { posicion: menu.flujo, anclaId: menu.origen });
                setMenu(null);
                mostrar(id);
              }}
            />
          ) : null}
        </div>
      </div>
      <BarraEstado />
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
 * cancelar. No actúan mientras se escribe en un campo.
 */
function useAtajos(agregar: (v: Variante) => void, cerrarMenu: () => void, menuAbierto: boolean) {
  const almacen = useAlmacen();
  useEffect(() => {
    function alPresionar(e: KeyboardEvent) {
      if (e.defaultPrevented || e.ctrlKey || e.metaKey || e.altKey || escribiendo(e.target)) return;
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
  }, [almacen, agregar, cerrarMenu, menuAbierto]);
}
