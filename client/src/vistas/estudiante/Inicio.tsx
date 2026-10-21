import {
  ETIQUETA_DIFICULTAD,
  ETIQUETA_RESOLUCION,
  ETIQUETA_TIPO_OBSERVACION,
  type DiagramaResumen,
  type Dificultad,
  type EjercicioDisponible,
  type EstadoResolucion,
  type RutaEstudiante,
  type TipoObservacionIA,
  type UltimaRetroalimentacion,
} from "@der/shared";
import { ArrowRight, Plus, TriangleAlert } from "lucide-react";
import { useEffect, useState, type ReactNode } from "react";
import { Link } from "react-router-dom";
import { api, mensajeDe } from "../../api/cliente";
import { GlifoChen, type FiguraChen } from "../../componentes/Accesos";
import { Hueso } from "../../componentes/Esqueletos";
import { Etiqueta } from "../../componentes/Etiqueta";
import { clasesBoton } from "../../componentes/Formulario";
import { Pagina } from "../../componentes/Shell";
import { useAccesoIA } from "../../ia/estado";
import { useSesion } from "../../estado/sesion";
import { fechaRelativa } from "../../utilidades/fechas";
import { plural } from "../../utilidades/texto";
import { nombreTransicionTitulo, useNavegarConTransicion } from "../../utilidades/transiciones";
import { BarraAvance, textoSiguiente } from "./avance";

/*
 * Inicio del estudiante. Responde, en este orden, lo que un estudiante del
 * ramo busca al entrar: qué hago ahora y dónde lo dejé (el ejercicio por
 * retomar, con lo que dijo su última retroalimentación), qué más tengo
 * pendiente, cuánto me falta para el nivel siguiente y mis diagramas de
 * práctica. Lo que no ayuda a decidir (atajos del diagramador, el detalle del
 * acceso a IA cuando funciona) vive en su propia vista.
 */

const FIGURA_NIVEL: Record<Dificultad, FiguraChen> = { basico: "entidad", intermedio: "relacion", avanzado: "atributo" };
const ORDEN_NIVEL: Dificultad[] = ["basico", "intermedio", "avanzado"];

/** Cuántos pendientes y diagramas de práctica se listan; el resto, en sus vistas. */
const PENDIENTES_VISIBLES = 5;
const PRACTICAS_RECIENTES = 3;

/** Lo que la retroalimentación pide atender; los aciertos no son trabajo pendiente. */
const TIPOS_PENDIENTES: TipoObservacionIA[] = ["falta", "sobra", "revisar"];

/** Un ejercicio de las rutas del estudiante, con el grupo por el que se abre (HU-16). */
interface EjercicioDeRuta extends EjercicioDisponible {
  grupo: { id: number; nombre: string };
  bloqueado: boolean;
}

/**
 * Los ejercicios de todos sus grupos, cada uno una vez. Si está en varios, se
 * abre por el primero que lo tenga desbloqueado.
 */
function ejerciciosDeRutas(grupos: RutaEstudiante[]): EjercicioDeRuta[] {
  const vistos = new Map<number, EjercicioDeRuta>();
  for (const { grupo, niveles } of grupos) {
    for (const nivel of niveles) {
      for (const e of nivel.ejercicios) {
        const previo = vistos.get(e.id);
        if (!previo || (previo.bloqueado && nivel.desbloqueado)) {
          vistos.set(e.id, { ...e, grupo: { id: grupo.id, nombre: grupo.nombre }, bloqueado: !nivel.desbloqueado });
        }
      }
    }
  }
  return [...vistos.values()];
}

/**
 * Lo que queda por hacer, en el orden en que conviene: primero lo que está en
 * curso (lo guardado más recientemente arriba) y después lo que no ha
 * empezado, de menor a mayor nivel. Lo bloqueado no se lista: el avance dice
 * qué falta para abrirlo.
 */
function pendientesDe(todos: EjercicioDeRuta[]): EjercicioDeRuta[] {
  const disponibles = todos.filter((e) => !e.bloqueado && e.estado !== "terminado");
  const enCurso = disponibles.filter((e) => e.estado === "en-curso").sort((a, b) => (b.actualizadoEn ?? "").localeCompare(a.actualizadoEn ?? ""));
  const sinEmpezar = disponibles.filter((e) => e.estado === "sin-empezar").sort((a, b) => ORDEN_NIVEL.indexOf(a.dificultad) - ORDEN_NIVEL.indexOf(b.dificultad));
  return [...enCurso, ...sinEmpezar];
}

const pendientesDeLaRevision = (u: UltimaRetroalimentacion) => u.retroalimentacion.observaciones.filter((o) => TIPOS_PENDIENTES.includes(o.tipo)).length;

/** Inicio del estudiante (HU-13, HU-16 y HU-21). */
export function InicioEstudiante() {
  const usuario = useSesion((s) => s.usuario)!;
  const nombre = usuario.nombre.split(" ")[0];
  const [grupos, setGrupos] = useState<RutaEstudiante[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [ultimas, setUltimas] = useState<Map<number, UltimaRetroalimentacion>>(new Map());
  const [practicas, setPracticas] = useState<DiagramaResumen[] | null>(null);
  const acceso = useAccesoIA((s) => s.acceso);
  const cargarAcceso = useAccesoIA((s) => s.cargar);

  useEffect(() => {
    api<{ grupos: RutaEstudiante[] }>("/progresion")
      .then((r) => setGrupos(r.grupos))
      .catch((err: unknown) => setError(mensajeDe(err, "No se pudieron cargar tus ejercicios.")));
    // Sin las retroalimentaciones el inicio sigue sirviendo: solo no dice qué señalaron.
    api<{ ultimas: UltimaRetroalimentacion[] }>("/retroalimentacion/ultimas")
      .then((r) => setUltimas(new Map(r.ultimas.map((u) => [u.ejercicioId, u]))))
      .catch(() => undefined);
    api<{ diagramas: DiagramaResumen[] }>("/diagramas")
      .then((r) => setPracticas(r.diagramas))
      .catch(() => setPracticas([]));
    void cargarAcceso();
  }, [cargarAcceso]);

  const ejercicios = grupos ? ejerciciosDeRutas(grupos) : null;
  const pendientes = ejercicios ? pendientesDe(ejercicios) : [];
  const [primero, ...resto] = pendientes;
  const conEjercicios = !!ejercicios?.length;

  return (
    <Pagina titulo={`Hola, ${nombre}`} bajada={grupos ? bajadaDe(grupos, pendientes) : undefined}>
      {/* El acceso a IA aparece solo cuando impide recibir retroalimentación. */}
      {conEjercicios && acceso && acceso.estado !== "listo" ? <AvisoIA ilegible={acceso.estado === "ilegible"} /> : null}

      <div className="grid gap-x-14 gap-y-12 lg:grid-cols-[minmax(0,1fr)_minmax(280px,340px)]">
        <div className="flex min-w-0 flex-col gap-12">
          {error ? (
            <p role="alert" className="rounded-xl border border-linea bg-superficie p-6 text-[14px] text-error">
              {error}
            </p>
          ) : !grupos ? (
            <section aria-label="Cargando" className="rounded-xl border border-linea bg-superficie p-8">
              <Hueso className="h-4 w-32 rounded" />
              <Hueso className="mt-5 h-8 w-72 rounded" />
              <Hueso className="mt-8 h-16 w-full rounded" />
            </section>
          ) : !grupos.length ? (
            <SinGrupos />
          ) : primero ? (
            <ParaSeguir ejercicio={primero} ultima={ultimas.get(primero.id) ?? null} puedePedir={acceso?.estado === "listo"} />
          ) : (
            <TodoAlDia completoTodo={!!ejercicios?.length && ejercicios.every((e) => e.estado === "terminado")} />
          )}

          {resto.length ? <TambienPendiente ejercicios={resto} ultimas={ultimas} /> : null}
        </div>

        <aside className="flex min-w-0 flex-col gap-10">
          {grupos?.map((ruta) => <Avance key={ruta.grupo.id} ruta={ruta} />)}
          <Practica practicas={practicas} />
        </aside>
      </div>
    </Pagina>
  );
}

/** Una línea con el estado general; el detalle está abajo. */
function bajadaDe(grupos: RutaEstudiante[], pendientes: EjercicioDeRuta[]): string {
  if (!grupos.length) return "Aún no integras ningún grupo.";
  const enCurso = pendientes.filter((e) => e.estado === "en-curso").length;
  const sinEmpezar = pendientes.length - enCurso;
  if (!pendientes.length) return "No tienes ejercicios pendientes.";
  const partes = [enCurso ? plural(enCurso, "ejercicio en curso", "ejercicios en curso") : null, sinEmpezar ? `${sinEmpezar} por empezar` : null].filter(Boolean);
  return `Tienes ${partes.join(" y ")}.`;
}

function AvisoIA({ ilegible }: { ilegible: boolean }) {
  return (
    <div role="status" className="mb-10 flex flex-wrap items-center gap-x-4 gap-y-3 rounded-xl border border-aviso/40 bg-aviso-suave px-5 py-4">
      <TriangleAlert aria-hidden="true" className="h-5 w-5 shrink-0 text-aviso" strokeWidth={1.75} />
      <p className="min-w-0 flex-[1_1_320px] text-[14px] leading-snug text-tinta">
        {ilegible
          ? "Tu clave de IA guardada ya no se puede leer. Regístrala de nuevo para seguir recibiendo retroalimentación."
          : "Para recibir retroalimentación sobre tus soluciones, conecta tu cuenta de un proveedor de IA. Toma un par de minutos."}
      </p>
      <Link to="/acceso-ia" className={clasesBoton("normal")}>
        {ilegible ? "Registrar la clave" : "Configurar el acceso"}
      </Link>
    </div>
  );
}

/**
 * HU-13 y HU-21. El ejercicio que conviene retomar y, si ya pidió
 * retroalimentación, lo que le señaló la última: así sabe por dónde seguir sin
 * abrir el panel. Si la revisión no dejó nada pendiente, le recuerda marcarlo
 * como terminado, porque de eso depende desbloquear el nivel siguiente.
 */
function ParaSeguir({ ejercicio: e, ultima, puedePedir }: { ejercicio: EjercicioDeRuta; ultima: UltimaRetroalimentacion | null; puedePedir: boolean }) {
  const abrirConTransicion = useNavegarConTransicion();
  const destino = `/estudiante/ejercicios/${e.id}`;
  const estado = { titulo: e.titulo, grupo: e.grupo };
  const enCurso = e.estado === "en-curso";
  return (
    <section aria-labelledby="titulo-seguir" className="rounded-xl border border-linea bg-superficie">
      <div className="flex flex-col gap-5 p-7 sm:p-9">
        <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
          <Etiqueta tono={enCurso ? "destacado" : "neutro"}>{enCurso ? "Para retomar" : "Siguiente ejercicio"}</Etiqueta>
          <span className="inline-flex items-center gap-1.5 text-[13px] text-tinta-2">
            <GlifoChen figura={FIGURA_NIVEL[e.dificultad]} className="h-4 w-6" />
            {ETIQUETA_DIFICULTAD[e.dificultad]}
          </span>
          {e.actualizadoEn ? <span data-fecha className="text-[13px] text-tinta-3">Guardado {fechaRelativa(e.actualizadoEn)}</span> : null}
        </div>
        <h2 id="titulo-seguir" style={{ viewTransitionName: nombreTransicionTitulo("ejercicio", e.id) }} className="titular max-w-[26ch] text-[30px] leading-[1.08] text-tinta">
          {e.titulo}
        </h2>
        {enCurso ? <UltimaRevision ultima={ultima} puedePedir={puedePedir} /> : null}
        <div className="mt-1 flex flex-wrap items-center gap-x-5 gap-y-3">
          <Link to={destino} state={estado} onClick={(ev) => abrirConTransicion(ev, destino, { state: estado })} className={`${clasesBoton("primario")} group px-5`}>
            {enCurso ? "Continuar" : "Empezar"}
            <ArrowRight aria-hidden="true" className="h-4 w-4 transition-transform duration-200 group-hover:translate-x-0.5" strokeWidth={2} />
          </Link>
          <Link to={`/estudiante/grupos/${e.grupo.id}`} className="text-[14px] font-medium text-acento underline-offset-4 hover:underline">
            Ver la ruta de {e.grupo.nombre}
          </Link>
        </div>
      </div>
    </section>
  );
}

/**
 * Lo que dijo la última retroalimentación del ejercicio, o cómo pedirla si aún
 * no hay. Sin acceso a IA no se indica cómo pedirla: el aviso de arriba dice
 * qué hacer primero.
 */
function UltimaRevision({ ultima, puedePedir }: { ultima: UltimaRetroalimentacion | null; puedePedir: boolean }) {
  if (!ultima && !puedePedir) {
    return <p className="max-w-[68ch] text-[14px] leading-relaxed text-tinta-2">Aún no tienes retroalimentación sobre esta solución.</p>;
  }
  if (!ultima) {
    return (
      <p className="max-w-[68ch] text-[14px] leading-relaxed text-tinta-2">
        Aún no pides retroalimentación sobre esta solución. Cuando quieras una revisión, ábrela desde el ejercicio o con{" "}
        <kbd className="rounded-[4px] border border-linea-2 px-1 font-mono text-[11.5px] text-tinta">Ctrl+Enter</kbd>.
      </p>
    );
  }
  const { retroalimentacion: r, vigente } = ultima;
  const porTipo = (["falta", "sobra", "revisar", "acierto"] as const).map((tipo) => ({ tipo, n: r.observaciones.filter((o) => o.tipo === tipo).length })).filter((x) => x.n);
  const lista = vigente && pendientesDeLaRevision(ultima) === 0;
  return (
    <section aria-labelledby="titulo-revision" className="rounded-lg border-l-[3px] border-linea-2 bg-fondo/60 py-4 pl-5 pr-5">
      <h3 id="titulo-revision" className="text-[13px] font-semibold text-tinta">
        Tu última retroalimentación<span data-fecha className="font-normal text-tinta-3">, {fechaRelativa(r.creadoEn)}</span>
      </h3>
      <p className="mt-2 line-clamp-3 max-w-[68ch] text-[14.5px] leading-relaxed text-tinta">{r.resumen}</p>
      {porTipo.length ? (
        <ul aria-label="Observaciones" className="mt-3 flex flex-wrap gap-x-5 gap-y-1.5">
          {porTipo.map(({ tipo, n }) => (
            <li key={tipo} className="inline-flex items-center gap-1.5 text-[13px] text-tinta-2">
              <span aria-hidden="true" className={`h-2 w-2 rounded-full ${tipo === "acierto" ? "bg-ok" : tipo === "falta" ? "bg-aviso" : "bg-acento"}`} />
              <span className="font-semibold tabular-nums text-tinta">{n}</span> {ETIQUETA_TIPO_OBSERVACION[tipo].toLowerCase()}
            </li>
          ))}
        </ul>
      ) : null}
      {!vigente ? (
        <p className="mt-3 text-[13px] text-tinta-3">Cambiaste el diagrama después de esta revisión: puede que ya hayas atendido algo.</p>
      ) : lista ? (
        <p className="mt-3 text-[13.5px] leading-snug text-tinta">
          <span className="destacado font-medium">No quedaron observaciones pendientes.</span> Si tu solución está lista, márcala como terminada para avanzar en la ruta.
        </p>
      ) : null}
    </section>
  );
}

/** Ícono del estado de una solución: vacío o a medias. */
function IconoEstado({ estado }: { estado: EstadoResolucion }) {
  return (
    <svg viewBox="0 0 24 24" className="h-[18px] w-[18px] shrink-0" aria-hidden="true">
      <circle cx="12" cy="12" r="9" fill="none" stroke={estado === "en-curso" ? "var(--color-tinta-2)" : "var(--color-linea-2)"} strokeWidth="2" />
      {estado === "en-curso" ? <path d="M12 3a9 9 0 0 1 0 18z" fill="var(--color-tinta-2)" /> : null}
    </svg>
  );
}

/** Qué pasa con un pendiente, según su última revisión. */
function detalleDe(e: EjercicioDeRuta, ultima: UltimaRetroalimentacion | undefined): string {
  if (!ultima) return ETIQUETA_RESOLUCION[e.estado];
  if (!ultima.vigente) return "Cambió desde la última revisión";
  const n = pendientesDeLaRevision(ultima);
  return n ? `${plural(n, "observación", "observaciones")} por atender` : "Listo para marcar terminado";
}

/** HU-16. Los demás ejercicios disponibles que no ha terminado. */
function TambienPendiente({ ejercicios, ultimas }: { ejercicios: EjercicioDeRuta[]; ultimas: Map<number, UltimaRetroalimentacion> }) {
  const abrirConTransicion = useNavegarConTransicion();
  const visibles = ejercicios.slice(0, PENDIENTES_VISIBLES);
  return (
    <section aria-labelledby="titulo-pendientes" className="flex flex-col gap-3">
      <h2 id="titulo-pendientes" className="titular text-[20px] text-tinta">
        También pendiente
      </h2>
      <ul className="divide-y divide-linea rounded-xl border border-linea bg-superficie">
        {visibles.map((e) => {
          const destino = `/estudiante/ejercicios/${e.id}`;
          const estado = { titulo: e.titulo, grupo: e.grupo };
          return (
            <li key={e.id}>
              <Link
                to={destino}
                state={estado}
                onClick={(ev) => abrirConTransicion(ev, destino, { state: estado })}
                className="flex min-h-14 flex-wrap items-center gap-x-3 gap-y-1 px-5 py-3 transition-colors first:rounded-t-xl last:rounded-b-xl hover:bg-superficie-2/60"
              >
                <IconoEstado estado={e.estado} />
                <span className="min-w-0 flex-[1_1_200px] truncate text-[14.5px] text-tinta">{e.titulo}</span>
                <span className="inline-flex items-center gap-1.5 text-[13px] text-tinta-3">
                  <GlifoChen figura={FIGURA_NIVEL[e.dificultad]} className="h-3.5 w-5" />
                  {ETIQUETA_DIFICULTAD[e.dificultad]}
                </span>
                <span className="w-full text-[13px] text-tinta-2 sm:w-auto sm:min-w-[190px] sm:text-right">{detalleDe(e, ultimas.get(e.id))}</span>
              </Link>
            </li>
          );
        })}
      </ul>
      {ejercicios.length > visibles.length ? (
        <Link to="/estudiante/grupos" className="self-start text-[13.5px] font-medium text-acento underline-offset-4 hover:underline">
          Ver los {ejercicios.length} pendientes en Mis grupos
        </Link>
      ) : null}
    </section>
  );
}

/** HU-16. Avance en la ruta de un grupo: por nivel, y qué falta para el siguiente. */
function Avance({ ruta }: { ruta: RutaEstudiante }) {
  return (
    <section aria-labelledby={`avance-${ruta.grupo.id}`} className="flex flex-col gap-4 border-t-2 border-tinta pt-4">
      <div className="flex items-baseline justify-between gap-3">
        <h2 id={`avance-${ruta.grupo.id}`} className="text-[14px] font-semibold text-tinta">
          Tu avance en {ruta.grupo.nombre}
        </h2>
      </div>
      {ruta.total ? (
        <>
          <BarraAvance completados={ruta.completados} total={ruta.total} />
          <ol className="flex flex-col gap-2">
            {ruta.niveles.map((n) => {
              const listos = n.ejercicios.filter((e) => e.estado === "terminado").length;
              return (
                <li key={n.nivel} className={`flex items-center gap-2.5 text-[13.5px] ${n.desbloqueado ? "text-tinta" : "text-tinta-3"}`}>
                  <GlifoChen figura={FIGURA_NIVEL[n.nivel]} className={`h-4 w-6 ${n.desbloqueado ? "" : "opacity-40 grayscale"}`} />
                  <span className="flex-1">{ETIQUETA_DIFICULTAD[n.nivel]}</span>
                  <span className="tabular-nums">{n.desbloqueado ? `${listos} de ${n.ejercicios.length}` : "Bloqueado"}</span>
                </li>
              );
            })}
          </ol>
        </>
      ) : null}
      <p className="text-[13.5px] leading-snug text-tinta-2">{textoSiguiente(ruta)}</p>
      <Link to={`/estudiante/grupos/${ruta.grupo.id}`} className="self-start text-[13.5px] font-medium text-acento underline-offset-4 hover:underline">
        Ver la ruta completa
      </Link>
    </section>
  );
}

/** HU-10. Práctica libre: crear un diagrama o retomar uno reciente. */
function Practica({ practicas }: { practicas: DiagramaResumen[] | null }) {
  const abrirConTransicion = useNavegarConTransicion();
  // Lo editado más recientemente arriba; a igual fecha, el más nuevo, para que el orden no dependa de la respuesta.
  const recientes = practicas ? [...practicas].sort((a, b) => b.actualizadoEn.localeCompare(a.actualizadoEn) || b.id - a.id).slice(0, PRACTICAS_RECIENTES) : [];
  return (
    <section aria-labelledby="titulo-practica" className="flex flex-col gap-3 border-t-2 border-tinta pt-4">
      <div className="flex items-center justify-between gap-3">
        <h2 id="titulo-practica" className="text-[14px] font-semibold text-tinta">
          Práctica libre
        </h2>
        <Link to="/estudiante/practica" state={{ crear: true }} className={`${clasesBoton("silencioso")} -mr-2 h-8 px-2`}>
          <Plus aria-hidden="true" className="h-4 w-4" strokeWidth={2} />
          Nuevo diagrama
        </Link>
      </div>
      {!practicas ? (
        <div aria-label="Cargando" className="space-y-2">
          <Hueso className="h-3 w-full rounded" />
          <Hueso className="h-3 w-2/3 rounded" />
        </div>
      ) : !recientes.length ? (
        <p className="text-[13.5px] leading-relaxed text-tinta-2">Modela lo que quieras, sin ejercicio ni ruta: sirve para ensayar antes de resolver.</p>
      ) : (
        <ul className="flex flex-col">
          {recientes.map((d) => {
            const destino = `/estudiante/practica/${d.id}`;
            return (
              <li key={d.id}>
                <Link
                  to={destino}
                  onClick={(ev) => abrirConTransicion(ev, destino, { state: { titulo: d.titulo } })}
                  className="-mx-2 flex flex-col rounded-md px-2 py-2 transition-colors hover:bg-superficie-2"
                >
                  <span style={{ viewTransitionName: nombreTransicionTitulo("diagrama", d.id) }} className="truncate text-[14px] font-medium text-tinta">
                    {d.titulo}
                  </span>
                  <span data-fecha className="text-[12.5px] text-tinta-3">
                    {plural(d.elementos, "elemento", "elementos")}, editado {fechaRelativa(d.actualizadoEn)}
                  </span>
                </Link>
              </li>
            );
          })}
        </ul>
      )}
      {practicas && practicas.length > PRACTICAS_RECIENTES ? (
        <Link to="/estudiante/practica" className="self-start text-[13.5px] font-medium text-acento underline-offset-4 hover:underline">
          Ver los {practicas.length} diagramas
        </Link>
      ) : null}
    </section>
  );
}

function Bloque({ titulo, children, accion }: { titulo: string; children: ReactNode; accion: ReactNode }) {
  return (
    <section className="flex flex-col items-start gap-3 rounded-xl border border-linea bg-superficie p-7 sm:p-9">
      <h2 className="titular text-[24px] text-tinta">{titulo}</h2>
      <p className="max-w-[56ch] text-[14.5px] leading-relaxed text-tinta-2">{children}</p>
      <div className="mt-2">{accion}</div>
    </section>
  );
}

function SinGrupos() {
  return (
    <Bloque
      titulo="Aún no integras ningún grupo"
      accion={
        <Link to="/estudiante/practica" state={{ crear: true }} className={clasesBoton("primario")}>
          Crear un diagrama libre
        </Link>
      }
    >
      Tu docente te agrega al grupo de tu sección; desde ahí tendrás la ruta de ejercicios. Mientras tanto, puedes practicar con tus propios diagramas.
    </Bloque>
  );
}

function TodoAlDia({ completoTodo }: { completoTodo: boolean }) {
  return (
    <Bloque
      titulo={completoTodo ? "Terminaste todos tus ejercicios" : "Estás al día"}
      accion={
        <Link to="/estudiante/practica" state={{ crear: true }} className={clasesBoton("normal")}>
          Practicar con un diagrama libre
        </Link>
      }
    >
      {completoTodo
        ? "Completaste la ruta de tus grupos. Si el docente agrega ejercicios, aparecerán aquí."
        : "No tienes ejercicios disponibles por hacer. Cuando el docente publique más, aparecerán aquí."}
    </Bloque>
  );
}
