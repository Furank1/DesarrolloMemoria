import type { NodeProps } from "@xyflow/react";
import { useRef } from "react";
import type { NodoAtributoRF, NodoEntidadRF, NodoRelacionRF } from "../modelo";
import { colorHalo, Conectores, MarcaObservacion, useEstadoConexion, useMedida, type EstadoConexion } from "./comun";
import { NombreEditable } from "./NombreEditable";

/*
 * Formas de la notación de Chen. Crecen con el nombre y se dibujan a su tamaño
 * real, para que las líneas dobles queden paralelas y el trazo tenga siempre
 * el mismo grosor, con cualquier nombre y con cualquier zoom.
 */

const TRAZO = 1.6;
const SEPARACION_DOBLE = 4.5;

function clasesConexion(estado: EstadoConexion): string {
  return estado === "invalido" ? "opacity-35 transition-opacity" : "transition-opacity";
}

/** Rectángulo; doble si la entidad es débil. */
export function Entidad({ id, data, selected }: NodeProps<NodoEntidadRF>) {
  const estado = useEstadoConexion(id);
  const halo = colorHalo(!!selected, estado);
  return (
    <div
      className={`relative flex min-h-[46px] min-w-[116px] items-center justify-center rounded-[2px] border-entidad bg-entidad-fondo px-6 py-3 ${clasesConexion(estado)}`}
      style={{ borderWidth: TRAZO, boxShadow: halo ? `0 0 0 4px color-mix(in oklab, ${halo} 22%, transparent)` : undefined }}
    >
      {data.debil ? (
        <span aria-hidden="true" className="pointer-events-none absolute rounded-[1px] border-entidad" style={{ inset: SEPARACION_DOBLE - 1, borderWidth: 1.4 }} />
      ) : null}
      <NombreEditable id={id} nombre={data.nombre} className="relative text-[13.5px] font-semibold leading-5 text-tinta" />
      <MarcaObservacion id={id} className="-right-2 -top-2" />
      <Conectores />
    </div>
  );
}

/** Rombo; doble si la relación es identificadora. */
export function Relacion({ id, data, selected }: NodeProps<NodoRelacionRF>) {
  const caja = useRef<HTMLDivElement>(null);
  const { ancho, alto } = useMedida(caja);
  const estado = useEstadoConexion(id);
  const halo = colorHalo(!!selected, estado);
  const a = ancho / 2 - TRAZO;
  const b = alto / 2 - TRAZO;
  const rombo = (fa: number, fb: number) => `${ancho / 2},${alto / 2 - fb} ${ancho / 2 + fa},${alto / 2} ${ancho / 2},${alto / 2 + fb} ${ancho / 2 - fa},${alto / 2}`;
  // Rombo interior paralelo: se escala para quedar a una distancia fija del exterior.
  const k = a > 0 && b > 0 ? 1 - (SEPARACION_DOBLE * Math.hypot(a, b)) / (a * b) : 1;
  return (
    <div ref={caja} className={`relative flex h-[70px] min-w-[128px] items-center justify-center px-11 ${clasesConexion(estado)}`}>
      {ancho > 0 ? (
        <svg aria-hidden="true" className="pointer-events-none absolute inset-0 overflow-visible" width={ancho} height={alto}>
          {halo ? <polygon points={rombo(a, b)} fill="none" stroke={halo} strokeOpacity={0.22} strokeWidth={9} strokeLinejoin="round" /> : null}
          <polygon points={rombo(a, b)} fill="var(--color-relacion-fondo)" stroke="var(--color-relacion)" strokeWidth={TRAZO} strokeLinejoin="round" />
          {data.identificadora ? <polygon points={rombo(a * k, b * k)} fill="none" stroke="var(--color-relacion)" strokeWidth={1.4} strokeLinejoin="round" /> : null}
        </svg>
      ) : null}
      <NombreEditable id={id} nombre={data.nombre} className="relative text-[13px] font-semibold leading-5 text-tinta" />
      <MarcaObservacion id={id} className="right-[18%] top-[2px]" />
      <Conectores />
    </div>
  );
}

/** Óvalo: doble si es multivaluado, discontinuo si es derivado; nombre subrayado si es clave. */
export function Atributo({ id, data, selected }: NodeProps<NodoAtributoRF>) {
  const caja = useRef<HTMLDivElement>(null);
  const { ancho, alto } = useMedida(caja);
  const estado = useEstadoConexion(id);
  const halo = colorHalo(!!selected, estado);
  const rx = ancho / 2 - TRAZO;
  const ry = alto / 2 - TRAZO;
  const subrayado =
    data.clave === "clave"
      ? "underline decoration-[1.3px] underline-offset-[3px]"
      : data.clave === "parcial"
        ? "underline decoration-dashed decoration-[1.3px] underline-offset-[3px]"
        : "";
  return (
    <div ref={caja} className={`relative flex h-[40px] min-w-[92px] items-center justify-center px-6 ${clasesConexion(estado)}`}>
      {ancho > 0 ? (
        <svg aria-hidden="true" className="pointer-events-none absolute inset-0 overflow-visible" width={ancho} height={alto}>
          {halo ? <ellipse cx={ancho / 2} cy={alto / 2} rx={rx} ry={ry} fill="none" stroke={halo} strokeOpacity={0.22} strokeWidth={9} /> : null}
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
        </svg>
      ) : null}
      <NombreEditable id={id} nombre={data.nombre} className={`relative text-[12.5px] leading-5 text-tinta ${subrayado}`} />
      <MarcaObservacion id={id} className="-top-1.5 right-[6%]" />
      <Conectores />
    </div>
  );
}
