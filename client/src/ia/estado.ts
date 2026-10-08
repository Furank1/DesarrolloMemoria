import type { AccesoIA } from "@der/shared";
import { create } from "zustand";
import { api, mensajeDe } from "../api/cliente";
import { useSesion } from "../estado/sesion";

/**
 * Acceso a IA de la cuenta en sesión (HU-18), compartido entre la vista Acceso
 * a IA, el panel de retroalimentación y la paleta. Nunca contiene la clave: la
 * API solo devuelve sus últimos caracteres.
 */
interface EstadoAccesoIA {
  acceso: AccesoIA | null;
  cargando: boolean;
  error: string | null;
  /** Consulta el acceso. Sin `forzar`, reutiliza el que ya se tiene. */
  cargar: (forzar?: boolean) => Promise<AccesoIA | null>;
  fijar: (acceso: AccesoIA) => void;
}

export const SIN_ACCESO: AccesoIA = {
  estado: "sin-configurar",
  proveedor: null,
  modelo: null,
  sufijo: null,
  verificadoEn: null,
  actualizadoEn: null,
};

export const useAccesoIA = create<EstadoAccesoIA>((set, get) => ({
  acceso: null,
  cargando: false,
  error: null,
  async cargar(forzar = false) {
    const actual = get().acceso;
    if (actual && !forzar) return actual;
    set({ cargando: true, error: null });
    try {
      const { acceso } = await api<{ acceso: AccesoIA }>("/acceso-ia");
      set({ acceso, cargando: false });
      return acceso;
    } catch (err) {
      set({ cargando: false, error: mensajeDe(err, "No se pudo consultar tu acceso a IA.") });
      return null;
    }
  },
  fijar: (acceso) => set({ acceso, error: null }),
}));

// Al cambiar de cuenta (o cerrar sesión) se olvida el acceso de la anterior.
useSesion.subscribe((estado, anterior) => {
  if (estado.usuario?.id !== anterior.usuario?.id) useAccesoIA.setState({ acceso: null, error: null });
});
