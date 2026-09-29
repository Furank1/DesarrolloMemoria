import type { Transition } from "motion/react";

/*
 * Sistema de movimiento. Pocas duraciones, una curva y dos resortes, usados en
 * toda la plataforma para que las animaciones se sientan de una misma mano.
 * Los valores se repiten como variables CSS en estilos.css (--dur-*, --curva)
 * para las animaciones que se resuelven solo con CSS.
 */

export const DURACION = {
  rapida: 0.14,
  normal: 0.24,
  lenta: 0.4,
} as const;

/** Salida rápida y llegada suave: los elementos parecen asentarse. */
export const CURVA = [0.2, 0.7, 0.2, 1] as const;

export const RESORTE = {
  /** Para entradas y elementos grandes: se asienta sin rebotar de más. */
  suave: { type: "spring", stiffness: 260, damping: 30, mass: 1 },
  /** Para respuestas al puntero: rápido y firme. */
  firme: { type: "spring", stiffness: 520, damping: 38, mass: 0.8 },
} as const satisfies Record<string, Transition>;

export const transicion = (duracion: keyof typeof DURACION = "normal", retraso = 0): Transition => ({
  duration: DURACION[duracion],
  ease: CURVA,
  delay: retraso,
});

/** Entrada estándar de un bloque: aparece y sube 6 px. */
export const ENTRADA = {
  initial: { opacity: 0, y: 6 },
  animate: { opacity: 1, y: 0 },
  exit: { opacity: 0, y: -4 },
} as const;
