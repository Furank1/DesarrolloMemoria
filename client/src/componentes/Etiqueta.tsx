import type { ReactNode } from "react";

/** Etiqueta breve de estado: publicado, borrador, activa… */
export function Etiqueta({ tono = "neutro", children }: { tono?: "ok" | "aviso" | "neutro"; children: ReactNode }) {
  const estilos = {
    ok: "bg-ok-suave text-ok",
    aviso: "bg-aviso-suave text-aviso",
    neutro: "bg-superficie-3 text-tinta-2",
  }[tono];
  return <span className={`inline-block whitespace-nowrap rounded-full px-2.5 py-0.5 text-xs font-semibold ${estilos}`}>{children}</span>;
}
