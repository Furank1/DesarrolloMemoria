import { Link } from "react-router-dom";
import { Boton } from "../../componentes/Formulario";
import { Pagina } from "../../componentes/Shell";

export function PracticaLibre() {
  return (
    <Pagina
      titulo="Práctica libre"
      acciones={
        <Link to="/estudiante/practica/nuevo">
          <Boton>Abrir el diagramador</Boton>
        </Link>
      }
    />
  );
}
