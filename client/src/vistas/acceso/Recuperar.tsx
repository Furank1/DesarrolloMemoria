import { Link } from "react-router-dom";
import { Aviso } from "../../componentes/Formulario";
import { TarjetaAcceso } from "../../componentes/TarjetaAcceso";

/** HU-03. Se construye en la iteración 2; la vista existe para que el flujo esté completo. */
export function Recuperar() {
  return (
    <TarjetaAcceso
      titulo="Recuperar acceso"
      bajada="Te enviaremos un enlace para definir una contraseña nueva."
      pie={<Link to="/login" className="text-acento hover:underline">Volver a iniciar sesión</Link>}
    >
      <Aviso tipo="info">La recuperación de contraseña se habilita en la iteración 2 (HU-03).</Aviso>
    </TarjetaAcceso>
  );
}
