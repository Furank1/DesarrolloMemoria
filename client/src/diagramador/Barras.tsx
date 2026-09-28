import { useReactFlow, useViewport } from "@xyflow/react";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { useShallow } from "zustand/shallow";
import type { Observacion } from "@der/shared";
import { useDiagrama } from "./contexto";
import { Icono } from "./Iconos";
import type { AristaDER, NodoDER } from "./modelo";
import type { EstadoGuardado } from "./useGuardado";

function BotonHerramienta({
  etiqueta,
  onClick,
  children,
  activo,
  deshabilitado,
}: {
  etiqueta: string;
  onClick: () => void;
  children: ReactNode;
  activo?: boolean;
  deshabilitado?: boolean;
}) {
  return (
    <button
      type="button"
      aria-label={etiqueta}
      title={etiqueta}
      aria-expanded={activo}
      disabled={deshabilitado}
      onClick={onClick}
      className={`inline-flex h-8 items-center gap-1.5 rounded-md px-2 text-[12.5px] font-medium transition disabled:cursor-default disabled:opacity-35 disabled:hover:bg-transparent ${
        activo ? "bg-acento-suave text-acento" : "text-tinta-2 hover:bg-superficie-2 hover:text-tinta"
      }`}
    >
      {children}
    </button>
  );
}

/** Guardado automático (HU-09): qué mostrar y cómo forzarlo. */
export interface IndicadorGuardado {
  estado: EstadoGuardado;
  onGuardar: () => void;
}

/** Barra superior: título, estado del guardado, deshacer y rehacer, zoom y guía de uso. */
export function BarraHerramientas({ titulo, guardado }: { titulo?: ReactNode; guardado?: IndicadorGuardado }) {
  const { zoomIn, zoomOut, zoomTo, fitView } = useReactFlow<NodoDER, AristaDER>();
  const { zoom } = useViewport();
  const [guia, setGuia] = useState(false);
  const puedeDeshacer = useDiagrama((s) => s.pasado.length > 0);
  const puedeRehacer = useDiagrama((s) => s.futuro.length > 0);
  const deshacer = useDiagrama((s) => s.deshacer);
  const rehacer = useDiagrama((s) => s.rehacer);

  return (
    <div className="relative flex h-12 shrink-0 items-center gap-1 border-b border-linea bg-superficie px-3">
      <div className="min-w-0 flex-1 truncate text-[13.5px] font-semibold text-tinta">{titulo}</div>
      {guardado ? <EstadoDelGuardado {...guardado} /> : null}
      <div className="flex items-center gap-0.5">
        <BotonHerramienta etiqueta="Deshacer (Ctrl+Z)" onClick={deshacer} deshabilitado={!puedeDeshacer}>
          <Icono nombre="deshacer" />
        </BotonHerramienta>
        <BotonHerramienta etiqueta="Rehacer (Ctrl+Y)" onClick={rehacer} deshabilitado={!puedeRehacer}>
          <Icono nombre="rehacer" />
        </BotonHerramienta>
      </div>
      <span className="mx-1 h-5 w-px bg-linea" aria-hidden="true" />
      <div className="flex items-center gap-0.5 rounded-md border border-linea p-0.5">
        <BotonHerramienta etiqueta="Alejar" onClick={() => void zoomOut({ duration: 150 })}>
          <Icono nombre="menos" />
        </BotonHerramienta>
        <button
          type="button"
          title="Volver al 100 %"
          onClick={() => void zoomTo(1, { duration: 150 })}
          className="h-8 w-[52px] rounded-md font-mono text-[12px] tabular-nums text-tinta-2 transition hover:bg-superficie-2 hover:text-tinta"
        >
          {Math.round(zoom * 100)}%
        </button>
        <BotonHerramienta etiqueta="Acercar" onClick={() => void zoomIn({ duration: 150 })}>
          <Icono nombre="mas" />
        </BotonHerramienta>
      </div>
      <BotonHerramienta etiqueta="Ajustar a la vista" onClick={() => void fitView({ padding: 0.2, maxZoom: 1.2, duration: 250 })}>
        <Icono nombre="ajustar" />
        Ajustar
      </BotonHerramienta>
      <span className="mx-1 h-5 w-px bg-linea" aria-hidden="true" />
      <BotonHerramienta etiqueta="Guía de uso" onClick={() => setGuia((g) => !g)} activo={guia}>
        <Icono nombre="ayuda" />
        Guía
      </BotonHerramienta>
      {guia ? <Guia onCerrar={() => setGuia(false)} /> : null}
    </div>
  );
}

const PASOS: [string, string][] = [
  ["Agregar", "Haz clic en un elemento de la paleta o arrástralo al lienzo. Con doble clic en un espacio vacío eliges qué crear ahí."],
  ["Encadenar", "Con un elemento seleccionado, lo que agregues se conecta a él. Selecciona una entidad y presiona A varias veces para sumarle atributos."],
  ["Conectar", "Pasa el cursor sobre un elemento y arrastra desde uno de sus puntos hasta otro. Si sueltas en un espacio vacío, eliges qué crear conectado."],
  ["Renombrar", "Doble clic sobre el elemento, o Enter con el elemento seleccionado."],
  ["Cardinalidad", "Selecciona la relación o una de sus líneas y elige participación (parcial o total) y cardinalidad (1 o N) en el panel de propiedades."],
  ["Moverse", "Arrastra el fondo para desplazarte y usa la rueda para acercar o alejar. Mayús + arrastrar selecciona varios elementos."],
  ["Revisar", "La barra inferior cuenta las observaciones de notación, como una entidad sin clave o un nombre repetido. No impiden guardar."],
];

const ATAJOS: [string, string][] = [
  ["E", "Entidad"],
  ["R", "Relación"],
  ["A", "Atributo"],
  ["K", "Atributo clave"],
  ["Enter", "Renombrar"],
  ["Supr", "Eliminar"],
  ["Ctrl+Z", "Deshacer"],
  ["Ctrl+Y", "Rehacer"],
  ["Esc", "Cancelar"],
];

function Guia({ onCerrar }: { onCerrar: () => void }) {
  const caja = useRef<HTMLDivElement>(null);
  useEffect(() => {
    function fuera(e: PointerEvent) {
      if (caja.current && !caja.current.contains(e.target as Node) && !(e.target as Element).closest?.('[aria-label="Guía de uso"]')) onCerrar();
    }
    function tecla(e: KeyboardEvent) {
      if (e.key === "Escape") onCerrar();
    }
    document.addEventListener("pointerdown", fuera);
    document.addEventListener("keydown", tecla);
    return () => {
      document.removeEventListener("pointerdown", fuera);
      document.removeEventListener("keydown", tecla);
    };
  }, [onCerrar]);

  return (
    <div ref={caja} role="dialog" aria-label="Guía de uso del diagramador" className="absolute right-3 top-[calc(100%+6px)] z-30 w-[380px] rounded-lg border border-linea bg-superficie p-4 shadow-suave">
      <h2 className="mb-3 text-[14px] font-semibold">Cómo construir tu diagrama</h2>
      <dl className="flex flex-col gap-2.5 text-[12.5px] leading-snug">
        {PASOS.map(([t, d]) => (
          <div key={t} className="grid grid-cols-[92px_1fr] gap-2">
            <dt className="font-semibold text-tinta">{t}</dt>
            <dd className="m-0 text-tinta-2">{d}</dd>
          </div>
        ))}
      </dl>
      <div className="mt-4 border-t border-linea pt-3">
        <h3 className="mb-2 text-[10.5px] font-semibold uppercase tracking-[0.09em] text-tinta-3">Atajos de teclado</h3>
        <ul className="grid grid-cols-2 gap-x-4 gap-y-1.5 text-[12.5px] text-tinta-2">
          {ATAJOS.map(([k, t]) => (
            <li key={k} className="flex items-center gap-2">
              <kbd className="min-w-[40px] rounded border border-linea bg-superficie-2 px-1.5 text-center font-mono text-[11px] leading-5 text-tinta">{k}</kbd>
              {t}
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}

function plural(n: number, uno: string, varios: string) {
  return `${n} ${n === 1 ? uno : varios}`;
}

/** Barra inferior: observaciones de notación, cuántos elementos hay y una pista según lo que se esté haciendo. */
export function BarraEstado({ observaciones, onIrA }: { observaciones: readonly Observacion[]; onIrA: (ids: string[]) => void }) {
  const cuenta = useDiagrama(
    useShallow((s) => ({
      entidades: s.nodos.filter((n) => n.type === "entidad").length,
      relaciones: s.nodos.filter((n) => n.type === "relacion").length,
      atributos: s.nodos.filter((n) => n.type === "atributo").length,
    })),
  );
  const conectando = useDiagrama((s) => s.conectandoDesde !== null);
  const haySeleccion = useDiagrama((s) => s.nodos.some((n) => n.selected));

  const pista = conectando
    ? "Suelta sobre un elemento resaltado para conectar, o en un espacio vacío para crear uno nuevo."
    : haySeleccion
      ? "Doble clic o Enter para renombrar · Supr para eliminar · lo que agregues se conecta a la selección"
      : "Arrastra desde los puntos de un elemento para conectarlo";

  return (
    <div className="relative flex h-9 shrink-0 items-center gap-4 border-t border-linea bg-superficie px-4 text-[12px]">
      <Observaciones observaciones={observaciones} onIrA={onIrA} />
      <span className="tabular-nums text-tinta-2">
        {plural(cuenta.entidades, "entidad", "entidades")} · {plural(cuenta.relaciones, "relación", "relaciones")} · {plural(cuenta.atributos, "atributo", "atributos")}
      </span>
      <span className="min-w-0 flex-1 truncate text-right text-tinta-3">{pista}</span>
    </div>
  );
}

const TEXTO_GUARDADO: Record<EstadoGuardado, string> = {
  guardado: "Guardado",
  pendiente: "Cambios sin guardar",
  guardando: "Guardando…",
  error: "No se pudo guardar · Reintentar",
};

/** HU-09. El guardado es automático; el indicador permite forzarlo o reintentar. */
function EstadoDelGuardado({ estado, onGuardar }: IndicadorGuardado) {
  const color = estado === "error" ? "text-error hover:bg-error-suave" : "text-tinta-3 hover:bg-superficie-2 hover:text-tinta";
  return (
    <button
      type="button"
      onClick={onGuardar}
      disabled={estado === "guardado" || estado === "guardando"}
      title={estado === "guardado" ? "Tus cambios se guardan solos" : "Guardar ahora (Ctrl+S)"}
      aria-live="polite"
      className={`mr-1 inline-flex h-8 items-center gap-1.5 rounded-md px-2 text-[12px] transition disabled:cursor-default disabled:hover:bg-transparent ${color}`}
    >
      <Icono nombre={estado === "error" ? "aviso" : estado === "guardado" ? "check" : "nube"} className="h-3.5 w-3.5" />
      {TEXTO_GUARDADO[estado]}
    </button>
  );
}

/**
 * HU-08. Contador de observaciones de notación y su lista. Elegir una
 * observación selecciona los elementos involucrados y los muestra.
 */
function Observaciones({ observaciones, onIrA }: { observaciones: readonly Observacion[]; onIrA: (ids: string[]) => void }) {
  const [abierto, setAbierto] = useState(false);
  const caja = useRef<HTMLDivElement>(null);
  const hay = observaciones.length > 0;

  useEffect(() => {
    if (!abierto) return;
    function fuera(e: PointerEvent) {
      if (caja.current && !caja.current.contains(e.target as Node)) setAbierto(false);
    }
    function tecla(e: KeyboardEvent) {
      if (e.key === "Escape") setAbierto(false);
    }
    document.addEventListener("pointerdown", fuera);
    document.addEventListener("keydown", tecla);
    return () => {
      document.removeEventListener("pointerdown", fuera);
      document.removeEventListener("keydown", tecla);
    };
  }, [abierto]);

  useEffect(() => {
    if (!hay) setAbierto(false);
  }, [hay]);

  if (!hay) {
    return (
      <span className="inline-flex items-center gap-1.5 text-ok">
        <Icono nombre="check" className="h-3.5 w-3.5" />
        Sin observaciones
      </span>
    );
  }

  return (
    <div ref={caja}>
      <button
        type="button"
        onClick={() => setAbierto((a) => !a)}
        aria-expanded={abierto}
        className="-ml-2 inline-flex h-7 items-center gap-1.5 rounded-md px-2 font-medium text-aviso transition hover:bg-aviso-suave"
      >
        <Icono nombre="aviso" className="h-3.5 w-3.5" />
        {plural(observaciones.length, "observación", "observaciones")}
      </button>
      {abierto ? (
        <div
          role="dialog"
          aria-label="Observaciones de notación"
          className="aparecer absolute bottom-[calc(100%+6px)] left-3 z-30 flex max-h-[320px] w-[380px] flex-col overflow-hidden rounded-lg border border-linea bg-superficie shadow-suave"
        >
          <header className="border-b border-linea px-4 py-2.5">
            <h2 className="text-[11px] font-semibold uppercase tracking-[0.09em] text-tinta-3">Observaciones de notación</h2>
            <p className="mt-0.5 text-[12px] text-tinta-3">No impiden guardar. Elige una para ver dónde está.</p>
          </header>
          <ul className="overflow-y-auto py-1">
            {observaciones.map((o, i) => (
              <li key={`${o.codigo}-${o.elementos.join()}-${i}`}>
                <button
                  type="button"
                  onClick={() => onIrA(o.elementos)}
                  className="flex w-full items-start gap-2.5 px-4 py-2 text-left text-[12.5px] leading-snug text-tinta hover:bg-superficie-2"
                >
                  <Icono nombre="aviso" className="mt-[1px] h-3.5 w-3.5 text-aviso" />
                  <span>{o.mensaje}</span>
                </button>
              </li>
            ))}
          </ul>
        </div>
      ) : null}
    </div>
  );
}
