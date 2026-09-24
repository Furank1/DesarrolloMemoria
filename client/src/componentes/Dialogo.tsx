import { useEffect, useId, type ReactNode } from "react";

/**
 * Ventana modal sencilla. No usa <dialog>.showModal() porque jsdom no lo
 * implementa y las pruebas no podrían abrirla.
 */
export function Dialogo({
  titulo,
  children,
  acciones,
  onCerrar,
}: {
  titulo: string;
  children: ReactNode;
  acciones: ReactNode;
  onCerrar: () => void;
}) {
  const idTitulo = useId();

  useEffect(() => {
    function alPresionar(e: KeyboardEvent) {
      if (e.key === "Escape") onCerrar();
    }
    document.addEventListener("keydown", alPresionar);
    return () => document.removeEventListener("keydown", alPresionar);
  }, [onCerrar]);

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-tinta/30 px-5" onMouseDown={(e) => e.target === e.currentTarget && onCerrar()}>
      <div role="dialog" aria-modal="true" aria-labelledby={idTitulo} className="w-full max-w-[460px] rounded-lg border border-linea bg-superficie p-6 shadow-suave">
        <h2 id={idTitulo} className="mb-3 text-[16px] font-semibold">
          {titulo}
        </h2>
        <div className="text-[13.5px] text-tinta-2">{children}</div>
        <div className="mt-5 flex justify-end gap-2.5">{acciones}</div>
      </div>
    </div>
  );
}
