import { useReactFlow, useViewport } from "@xyflow/react";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { useShallow } from "zustand/shallow";
import { useDiagrama } from "./contexto";
import { Icono } from "./Iconos";
import type { AristaDER, NodoDER } from "./modelo";

function BotonHerramienta({ etiqueta, onClick, children, activo }: { etiqueta: string; onClick: () => void; children: ReactNode; activo?: boolean }) {
  return (
    <button
      type="button"
      aria-label={etiqueta}
      title={etiqueta}
      aria-expanded={activo}
      onClick={onClick}
      className={`inline-flex h-8 items-center gap-1.5 rounded-md px-2 text-[12.5px] font-medium transition ${
        activo ? "bg-acento-suave text-acento" : "text-tinta-2 hover:bg-superficie-2 hover:text-tinta"
      }`}
    >
      {children}
    </button>
  );
}

/** Barra superior: título, zoom y guía de uso. Deshacer y rehacer llegan con HU-07. */
export function BarraHerramientas({ titulo }: { titulo?: ReactNode }) {
  const { zoomIn, zoomOut, zoomTo, fitView } = useReactFlow<NodoDER, AristaDER>();
  const { zoom } = useViewport();
  const [guia, setGuia] = useState(false);

  return (
    <div className="relative flex h-12 shrink-0 items-center gap-1 border-b border-linea bg-superficie px-3">
      <div className="min-w-0 flex-1 truncate text-[13.5px] font-semibold text-tinta">{titulo}</div>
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
];

const ATAJOS: [string, string][] = [
  ["E", "Entidad"],
  ["R", "Relación"],
  ["A", "Atributo"],
  ["K", "Atributo clave"],
  ["Enter", "Renombrar"],
  ["Supr", "Eliminar"],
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

/** Barra inferior: cuántos elementos hay y una pista según lo que se esté haciendo. */
export function BarraEstado() {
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
    <div className="flex h-9 shrink-0 items-center gap-4 border-t border-linea bg-superficie px-4 text-[12px]">
      <span className="tabular-nums text-tinta-2">
        {plural(cuenta.entidades, "entidad", "entidades")} · {plural(cuenta.relaciones, "relación", "relaciones")} · {plural(cuenta.atributos, "atributo", "atributos")}
      </span>
      <span className="min-w-0 flex-1 truncate text-right text-tinta-3">{pista}</span>
    </div>
  );
}
