import { Pagina, Pendiente } from "../../componentes/Shell";

export function EjerciciosDocente() {
  return (
    <Pagina titulo="Ejercicios" bajada="Todo el material disponible para asignar a los grupos.">
      <Pendiente iteracion={3} historias="HU-11, HU-12" />
    </Pagina>
  );
}
