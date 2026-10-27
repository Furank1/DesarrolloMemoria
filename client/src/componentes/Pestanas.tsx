import { m } from "motion/react";
import { Tabs } from "radix-ui";
import type { ReactNode } from "react";
import { RESORTE } from "../movimiento";

export interface Pestana<T extends string> {
  valor: T;
  texto: string;
}

/** Clases de un control de segmentos: el contenedor y cada opción, activa o no. */
export const claseSegmentos = "inline-flex shrink-0 rounded-md border border-linea bg-superficie-2 p-[3px]";
export const claseSegmento =
  "relative rounded-[7px] px-3 py-[5px] text-[14px] font-[550] text-tinta-2 outline-none transition-colors hover:text-tinta focus-visible:ring-[3px] focus-visible:ring-acento-suave data-[state=active]:text-tinta data-[state=checked]:text-tinta";

/** El fondo de la opción activa, que se desliza al cambiar. */
export function FondoSegmento({ id }: { id: string }) {
  return <m.span layoutId={id} transition={RESORTE.suave} aria-hidden="true" className="absolute inset-0 -z-[1] rounded-[7px] bg-superficie shadow-[0_1px_2px_rgb(28_31_42/0.08)]" />;
}

/**
 * Pestañas de una vista que tiene varias partes largas. La raíz envuelve la
 * vista entera para que la lista (`ListaPestanas`) pueda ir en el encabezado,
 * lejos de los paneles. Radix se encarga del teclado (flechas, Inicio y Fin) y
 * de los roles de accesibilidad. Solo se monta el panel activo, así cada parte
 * carga sus datos al mostrarse.
 */
export function Pestanas<T extends string>({ valor, onCambio, children }: { valor: T; onCambio: (valor: T) => void; children: ReactNode }) {
  return (
    <Tabs.Root value={valor} onValueChange={(v) => onCambio(v as T)}>
      {children}
    </Tabs.Root>
  );
}

/** Las pestañas como un control de segmentos. */
export function ListaPestanas<T extends string>({ etiqueta, pestanas, valor }: { etiqueta: string; pestanas: Pestana<T>[]; valor: T }) {
  return (
    <Tabs.List aria-label={etiqueta} className={`${claseSegmentos} isolate`}>
      {pestanas.map((p) => (
        <Tabs.Trigger key={p.valor} value={p.valor} className={claseSegmento}>
          {p.texto}
          {p.valor === valor ? <FondoSegmento id="pestana-activa" /> : null}
        </Tabs.Trigger>
      ))}
    </Tabs.List>
  );
}

/** Contenido de una pestaña. */
export function PanelPestana({ valor, children }: { valor: string; children: ReactNode }) {
  return (
    <Tabs.Content value={valor} className="outline-none">
      {children}
    </Tabs.Content>
  );
}
