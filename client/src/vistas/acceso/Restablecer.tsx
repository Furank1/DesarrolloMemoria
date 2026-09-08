import { Link } from "react-router-dom";
import { Aviso } from "../../componentes/Formulario";
import { TarjetaAcceso } from "../../componentes/TarjetaAcceso";

/** HU-03. Se construye en la iteración 2. */
export function Restablecer() {
  return (
    <TarjetaAcceso titulo="Nueva contraseña" pie={<Link to="/login" className="text-acento hover:underline">Volver a iniciar sesión</Link>}>
      <Aviso tipo="info">El restablecimiento desde el enlace se habilita en la iteración 2 (HU-03).</Aviso>
    </TarjetaAcceso>
  );
}
