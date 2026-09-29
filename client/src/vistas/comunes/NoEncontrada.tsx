import { Link } from "react-router-dom";
import { clasesBoton } from "../../componentes/Formulario";
import { EstadoIlustrado, IlustracionNoEncontrada } from "../../componentes/Ilustraciones";
import { Pagina } from "../../componentes/Shell";
import { useSesion } from "../../estado/sesion";
import { inicioDe } from "../../utilidades/rutas";

/** Una dirección que no existe, para quien ya inició sesión (sin sesión se va al acceso). */
export function NoEncontrada() {
  const usuario = useSesion((s) => s.usuario)!;
  return (
    <Pagina titulo="Página no encontrada">
      <EstadoIlustrado
        ilustracion={<IlustracionNoEncontrada />}
        titulo="Esta dirección no lleva a ninguna parte"
        accion={
          <Link to={inicioDe(usuario.rol)} className={clasesBoton("primario")}>
            Volver al inicio
          </Link>
        }
      >
        Puede que el enlace esté incompleto o que el elemento se haya eliminado. También puedes buscar lo que necesitas con Ctrl+K.
      </EstadoIlustrado>
    </Pagina>
  );
}
