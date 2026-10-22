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
      <Tabs.List aria-label={etiqueta} className="mb-6 flex gap-7 overflow-x-auto border-b border-tinta">
        {pestanas.map((p) => (
          <Tabs.Trigger
            key={p.valor}
            value={p.valor}
            className="relative inline-flex h-[42px] shrink-0 items-center gap-1.5 whitespace-nowrap text-[14px] text-tinta-2 outline-none transition-colors hover:text-tinta focus-visible:outline-2 focus-visible:outline-tinta data-[state=active]:font-semibold data-[state=active]:text-tinta"
          >
            {p.texto}
            {p.cuenta !== undefined ? <span className="font-mono text-[12px] font-normal tabular-nums text-tinta-3">{p.cuenta}</span> : null}
            {p.valor === valor ? <m.span layoutId="pestana-activa" transition={RESORTE.suave} aria-hidden="true" className="absolute inset-x-0 bottom-0 h-[3px] bg-tinta" /> : null}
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
