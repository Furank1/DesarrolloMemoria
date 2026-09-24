import type { LoginEntrada, RegistroEntrada, SesionRespuesta, UsuarioPublico } from "@der/shared";
import { create } from "zustand";
import { api, ErrorDeApi, guardarToken, leerToken } from "../api/cliente";

interface EstadoSesion {
  usuario: UsuarioPublico | null;
  /** true mientras se comprueba si hay una sesión guardada, al cargar la aplicación. */
  cargando: boolean;
  restaurar: () => Promise<void>;
  registrar: (datos: RegistroEntrada) => Promise<void>;
  entrar: (datos: LoginEntrada) => Promise<UsuarioPublico>;
  salir: () => Promise<void>;
  /** HU-04. Refleja en toda la interfaz los datos guardados desde el perfil. */
  actualizarUsuario: (usuario: UsuarioPublico) => void;
}

export const useSesion = create<EstadoSesion>((set, get) => ({
  usuario: null,
  cargando: true,

  async restaurar() {
    if (!leerToken()) {
      set({ cargando: false });
      return;
    }
    try {
      const { usuario } = await api<{ usuario: UsuarioPublico }>("/auth/yo");
      set({ usuario, cargando: false });
    } catch (e) {
      // Token vencido, cuenta desactivada o eliminada: se descarta y se vuelve al acceso.
      if (e instanceof ErrorDeApi && (e.estado === 401 || e.estado === 403)) guardarToken(null);
      set({ usuario: null, cargando: false });
    }
  },

  async registrar(datos) {
    await api<{ usuario: UsuarioPublico }>("/auth/registro", { metodo: "POST", cuerpo: datos });
  },

  async entrar(datos) {
    const { token, usuario } = await api<SesionRespuesta>("/auth/login", { metodo: "POST", cuerpo: datos });
    guardarToken(token);
    set({ usuario });
    return usuario;
  },

  async salir() {
    if (get().usuario) {
      await api<void>("/auth/logout", { metodo: "POST" }).catch(() => undefined);
    }
    guardarToken(null);
    set({ usuario: null });
  },

  actualizarUsuario(usuario) {
    set({ usuario });
  },
}));
