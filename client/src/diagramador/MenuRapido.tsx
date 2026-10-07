import type { TipoNodo } from "@der/shared";
import { useReactFlow, useViewport, ViewportPortal } from "@xyflow/react";
import { m } from "motion/react";
import { useEffect, useMemo, useState, type RefObject } from "react";
import { Pista } from "../componentes/Pista";
import { usePreferenciasLienzo } from "../estado/preferenciasLienzo";
import { transicion } from "../movimiento";
import { useAlmacen, useDiagrama } from "./contexto";
import { ANCLA_LADO, desplazar, OPUESTO, puntoDeAncla, SENTIDO, type Caja, type Lado, type Punto } from "./geometria";
import { IconoVariante } from "./Iconos";
import { TAMANO_ESTIMADO, VARIANTES, type NodoDER, type Variante } from "./modelo";
import { DetalleElemento } from "./Paleta";
import { opcionesConectables } from "./Superposiciones";
import { elipseMano, lineaMano, rectanguloMano, romboMano } from "./trazoMano";
import { posicionEnDireccion } from "./ubicacion";

/** Distancia del borde de la figura a la punta de su flecha (12 de separación + 22 de flecha). */
const HASTA_LA_PUNTA = 34;

function cajaDe(n: NodoDER): Caja {
  const estimado = TAMANO_ESTIMADO[n.type];
  return { x: n.position.x, y: n.position.y, ancho: n.measured?.width ?? estimado.ancho, alto: n.measured?.height ?? estimado.alto };
}

/** Cómo se acomoda la barra respecto de la punta de la flecha, hacia afuera de la figura. */
const ACOMODO: Record<Lado, string> = {
  arriba: "translate(-50%, -100%)",
  abajo: "translate(-50%, 0)",
  derecha: "translate(0, -50%)",
  izquierda: "translate(-100%, -50%)",
};
const LADO_PISTA = { arriba: "top", abajo: "bottom", derecha: "right", izquierda: "left" } as const;

/**
 * Menú rápido de figuras, como en draw.io: aparece al apuntar una flecha de
 * una entidad o una relación y ofrece lo que la notación permite conectar en
 * esa dirección. Al pasar el cursor por una figura se muestra su tarjeta y una
 * silueta en el lienzo, donde quedaría; un clic la crea ahí, ya conectada.
 */
export function MenuRapido({ lienzo }: { lienzo: RefObject<HTMLDivElement> }) {
  const almacen = useAlmacen();
  const flecha = useDiagrama((s) => s.flecha);
  const nodos = useDiagrama((s) => s.nodos);
  const aristas = useDiagrama((s) => s.aristas);
  const rf = useReactFlow();
  // Se vuelve a ubicar al desplazar o acercar la vista.
  useViewport();
  const [previa, setPrevia] = useState<Variante | null>(null);
  useEffect(() => setPrevia(null), [flecha?.nodoId, flecha?.lado]);

  const nodo = flecha ? nodos.find((n) => n.id === flecha.nodoId) : undefined;
  const opciones = useMemo(() => (nodo && nodo.type !== "atributo" ? opcionesConectables(nodo.id, nodos, aristas) : []), [nodo, nodos, aristas]);
  if (!flecha || !nodo || !opciones.length) return null;

  const { lado } = flecha;
  const caja = cajaDe(nodo);
  const punta = desplazar(puntoDeAncla(caja, ANCLA_LADO[lado]), SENTIDO[lado], HASTA_LA_PUNTA);
  const r = lienzo.current?.getBoundingClientRect();
  const enPantalla = rf.flowToScreenPosition(punta);
  if (!r) return null;
  const separacion = desplazar({ x: enPantalla.x - r.left, y: enPantalla.y - r.top }, SENTIDO[lado], 6);
  const vertical = lado === "derecha" || lado === "izquierda";

  return (
    <>
      <div
        role="menu"
        aria-label={`Agregar conectado a ${nodo.data.nombre}`}
        onPointerEnter={() => almacen.getState().mantenerFlecha()}
        onPointerLeave={() => almacen.getState().soltarFlecha()}
        className="absolute z-30"
        style={{ left: separacion.x, top: separacion.y, transform: ACOMODO[lado] }}
      >
        <m.div
          initial={{ opacity: 0, scale: 0.94 }}
          animate={{ opacity: 1, scale: 1 }}
          transition={transicion("rapida")}
          className={`flex gap-0.5 rounded-xl border border-linea bg-superficie p-1 shadow-suave ${vertical ? "flex-col" : "flex-row"}`}
        >
          {opciones.map((v) => (
            <Pista key={v} lado={LADO_PISTA[lado]} contenido={<DetalleElemento variante={v} indicacion="Clic para agregarla aquí, ya conectada." />}>
              <button
                type="button"
                role="menuitem"
                aria-label={VARIANTES[v].etiqueta}
                onPointerEnter={() => setPrevia(v)}
                onPointerLeave={() => setPrevia((p) => (p === v ? null : p))}
                onFocus={() => setPrevia(v)}
                onClick={() => almacen.getState().agregarEnDireccion(nodo.id, lado, v)}
                className="group grid h-8 w-10 place-items-center rounded-lg outline-none transition hover:bg-acento-suave focus-visible:bg-acento-suave"
              >
                <IconoVariante variante={v} className="h-4 w-[26px] transition-transform duration-200 group-hover:scale-110" />
              </button>
            </Pista>
          ))}
        </m.div>
      </div>
      {previa ? <Silueta key={previa} desde={nodo} lado={lado} variante={previa} nodos={nodos} /> : null}
    </>
  );
}

/** Contorno de una forma, centrado en el origen, para dibujar la silueta. */
function contorno(tipo: TipoNodo, ancho: number, alto: number, debil: boolean) {
  const a = ancho / 2;
  const b = alto / 2;
  if (tipo === "entidad") {
    return (
      <>
        <rect x={-a} y={-b} width={ancho} height={alto} rx={2} />
        {debil ? <rect x={-a + 4.5} y={-b + 4.5} width={ancho - 9} height={alto - 9} fill="none" /> : null}
      </>
    );
  }
  if (tipo === "relacion") {
    const rombo = (k: number) => `0,${-b * k} ${a * k},0 0,${b * k} ${-a * k},0`;
    return (
      <>
        <polygon points={rombo(1)} />
        {debil ? <polygon points={rombo(0.8)} fill="none" /> : null}
      </>
    );
  }
  return <ellipse rx={a} ry={b} />;
}

/**
 * Silueta translúcida de lo que se va a crear, en el lugar donde quedará, con
 * la línea que lo unirá a la figura. Con el trazo a mano se dibuja igual que
 * el resto del diagrama.
 */
function Silueta({ desde, lado, variante, nodos }: { desde: NodoDER; lado: Lado; variante: Variante; nodos: readonly NodoDER[] }) {
  const mano = usePreferenciasLienzo((s) => s.trazoMano);
  const def = VARIANTES[variante];
  const centro = posicionEnDireccion(desde, lado, def.tipo, nodos);
  const { ancho, alto } = TAMANO_ESTIMADO[def.tipo];
  const caja: Caja = { ...centro, ancho, alto };
  const inicio = puntoDeAncla(cajaDe(desde), ANCLA_LADO[lado]);
  const fin = puntoDeAncla(caja, ANCLA_LADO[OPUESTO[lado]]);
  const doble = "debil" in def.datos ? def.datos.debil : "identificadora" in def.datos ? def.datos.identificadora : false;
  const rel = (p: Punto) => ({ x: p.x - centro.x, y: p.y - centro.y });

  let dibujo;
  if (mano) {
    const opciones = { seed: 7, stroke: "var(--color-acento)", strokeWidth: 1.4, strokeLineDash: [6, 4], fill: "color-mix(in oklab, var(--color-acento) 10%, transparent)" };
    const rutas =
      def.tipo === "entidad"
        ? rectanguloMano(-ancho / 2, -alto / 2, ancho, alto, opciones)
        : def.tipo === "relacion"
          ? romboMano(0, 0, ancho / 2, alto / 2, opciones)
          : elipseMano(0, 0, ancho, alto, opciones);
    const a = rel(inicio);
    const b = rel(fin);
    const linea = lineaMano(a.x, a.y, b.x, b.y, { seed: 8, stroke: "var(--color-acento)", strokeWidth: 1.3, strokeLineDash: [5, 4] });
    dibujo = [...linea, ...rutas].map((r, i) => <path key={i} d={r.d} stroke={r.stroke} strokeWidth={r.strokeWidth} fill={r.fill ?? "none"} strokeDasharray="6 4" strokeLinecap="round" />);
  } else {
    const a = rel(inicio);
    const b = rel(fin);
    dibujo = (
      <>
        <line x1={a.x} y1={a.y} x2={b.x} y2={b.y} stroke="var(--color-acento)" strokeWidth={1.4} strokeDasharray="5 4" strokeLinecap="round" />
        <g fill="color-mix(in oklab, var(--color-acento) 10%, transparent)" stroke="var(--color-acento)" strokeWidth={1.5} strokeDasharray="6 4" strokeLinejoin="round">
          {contorno(def.tipo, ancho, alto, doble)}
        </g>
      </>
    );
  }

  return (
    <ViewportPortal>
      <svg aria-hidden="true" className="pointer-events-none absolute left-0 top-0 overflow-visible" width={1} height={1} style={{ transform: `translate(${centro.x}px, ${centro.y}px)` }}>
        <m.g initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={transicion("rapida")}>
          {dibujo}
        </m.g>
      </svg>
    </ViewportPortal>
  );
}
