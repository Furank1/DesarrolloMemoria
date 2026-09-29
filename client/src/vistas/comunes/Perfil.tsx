import { CambioContrasenaEntrada, PerfilEntrada, type UsuarioPublico } from "@der/shared";
import { useState, type ReactNode } from "react";
import { api, ErrorDeApi } from "../../api/cliente";
import { Aviso, Boton, Campo } from "../../componentes/Formulario";
import { SelectorTema } from "../../componentes/SelectorTema";
import { Pagina } from "../../componentes/Shell";
import { useSesion } from "../../estado/sesion";
import { erroresPorCampo } from "../../utilidades/validacion";

function Tarjeta({ titulo, children }: { titulo: string; children: ReactNode }) {
  return (
    <section className="mb-6 max-w-[720px] rounded-lg border border-linea bg-superficie p-7 shadow-hoja">
      <h2 className="mb-5 font-serif text-[20px] font-normal tracking-[-0.01em] text-tinta">{titulo}</h2>
      {children}
    </section>
  );
}

/** HU-04 */
export function Perfil() {
  const usuario = useSesion((s) => s.usuario)!;
  return (
    <Pagina titulo="Perfil">
      <DatosCuenta usuario={usuario} />
      <CambioContrasena />
      <Tarjeta titulo="Apariencia">
        <p className="mb-4 text-[14px] leading-relaxed text-tinta-2">Elige el tema de la interfaz. «Sistema» sigue la configuración de tu equipo.</p>
        <SelectorTema conTexto className="max-w-[360px]" />
      </Tarjeta>
    </Pagina>
  );
}

function DatosCuenta({ usuario }: { usuario: UsuarioPublico }) {
  const actualizarUsuario = useSesion((s) => s.actualizarUsuario);
  const [valores, setValores] = useState({ nombre: usuario.nombre, correo: usuario.correo, contrasenaActual: "" });
  const [errores, setErrores] = useState<Record<string, string>>({});
  const [errorGeneral, setErrorGeneral] = useState<string | null>(null);
  const [exito, setExito] = useState(false);
  const [enviando, setEnviando] = useState(false);

  const cambiaCorreo = valores.correo.trim().toLowerCase() !== usuario.correo;
  const hayCambios = valores.nombre.trim() !== usuario.nombre || cambiaCorreo;

  function editar(campo: keyof typeof valores, valor: string) {
    setValores({ ...valores, [campo]: valor });
    setExito(false);
  }

  async function enviar(e: React.FormEvent) {
    e.preventDefault();
    setErrorGeneral(null);
    const parseo = PerfilEntrada.safeParse({ ...valores, contrasenaActual: cambiaCorreo ? valores.contrasenaActual : undefined });
    if (!parseo.success) return setErrores(erroresPorCampo(parseo.error));
    if (cambiaCorreo && !valores.contrasenaActual) {
      return setErrores({ contrasenaActual: "Confirma tu contraseña para cambiar el correo." });
    }
    setErrores({});
    setEnviando(true);
    try {
      const r = await api<{ usuario: UsuarioPublico }>("/perfil", { metodo: "PATCH", cuerpo: parseo.data });
      actualizarUsuario(r.usuario);
      setValores({ nombre: r.usuario.nombre, correo: r.usuario.correo, contrasenaActual: "" });
      setExito(true);
    } catch (err) {
      if (err instanceof ErrorDeApi && Object.keys(err.campos).length) setErrores(err.campos);
      else setErrorGeneral(err instanceof ErrorDeApi ? err.message : "No se pudieron guardar los cambios. Revisa tu conexión.");
    } finally {
      setEnviando(false);
    }
  }

  return (
    <Tarjeta titulo="Datos de la cuenta">
      {exito ? <Aviso tipo="ok">Datos actualizados.</Aviso> : null}
      {errorGeneral ? <Aviso>{errorGeneral}</Aviso> : null}
      <form onSubmit={(e) => void enviar(e)} noValidate>
        <Campo etiqueta="Nombre completo" name="nombre" autoComplete="name" value={valores.nombre} onChange={(e) => editar("nombre", e.target.value)} error={errores.nombre} />
        <Campo etiqueta="Correo electrónico" name="correo" type="email" autoComplete="email" value={valores.correo} onChange={(e) => editar("correo", e.target.value)} error={errores.correo} />
        {cambiaCorreo ? (
          <Campo
            etiqueta="Contraseña actual"
            name="contrasenaActual"
            type="password"
            autoComplete="current-password"
            value={valores.contrasenaActual}
            onChange={(e) => editar("contrasenaActual", e.target.value)}
            error={errores.contrasenaActual}
            ayuda="Se pide para confirmar el cambio de correo, que es con el que inicias sesión."
          />
        ) : null}
        <div className="mb-4 flex items-center gap-2 text-[13px]">
          <span className="text-[13px] font-medium text-tinta">Rol</span>
          <span className="rounded-full bg-acento-suave px-2.5 py-[3px] text-[12px] font-medium text-acento">
            {usuario.rol === "docente" ? "Docente" : "Estudiante"}
          </span>
          <span className="text-tinta-3">Se define al crear la cuenta y no se puede cambiar.</span>
        </div>
        <Boton type="submit" disabled={enviando || !hayCambios}>
          {enviando ? "Guardando…" : "Guardar cambios"}
        </Boton>
      </form>
    </Tarjeta>
  );
}

const contrasenasVacias = { actual: "", nueva: "", repetir: "" };

function CambioContrasena() {
  const [valores, setValores] = useState(contrasenasVacias);
  const [errores, setErrores] = useState<Record<string, string>>({});
  const [errorGeneral, setErrorGeneral] = useState<string | null>(null);
  const [exito, setExito] = useState(false);
  const [enviando, setEnviando] = useState(false);

  function editar(campo: keyof typeof valores, valor: string) {
    setValores({ ...valores, [campo]: valor });
    setExito(false);
  }

  async function enviar(e: React.FormEvent) {
    e.preventDefault();
    setErrorGeneral(null);
    const parseo = CambioContrasenaEntrada.safeParse({ actual: valores.actual, nueva: valores.nueva });
    if (!parseo.success) return setErrores(erroresPorCampo(parseo.error));
    // La repetición solo existe en el formulario; el servidor no la recibe.
    if (valores.repetir !== valores.nueva) return setErrores({ repetir: "Las contraseñas no coinciden." });
    setErrores({});
    setEnviando(true);
    try {
      await api<void>("/perfil/contrasena", { metodo: "PUT", cuerpo: parseo.data });
      setValores(contrasenasVacias);
      setExito(true);
    } catch (err) {
      if (err instanceof ErrorDeApi && Object.keys(err.campos).length) setErrores(err.campos);
      else setErrorGeneral(err instanceof ErrorDeApi ? err.message : "No se pudo cambiar la contraseña. Revisa tu conexión.");
    } finally {
      setEnviando(false);
    }
  }

  return (
    <Tarjeta titulo="Cambiar contraseña">
      {exito ? <Aviso tipo="ok">Contraseña actualizada.</Aviso> : null}
      {errorGeneral ? <Aviso>{errorGeneral}</Aviso> : null}
      <form onSubmit={(e) => void enviar(e)} noValidate>
        <Campo etiqueta="Contraseña actual" name="actual" type="password" autoComplete="current-password" value={valores.actual} onChange={(e) => editar("actual", e.target.value)} error={errores.actual} />
        <Campo
          etiqueta="Nueva contraseña"
          name="nueva"
          type="password"
          autoComplete="new-password"
          placeholder="Mínimo 8 caracteres"
          value={valores.nueva}
          onChange={(e) => editar("nueva", e.target.value)}
          error={errores.nueva}
          ayuda="Al menos una mayúscula y un número."
        />
        <Campo etiqueta="Repetir nueva contraseña" name="repetir" type="password" autoComplete="new-password" value={valores.repetir} onChange={(e) => editar("repetir", e.target.value)} error={errores.repetir} />
        <Boton type="submit" disabled={enviando}>
          {enviando ? "Guardando…" : "Cambiar contraseña"}
        </Boton>
      </form>
    </Tarjeta>
  );
}
