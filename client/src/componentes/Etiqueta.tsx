import type { ReactNode } from "react";

/**
 * Etiqueta breve de estado: publicado, borrador, activa… Como en toda la
 * plataforma, el estado se lee por la forma de la marca antes que por el
 * color: relleno (logrado), a medias (en curso o pendiente) y vacío (neutro).
 * "destacado" es lo que está en curso y conviene retomar: además va en negrita.
 */
export function Etiqueta({ tono = "neutro", children }: { tono?: "ok" | "aviso" | "neutro" | "destacado"; children: ReactNode }) {
  const marca = { ok: "marca-terminado", aviso: "marca-en-curso", neutro: "", destacado: "marca-en-curso" }[tono];
  return (
    <span className={`inline-flex items-center gap-1.5 whitespace-nowrap text-[12.5px] text-tinta ${tono === "destacado" ? "font-semibold" : ""}`}>
      <span className={`marca ${marca}`} style={{ "--lado": "10px" } as React.CSSProperties} aria-hidden="true" />
      {children}
    </span>
  );
}
