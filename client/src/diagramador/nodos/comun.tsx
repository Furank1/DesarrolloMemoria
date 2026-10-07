import type { Ancla, TipoNodo } from "@der/shared";
import { Handle, NodeResizer, Position } from "@xyflow/react";
import { useLayoutEffect, useState, type RefObject } from "react";
import { useAlmacen, useDiagrama, useObservacionesDe } from "../contexto";
import { ANCLAS, LADOS, type Lado } from "../geometria";
import { VARIANTES, type Variante } from "../modelo";

/** Tamaño real de un elemento, para dibujar su forma en SVG a escala exacta. */
export function useMedida(ref: RefObject<HTMLElement>): { ancho: number; alto: number } {
  const [medida, setMedida] = useState({ ancho: 0, alto: 0 });
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    const medir = () =>
      setMedida((m) => (m.ancho === el.offsetWidth && m.alto === el.offsetHeight ? m : { ancho: el.offsetWidth, alto: el.offsetHeight }));
    medir();
    const observador = new ResizeObserver(medir);
    observador.observe(el);
    return () => observador.disconnect();
  }, [ref]);
  return medida;
}

export type EstadoConexion = "normal" | "origen" | "valido" | "invalido";

/** Cómo se ve un elemento mientras se arrastra una conexión: destino válido, inválido o el propio origen. */
export function useEstadoConexion(id: string): EstadoConexion {
  return useDiagrama((s) =>
    s.conectandoDesde === null ? "normal" : s.conectandoDesde === id ? "origen" : s.destinosValidos?.has(id) ? "valido" : "invalido",
  );
}

/**
 * Color del halo que rodea la forma mientras se arrastra una conexión: verde
 * si es un destino válido, acento si es el origen. La selección no usa halo:
 * se marca con el contorno discontinuo y los puntos para cambiar el tamaño.
 */
export function colorHalo(estado: EstadoConexion): string | null {
  if (estado === "valido") return "var(--color-ok)";
  if (estado === "origen") return "var(--color-acento)";
  return null;
}

const POSICION: Record<Lado, Position> = { arriba: Position.Top, derecha: Position.Right, abajo: Position.Bottom, izquierda: Position.Left };

/** Lado al que mira un ancla, para que React Flow sepa hacia dónde sale la línea. */
function ladoDe(a: Ancla): Position {
  const dx = a.x - 0.5;
  const dy = a.y - 0.5;
  if (Math.abs(dx) >= Math.abs(dy)) return dx >= 0 ? Position.Right : Position.Left;
  return dy >= 0 ? Position.Bottom : Position.Top;
}

/**
 * Lo que crea un clic en una flecha: la figura que naturalmente sigue en un
 * DER. Desde un atributo la flecha solo sirve para arrastrar una conexión.
 */
const SIGUIENTE: Partial<Record<TipoNodo, Variante>> = { entidad: "relacion", relacion: "entidad" };

/**
 * Puntos de conexión de una figura, como en draw.io:
 * - los puntos "x" del borde, donde se ancla una línea (se arrastra desde
 *   ellos o se suelta sobre ellos);
 * - las cuatro flechas que aparecen al pasar el cursor: arrastrarlas conecta
 *   desde ese lado y, en entidades y relaciones, un clic crea la figura
 *   siguiente y pasar el cursor muestra el menú rápido;
 * - un destino invisible del tamaño de la figura, que solo recibe el puntero
 *   mientras se conecta: soltar sobre el cuerpo ancla la línea en la cruz más cercana al cursor.
 */
export function Conectores({ id, forma }: { id: string; forma: TipoNodo }) {
  return (
    <>
      {ANCLAS[forma].map((a, i) => (
        <Handle key={i} id={`a-${i}`} type="source" position={ladoDe(a)} className="ancla" style={{ left: `${a.x * 100}%`, top: `${a.y * 100}%` }}>
          <svg aria-hidden="true" viewBox="0 0 8 8" className="pointer-events-none h-1.5 w-1.5 overflow-visible">
            <path d="M1 1 7 7M7 1 1 7" />
          </svg>
        </Handle>
      ))}
      <Handle id="destino" type="target" position={Position.Top} className="destino-completo" isConnectableStart={false} />
      {LADOS.map((l) => (
        <Flecha key={l} id={id} forma={forma} lado={l} />
      ))}
    </>
  );
}

function Flecha({ id, forma, lado }: { id: string; forma: TipoNodo; lado: Lado }) {
  const almacen = useAlmacen();
  const activa = useDiagrama((s) => s.flecha?.nodoId === id && s.flecha.lado === lado);
  const siguiente = SIGUIENTE[forma];
  return (
    <Handle
      id={`f-${lado}`}
      type="source"
      position={POSICION[lado]}
      className={`flecha flecha-${lado}`}
      data-activa={activa || undefined}
      aria-label={siguiente ? `Agregar ${VARIANTES[siguiente].etiqueta.toLowerCase()} hacia ${lado === "arriba" || lado === "abajo" ? lado : `la ${lado}`}` : `Conectar desde ${lado === "arriba" || lado === "abajo" ? "" : "la "}${lado}`}
      onPointerEnter={siguiente ? () => almacen.getState().apuntarFlecha(id, lado) : undefined}
      onPointerLeave={siguiente ? () => almacen.getState().soltarFlecha() : undefined}
      onClick={
        siguiente
          ? (e) => {
              // Sin esto, el clic llegaría a la figura y la volvería a seleccionar en lugar de lo nuevo.
              e.stopPropagation();
              almacen.getState().agregarEnDireccion(id, lado, siguiente);
            }
          : undefined
      }
    >
      <svg aria-hidden="true" viewBox="0 0 18 22" className="pointer-events-none h-[22px] w-[18px]">
        <path d="M9 1.5 16.5 10h-4.6v10.5H6.1V10H1.5Z" />
      </svg>
    </Handle>
  );
}

/**
 * Selección al estilo draw.io: contorno discontinuo y ocho puntos para
 * cambiar el tamaño. El tamaño mínimo es el de la forma vacía; si el nombre
 * no cabe, la forma crece igual.
 */
export function Seleccion({ visible, minimo }: { visible: boolean; minimo: { ancho: number; alto: number } }) {
  return <NodeResizer isVisible={visible} minWidth={minimo.ancho} minHeight={minimo.alto} handleClassName="punto-tamano" lineClassName="linea-tamano" />;
}

/**
 * HU-08. Señal discreta en la esquina de un elemento con observaciones de
 * notación. No bloquea nada: el detalle está en el panel de observaciones.
 */
export function MarcaObservacion({ id, className = "-right-1.5 -top-1.5" }: { id: string; className?: string }) {
  const observaciones = useObservacionesDe(id);
  if (observaciones.length === 0) return null;
  return (
    <span
      role="img"
      aria-label={`Observación: ${observaciones.map((o) => o.mensaje).join(" ")}`}
      title={observaciones.map((o) => o.mensaje).join("\n")}
      className={`absolute z-[1] grid h-[17px] w-[17px] place-items-center rounded-full border-2 border-superficie bg-aviso text-[10px] font-bold leading-none text-sobre-intenso ${className}`}
    >
      <span aria-hidden="true">!</span>
    </span>
  );
}
