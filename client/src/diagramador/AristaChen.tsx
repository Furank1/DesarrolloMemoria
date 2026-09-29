import { EdgeLabelRenderer, useInternalNode, type ConnectionLineComponentProps, type EdgeProps, type InternalNode } from "@xyflow/react";
import { useDiagrama } from "./contexto";
import { desplazar, direccion, normal, puntoEnBorde, tramo, type Caja } from "./geometria";
import type { AristaDER, NodoDER } from "./modelo";

function cajaDe(n: InternalNode<NodoDER>): Caja | null {
  const ancho = n.measured.width;
  const alto = n.measured.height;
  if (!ancho || !alto) return null;
  return { x: n.internals.positionAbsolute.x + ancho / 2, y: n.internals.positionAbsolute.y + alto / 2, ancho, alto };
}

/**
 * Conexión de Chen: línea recta sin flecha que sale del borde real de cada
 * forma, en la dirección del otro elemento, así que se reacomoda sola al mover.
 * La participación total se dibuja con línea doble y la cardinalidad (1, N, M)
 * se escribe junto al rombo, como en la notación clásica.
 */
export function AristaChen({ id, source, target, data, selected }: EdgeProps<AristaDER>) {
  const origen = useInternalNode<NodoDER>(source);
  const destino = useInternalNode<NodoDER>(target);
  const seleccionar = useDiagrama((s) => s.seleccionar);
  const a = origen && cajaDe(origen);
  const b = destino && cajaDe(destino);
  if (!a || !b || !data || !origen || !destino) return null;

  const desplazamiento = data.desplazamiento ?? 0;
  const { desde, hasta } = tramo(a, b, desplazamiento);
  const ruta = `M ${desde.x},${desde.y} L ${hasta.x},${hasta.y}`;
  const color = selected ? "var(--color-acento)" : "var(--color-tinta-2)";
  const total = data.tipo === "participacion" && data.participacion === "total";

  let etiquetas = null;
  if (data.tipo === "participacion") {
    const u = direccion(a, b);
    const n = normal(a, b);
    // Hacia afuera en las recursivas, para que las etiquetas no queden entre las dos líneas.
    const lado = desplazamiento < 0 ? -1 : 1;
    const bordeRelacion = desplazar(puntoEnBorde(origen.type ?? "relacion", a, b), n, desplazamiento);
    const bordeEntidad = desplazar(puntoEnBorde(destino.type ?? "entidad", b, a), n, desplazamiento);
    const letra = desplazar(desplazar(bordeRelacion, u, 15), n, 11 * lado);
    const medio = { x: (bordeRelacion.x + bordeEntidad.x) / 2, y: (bordeRelacion.y + bordeEntidad.y) / 2 };
    const rol = desplazar(desplazar(medio, u, 14), n, 12 * lado);
    const estilo = (p: { x: number; y: number }) => ({ transform: `translate(-50%, -50%) translate(${p.x}px, ${p.y}px)` });
    etiquetas = (
      <EdgeLabelRenderer>
        <button
          type="button"
          aria-label={`Cardinalidad ${data.letra ?? ""}`}
          onClick={() => seleccionar([id])}
          style={estilo(letra)}
          className={`nodrag nopan pointer-events-auto absolute cursor-pointer rounded-[4px] bg-[#fdfcf8]/95 px-1 font-mono text-[12px] font-medium leading-4 ${
            selected ? "text-acento" : "text-tinta-2 hover:text-tinta"
          }`}
        >
          {data.letra}
        </button>
        {data.rol ? (
          <div style={estilo(rol)} className={`pointer-events-none absolute whitespace-nowrap rounded-[4px] bg-[#fdfcf8]/95 px-1 font-serif text-[12px] italic leading-4 ${selected ? "text-acento" : "text-tinta-3"}`}>
            {data.rol}
          </div>
        ) : null}
      </EdgeLabelRenderer>
    );
  }

  return (
    <>
      {total ? (
        <>
          <path d={ruta} fill="none" stroke={color} strokeWidth={4.8} />
          <path d={ruta} fill="none" stroke="var(--color-superficie)" strokeWidth={1.8} />
        </>
      ) : (
        <path d={ruta} fill="none" stroke={color} strokeWidth={selected ? 1.9 : 1.5} />
      )}
      {/* Zona de clic más ancha que la línea. */}
      <path d={ruta} fill="none" stroke="transparent" strokeWidth={16} className="react-flow__edge-interaction" />
      {etiquetas}
    </>
  );
}

/** Línea que sigue al cursor mientras se arrastra una conexión. */
export function LineaConexion({ fromX, fromY, toX, toY, connectionStatus }: ConnectionLineComponentProps) {
  const color = connectionStatus === "invalid" ? "var(--color-error)" : "var(--color-acento)";
  return (
    <g>
      <path d={`M ${fromX},${fromY} L ${toX},${toY}`} fill="none" stroke={color} strokeWidth={1.6} strokeDasharray="5 4" />
      <circle cx={toX} cy={toY} r={3.5} fill={color} />
    </g>
  );
}
