import { ETIQUETA_TIPO_OBSERVACION, type ElementoCitado, type ObservacionIA, type TipoObservacionIA } from "@der/shared";
import { m } from "motion/react";
import { CircleCheck, CircleMinus, CirclePlus, ScanSearch, type LucideIcon } from "lucide-react";
import type { RefObject } from "react";
import { Pista } from "../componentes/Pista";
import type { ControlDiagramador } from "../diagramador/Diagramador";
import type { TonoMarca } from "../diagramador/estado";
import { filaAnimada } from "../movimiento";

const ASPECTO: Record<ObservacionIA["aspecto"], string> = {
  entidad: "Entidades",
  relacion: "Relaciones",
  atributo: "Atributos",
  clave: "Claves",
  cardinalidad: "Cardinalidad",
  participacion: "Participación",
  general: "General",
};

export const TONO_OBSERVACION: Record<TipoObservacionIA, TonoMarca> = {
  acierto: "ok",
  falta: "aviso",
  sobra: "acento",
  revisar: "acento",
};

const ESTILO: Record<TipoObservacionIA, { Icono: LucideIcon; texto: string; barra: string }> = {
  acierto: { Icono: CircleCheck, texto: "text-ok", barra: "bg-ok" },
  falta: { Icono: CirclePlus, texto: "text-aviso", barra: "bg-aviso" },
  sobra: { Icono: CircleMinus, texto: "text-acento", barra: "bg-acento" },
  revisar: { Icono: ScanSearch, texto: "text-acento", barra: "bg-acento" },
};

/** Figura mínima del elemento citado, con los colores de la notación. */
function Figura({ tipo }: { tipo: ElementoCitado["tipo"] }) {
  return (
    <svg viewBox="0 0 16 12" className="h-3 w-4 shrink-0" fill="none" aria-hidden="true">
      {tipo === "entidad" ? (
        <rect x="1" y="2" width="14" height="8" rx="1" fill="var(--color-entidad-fondo)" stroke="var(--color-entidad)" strokeWidth="1.3" />
      ) : tipo === "relacion" ? (
        <path d="M8 1l7 5-7 5-7-5z" fill="var(--color-relacion-fondo)" stroke="var(--color-relacion)" strokeWidth="1.3" strokeLinejoin="round" />
      ) : tipo === "atributo" ? (
        <ellipse cx="8" cy="6" rx="7" ry="4.5" fill="var(--color-atributo-fondo)" stroke="var(--color-atributo)" strokeWidth="1.3" />
      ) : (
        <path d="M1 6h14" stroke="var(--color-tinta-3)" strokeWidth="1.6" strokeLinecap="round" />
      )}
    </svg>
  );
}

/**
 * Una observación de la retroalimentación. Al pasar el cursor (o enfocar) se
 * marcan en el lienzo los elementos que menciona; un clic en uno lo encuadra.
 * El texto del modelo se muestra siempre como texto plano.
 */
export function TarjetaObservacion({
  observacion,
  indice,
  idsActuales,
  control,
}: {
  observacion: ObservacionIA;
  indice: number;
  idsActuales: ReadonlySet<string>;
  control: RefObject<ControlDiagramador | null>;
}) {
  const { Icono, texto, barra } = ESTILO[observacion.tipo];
  const tono = TONO_OBSERVACION[observacion.tipo];
  const vigentes = observacion.elementos.filter((e) => idsActuales.has(e.id)).map((e) => e.id);

  return (
    <m.li
      {...filaAnimada(indice)}
      onMouseEnter={() => vigentes.length && control.current?.marcar(vigentes, tono)}
      onMouseLeave={() => control.current?.marcar(null)}
      className="relative overflow-hidden rounded-md border border-linea bg-superficie py-3 pl-4 pr-3.5 transition-[border-color,box-shadow] duration-150 hover:border-linea-2 hover:shadow-hoja"
    >
      <span aria-hidden="true" className={`absolute inset-y-0 left-0 w-[3px] ${barra}`} />
      <p className={`mb-1.5 flex items-center gap-1.5 text-[11.5px] font-semibold uppercase tracking-[0.05em] ${texto}`}>
        <Icono aria-hidden="true" className="h-3.5 w-3.5" strokeWidth={2} />
        {ETIQUETA_TIPO_OBSERVACION[observacion.tipo]}
        <span className="font-medium normal-case tracking-normal text-tinta-3">· {ASPECTO[observacion.aspecto]}</span>
      </p>
      <p className="text-[13.5px] leading-relaxed text-tinta">{observacion.pista}</p>
      {observacion.elementos.length ? (
        <ul aria-label="Elementos mencionados" className="mt-2.5 flex flex-wrap gap-1.5">
          {observacion.elementos.map((e) => {
            const existe = idsActuales.has(e.id);
            const chip = (
              <button
                type="button"
                // aria-disabled y no disabled: así la pista que explica por qué sigue apareciendo.
                aria-disabled={!existe || undefined}
                onClick={() => existe && control.current?.irA([e.id])}
                onFocus={() => existe && control.current?.marcar([e.id], tono)}
                onBlur={() => control.current?.marcar(null)}
                onMouseEnter={() => existe && control.current?.marcar([e.id], tono)}
                aria-label={existe ? `Ir a ${e.nombre} en el diagrama` : `${e.nombre}, ya no está en tu diagrama`}
                className={`inline-flex max-w-full items-center gap-1.5 rounded-full border px-2 py-[3px] text-[12px] transition-colors ${
                  existe
                    ? "border-linea-2 bg-superficie-2/60 text-tinta-2 hover:border-acento-linea hover:bg-acento-suave/60 hover:text-tinta"
                    : "cursor-default border-dashed border-linea text-tinta-3 line-through"
                }`}
              >
                <Figura tipo={e.tipo} />
                <span className="truncate">{e.nombre}</span>
              </button>
            );
            return <li key={e.id}>{existe ? chip : <Pista texto="Ya no está en tu diagrama">{chip}</Pista>}</li>;
          })}
        </ul>
      ) : null}
    </m.li>
  );
}
