import { camposDeZod, RegistroEntrada } from "@der/shared";
import { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { ErrorDeApi } from "../../api/cliente";
import { Aviso, Boton, Campo } from "../../componentes/Formulario";
import { TarjetaAcceso } from "../../componentes/TarjetaAcceso";
import { useSesion } from "../../estado/sesion";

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
    if (!parseo.success) return setErrores(camposDeZod(parseo.error));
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
      titulo="Crea tu cuenta"
      bajada="Tu docente te agregará a un grupo para que veas su ruta de ejercicios."
      pie={
        <>
          ¿Ya tienes cuenta? <Link to="/login" className="enlace">Inicia sesión</Link>
        </>
      }
    >
      {errorGeneral ? <Aviso>{errorGeneral}</Aviso> : null}
      <form onSubmit={(e) => void enviar(e)} noValidate>
        <Campo etiqueta="Nombre completo" name="nombre" autoComplete="name" placeholder="Nombre y apellido" className="h-[46px]" value={valores.nombre} onChange={(e) => setValores({ ...valores, nombre: e.target.value })} error={errores.nombre} />
        <Campo etiqueta="Correo" name="correo" type="email" autoComplete="email" placeholder="nombre@alumnos.utalca.cl" className="h-[46px]" value={valores.correo} onChange={(e) => setValores({ ...valores, correo: e.target.value })} error={errores.correo} />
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
          className="h-[46px]"
        />
        <Boton type="submit" className="mt-0.5 h-12 w-full text-[16px]" disabled={enviando}>
          {enviando ? "Creando…" : "Crear cuenta"}
        </Boton>
      </form>
    </TarjetaAcceso>
  );
}
