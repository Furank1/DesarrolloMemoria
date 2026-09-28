import { GrupoEntrada, type GrupoResumen } from "@der/shared";
import { useCallback, useEffect, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { api, mensajeDe } from "../../api/cliente";
import { Dialogo } from "../../componentes/Dialogo";
import { AreaTexto, Aviso, Boton, Campo } from "../../componentes/Formulario";
import { Pagina } from "../../componentes/Shell";
import { formatearFecha } from "../../utilidades/fechas";
import { erroresPorCampo } from "../../utilidades/validacion";

/** HU-14. Grupos del curso con sus cantidades. */
export function GruposDocente() {
  const [grupos, setGrupos] = useState<GrupoResumen[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [creando, setCreando] = useState(false);

  useEffect(() => {
    api<{ grupos: GrupoResumen[] }>("/grupos")
      .then((r) => setGrupos(r.grupos))
      .catch((err: unknown) => {
        setGrupos([]);
        setError(mensajeDe(err, "No se pudo cargar el listado de grupos."));
      });
  }, []);

  const cerrarCrear = useCallback(() => setCreando(false), []);

  return (
    <Pagina
      titulo="Grupos"
      bajada="Organiza a los estudiantes por curso o periodo. Un estudiante puede integrar varios grupos."
      acciones={<Boton onClick={() => setCreando(true)}>Nuevo grupo</Boton>}
    >
      {error ? <Aviso>{error}</Aviso> : null}
      {grupos === null ? (
        <p className="text-tinta-3">Cargando…</p>
      ) : grupos.length === 0 ? (
        <div className="rounded-lg border border-dashed border-linea-2 bg-superficie px-6 py-10 text-center">
          <h2 className="text-[15px] font-semibold">Todavía no hay grupos</h2>
          <p className="mx-auto mt-1 max-w-[440px] text-tinta-2">Crea un grupo y agrégale estudiantes registrados.</p>
          <Boton className="mt-4" onClick={() => setCreando(true)}>
            Crear el primer grupo
          </Boton>
        </div>
      ) : (
        <div className="overflow-x-auto rounded-lg border border-linea bg-superficie">
          <table className="w-full border-collapse text-left text-[13px]">
            <thead className="bg-superficie-2 text-[12px] text-tinta-2">
              <tr>
                <th className="px-4 py-2.5 font-semibold">Nombre</th>
                <th className="px-4 py-2.5 font-semibold">Descripción</th>
                <th className="px-4 py-2.5 font-semibold">Integrantes</th>
                <th className="px-4 py-2.5 font-semibold">Ejercicios</th>
                <th className="px-4 py-2.5 font-semibold">Creado</th>
              </tr>
            </thead>
            <tbody>
              {grupos.map((g) => (
                <tr key={g.id} className="border-t border-linea">
                  <td className="px-4 py-3 font-medium">
                    <Link to={`/docente/grupos/${g.id}`} className="hover:text-acento hover:underline">
                      {g.nombre}
                    </Link>
                  </td>
                  <td className="max-w-[360px] truncate px-4 py-3 text-tinta-2">{g.descripcion || <span className="text-tinta-3">Sin descripción</span>}</td>
                  <td className="px-4 py-3 tabular-nums text-tinta-2">{g.integrantes}</td>
                  <td className="px-4 py-3 tabular-nums text-tinta-2">{g.ejercicios}</td>
                  <td className="px-4 py-3 text-tinta-2">{formatearFecha(g.creadoEn)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {creando ? <DialogoGrupo onCerrar={cerrarCrear} /> : null}
    </Pagina>
  );
}

/**
 * HU-14. Crear un grupo, o editar su nombre y descripción si se indica.
 * Al crear, abre el grupo para agregarle integrantes.
 */
export function DialogoGrupo({ grupo, onCerrar, onGuardado }: { grupo?: { id: number; nombre: string; descripcion: string }; onCerrar: () => void; onGuardado?: () => void }) {
  const navegar = useNavigate();
  const [nombre, setNombre] = useState(grupo?.nombre ?? "");
  const [descripcion, setDescripcion] = useState(grupo?.descripcion ?? "");
  const [errores, setErrores] = useState<Record<string, string>>({});
  const [enviando, setEnviando] = useState(false);

  async function guardar(e: React.FormEvent) {
    e.preventDefault();
    const datos = GrupoEntrada.safeParse({ nombre, descripcion });
    if (!datos.success) {
      setErrores(erroresPorCampo(datos.error));
      return;
    }
    setEnviando(true);
    try {
      if (grupo) {
        await api(`/grupos/${grupo.id}`, { metodo: "PUT", cuerpo: datos.data });
        onGuardado?.();
      } else {
        const r = await api<{ grupo: GrupoResumen }>("/grupos", { metodo: "POST", cuerpo: datos.data });
        navegar(`/docente/grupos/${r.grupo.id}`);
      }
    } catch (err) {
      setErrores({ _: mensajeDe(err, "No se pudo guardar el grupo.") });
      setEnviando(false);
    }
  }

  return (
    <Dialogo
      titulo={grupo ? "Editar grupo" : "Nuevo grupo"}
      onCerrar={onCerrar}
      acciones={
        <>
          <Boton variante="normal" onClick={onCerrar}>
            Cancelar
          </Boton>
          <Boton type="submit" form="datos-grupo" disabled={enviando}>
            {grupo ? "Guardar" : "Crear grupo"}
          </Boton>
        </>
      }
    >
      <form id="datos-grupo" onSubmit={(e) => void guardar(e)} noValidate>
        {errores._ ? <Aviso>{errores._}</Aviso> : null}
        <Campo etiqueta="Nombre" name="nombre" autoFocus maxLength={80} value={nombre} onChange={(e) => setNombre(e.target.value)} error={errores.nombre} />
        <AreaTexto
          etiqueta="Descripción (opcional)"
          name="descripcion"
          rows={3}
          maxLength={500}
          value={descripcion}
          onChange={(e) => setDescripcion(e.target.value)}
          error={errores.descripcion}
          ayuda="Por ejemplo, la asignatura, la sección o el semestre."
        />
      </form>
    </Dialogo>
  );
}
