import { EstadoIlustrado, IlustracionProximamente } from "../../componentes/Ilustraciones";
import { Pagina } from "../../componentes/Shell";

export function GruposEstudiante() {
  return (
    <Pagina titulo="Mis grupos">
      <EstadoIlustrado ilustracion={<IlustracionProximamente />} titulo="Muy pronto">
        Aquí verás los grupos que integras y la ruta de ejercicios de cada uno, ordenada por nivel. Esta sección llega en la próxima iteración.
      </EstadoIlustrado>
    </Pagina>
  );
}
