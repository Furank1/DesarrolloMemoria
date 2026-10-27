import { camposDeZod, RestablecerEntrada } from "@der/shared";
import { useState } from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import { api, ErrorDeApi } from "../../api/cliente";
import { Aviso, Boton, Campo } from "../../componentes/Formulario";
import { TarjetaAcceso } from "../../componentes/TarjetaAcceso";

const pedirOtro = <Link to="/recuperar" className="font-semibold underline">Solicita uno nuevo</Link>;

/** HU-03. Define la contraseña nueva a partir del enlace recibido por correo. */
export function Restablecer() {
  const [parametros] = useSearchParams();
  const token = parametros.get("token") ?? "";
  const navegar = useNavigate();
  const [valores, setValores] = useState({ contrasena: "", repetir: "" });
  const [errores, setErrores] = useState<Record<string, string>>({});
  const [errorGeneral, setErrorGeneral] = useState<string | null>(null);
  const [enlaceRechazado, setEnlaceRechazado] = useState(false);
  const [enviando, setEnviando] = useState(false);

  async function enviar(e: React.FormEvent) {
    e.preventDefault();
    setErrorGeneral(null);
    const parseo = RestablecerEntrada.safeParse({ token, contrasena: valores.contrasena });
    if (!parseo.success) return setErrores(camposDeZod(parseo.error));
    // La repetición solo existe en el formulario; el servidor no la recibe.
    if (valores.repetir !== valores.contrasena) return setErrores({ repetir: "Las contraseñas no coinciden." });
    setErrores({});
    setEnviando(true);
    try {
      await api<void>("/auth/restablecer", { metodo: "POST", cuerpo: parseo.data });
      navegar("/login", { replace: true, state: { mensaje: "Contraseña actualizada. Ya puedes iniciar sesión." } });
    } catch (err) {
      if (err instanceof ErrorDeApi && Object.keys(err.campos).length) return setErrores(err.campos);
      setEnlaceRechazado(err instanceof ErrorDeApi && err.estado === 400);
      setErrorGeneral(err instanceof ErrorDeApi ? err.message : "No se pudo actualizar la contraseña. Revisa tu conexión.");
    } finally {
      setEnviando(false);
    }
  }

  const pie = <Link to="/login" className="enlace">Volver a iniciar sesión</Link>;

  if (!token) {
    return (
      <TarjetaAcceso titulo="Nueva contraseña" pie={pie}>
        <Aviso>El enlace no es válido. {pedirOtro}.</Aviso>
      </TarjetaAcceso>
    );
  }

  return (
    <TarjetaAcceso titulo="Nueva contraseña" bajada="Elige la contraseña con la que entrarás desde ahora." pie={pie}>
      {errorGeneral ? (
        <Aviso>
          {errorGeneral} {enlaceRechazado ? <>{pedirOtro}.</> : null}
        </Aviso>
      ) : null}
      <form onSubmit={(e) => void enviar(e)} noValidate>
        <Campo
          etiqueta="Nueva contraseña"
          name="contrasena"
          type="password"
          autoComplete="new-password"
          placeholder="Mínimo 8 caracteres"
          value={valores.contrasena}
          onChange={(e) => setValores({ ...valores, contrasena: e.target.value })}
          error={errores.contrasena}
          ayuda="Al menos una mayúscula y un número."
          className="h-[46px]"
        />
        <Campo
          etiqueta="Repetir contraseña"
          name="repetir"
          type="password"
          autoComplete="new-password"
          value={valores.repetir}
          onChange={(e) => setValores({ ...valores, repetir: e.target.value })}
          error={errores.repetir}
          className="h-[46px]"
        />
        <Boton type="submit" className="mt-0.5 h-12 w-full text-[16px]" disabled={enviando}>
          {enviando ? "Guardando…" : "Guardar contraseña"}
        </Boton>
      </form>
    </TarjetaAcceso>
  );
}
