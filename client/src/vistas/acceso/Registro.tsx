import { RegistroEntrada } from "@der/shared";
import { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { ErrorDeApi } from "../../api/cliente";
import { Aviso, Boton, Campo } from "../../componentes/Formulario";
import { TarjetaAcceso } from "../../componentes/TarjetaAcceso";
import { useSesion } from "../../estado/sesion";
import { erroresPorCampo } from "../../utilidades/validacion";

/** HU-01. No ofrece elegir rol: la cuenta es siempre de estudiante. */
export function Registro() {
  const registrar = useSesion((s) => s.registrar);
  const navegar = useNavigate();
  const [valores, setValores] = useState({ nombre: "", correo: "", contrasena: "" });
  const [errores, setErrores] = useState<Record<string, string>>({});
  const [errorGeneral, setErrorGeneral] = useState<string | null>(null);
  const [enviando, setEnviando] = useState(false);

  async function enviar(e: React.FormEvent) {
    e.preventDefault();
    setErrorGeneral(null);
    const parseo = RegistroEntrada.safeParse(valores);
    if (!parseo.success) return setErrores(erroresPorCampo(parseo.error));
    setErrores({});
    setEnviando(true);
    try {
      await registrar(parseo.data);
      navegar("/login", { replace: true, state: { mensaje: "Cuenta creada. Ya puedes iniciar sesión." } });
    } catch (err) {
      if (err instanceof ErrorDeApi && Object.keys(err.campos).length) setErrores(err.campos);
      else setErrorGeneral(err instanceof ErrorDeApi ? err.message : "No se pudo crear la cuenta. Revisa tu conexión.");
    } finally {
      setEnviando(false);
    }
  }

  return (
    <TarjetaAcceso
      titulo="Crear cuenta"
      bajada="Las cuentas creadas aquí son de estudiante. Si eres docente, tu cuenta ya existe."
      pie={
        <>
          ¿Ya tienes cuenta? <Link to="/login" className="text-acento hover:underline">Inicia sesión</Link>
        </>
      }
    >
      {errorGeneral ? <Aviso>{errorGeneral}</Aviso> : null}
      <form onSubmit={(e) => void enviar(e)} noValidate>
        <Campo etiqueta="Nombre completo" name="nombre" autoComplete="name" placeholder="Nombre y apellido" value={valores.nombre} onChange={(e) => setValores({ ...valores, nombre: e.target.value })} error={errores.nombre} />
        <Campo etiqueta="Correo electrónico" name="correo" type="email" autoComplete="email" placeholder="nombre@alumnos.utalca.cl" value={valores.correo} onChange={(e) => setValores({ ...valores, correo: e.target.value })} error={errores.correo} />
        <Campo
          etiqueta="Contraseña"
          name="contrasena"
          type="password"
          autoComplete="new-password"
          placeholder="Mínimo 8 caracteres"
          value={valores.contrasena}
          onChange={(e) => setValores({ ...valores, contrasena: e.target.value })}
          error={errores.contrasena}
          ayuda="Al menos una mayúscula y un número."
        />
        <Boton type="submit" className="w-full" disabled={enviando}>
          {enviando ? "Creando…" : "Crear cuenta"}
        </Boton>
      </form>
    </TarjetaAcceso>
  );
}
