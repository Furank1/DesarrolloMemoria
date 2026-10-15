import { useEffect } from "react";
import { varianteDeTecla } from "./atajos";
import { useAlmacen } from "./contexto";
import type { Variante } from "./modelo";

function escribiendo(objetivo: EventTarget | null): boolean {
  const el = objetivo as HTMLElement | null;
  return !!el?.closest?.("input, textarea, select, [contenteditable='true']");
}

/**
 * Atajos de teclado: los de ATAJOS_FIGURAS y ATAJOS_EDICION, más Ctrl+Mayús+Z
 * para rehacer y F2 para renombrar. No actúan mientras se escribe en un
 * campo, salvo Ctrl+S, ni en un diagramador de solo lectura (`activos`).
 */
export function useAtajos(agregar: (v: Variante) => void, cerrarMenu: () => void, menuAbierto: boolean, guardar?: () => void, activos = true) {
  const almacen = useAlmacen();
  useEffect(() => {
    if (!activos) return;
    function alPresionar(e: KeyboardEvent) {
      if (e.defaultPrevented) return;
      if ((e.ctrlKey || e.metaKey) && !e.altKey) {
        const tecla = e.key.toLowerCase();
        if (tecla === "s") {
          // Siempre se intercepta: el guardado del navegador descargaría la página.
          e.preventDefault();
          guardar?.();
          return;
        }
        if (escribiendo(e.target)) return;
        if (tecla === "z" && !e.shiftKey) {
          e.preventDefault();
          almacen.getState().deshacer();
        } else if (tecla === "y" || (tecla === "z" && e.shiftKey)) {
          e.preventDefault();
          almacen.getState().rehacer();
        }
        return;
      }
      if (e.ctrlKey || e.metaKey || e.altKey || escribiendo(e.target)) return;
      const s = almacen.getState();
      if (e.key === "Escape") {
        if (menuAbierto) cerrarMenu();
        else s.seleccionar([]);
        return;
      }
      if (e.key === "Enter" || e.key === "F2") {
        // Enter sobre un botón lo activa; solo renombra si el foco está en el lienzo o en ninguna parte.
        if ((e.target as HTMLElement).closest?.("button, a")) return;
        const sel = s.nodos.filter((n) => n.selected);
        const unico = sel.length === 1 ? sel[0] : undefined;
        if (unico) {
          e.preventDefault();
          s.editar(unico.id);
        }
        return;
      }
      const variante = e.key.length === 1 ? varianteDeTecla(e.key, e.shiftKey) : undefined;
      if (variante) {
        e.preventDefault();
        agregar(variante);
      }
    }
    document.addEventListener("keydown", alPresionar);
    return () => document.removeEventListener("keydown", alPresionar);
  }, [almacen, agregar, cerrarMenu, menuAbierto, guardar, activos]);
}
