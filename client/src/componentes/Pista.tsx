import { Tooltip } from "radix-ui";
import type { ReactNode } from "react";

/**
 * Pista flotante (tooltip). Reemplaza al atributo title: aparece con una breve
 * espera, también al enfocar con el teclado, y puede mostrar el atajo.
 * Con `contenido` se convierte en una tarjeta más rica (paleta del diagramador).
 */
export function Pista({
  texto,
  atajo,
  contenido,
  lado = "bottom",
  children,
}: {
  texto?: ReactNode;
  atajo?: string;
  contenido?: ReactNode;
  lado?: "top" | "right" | "bottom" | "left";
  children: ReactNode;
}) {
  return (
    <Tooltip.Root>
      <Tooltip.Trigger asChild>{children}</Tooltip.Trigger>
      <Tooltip.Portal>
        <Tooltip.Content
          side={lado}
          sideOffset={contenido ? 10 : 6}
          collisionPadding={8}
          className={
            contenido
              ? "pista z-50 w-[248px] rounded-lg border border-linea bg-superficie p-3.5 text-tinta shadow-suave"
              : "pista z-50 flex items-center gap-2 rounded-md bg-tinta px-2 py-1 text-[12px] font-medium text-fondo shadow-suave"
          }
        >
          {contenido ?? (
            <>
              {texto}
              {atajo ? <kbd className="rounded-[4px] bg-fondo/15 px-1 font-mono text-[11px] leading-4 text-fondo/80">{atajo}</kbd> : null}
            </>
          )}
        </Tooltip.Content>
      </Tooltip.Portal>
    </Tooltip.Root>
  );
}
