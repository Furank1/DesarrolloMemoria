import { useReactFlow, useViewport } from "@xyflow/react";
import { Popover } from "radix-ui";
import { forwardRef, useEffect, useState, type ButtonHTMLAttributes, type ReactNode } from "react";
import { useShallow } from "zustand/shallow";
import type { Observacion } from "@der/shared";
import { AnimatePresence, m } from "motion/react";
import { Pista } from "../componentes/Pista";
import { RESORTE, transicion } from "../movimiento";
import { plural } from "../utilidades/texto";
import { usePreferenciasLienzo } from "../estado/preferenciasLienzo";
import { ATAJOS_EDICION, ATAJOS_FIGURAS_SIMPLES } from "./atajos";
import { useDiagrama } from "./contexto";
import { Icono, type NombreIcono } from "./Iconos";
import type { AristaDER, NodoDER, Variante } from "./modelo";
import { Paleta } from "./Paleta";
import type { EstadoGuardado } from "./useGuardado";

type PropsBoton = Omit<ButtonHTMLAttributes<HTMLButtonElement>, "onClick"> & {
  /** Nombre accesible del botón. */
  etiqueta: string;
  /** Texto de la pista flotante, si difiere de la etiqueta (sin el atajo). */
  pista?: string;
  atajo?: string;
  onClick?: () => void;
  children: ReactNode;
  activo?: boolean;
  deshabilitado?: boolean;
  /** Lado de la pista flotante; en la barra inferior, arriba. */
  ladoPista?: "top" | "bottom";
};

/** Botón de la barra con su pista flotante. Reenvía la referencia para usarse como disparador de Radix. */
export const BotonHerramienta = forwardRef<HTMLButtonElement, PropsBoton>(function BotonHerramienta(
  { etiqueta, pista, atajo, onClick, children, activo, deshabilitado, ladoPista = "top", className = "", ...resto },
  ref,
) {
  return (
    <Pista texto={pista ?? etiqueta} atajo={atajo} lado={ladoPista}>
      <button
        ref={ref}
        type="button"
        aria-label={etiqueta}
        disabled={deshabilitado}
        onClick={onClick}
        {...resto}
        className={`inline-flex h-9 min-w-9 items-center justify-center gap-1.5 rounded-md px-2 text-[12.5px] font-medium transition disabled:cursor-default disabled:opacity-35 disabled:hover:bg-transparent ${
          activo ? "bg-acento-suave text-acento" : "text-tinta-2 hover:bg-superficie-2 hover:text-tinta"
        } ${className}`}
      >
        {children}
      </button>
    </Pista>
  );
});

/** Evento para iniciar el recorrido guiado desde la guía de uso. */
export const EVENTO_RECORRIDO = "der:recorrido";

/** Guardado automático (HU-09): qué mostrar y cómo forzarlo. */
export interface IndicadorGuardado {
  estado: EstadoGuardado;
  onGuardar: () => void;
}

function Separador() {
  return <span className="mx-1 h-6 w-px shrink-0 bg-linea" aria-hidden="true" />;
}

/**
 * Barra flotante al pie del lienzo: las figuras de la notación, deshacer y
 * rehacer, zoom, orden automático, minimapa y la guía de uso.
 * Flota sobre el lienzo para que el diagrama ocupe todo el espacio. En solo
 * lectura quedan el zoom y el minimapa.
 */
export function BarraInferior({
  onAgregar,
  onOrdenar,
  ordenando,
  soloLectura = false,
}: {
  onAgregar: (variante: Variante) => void;
  onOrdenar: () => void;
  ordenando: boolean;
  soloLectura?: boolean;
}) {
  const { zoomIn, zoomOut, zoomTo, fitView } = useReactFlow<NodoDER, AristaDER>();
  const { zoom } = useViewport();
  const [guia, setGuia] = useState(false);
  const puedeDeshacer = useDiagrama((s) => s.pasado.length > 0);
  const puedeRehacer = useDiagrama((s) => s.futuro.length > 0);
  const deshacer = useDiagrama((s) => s.deshacer);
  const rehacer = useDiagrama((s) => s.rehacer);
  const hayVarios = useDiagrama((s) => s.nodos.length > 1);
  const minimapa = usePreferenciasLienzo((s) => s.minimapa);
  const alternar = usePreferenciasLienzo((s) => s.alternar);

  return (
    <div className="pointer-events-none absolute inset-x-0 bottom-4 z-10 flex justify-center px-4">
      <div
        role="toolbar"
        aria-label="Diagramador"
        data-recorrido="barra"
        className="nodrag nopan pointer-events-auto flex max-w-full items-center gap-0.5 overflow-x-auto rounded-xl border border-linea bg-superficie px-1.5 py-1 shadow-suave"
      >
        {soloLectura ? null : (
          <>
            <Paleta onAgregar={onAgregar} />
            <Separador />
            <BotonHerramienta etiqueta="Deshacer (Ctrl+Z)" pista="Deshacer" atajo="Ctrl+Z" onClick={deshacer} deshabilitado={!puedeDeshacer}>
              <Icono nombre="deshacer" />
            </BotonHerramienta>
            <BotonHerramienta etiqueta="Rehacer (Ctrl+Y)" pista="Rehacer" atajo="Ctrl+Y" onClick={rehacer} deshabilitado={!puedeRehacer}>
              <Icono nombre="rehacer" />
            </BotonHerramienta>
            <Separador />
          </>
        )}
        <BotonHerramienta etiqueta="Alejar" onClick={() => void zoomOut({ duration: 200 })}>
          <Icono nombre="menos" />
        </BotonHerramienta>
        <Pista texto="Volver al 100 %" lado="top">
          <button
            type="button"
            aria-label={`Zoom ${Math.round(zoom * 100)} %. Volver al 100 %`}
            onClick={() => void zoomTo(1, { duration: 200 })}
            className="h-9 w-[52px] shrink-0 rounded-md font-mono text-[12px] tabular-nums text-tinta-2 transition hover:bg-superficie-2 hover:text-tinta"
          >
            {Math.round(zoom * 100)}%
          </button>
        </Pista>
        <BotonHerramienta etiqueta="Acercar" onClick={() => void zoomIn({ duration: 200 })}>
          <Icono nombre="mas" />
        </BotonHerramienta>
        <BotonHerramienta etiqueta="Ajustar a la vista" onClick={() => void fitView({ padding: 0.2, maxZoom: 1.2, duration: 300 })}>
          <Icono nombre="ajustar" />
        </BotonHerramienta>
        <Separador />
        {soloLectura ? null : (
          <BotonHerramienta etiqueta="Ordenar el diagrama" pista="Ordenar automáticamente (se deshace con Ctrl+Z)" onClick={onOrdenar} deshabilitado={!hayVarios || ordenando}>
            <Icono nombre={ordenando ? "girando" : "ordenar"} className={`h-4 w-4 ${ordenando ? "animate-spin" : ""}`} />
          </BotonHerramienta>
        )}
        <BotonHerramienta etiqueta="Minimapa" pista={minimapa ? "Ocultar el minimapa" : "Mostrar el minimapa"} aria-pressed={minimapa} activo={minimapa} onClick={() => alternar("minimapa")}>
          <Icono nombre="mapa" />
        </BotonHerramienta>
        {soloLectura ? null : (
          <Popover.Root open={guia} onOpenChange={setGuia}>
            <Popover.Trigger asChild>
              <BotonHerramienta etiqueta="Guía de uso" activo={guia}>
                <Icono nombre="ayuda" />
              </BotonHerramienta>
            </Popover.Trigger>
            <Popover.Portal>
              <Popover.Content
                side="top"
                align="end"
                sideOffset={12}
                collisionPadding={12}
                aria-label="Guía de uso del diagramador"
                className="flotante z-40 max-h-[min(640px,calc(100vh-120px))] w-[400px] overflow-y-auto rounded-xl border border-linea bg-superficie p-5 shadow-suave focus:outline-none"
              >
                <Guia
                  onRecorrido={() => {
                    setGuia(false);
                    window.dispatchEvent(new CustomEvent(EVENTO_RECORRIDO));
                  }}
                />
              </Popover.Content>
            </Popover.Portal>
          </Popover.Root>
        )}
      </div>
    </div>
  );
}

const PASOS: [string, string][] = [
  ["Agregar", "En la barra inferior, un clic en una figura la agrega; su flecha muestra las variantes. También puedes arrastrarlas al lienzo, o hacer doble clic en un espacio vacío para elegir qué crear ahí."],
  ["Encadenar", "Con un elemento seleccionado, lo que agregues se conecta a él. Selecciona una entidad y presiona A varias veces para sumarle atributos."],
  ["Flechas", "Pasa el cursor sobre una entidad o relación. Un clic en una de sus flechas crea la figura siguiente en esa dirección; si te detienes en ella, eliges qué crear."],
  ["Conectar", "Arrastra desde una flecha o una cruz del borde hasta otra figura. La línea llega a la cruz donde la sueltes o, si la sueltas sobre la figura, a la más cercana. En un espacio vacío, eliges qué crear conectado."],
  ["Anclar", "Selecciona una línea y arrastra uno de sus extremos a otra cruz de la misma figura."],
  ["Tamaño", "Selecciona una figura y arrastra uno de sus ocho puntos. Si el nombre no cabe, la figura crece sola."],
  ["Renombrar", "Doble clic sobre el elemento, o Enter con el elemento seleccionado."],
  ["Cardinalidad", "Selecciona la relación o una de sus líneas y elige participación (parcial o total) y cardinalidad (1 o N) en el panel de propiedades."],
  ["Moverse", "Arrastra el fondo para desplazarte y usa la rueda para acercar o alejar. Mayús + arrastrar selecciona varios elementos."],
  ["Revisar", "Abajo a la izquierda se cuentan las observaciones de notación, como una entidad sin clave o un nombre repetido. No impiden guardar."],
];

function Guia({ onRecorrido }: { onRecorrido: () => void }) {
  return (
    <>
      <div className="mb-4 flex items-baseline justify-between gap-3">
        <h2 className="font-serif text-[19px] font-normal tracking-[-0.01em]">Cómo construir tu diagrama</h2>
        <button type="button" onClick={onRecorrido} className="shrink-0 text-[12.5px] font-medium text-acento hover:underline">
          Ver el recorrido
        </button>
      </div>
      <dl className="flex flex-col gap-2.5 text-[12.5px] leading-snug">
        {PASOS.map(([t, d]) => (
          <div key={t} className="grid grid-cols-[92px_1fr] gap-2">
            <dt className="font-medium text-tinta">{t}</dt>
            <dd className="m-0 text-tinta-2">{d}</dd>
          </div>
        ))}
      </dl>
      <div className="mt-4 border-t border-linea pt-3">
        <h3 className="mb-2 text-[12px] font-medium text-tinta-3">Atajos de teclado</h3>
        <ul className="grid grid-cols-2 gap-x-4 gap-y-1.5 text-[12.5px] text-tinta-2">
          {[...ATAJOS_FIGURAS_SIMPLES, ...ATAJOS_EDICION].map(({ tecla, accion }) => (
            <li key={tecla} className="flex items-center gap-2">
              <kbd className="min-w-[40px] rounded border border-linea bg-superficie-2 px-1.5 text-center font-mono text-[11px] leading-5 text-tinta">{tecla}</kbd>
              {accion}
            </li>
          ))}
        </ul>
      </div>
    </>
  );
}

/** Abajo a la izquierda del lienzo: observaciones de notación y cuántos elementos hay. */
export function EstadoNotacion({ observaciones, onIrA }: { observaciones: readonly Observacion[]; onIrA: (ids: string[]) => void }) {
  const cuenta = useDiagrama(
    useShallow((s) => ({
      entidades: s.nodos.filter((n) => n.type === "entidad").length,
      relaciones: s.nodos.filter((n) => n.type === "relacion").length,
      atributos: s.nodos.filter((n) => n.type === "atributo").length,
    })),
  );

  return (
    <div data-recorrido="estado" className="nodrag nopan absolute bottom-4 left-4 z-10 flex flex-wrap items-center gap-2.5 text-[12.5px]">
      <Observaciones observaciones={observaciones} onIrA={onIrA} />
      <span className="rounded-md bg-lienzo/85 px-1 tabular-nums text-tinta-2">
        {plural(cuenta.entidades, "entidad", "entidades")} · {plural(cuenta.relaciones, "relación", "relaciones")} · {plural(cuenta.atributos, "atributo", "atributos")}
      </span>
    </div>
  );
}

const TEXTO_GUARDADO: Record<EstadoGuardado, string> = {
  guardado: "Guardado",
  pendiente: "Cambios sin guardar",
  guardando: "Guardando…",
  error: "No se pudo guardar · Reintentar",
};

/**
 * HU-09. El guardado es automático; el indicador permite forzarlo o reintentar.
 * El ícono cambia con una transición: nube (pendiente), giro (guardando),
 * check que aparece con un pequeño resorte (guardado) o aviso (error).
 * Cada vista lo muestra en su cabecera, junto al título.
 */
export function EstadoDelGuardado({ estado, onGuardar }: IndicadorGuardado) {
  const color = estado === "error" ? "text-error hover:bg-error-suave" : estado === "guardado" ? "text-tinta-3" : "text-tinta-2 hover:bg-superficie-2 hover:text-tinta";
  const icono: NombreIcono = estado === "error" ? "aviso" : estado === "guardado" ? "check" : estado === "guardando" ? "girando" : "nube";
  return (
    <Pista texto={estado === "guardado" ? "Tus cambios se guardan solos" : "Guardar ahora"} atajo={estado === "guardado" ? undefined : "Ctrl+S"}>
      <button
        type="button"
        onClick={onGuardar}
        disabled={estado === "guardado" || estado === "guardando"}
        aria-live="polite"
        className={`relative -ml-1.5 inline-flex h-7 shrink-0 items-center gap-1.5 overflow-hidden whitespace-nowrap rounded-md px-1.5 text-[12.5px] transition-colors disabled:cursor-default disabled:hover:bg-transparent ${color}`}
      >
        <AnimatePresence mode="popLayout" initial={false}>
          <m.span
            key={icono}
            initial={{ scale: 0.4, opacity: 0, rotate: estado === "guardado" ? -30 : 0 }}
            animate={{ scale: 1, opacity: 1, rotate: 0 }}
            exit={{ scale: 0.4, opacity: 0 }}
            transition={RESORTE.firme}
            className="grid place-items-center"
          >
            <Icono nombre={icono} className={`h-3.5 w-3.5 ${estado === "guardando" ? "animate-spin" : ""} ${estado === "guardado" ? "text-ok" : ""}`} />
          </m.span>
        </AnimatePresence>
        <AnimatePresence mode="popLayout" initial={false}>
          <m.span key={estado} initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -6 }} transition={transicion("rapida")} className="whitespace-nowrap">
            {TEXTO_GUARDADO[estado]}
          </m.span>
        </AnimatePresence>
      </button>
    </Pista>
  );
}

/**
 * HU-08. Contador de observaciones de notación y su lista. Elegir una
 * observación selecciona los elementos involucrados y los muestra.
 */
function Observaciones({ observaciones, onIrA }: { observaciones: readonly Observacion[]; onIrA: (ids: string[]) => void }) {
  const [abierto, setAbierto] = useState(false);
  const hay = observaciones.length > 0;

  useEffect(() => {
    if (!hay) setAbierto(false);
  }, [hay]);

  const pastilla = "inline-flex h-8 items-center gap-1.5 rounded-full border bg-superficie px-3 font-medium shadow-hoja";

  if (!hay) {
    return (
      <span className={`${pastilla} border-linea text-ok`}>
        <Icono nombre="check" className="h-3.5 w-3.5" />
        Sin observaciones
      </span>
    );
  }

  return (
    <Popover.Root open={abierto} onOpenChange={setAbierto}>
      <Popover.Trigger asChild>
        <button type="button" className={`${pastilla} border-aviso/30 text-aviso transition-colors hover:bg-aviso-suave data-[state=open]:bg-aviso-suave`}>
          <Icono nombre="aviso" className="h-3.5 w-3.5" />
          {plural(observaciones.length, "observación", "observaciones")}
        </button>
      </Popover.Trigger>
      <Popover.Portal>
        <Popover.Content
          side="top"
          align="start"
          sideOffset={8}
          collisionPadding={12}
          aria-label="Observaciones de notación"
          onOpenAutoFocus={(e) => e.preventDefault()}
          className="flotante z-40 flex max-h-[320px] w-[380px] flex-col overflow-hidden rounded-xl border border-linea bg-superficie shadow-suave focus:outline-none"
        >
          <header className="border-b border-linea px-4 py-2.5">
            <h2 className="text-[12.5px] font-medium text-tinta-2">Observaciones de notación</h2>
            <p className="mt-0.5 text-[12px] text-tinta-3">No impiden guardar. Elige una para ver dónde está.</p>
          </header>
          <ul className="overflow-y-auto py-1">
            {observaciones.map((o, i) => (
              <li key={`${o.codigo}-${o.elementos.join()}-${i}`}>
                <button
                  type="button"
                  onClick={() => onIrA(o.elementos)}
                  className="flex w-full items-start gap-2.5 px-4 py-2 text-left text-[12.5px] leading-snug text-tinta transition-colors hover:bg-superficie-2 focus-visible:bg-superficie-2 focus-visible:outline-none"
                >
                  <Icono nombre="aviso" className="mt-[1px] h-3.5 w-3.5 text-aviso" />
                  <span>{o.mensaje}</span>
                </button>
              </li>
            ))}
          </ul>
        </Popover.Content>
      </Popover.Portal>
    </Popover.Root>
  );
}
