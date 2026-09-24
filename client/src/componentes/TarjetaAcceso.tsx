import type { ReactNode } from "react";
import { Marca } from "./Marca";

/**
 * Contenedor común de las vistas de acceso: registro, inicio de sesión y
 * recuperación. Tarjeta de vidrio sobre un fondo con la notación de Chen
 * (las capas del fondo están en estilos.css, bajo .fondo-acceso).
 */
export function TarjetaAcceso({ titulo, bajada, children, pie }: { titulo: string; bajada?: ReactNode; children?: ReactNode; pie?: ReactNode }) {
  return (
    <main className="fondo-acceso flex min-h-full flex-col items-center justify-center px-5 py-10">
      <div aria-hidden="true" className="fondo-acceso__patron" />

      <div className="relative w-full max-w-[400px] rounded-2xl border border-white/80 bg-white/25 p-8 shadow-[0_1px_0_rgba(255,255,255,0.8)_inset,0_24px_60px_-20px_rgba(23,26,32,0.28),0_2px_6px_rgba(23,26,32,0.05)] backdrop-blur-[3px]">
        <Marca className="mb-7" />
        <h1 className="mb-1 text-[22px] font-semibold tracking-tight">{titulo}</h1>
        {bajada ? <p className="mb-6 text-tinta-2">{bajada}</p> : <div className="mb-6" />}
        {children}
        {pie ? <div className="mt-5 border-t border-white/70 pt-4 text-center text-[13px] text-tinta-2">{pie}</div> : null}
      </div>

      <p className="mt-6 rounded-full bg-white/50 px-3 py-1 text-center text-xs text-tinta-2 backdrop-blur-sm">Modelado de diagramas entidad-relación con retroalimentación por IA</p>
    </main>
  );
}
