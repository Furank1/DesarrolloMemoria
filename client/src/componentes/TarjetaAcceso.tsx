import type { ReactNode } from "react";
import { Marca } from "./Marca";

/** Contenedor común de las vistas de acceso: registro, inicio de sesión y recuperación. */
export function TarjetaAcceso({ titulo, bajada, children, pie }: { titulo: string; bajada?: ReactNode; children: ReactNode; pie?: ReactNode }) {
  return (
    <main className="flex min-h-full items-center justify-center px-5 py-10">
      <div className="w-full max-w-[400px] rounded-lg border border-linea bg-superficie p-8 shadow-suave">
        <Marca className="mb-6" />
        <h1 className="mb-1 text-xl font-semibold tracking-tight">{titulo}</h1>
        {bajada ? <p className="mb-5 text-tinta-2">{bajada}</p> : <div className="mb-5" />}
        {children}
        {pie ? <div className="mt-4 text-center text-[13px] text-tinta-2">{pie}</div> : null}
      </div>
    </main>
  );
}
