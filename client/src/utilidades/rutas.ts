import type { Rol } from "@der/shared";

/** Adónde va cada rol después de entrar (HU-02: dirige a la vista de su rol). */
export function inicioDe(rol: Rol): string {
  return rol === "docente" ? "/docente" : "/estudiante";
}
