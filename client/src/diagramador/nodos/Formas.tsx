import type { NodeProps } from "@xyflow/react";
import { m } from "motion/react";
import { useMemo, useRef, useState } from "react";
import { usePreferenciasLienzo } from "../../estado/preferenciasLienzo";
import { RESORTE } from "../../movimiento";
import { useAlmacen, useDiagrama } from "../contexto";
import type { DatosTamano, NodoAtributoRF, NodoEntidadRF, NodoRelacionRF } from "../modelo";
import { elipseMano, rectanguloMano, romboMano, semillaDe, type Ruta } from "../trazoMano";
import { colorHalo, Conectores, MarcaObservacion, Seleccion, useEstadoConexion, useMedida, type EstadoConexion } from "./comun";
import { NombreEditable } from "./NombreEditable";

/*
 * Formas de la notación de Chen. Crecen con el nombre y se dibujan a su tamaño
 * real, para que las líneas dobles queden paralelas y el trazo tenga siempre
 * el mismo grosor, con cualquier nombre y con cualquier zoom. Con el trazo a
 * mano activado se dibujan con roughjs; la geometría es la misma.
 */

const TRAZO = 1.6;
const SEPARACION_DOBLE = 4.5;

/** Tamaño de cada forma vacía: el mínimo al cambiar su tamaño a mano. */
const MINIMO = { entidad: { ancho: 116, alto: 46 }, relacion: { ancho: 128, alto: 70 }, atributo: { ancho: 92, alto: 40 } } as const;

/** El tamaño elegido a mano actúa como mínimo: si el nombre no cabe, la forma crece igual. */
function estiloTamano(d: DatosTamano) {
  return { minWidth: d.ancho, minHeight: d.alto };
}

function clasesConexion(estado: EstadoConexion): string {
  return estado === "invalido" ? "opacity-35 transition-opacity" : "transition-opacity";
}

/** Lo recién creado aparece con un resorte leve; lo que ya estaba en el diagrama cargado, no. */
function useAparicion(id: string) {
  const almacen = useAlmacen();
  const [nuevo] = useState(() => almacen.getState().recientes.has(id));
  return nuevo ? { initial: { scale: 0.82, opacity: 0 }, animate: { scale: 1, opacity: 1 }, transition: RESORTE.suave } : {};
}

/** Pulso breve alrededor del elemento cuando se lo señala (al elegir una observación). */
function Resalte({ id, forma }: { id: string; forma: "caja" | "ovalo" }) {
  const resaltado = useDiagrama((s) => s.resaltados.has(id));
  if (!resaltado) return null;
  return <span aria-hidden="true" className={`resalte pointer-events-none absolute -inset-2 border-2 border-acento ${forma === "caja" ? "rounded-[8px]" : "rounded-[50%]"}`} />;
}

const TONOS_MARCA = {
  ok: "border-ok shadow-[0_0_0_4px_var(--color-ok-suave)]",
  aviso: "border-aviso shadow-[0_0_0_4px_var(--color-aviso-suave)]",
  acento: "border-acento shadow-[0_0_0_4px_var(--color-acento-suave)]",
} as const;

/**
 * Marca estática alrededor del elemento mientras se lo señala desde fuera del
 * lienzo (la retroalimentación). No usa animación, así que también se ve con
 * movimiento reducido.
 */
function Marca({ id, forma }: { id: string; forma: "caja" | "ovalo" }) {
  const tono = useDiagrama((s) => s.marcados.get(id));
  if (!tono) return null;
  return (
    <span
      aria-hidden="true"
      className={`aparecer pointer-events-none absolute -inset-[7px] border-2 ${TONOS_MARCA[tono]} ${forma === "caja" ? "rounded-[9px]" : "rounded-[50%]"}`}
    />
  );
}

function Rutas({ rutas }: { rutas: Ruta[] }) {
  return (
    <>
      {rutas.map((r, i) => (
        <path key={i} d={r.d} stroke={r.stroke} strokeWidth={r.strokeWidth} fill={r.fill ?? "none"} strokeLinecap="round" strokeLinejoin="round" />
      ))}
    </>
  );
}

/** Rectángulo; doble si la entidad es débil. */
export function Entidad({ id, data, selected }: NodeProps<NodoEntidadRF>) {
  const caja = useRef<HTMLDivElement>(null);
  const { ancho, alto } = useMedida(caja);
  const estado = useEstadoConexion(id);
  const halo = colorHalo(estado);
  const mano = usePreferenciasLienzo((s) => s.trazoMano);
  const aparicion = useAparicion(id);
  const rutas = useMemo(() => {
    if (!mano || ancho === 0) return null;
    const semilla = semillaDe(id);
    const base = rectanguloMano(1, 1, ancho - 2, alto - 2, { seed: semilla, stroke: "var(--color-entidad)", fill: "var(--color-entidad-fondo)" });
    const doble = data.debil
      ? rectanguloMano(SEPARACION_DOBLE + 1, SEPARACION_DOBLE + 1, ancho - 2 * SEPARACION_DOBLE - 2, alto - 2 * SEPARACION_DOBLE - 2, { seed: semilla + 1, stroke: "var(--color-entidad)", strokeWidth: 1.2 })
      : [];
    return [...base, ...doble];
  }, [mano, ancho, alto, id, data.debil]);
  return (
    <m.div
      ref={caja}
      {...aparicion}
      className={`relative flex min-h-[46px] min-w-[116px] items-center justify-center rounded-[2px] px-6 py-3 ${
        rutas ? "border-transparent bg-transparent" : "border-entidad bg-entidad-fondo"
      } ${estado === "valido" ? "latido-caja" : ""} ${clasesConexion(estado)}`}
      style={{ ...estiloTamano(data), borderWidth: TRAZO, borderStyle: "solid", boxShadow: halo ? `0 0 0 4px color-mix(in oklab, ${halo} 22%, transparent)` : undefined }}
      data-conexion={estado}
    >
      {rutas ? (
        <svg aria-hidden="true" className="pointer-events-none absolute -inset-[1.6px] overflow-visible" width={ancho} height={alto}>
          <Rutas rutas={rutas} />
        </svg>
      ) : data.debil ? (
        <span aria-hidden="true" className="pointer-events-none absolute rounded-[1px] border-entidad" style={{ inset: SEPARACION_DOBLE - 1, borderWidth: 1.4, borderStyle: "solid" }} />
      ) : null}
      <NombreEditable id={id} nombre={data.nombre} className="relative text-[13.5px] font-semibold leading-5 text-tinta" />
      <Resalte id={id} forma="caja" />
      <Marca id={id} forma="caja" />
      <MarcaObservacion id={id} className="-right-2 -top-2" />
      <Seleccion visible={!!selected} minimo={MINIMO.entidad} />
      <Conectores id={id} forma="entidad" />
    </m.div>
  );
}

/** Rombo; doble si la relación es identificadora. */
export function Relacion({ id, data, selected }: NodeProps<NodoRelacionRF>) {
  const caja = useRef<HTMLDivElement>(null);
  const { ancho, alto } = useMedida(caja);
  const estado = useEstadoConexion(id);
  const halo = colorHalo(estado);
  const mano = usePreferenciasLienzo((s) => s.trazoMano);
  const aparicion = useAparicion(id);
  const a = ancho / 2 - TRAZO;
  const b = alto / 2 - TRAZO;
  const rombo = (fa: number, fb: number) => `${ancho / 2},${alto / 2 - fb} ${ancho / 2 + fa},${alto / 2} ${ancho / 2},${alto / 2 + fb} ${ancho / 2 - fa},${alto / 2}`;
  // Rombo interior paralelo: se escala para quedar a una distancia fija del exterior.
  const k = a > 0 && b > 0 ? 1 - (SEPARACION_DOBLE * Math.hypot(a, b)) / (a * b) : 1;
  const rutas = useMemo(() => {
    if (!mano || ancho === 0) return null;
    const semilla = semillaDe(id);
    const base = romboMano(ancho / 2, alto / 2, a, b, { seed: semilla, stroke: "var(--color-relacion)", fill: "var(--color-relacion-fondo)" });
    const doble = data.identificadora ? romboMano(ancho / 2, alto / 2, a * k, b * k, { seed: semilla + 1, stroke: "var(--color-relacion)", strokeWidth: 1.2 }) : [];
    return [...base, ...doble];
  }, [mano, ancho, alto, a, b, k, id, data.identificadora]);
  return (
    <m.div ref={caja} {...aparicion} data-conexion={estado} style={estiloTamano(data)} className={`relative flex min-h-[70px] min-w-[128px] items-center justify-center px-11 ${clasesConexion(estado)}`}>
      {ancho > 0 ? (
        <svg aria-hidden="true" className="pointer-events-none absolute inset-0 overflow-visible" width={ancho} height={alto}>
          {halo ? (
            <polygon points={rombo(a, b)} fill="none" stroke={halo} strokeOpacity={0.22} strokeWidth={9} strokeLinejoin="round" className={estado === "valido" ? "latido-trazo" : undefined} />
          ) : null}
          {rutas ? (
            <Rutas rutas={rutas} />
          ) : (
            <>
              <polygon points={rombo(a, b)} fill="var(--color-relacion-fondo)" stroke="var(--color-relacion)" strokeWidth={TRAZO} strokeLinejoin="round" />
              {data.identificadora ? <polygon points={rombo(a * k, b * k)} fill="none" stroke="var(--color-relacion)" strokeWidth={1.4} strokeLinejoin="round" /> : null}
            </>
          )}
        </svg>
      ) : null}
      <NombreEditable id={id} nombre={data.nombre} className="relative text-[13px] font-semibold leading-5 text-tinta" />
      <Resalte id={id} forma="ovalo" />
      <Marca id={id} forma="ovalo" />
      <MarcaObservacion id={id} className="right-[18%] top-[2px]" />
      <Seleccion visible={!!selected} minimo={MINIMO.relacion} />
      <Conectores id={id} forma="relacion" />
    </m.div>
  );
}

/** Óvalo: doble si es multivaluado, discontinuo si es derivado; nombre subrayado si es clave. */
export function Atributo({ id, data, selected }: NodeProps<NodoAtributoRF>) {
  const caja = useRef<HTMLDivElement>(null);
  const { ancho, alto } = useMedida(caja);
  const estado = useEstadoConexion(id);
  const halo = colorHalo(estado);
  const mano = usePreferenciasLienzo((s) => s.trazoMano);
  const aparicion = useAparicion(id);
  const rx = ancho / 2 - TRAZO;
  const ry = alto / 2 - TRAZO;
  const subrayado =
    data.clave === "clave"
      ? "underline decoration-[1.3px] underline-offset-[3px]"
      : data.clave === "parcial"
        ? "underline decoration-dashed decoration-[1.3px] underline-offset-[3px]"
        : "";
  const rutas = useMemo(() => {
    if (!mano || ancho === 0) return null;
    const semilla = semillaDe(id);
    const guiones = data.derivado ? [5, 3.5] : undefined;
    const base = elipseMano(ancho / 2, alto / 2, rx * 2, ry * 2, { seed: semilla, stroke: "var(--color-atributo)", fill: "var(--color-atributo-fondo)", strokeLineDash: guiones });
    const doble = data.multivaluado
      ? elipseMano(ancho / 2, alto / 2, Math.max(rx - SEPARACION_DOBLE, 0) * 2, Math.max(ry - SEPARACION_DOBLE, 0) * 2, { seed: semilla + 1, stroke: "var(--color-atributo)", strokeWidth: 1.2, strokeLineDash: guiones })
      : [];
    return [...base, ...doble];
  }, [mano, ancho, alto, rx, ry, id, data.derivado, data.multivaluado]);
  return (
    <m.div ref={caja} {...aparicion} data-conexion={estado} style={estiloTamano(data)} className={`relative flex min-h-[40px] min-w-[92px] items-center justify-center px-6 ${clasesConexion(estado)}`}>
      {ancho > 0 ? (
        <svg aria-hidden="true" className="pointer-events-none absolute inset-0 overflow-visible" width={ancho} height={alto}>
          {halo ? (
            <ellipse cx={ancho / 2} cy={alto / 2} rx={rx} ry={ry} fill="none" stroke={halo} strokeOpacity={0.22} strokeWidth={9} className={estado === "valido" ? "latido-trazo" : undefined} />
          ) : null}
          {rutas ? (
            <Rutas rutas={rutas} />
          ) : (
            <>
              <ellipse
                cx={ancho / 2}
                cy={alto / 2}
                rx={rx}
                ry={ry}
                fill="var(--color-atributo-fondo)"
                stroke="var(--color-atributo)"
                strokeWidth={TRAZO}
                strokeDasharray={data.derivado ? "5 3.5" : undefined}
              />
              {data.multivaluado ? (
                <ellipse
                  cx={ancho / 2}
                  cy={alto / 2}
                  rx={Math.max(rx - SEPARACION_DOBLE, 0)}
                  ry={Math.max(ry - SEPARACION_DOBLE, 0)}
                  fill="none"
                  stroke="var(--color-atributo)"
                  strokeWidth={1.3}
                  strokeDasharray={data.derivado ? "5 3.5" : undefined}
                />
              ) : null}
            </>
          )}
        </svg>
      ) : null}
      <NombreEditable id={id} nombre={data.nombre} className={`relative text-[12.5px] leading-5 text-tinta ${subrayado}`} />
      <Resalte id={id} forma="ovalo" />
      <Marca id={id} forma="ovalo" />
      <MarcaObservacion id={id} className="-top-1.5 right-[6%]" />
      <Seleccion visible={!!selected} minimo={MINIMO.atributo} />
      <Conectores id={id} forma="atributo" />
    </m.div>
  );
}
