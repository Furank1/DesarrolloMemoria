import type { ReactNode } from "react";

/**
 * Etiqueta breve de estado: publicado, borrador, activa… Un chip redondo con
 * su punto. "acento" marca lo que está en curso y conviene retomar.
 */
export function Etiqueta({ tono = "neutro", children }: { tono?: "ok" | "aviso" | "neutro" | "acento"; children: ReactNode }) {
  const estilos = {
    ok: "border-transparent bg-ok-suave text-ok",
    aviso: "border-transparent bg-aviso-suave text-aviso",
    neutro: "border-linea bg-superficie-2 text-tinta-2",
    acento: "border-transparent bg-acento-suave text-acento-tinta",
  }[tono];
  return (
    <span className={`inline-flex h-6 items-center gap-1.5 whitespace-nowrap rounded-full border px-2.5 text-[13px] font-medium ${estilos}`}>
      <span className="h-1.5 w-1.5 rounded-full bg-current" aria-hidden="true" />
      {children}
    </span>
  );
}
