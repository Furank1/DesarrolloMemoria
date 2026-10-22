import type { CuentaEstudiante, GrupoDetalle as Grupo } from "@der/shared";
import { m } from "motion/react";
import { useCallback, useEffect, useMemo, useState } from "react";
import { Link, useNavigate, useParams, useSearchParams } from "react-router-dom";
import { api, mensajeDe } from "../../api/cliente";
import { EsqueletoPagina } from "../../componentes/Esqueletos";
import { avisar } from "../../componentes/Avisos";
import { Dialogo } from "../../componentes/Dialogo";
import { Aviso, Boton, clasesBoton } from "../../componentes/Formulario";
import { EstadoIlustrado, IlustracionError } from "../../componentes/Ilustraciones";
import { PanelPestana, Pestanas } from "../../componentes/Pestanas";
import { Pagina } from "../../componentes/Shell";
import { filaAnimada } from "../../movimiento";
import { formatearFecha } from "../../utilidades/fechas";
import { plural } from "../../utilidades/texto";
import { AvanceGrupo } from "./grupo/AvanceGrupo";
import { RutaGrupo } from "./grupo/RutaGrupo";
import { DialogoGrupo } from "./Grupos";

type Vista = "integrantes" | "ruta" | "avance";
const VISTAS: Vista[] = ["integrantes", "ruta", "avance"];

/** Cuántos estudiantes se sugieren como máximo al buscar. */
const MAX_SUGERENCIAS = 8;

/** HU-14, HU-15 y HU-17. Un grupo: sus datos, sus integrantes, su ruta de ejercicios y el avance de cada integrante. */
export function GrupoDetalle() {
  const { id } = useParams();
  const navegar = useNavigate();
  const [grupo, setGrupo] = useState<Grupo | null>(null);
  const [cuentas, setCuentas] = useState<CuentaEstudiante[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [aviso, setAviso] = useState<{ tipo: "ok" | "error"; texto: string } | null>(null);
  const [busqueda, setBusqueda] = useState("");
  const [editando, setEditando] = useState(false);
  const [eliminando, setEliminando] = useState(false);
  // La pestaña va en la dirección: al volver de la solución de un integrante se regresa al avance.
  const [parametros, setParametros] = useSearchParams();
  const pedida = parametros.get("vista") as Vista | null;
  // Sin pestaña pedida: con integrantes y ruta, lo que se viene a mirar durante el semestre es el avance; antes, armar el grupo.
  const porDefecto: Vista = grupo && grupo.integrantes.length && grupo.ejercicios ? "avance" : "integrantes";
  const vista: Vista = pedida && VISTAS.includes(pedida) ? pedida : porDefecto;
  const cambiarVista = useCallback((v: Vista) => setParametros({ vista: v }, { replace: true }), [setParametros]);

  const cargar = useCallback(async () => {
    try {
      const [g, c] = await Promise.all([api<{ grupo: Grupo }>(`/grupos/${id}`), api<{ cuentas: CuentaEstudiante[] }>("/cuentas")]);
      setGrupo(g.grupo);
      setCuentas(c.cuentas);
    } catch (err) {
      setError(mensajeDe(err, "No se pudo abrir el grupo."));
    }
  }, [id]);

  useEffect(() => {
    void cargar();
  }, [cargar]);

  // Candidatos: estudiantes activos que aún no integran el grupo, filtrados por nombre o correo.
  const sugerencias = useMemo(() => {
    const texto = busqueda.trim().toLowerCase();
    if (!texto || !grupo) return [];
    const integrantes = new Set(grupo.integrantes.map((i) => i.id));
    return cuentas
      .filter((c) => c.estado === "activa" && !integrantes.has(c.id))
      .filter((c) => c.nombre.toLowerCase().includes(texto) || c.correo.toLowerCase().includes(texto))
      .slice(0, MAX_SUGERENCIAS);
  }, [busqueda, cuentas, grupo]);

  async function agregar(c: CuentaEstudiante) {
    try {
      const r = await api<{ grupo: Grupo }>(`/grupos/${id}/integrantes`, { metodo: "POST", cuerpo: { usuarioId: c.id } });
      setGrupo(r.grupo);
      avisar.exito(`${c.nombre} se agregó al grupo.`);
    } catch (err) {
      setAviso({ tipo: "error", texto: mensajeDe(err, "No se pudo agregar al estudiante.") });
    }
  }

  /** Quitar a un integrante: la fila sale al instante y vuelve si el servidor falla. */
  async function quitar(usuarioId: number, nombre: string) {
    const previo = grupo;
    setGrupo((g) => (g ? { ...g, integrantes: g.integrantes.filter((i) => i.id !== usuarioId) } : g));
    try {
      const r = await api<{ grupo: Grupo }>(`/grupos/${id}/integrantes/${usuarioId}`, { metodo: "DELETE" });
      setGrupo(r.grupo);
      avisar.exito(`${nombre} salió del grupo. Sus soluciones y retroalimentaciones se conservan.`);
    } catch (err) {
      setGrupo(previo);
      setAviso({ tipo: "error", texto: mensajeDe(err, "No se pudo quitar al estudiante.") });
    }
  }

  async function eliminar() {
    try {
      await api<void>(`/grupos/${id}`, { metodo: "DELETE" });
      avisar.exito(`Se eliminó el grupo «${grupo?.nombre ?? ""}».`);
      navegar("/docente/grupos");
    } catch (err) {
      setEliminando(false);
      setAviso({ tipo: "error", texto: mensajeDe(err, "No se pudo eliminar el grupo.") });
    }
  }

  const mostrarError = useCallback((texto: string) => setAviso({ tipo: "error", texto }), []);
  const cerrarEditar = useCallback(() => setEditando(false), []);
  const cerrarEliminar = useCallback(() => setEliminando(false), []);

  if (error) {
    return (
      <Pagina titulo="Grupo">
        <EstadoIlustrado
          ilustracion={<IlustracionError />}
          titulo="No se pudo abrir el grupo"
          accion={
            <Link to="/docente/grupos" className={clasesBoton("normal")}>
              Volver a los grupos
            </Link>
          }
        >
          {error}
        </EstadoIlustrado>
      </Pagina>
    );
  }
  if (!grupo) return <EsqueletoPagina texto="Abriendo el grupo…" />;

  return (
    <Pagina
      titulo={grupo.nombre}
      bajada={grupo.descripcion || undefined}
      acciones={
        <>
          <Boton variante="normal" onClick={() => setEditando(true)}>
            Editar datos
          </Boton>
          <Boton variante="peligroSilencioso" onClick={() => setEliminando(true)}>
            Eliminar grupo
          </Boton>
        </>
      }
    >
      <nav aria-label="Migas" className="-mt-3 mb-5 text-[12.5px] text-tinta-3">
        <Link to="/docente/grupos" className="hover:text-acento hover:underline">
          Grupos
        </Link>
        <span className="mx-1.5">/</span>
        <span>{grupo.nombre}</span>
      </nav>

      {aviso ? <Aviso tipo={aviso.tipo}>{aviso.texto}</Aviso> : null}

      <Pestanas
        etiqueta="Partes del grupo"
        valor={vista}
        onCambio={cambiarVista}
        pestanas={[
          { valor: "integrantes", texto: "Integrantes", cuenta: grupo.integrantes.length },
          { valor: "ruta", texto: "Ruta de ejercicios", cuenta: grupo.ejercicios },
          { valor: "avance", texto: "Avance" },
        ]}
      >
        <PanelPestana valor="integrantes">
          <section aria-labelledby="titulo-integrantes">
            <h2 id="titulo-integrantes" className="sr-only">
              Integrantes
            </h2>

            <div className="relative mb-4 max-w-[480px]">
              <input
                type="search"
                aria-label="Buscar estudiantes para agregar"
                placeholder="Buscar estudiantes por nombre o correo para agregarlos"
                value={busqueda}
                onChange={(e) => setBusqueda(e.target.value)}
                className="w-full h-9 rounded-md border border-linea-2 bg-superficie px-3 text-[14px] outline-none transition placeholder:text-tinta-3 hover:border-tinta-3/60 focus:border-acento focus:ring-[3px] focus:ring-acento-suave"
              />
              {busqueda.trim() ? (
                <ul aria-label="Estudiantes encontrados" className="mt-1.5 rounded-lg border border-linea bg-superficie text-[13.5px] shadow-suave">
                  {sugerencias.length === 0 ? (
                    <li className="px-4 py-3 text-tinta-3">Ningún estudiante activo fuera del grupo coincide con la búsqueda.</li>
                  ) : (
                    sugerencias.map((c) => (
                      <li key={c.id} className="flex items-center justify-between gap-3 border-t border-linea px-4 py-2 first:border-t-0">
                        <span>
                          <span className="font-medium">{c.nombre}</span> <span className="text-tinta-3">{c.correo}</span>
                        </span>
                        <Boton variante="normal" onClick={() => void agregar(c)} aria-label={`Agregar a ${c.nombre}`} className="!px-2.5 !py-1 !text-[12.5px]">
                          Agregar
                        </Boton>
                      </li>
                    ))
                  )}
                </ul>
              ) : null}
            </div>

            <div className="overflow-x-auto overflow-y-hidden rounded-lg border border-linea bg-superficie shadow-hoja">
              <table className="w-full border-collapse text-left text-[13.5px]">
                <thead className="text-[12px] text-tinta-3">
                  <tr>
                    <th className="px-5 pb-3 pt-4 font-medium">Nombre</th>
                    <th className="px-5 pb-3 pt-4 font-medium">Correo</th>
                    <th className="px-5 pb-3 pt-4 font-medium">En el grupo desde</th>
                    <th className="px-5 pb-3 pt-4 font-medium">
                      <span className="sr-only">Acciones</span>
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {grupo.integrantes.length === 0 ? (
                    <tr>
                      <td colSpan={4} className="px-5 py-12 text-center text-tinta-3">
                        El grupo aún no tiene integrantes. Búscalos arriba para agregarlos.
                      </td>
                    </tr>
                  ) : (
                    grupo.integrantes.map((i, n) => (
                      <m.tr key={i.id} layout="position" {...filaAnimada(n)} className="border-t border-linea transition-colors hover:bg-superficie-2/45">
                        <td className="text-nowrap px-5 py-3.5 font-medium">{i.nombre}</td>
                        <td className="px-5 py-3.5 text-tinta-2">{i.correo}</td>
                        <td className="whitespace-nowrap px-5 py-3.5 text-tinta-2">{formatearFecha(i.agregadoEn)}</td>
                        <td className="px-5 py-3.5 text-right">
                          <Boton variante="peligroSilencioso" onClick={() => void quitar(i.id, i.nombre)} aria-label={`Quitar a ${i.nombre}`}>
                            Quitar
                          </Boton>
                        </td>
                      </m.tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </section>
        </PanelPestana>

        <PanelPestana valor="ruta">
          <RutaGrupo grupo={grupo} onCambio={setGrupo} onError={mostrarError} />
        </PanelPestana>

        <PanelPestana valor="avance">
          <AvanceGrupo grupo={grupo} />
        </PanelPestana>
      </Pestanas>

      {editando ? (
        <DialogoGrupo
          grupo={grupo}
          onCerrar={cerrarEditar}
          onGuardado={() => {
            setEditando(false);
            void cargar();
          }}
        />
      ) : null}

      {eliminando ? (
        <Dialogo
          titulo={`Eliminar «${grupo.nombre}»`}
          onCerrar={cerrarEliminar}
          acciones={
            <>
              <Boton variante="normal" onClick={cerrarEliminar}>
                Cancelar
              </Boton>
              <Boton variante="peligro" onClick={() => void eliminar()}>
                Eliminar grupo
              </Boton>
            </>
          }
        >
          <p>
            El grupo tiene {plural(grupo.integrantes.length, "integrante", "integrantes")} y {plural(grupo.ejercicios, "ejercicio asignado", "ejercicios asignados")}. Se
            eliminará junto con su ruta.
          </p>
          <p className="mt-2">Las cuentas de los estudiantes, sus soluciones y sus retroalimentaciones se conservan.</p>
        </Dialogo>
      ) : null}
    </Pagina>
  );
}
