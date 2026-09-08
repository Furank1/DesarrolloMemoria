import { LoginEntrada } from "@der/shared";
import { useState } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import { ErrorDeApi } from "../../api/cliente";
import { inicioDe } from "../../App";
import { Aviso, Boton, Campo } from "../../componentes/Formulario";
import { TarjetaAcceso } from "../../componentes/TarjetaAcceso";
import { useSesion } from "../../estado/sesion";
import { erroresPorCampo } from "../../utilidades/validacion";

/** HU-02 */
export function Login() {
  const entrar = useSesion((s) => s.entrar);
  const navegar = useNavigate();
  const ubicacion = useLocation() as { state?: { desde?: string; mensaje?: string } };
  const [valores, setValores] = useState({ correo: "", contrasena: "" });
  const [errores, setErrores] = useState<Record<string, string>>({});
  const [errorGeneral, setErrorGeneral] = useState<string | null>(null);
  const [enviando, setEnviando] = useState(false);

  async function enviar(e: React.FormEvent) {
    e.preventDefault();
    setErrorGeneral(null);
    const parseo = LoginEntrada.safeParse(valores);
    if (!parseo.success) return setErrores(erroresPorCampo(parseo.error));
    setErrores({});
    setEnviando(true);
    try {
      const usuario = await entrar(parseo.data);
      const destino = ubicacion.state?.desde;
      navegar(destino && destino !== "/login" ? destino : inicioDe(usuario.rol), { replace: true });
    } catch (err) {
      setErrorGeneral(err instanceof ErrorDeApi ? err.message : "No se pudo iniciar sesión. Revisa tu conexión.");
    } finally {
      setEnviando(false);
    }
  }

  return (
    <TarjetaAcceso
      titulo="Iniciar sesión"
      bajada="Entra con tu correo institucional."
      pie={
        <>
          ¿No tienes cuenta? <Link to="/registro" className="text-acento hover:underline">Regístrate</Link>
        </>
      }
    >
      {ubicacion.state?.mensaje ? <Aviso tipo="ok">{ubicacion.state.mensaje}</Aviso> : null}
      {errorGeneral ? <Aviso>{errorGeneral}</Aviso> : null}
      <form onSubmit={(e) => void enviar(e)} noValidate>
        <Campo etiqueta="Correo electrónico" name="correo" type="email" autoComplete="email" value={valores.correo} onChange={(e) => setValores({ ...valores, correo: e.target.value })} error={errores.correo} />
        <Campo
          etiqueta="Contraseña"
          name="contrasena"
          type="password"
          autoComplete="current-password"
          value={valores.contrasena}
          onChange={(e) => setValores({ ...valores, contrasena: e.target.value })}
          error={errores.contrasena}
          ayuda={<Link to="/recuperar" className="text-acento hover:underline">¿Olvidaste tu contraseña?</Link>}
        />
        <Boton type="submit" className="w-full" disabled={enviando}>
          {enviando ? "Entrando…" : "Entrar"}
        </Boton>
      </form>
    </TarjetaAcceso>
  );
}
