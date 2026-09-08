import { Link } from "react-router-dom";
import { Boton } from "../../componentes/Formulario";
import { Pagina, Pendiente } from "../../componentes/Shell";

export function PracticaLibre() {
  return (
    <Pagina
      titulo="Práctica libre"
      bajada="Diagramas propios, sin ejercicio ni retroalimentación."
      acciones={
        <Link to="/estudiante/practica/nuevo">
          <Boton>Abrir el diagramador</Boton>
        </Link>
      }
    >
      <Pendiente iteracion={3} historias="HU-10" />
    </Pagina>
  );
}
