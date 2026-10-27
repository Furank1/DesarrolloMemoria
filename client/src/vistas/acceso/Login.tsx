import { camposDeZod, LoginEntrada } from "@der/shared";
import { useState } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import { ErrorDeApi } from "../../api/cliente";
import { inicioDe } from "../../utilidades/rutas";
import { Aviso, Boton, Campo } from "../../componentes/Formulario";
import { TarjetaAcceso } from "../../componentes/TarjetaAcceso";
import { useSesion } from "../../estado/sesion";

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
    if (!parseo.success) return setErrores(camposDeZod(parseo.error));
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
      titulo="Inicia sesión"
      pie={
        <>
          ¿Primera vez en el curso? <Link to="/registro" className="enlace">Crea tu cuenta de estudiante</Link>
        </>
      }
    >
      {ubicacion.state?.mensaje ? <Aviso tipo="ok">{ubicacion.state.mensaje}</Aviso> : null}
      {errorGeneral ? <Aviso>{errorGeneral}</Aviso> : null}
      <form onSubmit={(e) => void enviar(e)} noValidate>
        <Campo etiqueta="Correo" name="correo" type="email" autoComplete="email" placeholder="nombre@alumnos.utalca.cl" className="h-[46px]" value={valores.correo} onChange={(e) => setValores({ ...valores, correo: e.target.value })} error={errores.correo} />
        <Campo
          etiqueta="Contraseña"
          name="contrasena"
          type="password"
          autoComplete="current-password"
          value={valores.contrasena}
          onChange={(e) => setValores({ ...valores, contrasena: e.target.value })}
          error={errores.contrasena}
          className="h-[46px]"
          junto={<Link to="/recuperar">¿La olvidaste?</Link>}
        />
        <Boton type="submit" className="mt-0.5 h-12 w-full text-[16px]" disabled={enviando}>
          {enviando ? "Entrando…" : "Iniciar sesión"}
        </Boton>
      </form>
    </TarjetaAcceso>
  );
}
