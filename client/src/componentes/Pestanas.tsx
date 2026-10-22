import { m } from "motion/react";
import { Tabs } from "radix-ui";
import type { ReactNode } from "react";
import { RESORTE } from "../movimiento";

export interface Pestana<T extends string> {
  valor: T;
  texto: string;
  /** Cantidad junto al texto (por ejemplo, integrantes); se omite si no se indica. */
  cuenta?: number;
}

/**
 * Pestañas de una vista que tiene varias partes largas. Radix se encarga del
 * teclado (flechas, Inicio y Fin) y de los roles de accesibilidad; la marca
 * bajo la pestaña activa se desliza al cambiar, como la del menú. Solo se
 * monta el panel activo, así cada parte carga sus datos al mostrarse.
 *
 * La línea inferior es una sombra interior y no un borde: la lista desplaza en
 * horizontal (pantallas angostas), y con overflow-x el navegador también
 * recorta en vertical, así que una marca que bajara un píxel bajo el borde
 * hacía aparecer una barra de desplazamiento vertical junto a las pestañas.
 */
export function Pestanas<T extends string>({
  etiqueta,
  pestanas,
  valor,
  onCambio,
  children,
}: {
  etiqueta: string;
  pestanas: Pestana<T>[];
  valor: T;
  onCambio: (valor: T) => void;
  children: ReactNode;
}) {
  return (
    <Tabs.Root value={valor} onValueChange={(v) => onCambio(v as T)}>
      <Tabs.List aria-label={etiqueta} className="mb-6 flex gap-1 overflow-x-auto shadow-[inset_0_-1px_0_var(--color-linea)]">
        {pestanas.map((p) => (
          <Tabs.Trigger
            key={p.valor}
            value={p.valor}
            className="relative inline-flex h-10 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-t-md px-3 text-[14px] text-tinta-2 outline-none transition-colors hover:text-tinta focus-visible:ring-[3px] focus-visible:ring-acento-suave data-[state=active]:font-medium data-[state=active]:text-tinta"
          >
            {p.texto}
            {p.cuenta !== undefined ? <span className="font-normal tabular-nums text-tinta-3">{p.cuenta}</span> : null}
            {p.valor === valor ? <m.span layoutId="pestana-activa" transition={RESORTE.suave} aria-hidden="true" className="absolute inset-x-2 bottom-0 h-0.5 rounded-full bg-acento" /> : null}
          </Tabs.Trigger>
        ))}
      </Tabs.List>
      {children}
    </Tabs.Root>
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
