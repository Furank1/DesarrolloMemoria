import { useReactFlow, useViewport } from "@xyflow/react";
import { Popover } from "radix-ui";
import { forwardRef, useEffect, useState, type ButtonHTMLAttributes, type ReactNode } from "react";
import { useShallow } from "zustand/shallow";
import type { Observacion } from "@der/shared";
import { AnimatePresence, m } from "motion/react";
import { Pista } from "../componentes/Pista";
import { RESORTE, transicion } from "../movimiento";
import { usePreferenciasLienzo } from "../estado/preferenciasLienzo";
import { useDiagrama } from "./contexto";
import { Icono, type NombreIcono } from "./Iconos";
import type { AristaDER, NodoDER } from "./modelo";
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
};

/** Botón de la barra con su pista flotante. Reenvía la referencia para usarse como disparador de Radix. */
export const BotonHerramienta = forwardRef<HTMLButtonElement, PropsBoton>(function BotonHerramienta(
  { etiqueta, pista, atajo, onClick, children, activo, deshabilitado, className = "", ...resto },
  ref,
) {
  return (
    <Pista texto={pista ?? etiqueta} atajo={atajo}>
      <button
        ref={ref}
        type="button"
        aria-label={etiqueta}
        disabled={deshabilitado}
        onClick={onClick}
        {...resto}
        className={`inline-flex h-8 items-center gap-1.5 rounded-md px-2 text-[12.5px] font-medium transition disabled:cursor-default disabled:opacity-35 disabled:hover:bg-transparent ${
          activo ? "bg-acento-suave text-acento" : "text-tinta-2 hover:bg-superficie-2 hover:text-tinta"
        } ${className}`}
      >
        {children}
      </button>
    </Pista>
  );
});

/** Evento para abrir la guía desde fuera de la barra (la paleta de comandos, el recorrido). */
export const EVENTO_GUIA = "der:guia";
/** Evento para iniciar el recorrido guiado (desde la guía o la paleta de comandos). */
export const EVENTO_RECORRIDO = "der:recorrido";

/** Guardado automático (HU-09): qué mostrar y cómo forzarlo. */
export interface IndicadorGuardado {
  estado: EstadoGuardado;
  onGuardar: () => void;
}

/** Barra superior: título, estado del guardado, deshacer y rehacer, zoom y guía de uso. */
export function BarraHerramientas({
  titulo,
  guardado,
  onOrdenar,
  ordenando,
  acciones,
}: {
  titulo?: ReactNode;
  guardado?: IndicadorGuardado;
  onOrdenar?: () => void;
  ordenando?: boolean;
  /** Acciones propias de la vista, al final de la barra (por ejemplo, pedir retroalimentación). */
  acciones?: ReactNode;
}) {
  const { zoomIn, zoomOut, zoomTo, fitView } = useReactFlow<NodoDER, AristaDER>();
  const { zoom } = useViewport();
  const [guia, setGuia] = useState(false);
  useEffect(() => {
    const abrir = () => setGuia(true);
    window.addEventListener(EVENTO_GUIA, abrir);
    return () => window.removeEventListener(EVENTO_GUIA, abrir);
  }, []);
  const puedeDeshacer = useDiagrama((s) => s.pasado.length > 0);
  const puedeRehacer = useDiagrama((s) => s.futuro.length > 0);
  const deshacer = useDiagrama((s) => s.deshacer);
  const rehacer = useDiagrama((s) => s.rehacer);
  const hayVarios = useDiagrama((s) => s.nodos.length > 1);
  const minimapa = usePreferenciasLienzo((s) => s.minimapa);
  const trazoMano = usePreferenciasLienzo((s) => s.trazoMano);
  const alternar = usePreferenciasLienzo((s) => s.alternar);

  return (
    <div data-recorrido="barra" className="relative flex h-12 shrink-0 items-center gap-1 border-b border-linea bg-superficie px-3.5">
      <div className="min-w-0 flex-1 truncate text-[13.5px] font-semibold text-tinta">{titulo}</div>
      {guardado ? <EstadoDelGuardado {...guardado} /> : null}
      <div className="flex items-center gap-0.5">
        <BotonHerramienta etiqueta="Deshacer (Ctrl+Z)" pista="Deshacer" atajo="Ctrl+Z" onClick={deshacer} deshabilitado={!puedeDeshacer}>
          <Icono nombre="deshacer" />
        </BotonHerramienta>
        <BotonHerramienta etiqueta="Rehacer (Ctrl+Y)" pista="Rehacer" atajo="Ctrl+Y" onClick={rehacer} deshabilitado={!puedeRehacer}>
          <Icono nombre="rehacer" />
        </BotonHerramienta>
      </div>
      <span className="mx-1 h-5 w-px bg-linea" aria-hidden="true" />
      <div className="flex items-center gap-0.5 rounded-md border border-linea p-0.5">
        <BotonHerramienta etiqueta="Alejar" onClick={() => void zoomOut({ duration: 200 })}>
          <Icono nombre="menos" />
        </BotonHerramienta>
        <Pista texto="Volver al 100 %">
          <button
            type="button"
            aria-label={`Zoom ${Math.round(zoom * 100)} %. Volver al 100 %`}
            onClick={() => void zoomTo(1, { duration: 200 })}
            className="h-8 w-[52px] rounded-md font-mono text-[12px] tabular-nums text-tinta-2 transition hover:bg-superficie-2 hover:text-tinta"
          >
            {Math.round(zoom * 100)}%
          </button>
        </Pista>
        <BotonHerramienta etiqueta="Acercar" onClick={() => void zoomIn({ duration: 200 })}>
          <Icono nombre="mas" />
        </BotonHerramienta>
      </div>
      <BotonHerramienta etiqueta="Ajustar a la vista" onClick={() => void fitView({ padding: 0.2, maxZoom: 1.2, duration: 300 })}>
        <Icono nombre="ajustar" />
        Ajustar
      </BotonHerramienta>
      <span className="mx-1 h-5 w-px bg-linea" aria-hidden="true" />
      {onOrdenar ? (
        <BotonHerramienta etiqueta="Ordenar el diagrama" pista="Ordenar automáticamente (se deshace con Ctrl+Z)" onClick={onOrdenar} deshabilitado={!hayVarios || ordenando}>
          <Icono nombre={ordenando ? "girando" : "ordenar"} className={`h-4 w-4 ${ordenando ? "animate-spin" : ""}`} />
          Ordenar
        </BotonHerramienta>
      ) : null}
      <BotonHerramienta etiqueta="Minimapa" pista={minimapa ? "Ocultar el minimapa" : "Mostrar el minimapa"} aria-pressed={minimapa} activo={minimapa} onClick={() => alternar("minimapa")}>
        <Icono nombre="mapa" />
      </BotonHerramienta>
      <BotonHerramienta etiqueta="Trazo a mano" pista={trazoMano ? "Volver al trazo regular" : "Dibujar con trazo a mano"} aria-pressed={trazoMano} activo={trazoMano} onClick={() => alternar("trazoMano")}>
        <Icono nombre="trazo" />
      </BotonHerramienta>
      <span className="mx-1 h-5 w-px bg-linea" aria-hidden="true" />
      <Popover.Root open={guia} onOpenChange={setGuia}>
        <Popover.Trigger asChild>
          <BotonHerramienta etiqueta="Guía de uso" activo={guia}>
            <Icono nombre="ayuda" />
            Guía
          </BotonHerramienta>
        </Popover.Trigger>
        <Popover.Portal>
          <Popover.Content
            align="end"
            sideOffset={8}
            collisionPadding={12}
            aria-label="Guía de uso del diagramador"
            className="flotante z-40 w-[400px] rounded-xl border border-linea bg-superficie p-5 shadow-suave focus:outline-none"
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
      {acciones ? (
        <>
          <span className="mx-1 h-5 w-px bg-linea" aria-hidden="true" />
          {acciones}
        </>
      ) : null}
    </div>
  );
}

const PASOS: [string, string][] = [
  ["Agregar", "Haz clic en un elemento de la paleta o arrástralo al lienzo. Con doble clic en un espacio vacío eliges qué crear ahí."],
  ["Encadenar", "Con un elemento seleccionado, lo que agregues se conecta a él. Selecciona una entidad y presiona A varias veces para sumarle atributos."],
  ["Flechas", "Pasa el cursor sobre una entidad o relación. Un clic en una de sus flechas crea la figura siguiente en esa dirección; si te detienes en ella, eliges qué crear."],
  ["Conectar", "Arrastra desde una flecha o una cruz del borde hasta otra figura. La línea llega a la cruz donde la sueltes o, si la sueltas sobre la figura, a la más cercana. En un espacio vacío, eliges qué crear conectado."],
  ["Anclar", "Selecciona una línea y arrastra uno de sus extremos a otra cruz de la misma figura."],
  ["Tamaño", "Selecciona una figura y arrastra uno de sus ocho puntos. Si el nombre no cabe, la figura crece sola."],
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
          {ATAJOS.map(([k, t]) => (
            <li key={k} className="flex items-center gap-2">
              <kbd className="min-w-[40px] rounded border border-linea bg-superficie-2 px-1.5 text-center font-mono text-[11px] leading-5 text-tinta">{k}</kbd>
              {t}
            </li>
          ))}
        </ul>
      </div>
    </>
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
    ? "Suelta sobre una cruz o un elemento resaltado para conectarlo, o en un espacio vacío para crear uno nuevo."
    : haySeleccion
      ? "Doble clic o Enter para renombrar · Supr para eliminar · lo que agregues se conecta a la selección"
      : "Pasa el cursor por una figura y arrastra desde sus flechas o cruces para conectarla";

  return (
    <div data-recorrido="estado" className="relative flex h-9 shrink-0 items-center gap-4 border-t border-linea bg-fondo/60 px-4 text-[12px]">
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

/**
 * HU-09. El guardado es automático; el indicador permite forzarlo o reintentar.
 * El ícono cambia con una transición: nube (pendiente), giro (guardando),
 * check que aparece con un pequeño resorte (guardado) o aviso (error).
 */
function EstadoDelGuardado({ estado, onGuardar }: IndicadorGuardado) {
  const color = estado === "error" ? "text-error hover:bg-error-suave" : estado === "guardado" ? "text-tinta-3" : "text-tinta-2 hover:bg-superficie-2 hover:text-tinta";
  const icono: NombreIcono = estado === "error" ? "aviso" : estado === "guardado" ? "check" : estado === "guardando" ? "girando" : "nube";
  return (
    <Pista texto={estado === "guardado" ? "Tus cambios se guardan solos" : "Guardar ahora"} atajo={estado === "guardado" ? undefined : "Ctrl+S"}>
      <button
        type="button"
        onClick={onGuardar}
        disabled={estado === "guardado" || estado === "guardando"}
        aria-live="polite"
        className={`mr-1 inline-flex h-8 shrink-0 items-center gap-1.5 overflow-hidden whitespace-nowrap rounded-md px-2 text-[12px] transition-colors disabled:cursor-default disabled:hover:bg-transparent ${color}`}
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

  if (!hay) {
    return (
      <span className="inline-flex items-center gap-1.5 text-ok">
        <Icono nombre="check" className="h-3.5 w-3.5" />
        Sin observaciones
      </span>
    );
  }

  return (
    <Popover.Root open={abierto} onOpenChange={setAbierto}>
      <Popover.Trigger asChild>
        <button type="button" className="-ml-2 inline-flex h-7 items-center gap-1.5 rounded-md px-2 font-medium text-aviso transition hover:bg-aviso-suave">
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
