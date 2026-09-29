import { useCallback, type MouseEvent } from "react";
import { flushSync } from "react-dom";
import { useNavigate, type NavigateOptions } from "react-router-dom";

/*
 * Transiciones entre vistas con la View Transitions API del navegador: el
 * título de un diagrama "viaja" desde la fila de la lista hasta el encabezado
 * del editor. Donde el navegador no la soporta, o con movimiento reducido, el
 * cambio ocurre sin más.
 */

type DocumentoConTransiciones = Document & { startViewTransition?: (cambio: () => void) => { finished: Promise<void> } };

let transicionEnCurso = false;

/** Verdadero mientras dura una transición de vista: la vista nueva no suma su propia animación de entrada. */
export function hayTransicionEnCurso(): boolean {
  return transicionEnCurso;
}

export function conTransicion(cambio: () => void): void {
  const doc = document as DocumentoConTransiciones;
  const reducido = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
  if (!doc.startViewTransition || reducido) {
    cambio();
    return;
  }
  transicionEnCurso = true;
  doc
    .startViewTransition(() => flushSync(cambio))
    .finished.finally(() => {
      transicionEnCurso = false;
    });
}

/** Nombre de transición del título de un elemento; el mismo en la lista y en su editor. */
export const nombreTransicionTitulo = (tipo: "diagrama" | "ejercicio", id: number | string) => `titulo-${tipo}-${id}`;

/**
 * Navegar con transición desde un enlace. Solo intercepta el clic principal
 * sin teclas: abrir en otra pestaña sigue funcionando como siempre.
 */
export function useNavegarConTransicion() {
  const navegar = useNavigate();
  return useCallback(
    (e: MouseEvent, destino: string, opciones?: NavigateOptions) => {
      if (e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
      e.preventDefault();
      conTransicion(() => navegar(destino, opciones));
    },
    [navegar],
  );
}
