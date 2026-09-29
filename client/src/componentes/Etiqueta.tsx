import type { ReactNode } from "react";

/** Etiqueta breve de estado: publicado, borrador, activa… */
export function Etiqueta({ tono = "neutro", children }: { tono?: "ok" | "aviso" | "neutro"; children: ReactNode }) {
  const estilos = {
    ok: "bg-ok-suave text-ok",
    aviso: "bg-aviso-suave text-aviso",
    neutro: "bg-superficie-2 text-tinta-2",
  }[tono];
  const punto = { ok: "bg-ok", aviso: "bg-aviso", neutro: "bg-tinta-3" }[tono];
  return (
    <span className={`inline-flex items-center gap-1.5 whitespace-nowrap rounded-full px-2.5 py-[3px] text-[12px] font-medium ${estilos}`}>
      <span className={`h-1.5 w-1.5 rounded-full ${punto}`} aria-hidden="true" />
      {children}
    </span>
  );
}
