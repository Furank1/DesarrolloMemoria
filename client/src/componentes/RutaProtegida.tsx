import type { Rol } from "@der/shared";
import { Navigate, Outlet, useLocation } from "react-router-dom";
import { inicioDe } from "../utilidades/rutas";
import { useSesion } from "../estado/sesion";

/** Exige sesión y uno de los roles indicados. Sin sesión, va al acceso (HU-02). */
export function RutaProtegida({ roles }: { roles: Rol[] }) {
  const usuario = useSesion((s) => s.usuario);
  const ubicacion = useLocation();
  if (!usuario) return <Navigate to="/login" replace state={{ desde: ubicacion.pathname }} />;
  if (!roles.includes(usuario.rol)) return <Navigate to={inicioDe(usuario.rol)} replace />;
  return <Outlet />;
}

/** Las vistas de acceso no se muestran a quien ya tiene sesión. */
export function RutaPublica() {
  const usuario = useSesion((s) => s.usuario);
  if (usuario) return <Navigate to={inicioDe(usuario.rol)} replace />;
  return <Outlet />;
}
