import { EstadoIlustrado, IlustracionProximamente } from "../../componentes/Ilustraciones";
import { Pagina } from "../../componentes/Shell";

export function AccesoIA() {
  return (
    <Pagina titulo="Acceso a IA">
      <EstadoIlustrado ilustracion={<IlustracionProximamente />} titulo="Muy pronto">
        Aquí podrás registrar tu clave de acceso al servicio de modelos de lenguaje y elegir el modelo con que se genera la retroalimentación. Esta sección llega en la próxima iteración.
      </EstadoIlustrado>
    </Pagina>
  );
}
