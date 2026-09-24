import { RecuperarEntrada } from "@der/shared";
import { useState } from "react";
import { Link } from "react-router-dom";
import { api, ErrorDeApi } from "../../api/cliente";
import { Aviso, Boton, Campo } from "../../componentes/Formulario";
import { TarjetaAcceso } from "../../componentes/TarjetaAcceso";
import { erroresPorCampo } from "../../utilidades/validacion";

/** HU-03. Solicita el enlace de recuperación. */
export function Recuperar() {
  const [correo, setCorreo] = useState("");
  const [errores, setErrores] = useState<Record<string, string>>({});
  const [errorGeneral, setErrorGeneral] = useState<string | null>(null);
  const [enviando, setEnviando] = useState(false);
  const [confirmacion, setConfirmacion] = useState<string | null>(null);

  async function enviar(e: React.FormEvent) {
    e.preventDefault();
    setErrorGeneral(null);
    const parseo = RecuperarEntrada.safeParse({ correo });
    if (!parseo.success) return setErrores(erroresPorCampo(parseo.error));
    setErrores({});
    setEnviando(true);
    try {
      const r = await api<{ mensaje: string }>("/auth/recuperar", { metodo: "POST", cuerpo: parseo.data });
      setConfirmacion(r.mensaje);
    } catch (err) {
      if (err instanceof ErrorDeApi && Object.keys(err.campos).length) setErrores(err.campos);
      else setErrorGeneral(err instanceof ErrorDeApi ? err.message : "No se pudo enviar la solicitud. Revisa tu conexión.");
    } finally {
      setEnviando(false);
    }
  }

  return (
    <TarjetaAcceso
      titulo="Recuperar acceso"
      bajada="Te enviaremos un enlace para definir una contraseña nueva."
      pie={<Link to="/login" className="text-acento hover:underline">Volver a iniciar sesión</Link>}
    >
      {confirmacion ? (
        <Aviso tipo="ok">{confirmacion}</Aviso>
      ) : (
        <>
          {errorGeneral ? <Aviso>{errorGeneral}</Aviso> : null}
          <form onSubmit={(e) => void enviar(e)} noValidate>
            <Campo etiqueta="Correo electrónico" name="correo" type="email" autoComplete="email" value={correo} onChange={(e) => setCorreo(e.target.value)} error={errores.correo} />
            <Boton type="submit" className="w-full" disabled={enviando}>
              {enviando ? "Enviando…" : "Enviar enlace"}
            </Boton>
          </form>
        </>
      )}
    </TarjetaAcceso>
  );
}
