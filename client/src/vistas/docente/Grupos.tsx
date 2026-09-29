import { GrupoEntrada, type GrupoResumen } from "@der/shared";
import { m } from "motion/react";
import { useCallback, useEffect, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { api, mensajeDe } from "../../api/cliente";
import { EsqueletoTabla } from "../../componentes/Esqueletos";
import { IlustracionVacio } from "../../componentes/Ilustraciones";
import { Dialogo } from "../../componentes/Dialogo";
import { AreaTexto, Aviso, Boton, Campo } from "../../componentes/Formulario";
import { Pagina } from "../../componentes/Shell";
import { useCrearDesdeRuta } from "../../utilidades/rutas";
import { filaAnimada } from "../../movimiento";
import { formatearFecha } from "../../utilidades/fechas";
import { erroresPorCampo } from "../../utilidades/validacion";

/** HU-14. Grupos del curso con sus cantidades. */
export function GruposDocente() {
  const [grupos, setGrupos] = useState<GrupoResumen[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [creando, setCreando] = useState(false);
  const abrirCreacion = useCallback(() => setCreando(true), []);
  useCrearDesdeRuta(abrirCreacion);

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
        <EsqueletoTabla columnas={5} />
      ) : grupos.length === 0 ? (
        <div className="rounded-lg border border-dashed border-linea-2 bg-superficie/70 px-8 py-14 text-center">
          <IlustracionVacio className="mb-6" />
          <h2 className="font-serif text-[22px] font-normal tracking-[-0.01em] text-tinta">Todavía no hay grupos</h2>
          <p className="mx-auto mt-2 max-w-[440px] text-[14.5px] leading-relaxed text-tinta-2">Crea un grupo y agrégale estudiantes registrados.</p>
          <Boton className="mt-6" onClick={() => setCreando(true)}>
            Crear el primer grupo
          </Boton>
        </div>
      ) : (
        <div className="overflow-x-auto overflow-y-hidden rounded-lg border border-linea bg-superficie shadow-hoja">
          <table className="w-full border-collapse text-left text-[13.5px]">
            <thead className="text-[12px] text-tinta-3">
              <tr>
                <th className="px-5 pb-3 pt-4 font-medium">Nombre</th>
                <th className="px-5 pb-3 pt-4 font-medium">Descripción</th>
                <th className="px-5 pb-3 pt-4 font-medium">Integrantes</th>
                <th className="px-5 pb-3 pt-4 font-medium">Ejercicios</th>
                <th className="px-5 pb-3 pt-4 font-medium">Creado</th>
              </tr>
            </thead>
            <tbody>
              {grupos.map((g, i) => (
                <m.tr key={g.id} layout="position" {...filaAnimada(i)} className="border-t border-linea transition-colors hover:bg-superficie-2/45">
                  <td className="px-5 py-3.5 font-medium">
                    <Link to={`/docente/grupos/${g.id}`} className="hover:text-acento hover:underline">
                      {g.nombre}
                    </Link>
                  </td>
                  <td className="max-w-[360px] truncate px-5 py-3.5 text-tinta-2">{g.descripcion || <span className="text-tinta-3">Sin descripción</span>}</td>
                  <td className="px-5 py-3.5 tabular-nums text-tinta-2">{g.integrantes}</td>
                  <td className="px-5 py-3.5 tabular-nums text-tinta-2">{g.ejercicios}</td>
                  <td className="whitespace-nowrap px-5 py-3.5 text-tinta-2">{formatearFecha(g.creadoEn)}</td>
                </m.tr>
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
