import type { ReactNode } from "react";

/**
 * Etiqueta breve de estado: publicado, borrador, activa… El tono "destacado"
 * es la pasada de destacador: lo que está en curso y conviene retomar.
 */
export function Etiqueta({ tono = "neutro", children }: { tono?: "ok" | "aviso" | "neutro" | "destacado"; children: ReactNode }) {
  const estilos = {
    ok: "bg-ok-suave text-ok",
    aviso: "bg-aviso-suave text-aviso",
    neutro: "bg-superficie-2 text-tinta-2",
    destacado: "bg-destacador text-tinta",
  }[tono];
  const punto = { ok: "bg-ok", aviso: "bg-aviso", neutro: "bg-tinta-3", destacado: "bg-tinta" }[tono];
  return (
    <span className={`inline-flex items-center gap-1.5 whitespace-nowrap rounded-[4px] px-2 py-[3px] text-[12px] font-medium ${estilos}`}>
      <span className={`h-1.5 w-1.5 rounded-full ${punto}`} aria-hidden="true" />
      {children}
    </span>
  );
}
