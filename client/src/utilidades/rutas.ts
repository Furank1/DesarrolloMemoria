import type { Rol } from "@der/shared";
import { useEffect } from "react";
import { useLocation, useNavigate } from "react-router-dom";

/** Adónde va cada rol después de entrar (HU-02: dirige a la vista de su rol). */
export function inicioDe(rol: Rol): string {
  return rol === "docente" ? "/docente" : "/estudiante";
}

/**
 * Abre el diálogo de creación de una vista cuando se llega con la marca
 * `crear` (por ejemplo, desde el inicio: "Nuevo diagrama").
 * La marca se borra del historial para que volver atrás no lo reabra.
 */
export function useCrearDesdeRuta(abrir: () => void) {
  const ubicacion = useLocation();
  const navegar = useNavigate();
  useEffect(() => {
    if ((ubicacion.state as { crear?: boolean } | null)?.crear) {
      abrir();
      navegar(ubicacion.pathname, { replace: true, state: null });
    }
  }, [ubicacion, navegar, abrir]);
}
