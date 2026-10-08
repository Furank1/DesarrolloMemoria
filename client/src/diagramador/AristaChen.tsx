import type { Ancla } from "@der/shared";
import {
  EdgeLabelRenderer,
  useInternalNode,
  useReactFlow,
  useViewport,
  ViewportPortal,
  type ConnectionLineComponentProps,
  type EdgeProps,
  type InternalNode,
} from "@xyflow/react";
import { m } from "motion/react";
import { useState } from "react";
import { usePreferenciasLienzo } from "../estado/preferenciasLienzo";
import { CURVA } from "../movimiento";
import { useAlmacen, useDiagrama } from "./contexto";
import { lineaMano, semillaDe } from "./trazoMano";
import { ANCLAS, anclaDeHandle, anclaMasCercana, desplazar, direccion, extremos, normal, puntoDeAncla, type Caja, type Punto } from "./geometria";
import type { AristaDER, NodoDER } from "./modelo";

function cajaDe(n: InternalNode<NodoDER>): Caja | null {
  const ancho = n.measured.width;
  const alto = n.measured.height;
  if (!ancho || !alto) return null;
  return { x: n.internals.positionAbsolute.x + ancho / 2, y: n.internals.positionAbsolute.y + alto / 2, ancho, alto };
}

/**
 * Conexión de Chen: línea recta sin flecha. Cada extremo sale del punto del
 * borde donde se ancló o, si es flotante, del borde en la dirección del otro
 * elemento, así que se reacomoda sola al mover.
 * La participación total se dibuja con línea doble y la cardinalidad (1, N, M)
 * se escribe junto al rombo, como en la notación clásica.
 */
export function AristaChen({ id, source, target, data, selected }: EdgeProps<AristaDER>) {
  const origen = useInternalNode<NodoDER>(source);
  const destino = useInternalNode<NodoDER>(target);
  const seleccionar = useDiagrama((s) => s.seleccionar);
  const resaltada = useDiagrama((s) => s.resaltados.has(id));
  const marca = useDiagrama((s) => s.marcados.get(id));
  const mano = usePreferenciasLienzo((s) => s.trazoMano);
  // Una conexión creada en esta sesión se dibuja desde su origen; las del diagrama cargado ya están.
  const almacen = useAlmacen();
  const [nueva] = useState(() => almacen.getState().recientes.has(id));
  const a = origen && cajaDe(origen);
  const b = destino && cajaDe(destino);
  if (!a || !b || !data || !origen || !destino) return null;

  const desplazamiento = data.desplazamiento ?? 0;
  const { desde, hasta, bordeDesde, bordeHasta } = extremos(
    { forma: origen.type ?? "relacion", caja: a, ancla: data.anclaOrigen },
    { forma: destino.type ?? "entidad", caja: b, ancla: data.anclaDestino },
    desplazamiento,
  );
  const ruta = `M ${desde.x},${desde.y} L ${hasta.x},${hasta.y}`;
  const color = marca ? `var(--color-${marca})` : selected || resaltada ? "var(--color-acento)" : "var(--color-tinta-2)";
  const dibujo = nueva ? { initial: { pathLength: 0 }, animate: { pathLength: 1 }, transition: { duration: 0.45, ease: CURVA } } : {};
  const total = data.tipo === "participacion" && data.participacion === "total";

  let etiquetas = null;
  if (data.tipo === "participacion") {
    // El origen es siempre la relación: la letra va junto al rombo.
    const bordeRelacion = bordeDesde;
    const bordeEntidad = bordeHasta;
    const u = direccion(bordeRelacion, bordeEntidad);
    const n = normal(bordeRelacion, bordeEntidad);
    // Hacia afuera en las recursivas, para que las etiquetas no queden entre las dos líneas.
    const lado = desplazamiento < 0 ? -1 : 1;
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
          className={`nodrag nopan pointer-events-auto absolute cursor-pointer rounded-[4px] bg-lienzo/95 px-1 font-mono text-[12px] font-medium leading-4 ${
            selected ? "text-acento" : "text-tinta-2 hover:text-tinta"
          }`}
        >
          {data.letra}
        </button>
        {data.rol ? (
          <div style={estilo(rol)} className={`pointer-events-none absolute whitespace-nowrap rounded-[4px] bg-lienzo/95 px-1 font-serif text-[12px] italic leading-4 ${selected ? "text-acento" : "text-tinta-3"}`}>
            {data.rol}
          </div>
        ) : null}
      </EdgeLabelRenderer>
    );
  }

  let trazo;
  if (mano) {
    // Trazo a mano: la participación total se dibuja como dos líneas paralelas.
    const semilla = semillaDe(id);
    const n = normal(desde, hasta);
    const lineas = total
      ? [
          ...lineaMano(desde.x + n.x * 2.2, desde.y + n.y * 2.2, hasta.x + n.x * 2.2, hasta.y + n.y * 2.2, { seed: semilla, stroke: color, strokeWidth: 1.3 }),
          ...lineaMano(desde.x - n.x * 2.2, desde.y - n.y * 2.2, hasta.x - n.x * 2.2, hasta.y - n.y * 2.2, { seed: semilla + 1, stroke: color, strokeWidth: 1.3 }),
        ]
      : lineaMano(desde.x, desde.y, hasta.x, hasta.y, { seed: semilla, stroke: color, strokeWidth: selected ? 1.9 : 1.5 });
    trazo = lineas.map((l, i) => <path key={i} d={l.d} fill="none" stroke={l.stroke} strokeWidth={l.strokeWidth} strokeLinecap="round" />);
  } else if (total) {
    trazo = (
      <>
        <m.path d={ruta} fill="none" stroke={color} strokeWidth={4.8} {...dibujo} />
        <m.path d={ruta} fill="none" stroke="var(--color-lienzo)" strokeWidth={1.8} {...dibujo} />
      </>
    );
  } else {
    trazo = <m.path d={ruta} fill="none" stroke={color} strokeWidth={marca ? 2.6 : selected || resaltada ? 1.9 : 1.5} {...dibujo} />;
  }

  return (
    <>
      {trazo}
      {/* Zona de clic más ancha que la línea. */}
      <path d={ruta} fill="none" stroke="transparent" strokeWidth={16} className="react-flow__edge-interaction" />
      {etiquetas}
      {selected ? (
        <ExtremosEditables
          id={id}
          extremos={[
            { extremo: "origen", nodo: origen, caja: a, borde: bordeDesde, opuesto: bordeHasta },
            { extremo: "destino", nodo: destino, caja: b, borde: bordeHasta, opuesto: bordeDesde },
          ]}
        />
      ) : null}
    </>
  );
}

interface ExtremoEditable {
  extremo: "origen" | "destino";
  nodo: InternalNode<NodoDER>;
  caja: Caja;
  /** Dónde toca hoy la línea el borde de la figura, y el otro extremo. */
  borde: Punto;
  opuesto: Punto;
}

/** Distancia (en pantalla) a la que un extremo arrastrado se pega a un punto "x". */
const IMAN = 14;

/**
 * Extremos de una conexión seleccionada. Se arrastran para cambiar dónde se
 * ancla la línea en su figura: queda en la cruz más cercana a donde se suelta,
 * y fuera de la figura no cambia. No se puede llevar a otra
 * figura, porque eso cambiaría el significado de la conexión. Se dibujan sobre
 * las figuras para que el borde no los tape.
 */
function ExtremosEditables({ id, extremos: lista }: { id: string; extremos: ExtremoEditable[] }) {
  const almacen = useAlmacen();
  const rf = useReactFlow();
  // Los extremos y el imán se miden en la pantalla: igual de grandes con cualquier zoom.
  const { zoom } = useViewport();
  const [arrastre, setArrastre] = useState<{ indice: number; punto: Punto } | null>(null);

  /** Cruz elegida al soltar en `p`: la más cercana si se suelta cerca de ella o sobre la figura; `undefined` fuera (se cancela). */
  function destinoEn(e: ExtremoEditable, p: Punto): Ancla | undefined {
    const forma = e.nodo.type ?? "entidad";
    const ancla = anclaMasCercana(forma, e.caja, p);
    const q = puntoDeAncla(e.caja, ancla);
    if (Math.hypot(q.x - p.x, q.y - p.y) <= IMAN / zoom) return ancla;
    const margen = 6 / zoom;
    const dentro = Math.abs(p.x - e.caja.x) <= e.caja.ancho / 2 + margen && Math.abs(p.y - e.caja.y) <= e.caja.alto / 2 + margen;
    return dentro ? ancla : undefined;
  }

  const activo = arrastre ? lista[arrastre.indice] : undefined;
  const elegido = activo && arrastre ? destinoEn(activo, arrastre.punto) : undefined;

  return (
    <ViewportPortal>
      <svg aria-hidden="true" className="pointer-events-none absolute left-0 top-0 overflow-visible" width={1} height={1}>
        {activo && arrastre ? (
          <g>
            {ANCLAS[activo.nodo.type ?? "entidad"].map((a, i) => {
              const p = puntoDeAncla(activo.caja, a);
              const marcado = elegido && elegido.x === a.x && elegido.y === a.y;
              return (
                <path
                  key={i}
                  d={`M${p.x - 2.5 / zoom},${p.y - 2.5 / zoom} l${5 / zoom},${5 / zoom} m0,${-5 / zoom} l${-5 / zoom},${5 / zoom}`}
                  stroke={marcado ? "var(--color-tinta)" : "var(--color-tinta-3)"}
                  strokeWidth={marcado ? 1.8 : 1.3}
                  vectorEffect="non-scaling-stroke"
                  strokeLinecap="round"
                  opacity={marcado ? 0.9 : 0.45}
                />
              );
            })}
            <path
              d={`M${activo.opuesto.x},${activo.opuesto.y} L${arrastre.punto.x},${arrastre.punto.y}`}
              stroke={elegido === undefined ? "var(--color-tinta-3)" : "var(--color-tinta-2)"}
              strokeWidth={1.6}
              strokeDasharray="5 4"
              vectorEffect="non-scaling-stroke"
              fill="none"
            />
          </g>
        ) : null}
        {lista.map((e, i) => {
          const p = arrastre?.indice === i ? arrastre.punto : e.borde;
          return (
            <circle
              key={e.extremo}
              cx={p.x}
              cy={p.y}
              r={5 / zoom}
              vectorEffect="non-scaling-stroke"
              className="extremo-arista nodrag nopan pointer-events-auto"
              onPointerDown={(ev) => {
                ev.stopPropagation();
                ev.currentTarget.setPointerCapture(ev.pointerId);
                setArrastre({ indice: i, punto: e.borde });
              }}
              onPointerMove={(ev) => {
                if (arrastre?.indice !== i) return;
                setArrastre({ indice: i, punto: rf.screenToFlowPosition({ x: ev.clientX, y: ev.clientY }) });
              }}
              onPointerUp={(ev) => {
                if (arrastre?.indice !== i) return;
                const ancla = destinoEn(e, rf.screenToFlowPosition({ x: ev.clientX, y: ev.clientY }));
                setArrastre(null);
                if (ancla !== undefined) almacen.getState().reanclar(id, e.extremo, ancla);
              }}
              onPointerCancel={() => setArrastre(null)}
            />
          );
        })}
      </svg>
    </ViewportPortal>
  );
}

/**
 * Línea que sigue al cursor mientras se arrastra una conexión. Sale del punto
 * del borde que corresponde al punto de inicio (una flecha está fuera de la
 * figura, pero la línea nace en el punto medio de ese lado).
 */
export function LineaConexion({ fromX, fromY, toX, toY, connectionStatus, fromNode, fromHandle }: ConnectionLineComponentProps<NodoDER>) {
  // Gris neutro, como el resto de los controles del lienzo; rojo si no se puede conectar ahí.
  const color = connectionStatus === "invalid" ? "var(--color-error)" : "var(--color-tinta-3)";
  const caja = cajaDe(fromNode as InternalNode<NodoDER>);
  const ancla = anclaDeHandle(fromNode.type ?? "entidad", fromHandle.id);
  const inicio = caja && ancla ? puntoDeAncla(caja, ancla) : { x: fromX, y: fromY };
  return (
    <g>
      <path d={`M ${inicio.x},${inicio.y} L ${toX},${toY}`} fill="none" stroke={color} strokeWidth={1.6} strokeDasharray="5 4" />
      <circle cx={inicio.x} cy={inicio.y} r={2.5} fill={color} />
      <circle cx={toX} cy={toY} r={3.5} fill={color} />
    </g>
  );
}
