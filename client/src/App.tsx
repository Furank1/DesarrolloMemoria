import { useEffect } from "react";
import { Navigate, Route, Routes } from "react-router-dom";
import { Avisos } from "./componentes/Avisos";
import { Marca } from "./componentes/Marca";
import { Proveedores } from "./componentes/Proveedores";
import { RutaProtegida, RutaPublica } from "./componentes/RutaProtegida";
import { Shell } from "./componentes/Shell";
import { useSesion } from "./estado/sesion";
import { inicioDe } from "./utilidades/rutas";
import { Login } from "./vistas/acceso/Login";
import { Recuperar } from "./vistas/acceso/Recuperar";
import { Registro } from "./vistas/acceso/Registro";
import { Restablecer } from "./vistas/acceso/Restablecer";
import { NoEncontrada } from "./vistas/comunes/NoEncontrada";
import { InicioDocente } from "./vistas/docente/Inicio";
import { GruposEstudiante } from "./vistas/estudiante/Grupos";
import { InicioEstudiante } from "./vistas/estudiante/Inicio";
import { PracticaLibre } from "./vistas/estudiante/PracticaLibre";
import {
  accesoIA,
  cuentasDocente,
  editorEjercicio,
  editorPractica,
  ejerciciosDocente,
  grupoDetalle,
  grupoEstudiante,
  gruposDocente,
  perfil,
  resolverEjercicio,
  solucionIntegrante,
} from "./vistasDiferidas";

const EditorPractica = editorPractica.Componente;
const GrupoEstudiante = grupoEstudiante.Componente;
const ResolverEjercicio = resolverEjercicio.Componente;
const EditorEjercicio = editorEjercicio.Componente;
const EjerciciosDocente = ejerciciosDocente.Componente;
const GruposDocente = gruposDocente.Componente;
const GrupoDetalle = grupoDetalle.Componente;
const SolucionIntegrante = solucionIntegrante.Componente;
const CuentasDocente = cuentasDocente.Componente;
const Perfil = perfil.Componente;
const AccesoIA = accesoIA.Componente;

export function App() {
  return (
    <Proveedores>
      <Rutas />
      <Avisos />
    </Proveedores>
  );
}

function Rutas() {
  const restaurar = useSesion((s) => s.restaurar);
  const cargando = useSesion((s) => s.cargando);
  const usuario = useSesion((s) => s.usuario);
  useEffect(() => {
    void restaurar();
  }, [restaurar]);

  if (cargando) {
    // Mientras se recupera la sesión: la marca, apenas latiendo.
    return (
      <div className="grid h-full place-items-center">
        <Marca className="animate-pulse opacity-80" />
        <span role="status" className="sr-only">
          Cargando…
        </span>
      </div>
    );
  }

  return (
    <Routes>
      <Route element={<RutaPublica />}>
        <Route path="/login" element={<Login />} />
        <Route path="/registro" element={<Registro />} />
        <Route path="/recuperar" element={<Recuperar />} />
        <Route path="/restablecer" element={<Restablecer />} />
      </Route>

      <Route element={<RutaProtegida roles={["estudiante"]} />}>
        <Route element={<Shell />}>
          <Route path="/estudiante" element={<InicioEstudiante />} />
          <Route path="/estudiante/ejercicios/:id" element={<ResolverEjercicio />} />
          <Route path="/estudiante/grupos" element={<GruposEstudiante />} />
          <Route path="/estudiante/grupos/:id" element={<GrupoEstudiante />} />
          <Route path="/estudiante/practica" element={<PracticaLibre />} />
          <Route path="/estudiante/practica/:id" element={<EditorPractica />} />
        </Route>
      </Route>

      <Route element={<RutaProtegida roles={["docente"]} />}>
        <Route element={<Shell />}>
          <Route path="/docente" element={<InicioDocente />} />
          <Route path="/docente/ejercicios" element={<EjerciciosDocente />} />
          <Route path="/docente/ejercicios/:id" element={<EditorEjercicio />} />
          <Route path="/docente/grupos" element={<GruposDocente />} />
          <Route path="/docente/grupos/:id" element={<GrupoDetalle />} />
          <Route path="/docente/grupos/:id/soluciones/:usuarioId/:ejercicioId" element={<SolucionIntegrante />} />
          <Route path="/docente/cuentas" element={<CuentasDocente />} />
        </Route>
      </Route>

      <Route element={<RutaProtegida roles={["estudiante", "docente"]} />}>
        <Route element={<Shell />}>
          <Route path="/perfil" element={<Perfil />} />
          <Route path="/acceso-ia" element={<AccesoIA />} />
          {/* La raíz lleva al inicio del rol; cualquier otra dirección, a "página no encontrada". Sin sesión, RutaProtegida lleva al acceso. */}
          <Route path="/" element={<Navigate to={usuario ? inicioDe(usuario.rol) : "/login"} replace />} />
          <Route path="*" element={<NoEncontrada />} />
        </Route>
      </Route>
    </Routes>
  );
}
