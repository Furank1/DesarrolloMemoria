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
    <div
      className="velo fixed inset-0 z-50 flex items-center justify-center bg-pizarra/35 px-5 backdrop-blur-[2px]"
      onMouseDown={(e) => e.target === e.currentTarget && onCerrar()}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby={idTitulo}
        className="emerger w-full max-w-[480px] rounded-xl border border-linea bg-superficie p-7 shadow-[0_24px_64px_-24px_rgba(31,30,29,0.45)]"
      >
        <h2 id={idTitulo} className="mb-3 font-serif text-[22px] font-normal leading-tight tracking-[-0.01em] text-tinta">
          {titulo}
        </h2>
        <div className="text-[14px] leading-relaxed text-tinta-2">{children}</div>
        <div className="mt-6 flex justify-end gap-2.5">{acciones}</div>
      </div>
    </div>
  );
}
