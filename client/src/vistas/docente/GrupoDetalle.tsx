import type { CuentaEstudiante, GrupoDetalle as Grupo } from "@der/shared";
import { MoreHorizontal, UserPlus } from "lucide-react";
import { m } from "motion/react";
import { DropdownMenu } from "radix-ui";
import { useCallback, useEffect, useMemo, useState } from "react";
import { Link, useNavigate, useParams, useSearchParams } from "react-router-dom";
import { api, mensajeDe } from "../../api/cliente";
import { EsqueletoPagina } from "../../componentes/Esqueletos";
import { avisar } from "../../componentes/Avisos";
import { Dialogo } from "../../componentes/Dialogo";
import { Aviso, Boton, clasesBoton } from "../../componentes/Formulario";
import { EstadoIlustrado, IlustracionError } from "../../componentes/Ilustraciones";
import { ListaPestanas, PanelPestana, Pestanas } from "../../componentes/Pestanas";
import { SeleccionMultiple, type SeccionSeleccion } from "../../componentes/SeleccionMultiple";
import { claseItemMenu, Pagina } from "../../componentes/Shell";
import { filaAnimada } from "../../movimiento";
import { formatearFecha } from "../../utilidades/fechas";
import { plural } from "../../utilidades/texto";
import { AvanceGrupo } from "./grupo/AvanceGrupo";
import { RutaGrupo } from "./grupo/RutaGrupo";
import { DialogoGrupo } from "./Grupos";

type Vista = "integrantes" | "ruta" | "avance";
const VISTAS: Vista[] = ["ruta", "avance", "integrantes"];

/** HU-14, HU-15 y HU-17. Un grupo: sus datos, sus integrantes, su ruta de ejercicios y el avance de cada integrante. */
export function GrupoDetalle() {
  const { id } = useParams();
  const navegar = useNavigate();
  const [grupo, setGrupo] = useState<Grupo | null>(null);
  const [cuentas, setCuentas] = useState<CuentaEstudiante[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [aviso, setAviso] = useState<{ tipo: "ok" | "error"; texto: string } | null>(null);
  const [agregando, setAgregando] = useState(false);
  const [editando, setEditando] = useState(false);
  const [eliminando, setEliminando] = useState(false);
  // La pestaña va en la dirección: al volver de la solución de un integrante se regresa al avance.
  const [parametros, setParametros] = useSearchParams();
  const pedida = parametros.get("vista") as Vista | null;
  // Sin pestaña pedida: con integrantes y ruta, lo que se viene a mirar durante el semestre es el avance; antes, armar el grupo.
  const porDefecto: Vista = grupo && grupo.integrantes.length && grupo.ejercicios ? "avance" : "integrantes";
  const vista: Vista = pedida && VISTAS.includes(pedida) ? pedida : porDefecto;
  // El inicio puede abrir el avance mostrando solo a quienes llevan días sin actividad.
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

  /*
   * Candidatos: estudiantes activos que aún no integran el grupo. Primero los
   * que no están en ningún grupo, que al armar uno son casi siempre los que se
   * buscan; después los demás, con el grupo en que ya están.
   */
  const candidatos = useMemo((): SeccionSeleccion[] => {
    if (!grupo) return [];
    const integrantes = new Set(grupo.integrantes.map((i) => i.id));
    const libres = cuentas
      .filter((c) => c.estado === "activa" && !integrantes.has(c.id))
      .sort((a, b) => a.nombre.localeCompare(b.nombre, "es"));
    const opcion = (c: CuentaEstudiante) => ({
      id: c.id,
      titulo: c.nombre,
      detalle: c.grupos.length ? c.grupos.map((g) => g.nombre).join(", ") : c.correo,
      buscable: `${c.nombre} ${c.correo} ${c.grupos.map((g) => g.nombre).join(" ")}`,
    });
    const sinGrupo = libres.filter((c) => c.grupos.length === 0).map(opcion);
    const enOtros = libres.filter((c) => c.grupos.length > 0).map(opcion);
    return [
      { titulo: "Sin grupo", etiqueta: "Sin grupo", opciones: sinGrupo },
      { titulo: "En otros grupos", etiqueta: "En otros grupos", opciones: enOtros },
    ].filter((sec) => sec.opciones.length > 0);
  }, [cuentas, grupo]);

  /** HU-14. Agrega a los elegidos en una sola petición: entran todos o ninguno. */
  async function agregar(ids: number[]): Promise<string | null> {
    try {
      const r = await api<{ grupo: Grupo }>(`/grupos/${id}/integrantes`, { metodo: "POST", cuerpo: { usuarioIds: ids } });
      setGrupo(r.grupo);
      setAgregando(false);
      // Las cuentas guardan sus grupos; se recargan para que la próxima selección los muestre al día.
      void api<{ cuentas: CuentaEstudiante[] }>("/cuentas").then((c) => setCuentas(c.cuentas), () => undefined);
      const nombre = ids.length === 1 ? r.grupo.integrantes.find((i) => i.id === ids[0])?.nombre : null;
      avisar.exito(nombre ? `${nombre} se agregó al grupo.` : `Se agregaron ${ids.length} estudiantes al grupo.`);
      return null;
    } catch (err) {
      return mensajeDe(err, "No se pudo agregar a los estudiantes.");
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
  const cerrarAgregar = useCallback(() => setAgregando(false), []);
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
    <Pestanas valor={vista} onCambio={cambiarVista}>
    <Pagina
      titulo={grupo.nombre}
      rotulo={
        <nav aria-label="Migas" className="flex flex-wrap gap-2">
          <Link to="/docente/grupos" className="text-tinta-2 hover:text-acento">
            Grupos
          </Link>
          <span aria-hidden="true" className="text-linea-2">
            /
          </span>
          <span>{grupo.nombre}</span>
        </nav>
      }
      acciones={
        <>
          <ListaPestanas
            etiqueta="Vistas del grupo"
            valor={vista}
            pestanas={[
              { valor: "ruta", texto: "Ruta" },
              { valor: "avance", texto: "Avance" },
              { valor: "integrantes", texto: "Integrantes" },
            ]}
          />
          <MenuGrupo onEditar={() => setEditando(true)} onEliminar={() => setEliminando(true)} />
        </>
      }
    >
      {aviso ? <Aviso tipo={aviso.tipo}>{aviso.texto}</Aviso> : null}

        <PanelPestana valor="integrantes">
          <section aria-labelledby="titulo-integrantes">
            <h2 id="titulo-integrantes" className="sr-only">
              Integrantes
            </h2>

            <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
              <p className="text-[14px] text-tinta-2">{plural(grupo.integrantes.length, "integrante", "integrantes")}</p>
              <Boton variante="normal" onClick={() => setAgregando(true)}>
                <UserPlus aria-hidden="true" className="h-4 w-4" strokeWidth={1.75} />
                Agregar estudiantes
              </Boton>
            </div>

            {/* relative: el encabezado sr-only (absoluto) queda dentro del desplazamiento y no ensancha la página en el teléfono. */}
            <div className="relative overflow-x-auto rounded-xl border border-linea bg-superficie">
              <table className="w-full border-collapse text-left text-[14px]">
                <thead>
                  <tr className="border-b border-linea">
                    <th className="px-5 py-3.5">Nombre</th>
                    <th className="px-5 py-3.5">Correo</th>
                    <th className="px-5 py-3.5">En el grupo desde</th>
                    <th className="px-5 py-3.5">
                      <span className="sr-only">Acciones</span>
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {grupo.integrantes.length === 0 ? (
                    <tr>
                      <td colSpan={4} className="px-5 py-12 text-center text-tinta-3">
                        El grupo aún no tiene integrantes. Agrégalos con «Agregar estudiantes».
                      </td>
                    </tr>
                  ) : (
                    grupo.integrantes.map((i, n) => (
                      <m.tr key={i.id} layout="position" {...filaAnimada(n)} className="border-t border-linea text-tinta-2 transition-colors first:border-t-0 hover:bg-superficie-2">
                        <td className="text-nowrap px-5 py-[18px] font-semibold text-tinta">{i.nombre}</td>
                        <td className="px-5 py-[18px]">{i.correo}</td>
                        <td className="whitespace-nowrap px-5 py-[18px]">{formatearFecha(i.agregadoEn)}</td>
                        <td className="px-5 py-0 text-right">
                          <Boton variante="peligroSilencioso" className="!h-8" onClick={() => void quitar(i.id, i.nombre)} aria-label={`Quitar a ${i.nombre}`}>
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

      {agregando ? (
        <SeleccionMultiple
          titulo="Agregar estudiantes"
          descripcion={<>Elige a quienes se suman a «{grupo.nombre}». Un estudiante puede estar en varios grupos.</>}
          etiquetaFiltro="Filtrar por nombre, correo o grupo"
          secciones={candidatos}
          vacio="Todos los estudiantes activos ya integran este grupo."
          textoConfirmar={(n) => (n === 0 ? "Agregar" : n === 1 ? "Agregar 1 estudiante" : `Agregar ${n} estudiantes`)}
          onConfirmar={agregar}
          onCerrar={cerrarAgregar}
        />
      ) : null}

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
    </Pestanas>
  );
}

/** Editar o eliminar el grupo: acciones ocasionales, en un menú junto a las vistas. */
function MenuGrupo({ onEditar, onEliminar }: { onEditar: () => void; onEliminar: () => void }) {
  return (
    <DropdownMenu.Root>
      <DropdownMenu.Trigger asChild>
        <button
          type="button"
          aria-label="Más acciones del grupo"
          className="grid h-[38px] w-[38px] place-items-center rounded-md border border-linea bg-superficie text-tinta-2 transition-colors hover:text-tinta focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-acento-suave"
        >
          <MoreHorizontal aria-hidden="true" className="h-4 w-4" />
        </button>
      </DropdownMenu.Trigger>
      <DropdownMenu.Portal>
        <DropdownMenu.Content align="end" sideOffset={8} collisionPadding={12} className="flotante z-40 w-[200px] rounded-lg border border-linea bg-superficie p-2 shadow-suave">
          <DropdownMenu.Item className={claseItemMenu} onSelect={onEditar}>
            Editar datos
          </DropdownMenu.Item>
          <DropdownMenu.Item className={`${claseItemMenu} !text-error`} onSelect={onEliminar}>
            Eliminar grupo
          </DropdownMenu.Item>
        </DropdownMenu.Content>
      </DropdownMenu.Portal>
    </DropdownMenu.Root>
  );
}
