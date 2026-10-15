import { lazy, type ComponentType } from "react";

/*
 * Vistas que se cargan al necesitarlas. Los editores traen el diagramador y
 * React Flow, lo más pesado del cliente; las del docente solo las usa una
 * cuenta. Con esto, quien entra solo descarga el acceso, el inicio y la
 * práctica libre. Al pasar el cursor o enfocar un enlace se precarga su vista,
 * así el cambio se siente inmediato.
 */

type Cargador = () => Promise<{ default: ComponentType }>;

function diferida(cargar: Cargador) {
  let promesa: ReturnType<Cargador> | null = null;
  const precargar = () => (promesa ??= cargar());
  return { Componente: lazy(precargar), precargar };
}

export const grupoEstudiante = diferida(() => import("./vistas/estudiante/GrupoEstudiante").then((m) => ({ default: m.GrupoEstudiante })));
export const resolverEjercicio = diferida(() => import("./vistas/estudiante/ResolverEjercicio").then((m) => ({ default: m.ResolverEjercicio })));
export const editorPractica = diferida(() => import("./vistas/estudiante/EditorPractica").then((m) => ({ default: m.EditorPractica })));
export const editorEjercicio = diferida(() => import("./vistas/docente/EditorEjercicio").then((m) => ({ default: m.EditorEjercicio })));
export const ejerciciosDocente = diferida(() => import("./vistas/docente/Ejercicios").then((m) => ({ default: m.EjerciciosDocente })));
export const gruposDocente = diferida(() => import("./vistas/docente/Grupos").then((m) => ({ default: m.GruposDocente })));
export const grupoDetalle = diferida(() => import("./vistas/docente/GrupoDetalle").then((m) => ({ default: m.GrupoDetalle })));
export const solucionIntegrante = diferida(() => import("./vistas/docente/SolucionIntegrante").then((m) => ({ default: m.SolucionIntegrante })));
export const cuentasDocente = diferida(() => import("./vistas/docente/Cuentas").then((m) => ({ default: m.CuentasDocente })));
export const perfil = diferida(() => import("./vistas/comunes/Perfil").then((m) => ({ default: m.Perfil })));
export const accesoIA = diferida(() => import("./vistas/comunes/AccesoIA").then((m) => ({ default: m.AccesoIA })));

/** Qué vista precargar para cada ruta (por prefijo, de lo más específico a lo más general). */
const PRECARGAS: [RegExp, () => unknown][] = [
  [/^\/estudiante\/practica\/.+/, editorPractica.precargar],
  [/^\/estudiante\/ejercicios\/.+/, resolverEjercicio.precargar],
  [/^\/estudiante\/grupos\/.+/, grupoEstudiante.precargar],
  [/^\/docente\/ejercicios\/.+/, editorEjercicio.precargar],
  [/^\/docente\/ejercicios$/, ejerciciosDocente.precargar],
  [/^\/docente\/grupos\/[^/]+\/soluciones\/.+/, solucionIntegrante.precargar],
  [/^\/docente\/grupos\/.+/, grupoDetalle.precargar],
  [/^\/docente\/grupos$/, gruposDocente.precargar],
  [/^\/docente\/cuentas$/, cuentasDocente.precargar],
  [/^\/perfil$/, perfil.precargar],
  [/^\/acceso-ia$/, accesoIA.precargar],
];

export function precargar(ruta: string): void {
  PRECARGAS.find(([patron]) => patron.test(ruta))?.[1]();
}
