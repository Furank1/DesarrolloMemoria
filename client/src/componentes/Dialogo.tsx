import { Dialog } from "radix-ui";
import type { ReactNode } from "react";

/**
 * Ventana modal. Radix se encarga del foco (lo atrapa dentro y lo devuelve al
 * cerrar), de Escape, del clic fuera y de ocultar el resto de la página a los
 * lectores de pantalla. Se monta abierta: la vista la muestra u oculta
 * renderizándola o no, como antes.
 */
export function Dialogo({
  titulo,
  children,
  acciones,
  onCerrar,
}: {
  titulo: string;
  children: ReactNode;
  /** Sin acciones (por ejemplo, mientras algo está en curso) no se reserva su espacio. */
  acciones: ReactNode;
  onCerrar: () => void;
}) {
  return (
    <Dialog.Root open onOpenChange={(abierto) => !abierto && onCerrar()}>
      <Dialog.Portal>
        <Dialog.Overlay className="velo fixed inset-0 z-50 bg-velo backdrop-blur-[2px]" />
        <div className="pointer-events-none fixed inset-0 z-50 flex items-center justify-center px-5">
          <Dialog.Content
            aria-describedby={undefined}
            className="emerger pointer-events-auto w-full max-w-[480px] rounded-xl border border-linea bg-superficie p-7 shadow-[var(--sombra-dialogo)] focus:outline-none"
          >
            <Dialog.Title className="mb-3 text-[22px] font-semibold leading-tight tracking-[-0.01em] text-tinta">{titulo}</Dialog.Title>
            <div className="text-[14px] leading-relaxed text-tinta-2">{children}</div>
            {acciones ? <div className="mt-6 flex justify-end gap-2.5">{acciones}</div> : null}
          </Dialog.Content>
        </div>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
