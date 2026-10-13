import { validarConexion, type Ancla } from "@der/shared";
import { useEffect, useMemo, useRef } from "react";
import { useDiagrama } from "./contexto";
import { Icono, IconoVariante } from "./Iconos";
import { aDocumento, crearNodo, ORDEN_VARIANTES, VARIANTES, type AristaDER, type NodoDER, type Variante } from "./modelo";
import type { Punto } from "./geometria";

/** Aviso breve sobre el lienzo, por ejemplo al rechazar una conexión. Se cierra solo. */
export function AvisoLienzo() {
  const aviso = useDiagrama((s) => s.aviso);
  const cerrar = useDiagrama((s) => s.cerrarAviso);
  useEffect(() => {
    if (!aviso) return;
    const t = setTimeout(cerrar, 5000);
    return () => clearTimeout(t);
  }, [aviso, cerrar]);
  return (
    <div aria-live="polite" className="pointer-events-none absolute inset-x-0 bottom-[84px] z-20 flex justify-center px-4">
      {aviso ? (
        <div key={aviso.id} role="status" className="aparecer pointer-events-auto flex max-w-[520px] items-start gap-2.5 rounded-xl border border-linea bg-superficie px-4 py-3 text-[13px] leading-snug text-tinta shadow-suave">
          <Icono nombre="aviso" className="mt-[1px] h-4 w-4 text-aviso" />
          <span className="flex-1">{aviso.texto}</span>
          <button type="button" onClick={cerrar} aria-label="Cerrar aviso" className="-mr-1 rounded p-0.5 text-tinta-3 hover:text-tinta">
            <Icono nombre="cerrar" className="h-3.5 w-3.5" />
          </button>
        </div>
      ) : null}
    </div>
  );
}

/** Invitación a empezar cuando el lienzo está vacío. */
export function EstadoVacio({ onAgregarEntidad }: { onAgregarEntidad: () => void }) {
  const vacio = useDiagrama((s) => s.nodos.length === 0);
  if (!vacio) return null;
  return (
    <div className="pointer-events-none absolute inset-0 z-[5] flex items-center justify-center p-6">
      <div className="pointer-events-auto flex max-w-[340px] flex-col items-center rounded-xl border border-linea bg-superficie/90 px-8 py-7 text-center shadow-suave backdrop-blur-[3px]">
        <svg viewBox="0 0 150 44" className="mb-4 h-11 w-[150px]" aria-hidden="true">
          <path d="M44 22h20M86 22h20" stroke="var(--color-tinta-3)" strokeWidth="1.3" />
          <rect x="2" y="10" width="42" height="24" rx="1.5" fill="var(--color-entidad-fondo)" stroke="var(--color-entidad)" strokeWidth="1.5" />
          <path d="M75 6l22 16-22 16-22-16z" fill="var(--color-relacion-fondo)" stroke="var(--color-relacion)" strokeWidth="1.5" strokeLinejoin="round" />
          <rect x="106" y="10" width="42" height="24" rx="1.5" fill="var(--color-entidad-fondo)" stroke="var(--color-entidad)" strokeWidth="1.5" />
        </svg>
        <h2 className="font-serif text-[21px] font-normal tracking-[-0.01em] text-tinta">Tu diagrama está vacío</h2>
        <p className="mt-1 text-[13px] leading-snug text-tinta-2">
          Agrega una entidad desde la barra inferior, arrástrala al lienzo o presiona <kbd className="rounded border border-linea bg-superficie-2 px-1 font-mono text-[11px]">E</kbd>.
        </p>
        <button
          type="button"
          onClick={onAgregarEntidad}
          className="mt-5 inline-flex h-9 items-center gap-2 rounded-md border border-pizarra bg-pizarra px-4 text-[13.5px] font-medium text-marfil transition hover:bg-pizarra-hover"
        >
          <Icono nombre="mas" className="h-4 w-4" />
          Agregar entidad
        </button>
      </div>
    </div>
  );
}

export interface MenuAbierto {
  /** Posición en pantalla, relativa al lienzo. */
  pantalla: Punto;
  /** Posición en el diagrama donde se creará el elemento. */
  flujo: Punto;
  /** Elemento desde el que se soltó la conexión, si lo hay. */
  origen: string | null;
  /** Punto del origen desde donde salió la conexión; lo creado queda anclado ahí. */
  anclaOrigen?: Ancla;
}

/** Variantes que se pueden crear conectadas a `origen`, según la notación. */
export function opcionesConectables(origen: string, nodos: readonly NodoDER[], aristas: readonly AristaDER[]): Variante[] {
  return ORDEN_VARIANTES.filter((v) => {
    const prueba = crearNodo(v, "__nuevo__", "x", { x: 0, y: 0 });
    return validarConexion(aDocumento([...nodos, prueba], aristas), origen, prueba.id).ok;
  });
}

/**
 * Menú para crear un elemento en un punto del lienzo. Si viene de soltar una
 * conexión en el vacío, ofrece solo lo que se puede conectar a su origen y lo
 * crea ya conectado.
 */
export function MenuCreacion({ menu, onElegir, onCerrar }: { menu: MenuAbierto; onElegir: (v: Variante) => void; onCerrar: () => void }) {
  const nodos = useDiagrama((s) => s.nodos);
  const aristas = useDiagrama((s) => s.aristas);
  const caja = useRef<HTMLDivElement>(null);

  const opciones = useMemo(() => (menu.origen ? opcionesConectables(menu.origen, nodos, aristas) : ORDEN_VARIANTES), [menu.origen, nodos, aristas]);

  useEffect(() => {
    caja.current?.querySelector<HTMLButtonElement>("button")?.focus();
    function fuera(e: PointerEvent) {
      if (caja.current && !caja.current.contains(e.target as Node)) onCerrar();
    }
    document.addEventListener("pointerdown", fuera);
    return () => document.removeEventListener("pointerdown", fuera);
  }, [onCerrar]);

  function teclado(e: React.KeyboardEvent) {
    const botones = [...(caja.current?.querySelectorAll<HTMLButtonElement>("button") ?? [])];
    const i = botones.indexOf(document.activeElement as HTMLButtonElement);
    if (e.key === "ArrowDown" || e.key === "ArrowUp") {
      e.preventDefault();
      botones[(i + (e.key === "ArrowDown" ? 1 : -1) + botones.length) % botones.length]?.focus();
    } else if (e.key === "Escape") {
      e.preventDefault();
      onCerrar();
    }
    e.stopPropagation();
  }

  const origen = menu.origen ? nodos.find((n) => n.id === menu.origen) : undefined;
  return (
    <div
      ref={caja}
      role="menu"
      aria-label={origen ? `Crear conectado a ${origen.data.nombre}` : "Crear elemento"}
      onKeyDown={teclado}
      className="aparecer absolute z-30 w-[230px] rounded-xl border border-linea bg-superficie p-1.5 shadow-suave"
      style={{ left: menu.pantalla.x, top: menu.pantalla.y }}
    >
      <div className="truncate px-2 pb-1.5 pt-1 text-[12px] font-medium text-tinta-3">
        {origen ? `Conectar a ${origen.data.nombre}` : "Crear aquí"}
      </div>
      {opciones.length ? (
        opciones.map((v) => (
          <button
            key={v}
            type="button"
            role="menuitem"
            onClick={() => onElegir(v)}
            className="flex w-full items-center gap-2.5 rounded-md px-2 py-1.5 text-left text-[13px] text-tinta outline-none transition hover:bg-superficie-2 focus:bg-acento-suave"
          >
            <IconoVariante variante={v} />
            {VARIANTES[v].etiqueta}
          </button>
        ))
      ) : (
        <p className="px-2 py-1.5 text-[12.5px] text-tinta-2">Desde aquí no se puede conectar ningún elemento nuevo.</p>
      )}
    </div>
  );
}
