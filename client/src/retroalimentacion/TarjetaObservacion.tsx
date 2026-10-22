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

const ESTILO: Record<TipoObservacionIA, { Icono: LucideIcon; texto: string }> = {
  acierto: { Icono: CircleCheck, texto: "text-ok" },
  falta: { Icono: CirclePlus, texto: "text-aviso" },
  sobra: { Icono: CircleMinus, texto: "text-acento" },
  revisar: { Icono: ScanSearch, texto: "text-acento" },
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
  const { Icono, texto } = ESTILO[observacion.tipo];
  const tono = TONO_OBSERVACION[observacion.tipo];
  const vigentes = observacion.elementos.filter((e) => idsActuales.has(e.id)).map((e) => e.id);

  return (
    <m.li
      {...filaAnimada(indice)}
      onMouseEnter={() => vigentes.length && control.current?.marcar(vigentes, tono)}
      onMouseLeave={() => control.current?.marcar(null)}
      className="flex flex-col gap-2 border-b border-linea py-3.5"
    >
      <p className="flex items-center gap-2 font-mono text-[11px] uppercase tracking-[0.06em]">
        <Icono aria-hidden="true" className={`h-3.5 w-3.5 ${texto}`} strokeWidth={2} />
        <span className={texto}>{ETIQUETA_TIPO_OBSERVACION[observacion.tipo]}</span>
        <span className="text-tinta-3">· {ASPECTO[observacion.aspecto]}</span>
      </p>
      <p className="text-[14px] leading-relaxed text-tinta">{observacion.pista}</p>
      {observacion.elementos.length ? (
        <ul aria-label="Elementos mencionados" className="flex flex-wrap gap-x-4 gap-y-1">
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
                className={`inline-flex max-w-full items-center gap-2 py-0.5 text-[13px] ${
                  existe ? "text-tinta underline decoration-1 underline-offset-[3px] hover:decoration-2" : "cursor-default text-tinta-3 line-through"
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
