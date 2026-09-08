import { Pagina, Pendiente } from "../../componentes/Shell";

export function GruposEstudiante() {
  return (
    <Pagina titulo="Mis grupos" bajada="Los grupos a los que te agregó el docente. Cada uno tiene su propia ruta de ejercicios.">
      <Pendiente iteracion={4} historias="HU-13, HU-16" />
    </Pagina>
  );
}
