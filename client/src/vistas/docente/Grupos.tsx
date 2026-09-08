import { Pagina, Pendiente } from "../../componentes/Shell";

export function GruposDocente() {
  return (
    <Pagina titulo="Grupos" bajada="Cada grupo reúne a un conjunto de estudiantes y define su propia ruta de ejercicios.">
      <Pendiente iteracion={3} historias="HU-14, HU-15, HU-17" />
    </Pagina>
  );
}
