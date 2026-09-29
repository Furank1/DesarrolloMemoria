import { Handle, Position } from "@xyflow/react";
import { useLayoutEffect, useState, type RefObject } from "react";
import { useDiagrama, useObservacionesDe } from "../contexto";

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

/** Color del halo que rodea la forma: acento si está seleccionada, verde si es un destino válido. */
export function colorHalo(seleccionado: boolean, estado: EstadoConexion): string | null {
  if (estado === "valido") return "var(--color-ok)";
  if (seleccionado || estado === "origen") return "var(--color-acento)";
  return null;
}

/**
 * Puntos desde donde se arrastra una conexión (aparecen al pasar el cursor) y
 * un destino invisible que cubre todo el elemento mientras se conecta, para
 * que baste con soltar encima, sin apuntar a un punto exacto.
 */
export function Conectores() {
  return (
    <>
      {[Position.Top, Position.Right, Position.Bottom, Position.Left].map((p) => (
        <Handle key={p} id={p} type="source" position={p} className="conector" />
      ))}
      <Handle id="destino" type="target" position={Position.Top} className="destino-completo" isConnectableStart={false} />
    </>
  );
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
