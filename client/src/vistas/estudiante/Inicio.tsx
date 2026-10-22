import {
  ETIQUETA_DIFICULTAD,
  ETIQUETA_TIPO_OBSERVACION,
  type DiagramaResumen,
  type RutaEstudiante,
  type UltimaRetroalimentacion,
} from "@der/shared";
import { useEffect, useState, type ReactNode } from "react";
import { Link } from "react-router-dom";
import { api, mensajeDe } from "../../api/cliente";
import { GlifoChen } from "../../componentes/Accesos";
import { Hueso } from "../../componentes/Esqueletos";
import { clasesBoton } from "../../componentes/Formulario";
import { Pagina } from "../../componentes/Shell";
import { useAccesoIA } from "../../ia/estado";
import { useSesion } from "../../estado/sesion";
import { fechaRelativa } from "../../utilidades/fechas";
import { plural } from "../../utilidades/texto";
import { nombreTransicionTitulo, useNavegarConTransicion } from "../../utilidades/transiciones";
import {
  AvisoIA,
  BarraAvance,
  claseMarca,
  detalleDe,
  ejerciciosDeRutas,
  FIGURA_NIVEL,
  pendientesDe,
  pendientesDeLaRevision,
  textoSiguiente,
  useUltimasRetroalimentaciones,
  type EjercicioDeRuta,
} from "./avance";

/*
 * Inicio del estudiante. Responde, en este orden, lo que un estudiante del
 * ramo busca al entrar: qué hago ahora y dónde lo dejé (el ejercicio por
 * retomar, con lo que dijo su última retroalimentación), qué más tengo
 * pendiente, cuánto me falta para el nivel siguiente y mis diagramas de
 * práctica. Lo que no ayuda a decidir (atajos del diagramador, el detalle del
 * acceso a IA cuando funciona) vive en su propia vista.
 */

/** Cuántos pendientes y diagramas de práctica se listan; el resto, en sus vistas. */
const PENDIENTES_VISIBLES = 5;
const PRACTICAS_RECIENTES = 3;

/** Inicio del estudiante (HU-13, HU-16 y HU-21). */
export function InicioEstudiante() {
  const usuario = useSesion((s) => s.usuario)!;
  const nombre = usuario.nombre.split(" ")[0];
  const [grupos, setGrupos] = useState<RutaEstudiante[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const ultimas = useUltimasRetroalimentaciones();
  const [practicas, setPracticas] = useState<DiagramaResumen[] | null>(null);
  const acceso = useAccesoIA((s) => s.acceso);
  const cargarAcceso = useAccesoIA((s) => s.cargar);

  useEffect(() => {
    api<{ grupos: RutaEstudiante[] }>("/progresion")
      .then((r) => setGrupos(r.grupos))
      .catch((err: unknown) => setError(mensajeDe(err, "No se pudieron cargar tus ejercicios.")));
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
      {conEjercicios && acceso && acceso.estado !== "listo" ? <AvisoIA ilegible={acceso.estado === "ilegible"} className="mb-10" /> : null}

      <div className="grid gap-x-12 gap-y-12 lg:grid-cols-[minmax(0,1fr)_minmax(280px,340px)]">
        <div className="flex min-w-0 flex-col gap-12">
          {error ? (
            <p role="alert" className="border-[1.5px] border-tinta bg-superficie p-6 text-[14px] text-error">
              {error}
            </p>
          ) : !grupos ? (
            <section aria-label="Cargando" className="border-[1.5px] border-tinta bg-superficie p-8">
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

/**
 * HU-13 y HU-21. El ejercicio que conviene retomar, como una hoja enmarcada:
 * dónde está, su título, el comienzo del enunciado, un cajetín con sus datos y,
 * si ya pidió retroalimentación, lo que le señaló la última, para saber por
 * dónde seguir sin abrir el panel. Si la revisión no dejó nada pendiente, le
 * recuerda marcarlo como terminado, porque de eso depende desbloquear el nivel
 * siguiente.
 */
function ParaSeguir({ ejercicio: e, ultima, puedePedir }: { ejercicio: EjercicioDeRuta; ultima: UltimaRetroalimentacion | null; puedePedir: boolean }) {
  const abrirConTransicion = useNavegarConTransicion();
  const destino = `/estudiante/ejercicios/${e.id}`;
  const estado = { titulo: e.titulo, grupo: e.grupo };
  const enCurso = e.estado === "en-curso";
  return (
    <section aria-labelledby="titulo-seguir" className="border-[1.5px] border-tinta bg-superficie">
      <div className="flex flex-col gap-[18px] px-6 py-7 sm:px-8">
        <div className="flex flex-col gap-1.5">
          <span className="rotulo">
            {enCurso ? "Para continuar" : "Siguiente ejercicio"} · {ETIQUETA_DIFICULTAD[e.dificultad]} · {e.grupo.nombre}
          </span>
          <h2 id="titulo-seguir" style={{ viewTransitionName: nombreTransicionTitulo("ejercicio", e.id) }} className="titular max-w-[28ch] text-[32px] leading-[1.1] text-tinta">
            {e.titulo}
          </h2>
        </div>
        {e.extracto ? <p className="max-w-[62ch] font-serif text-[16px] leading-[1.55] text-tinta-2">{e.extracto}</p> : null}
        <dl className="grid grid-cols-3 border-y border-tinta font-mono text-[13px] text-tinta">
          <div className="border-r border-linea py-2.5 pr-3">
            <dt className="rotulo text-[10px]">Guardado</dt>
            <dd data-fecha>{e.actualizadoEn ? fechaRelativa(e.actualizadoEn) : "sin abrir"}</dd>
          </div>
          <div className="border-r border-linea px-3 py-2.5">
            <dt className="rotulo text-[10px]">Revisiones</dt>
            <dd className="tabular-nums">{e.retroalimentaciones}</dd>
          </div>
          <div className="px-3 py-2.5">
            <dt className="rotulo text-[10px]">Nivel</dt>
            <dd className="flex items-center gap-1.5">
              <GlifoChen figura={FIGURA_NIVEL[e.dificultad]} className="h-3.5 w-5" />
              {ETIQUETA_DIFICULTAD[e.dificultad]}
            </dd>
          </div>
        </dl>
        {enCurso ? <UltimaRevision ultima={ultima} puedePedir={puedePedir} /> : null}
        <div className="flex flex-wrap items-center gap-x-5 gap-y-3">
          <Link to={destino} state={estado} onClick={(ev) => abrirConTransicion(ev, destino, { state: estado })} className={`${clasesBoton("primario")} h-11 px-5`}>
            {enCurso ? "Continuar" : "Empezar"}
          </Link>
          <Link to={`/estudiante/grupos/${e.grupo.id}`} className="enlace text-[14px]">
            Ver la ruta de {e.grupo.nombre}
          </Link>
        </div>
      </div>
    </section>
  );
}

/** Qué marca lleva cada tipo de observación: el acierto, un visto; lo demás, un cuadro de su color. */
const COLOR_TIPO = { acierto: "bg-ok", falta: "bg-aviso", sobra: "bg-error", revisar: "bg-tinta" } as const;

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
        <kbd className="border border-linea-2 px-1 font-mono text-[11.5px] text-tinta">Ctrl+Enter</kbd>.
      </p>
    );
  }
  const { retroalimentacion: r, vigente } = ultima;
  const porTipo = (["falta", "sobra", "revisar", "acierto"] as const).map((tipo) => ({ tipo, n: r.observaciones.filter((o) => o.tipo === tipo).length })).filter((x) => x.n);
  const lista = vigente && pendientesDeLaRevision(ultima) === 0;
  return (
    <section aria-labelledby="titulo-revision" className="flex flex-col gap-2">
      <h3 id="titulo-revision" className="rotulo">
        Tu última retroalimentación<span data-fecha>, {fechaRelativa(r.creadoEn)}</span>
      </h3>
      <p className="line-clamp-3 max-w-[68ch] text-[14.5px] leading-relaxed text-tinta">{r.resumen}</p>
      {porTipo.length ? (
        <ul aria-label="Observaciones" className="flex flex-wrap gap-x-5 gap-y-1.5">
          {porTipo.map(({ tipo, n }) => (
            <li key={tipo} className="inline-flex items-center gap-1.5 text-[13px] text-tinta-2">
              <span aria-hidden="true" className={`h-2 w-2 ${COLOR_TIPO[tipo]}`} />
              <span className="font-mono font-medium tabular-nums text-tinta">{n}</span> {ETIQUETA_TIPO_OBSERVACION[tipo].toLowerCase()}
            </li>
          ))}
        </ul>
      ) : null}
      {!vigente ? (
        <p className="text-[13px] text-tinta-3">Cambiaste el diagrama después de esta revisión: puede que ya hayas atendido algo.</p>
      ) : lista ? (
        <p className="text-[13.5px] leading-snug text-tinta">
          <span className="destacado">No quedaron observaciones pendientes.</span> Si tu solución está lista, márcala como terminada para avanzar en la ruta.
        </p>
      ) : null}
    </section>
  );
}

/** Encabezado de una sección de filas: el título sobre una regla de tinta y, a la derecha, su acción. */
function Encabezado({ id, titulo, cuenta, children }: { id: string; titulo: string; cuenta?: number; children?: ReactNode }) {
  return (
    <div className="flex min-h-[46px] items-center justify-between gap-3 border-b-[1.5px] border-tinta pb-2.5">
      <h2 id={id} className="text-[18px] font-semibold text-tinta">
        {titulo} {cuenta !== undefined ? <span className="font-mono text-[14px] font-normal text-tinta-3">{cuenta}</span> : null}
      </h2>
      {children}
    </div>
  );
}

/** HU-16. Los demás ejercicios disponibles que no ha terminado, como filas con regla. */
function TambienPendiente({ ejercicios, ultimas }: { ejercicios: EjercicioDeRuta[]; ultimas: Map<number, UltimaRetroalimentacion> }) {
  const abrirConTransicion = useNavegarConTransicion();
  const visibles = ejercicios.slice(0, PENDIENTES_VISIBLES);
  return (
    <section aria-labelledby="titulo-pendientes" className="flex flex-col">
      <Encabezado id="titulo-pendientes" titulo="También pendiente" cuenta={ejercicios.length} />
      <ul>
        {visibles.map((e) => {
          const destino = `/estudiante/ejercicios/${e.id}`;
          const estado = { titulo: e.titulo, grupo: e.grupo };
          return (
            <li key={e.id}>
              <Link
                to={destino}
                state={estado}
                onClick={(ev) => abrirConTransicion(ev, destino, { state: estado })}
                className="group flex min-h-12 flex-wrap items-center gap-x-3 gap-y-1 border-b border-linea py-2"
              >
                <span aria-hidden="true" className={claseMarca(e.estado)} />
                <span className={`min-w-0 flex-[1_1_200px] truncate text-[14.5px] text-tinta group-hover:underline group-hover:underline-offset-[3px] ${e.estado === "en-curso" ? "font-semibold" : ""}`}>{e.titulo}</span>
                <span className="inline-flex items-center gap-1.5 text-[13px] text-tinta-2">
                  <GlifoChen figura={FIGURA_NIVEL[e.dificultad]} className="h-3.5 w-5" />
                  {ETIQUETA_DIFICULTAD[e.dificultad]}
                </span>
                <span className="w-full font-mono text-[12px] text-tinta-3 sm:w-auto sm:min-w-[200px] sm:text-right">{detalleDe(e, ultimas.get(e.id))}</span>
              </Link>
            </li>
          );
        })}
      </ul>
      {ejercicios.length > visibles.length ? (
        <Link to="/estudiante/grupos" className="enlace mt-3 self-start text-[13.5px]">
          Ver los {ejercicios.length} pendientes en Mis grupos
        </Link>
      ) : null}
    </section>
  );
}

/** HU-16. Avance en la ruta de un grupo: una marca por ejercicio, cada nivel y qué falta para el siguiente. */
function Avance({ ruta }: { ruta: RutaEstudiante }) {
  return (
    <section aria-labelledby={`avance-${ruta.grupo.id}`} className="flex flex-col gap-3">
      <div className="flex flex-col gap-1 border-b-[1.5px] border-tinta pb-2.5">
        <span className="rotulo">Ruta</span>
        <h2 id={`avance-${ruta.grupo.id}`} className="text-[16px] font-semibold leading-snug text-tinta">
          Tu avance en {ruta.grupo.nombre}
        </h2>
      </div>
      {ruta.total ? (
        <>
          <BarraAvance ruta={ruta} />
          <ol className="border-t border-linea">
            {ruta.niveles.map((n) => {
              const listos = n.ejercicios.filter((e) => e.estado === "terminado").length;
              return (
                <li key={n.nivel} className={`flex min-h-10 items-center gap-2.5 border-b border-linea text-[14px] ${n.desbloqueado ? "text-tinta" : "text-tinta-3"}`}>
                  <GlifoChen figura={FIGURA_NIVEL[n.nivel]} className={`h-4 w-6 ${n.desbloqueado ? "" : "opacity-40 grayscale"}`} />
                  <span className="flex-1">{ETIQUETA_DIFICULTAD[n.nivel]}</span>
                  <span className="font-mono text-[12px] tabular-nums text-tinta-3">{n.desbloqueado ? `${listos}/${n.ejercicios.length}` : "bloqueado"}</span>
                </li>
              );
            })}
          </ol>
        </>
      ) : null}
      <p className="text-[13.5px] leading-snug text-tinta-2">{textoSiguiente(ruta)}</p>
      <Link to={`/estudiante/grupos/${ruta.grupo.id}`} className="enlace self-start text-[13.5px]">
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
    <section aria-labelledby="titulo-practica" className="flex flex-col">
      <Encabezado id="titulo-practica" titulo="Práctica libre">
        <Link to="/estudiante/practica" state={{ crear: true }} className={`${clasesBoton("normal")} h-9 px-3.5 text-[13px]`}>
          Nuevo diagrama
        </Link>
      </Encabezado>
      {!practicas ? (
        <div aria-label="Cargando" className="space-y-2 pt-3">
          <Hueso className="h-3 w-full" />
          <Hueso className="h-3 w-2/3" />
        </div>
      ) : !recientes.length ? (
        <p className="pt-3 text-[13.5px] leading-relaxed text-tinta-2">Modela lo que quieras, sin ejercicio ni ruta: sirve para ensayar antes de resolver.</p>
      ) : (
        <ul>
          {recientes.map((d) => {
            const destino = `/estudiante/practica/${d.id}`;
            return (
              <li key={d.id}>
                <Link
                  to={destino}
                  onClick={(ev) => abrirConTransicion(ev, destino, { state: { titulo: d.titulo } })}
                  className="group flex min-h-12 flex-col justify-center border-b border-linea py-2"
                >
                  <span style={{ viewTransitionName: nombreTransicionTitulo("diagrama", d.id) }} className="truncate text-[14px] text-tinta group-hover:underline group-hover:underline-offset-[3px]">
                    {d.titulo}
                  </span>
                  <span data-fecha className="font-mono text-[12px] text-tinta-3">
                    {plural(d.elementos, "elemento", "elementos")} · {fechaRelativa(d.actualizadoEn)}
                  </span>
                </Link>
              </li>
            );
          })}
        </ul>
      )}
      {practicas && practicas.length > PRACTICAS_RECIENTES ? (
        <Link to="/estudiante/practica" className="enlace mt-3 self-start text-[13.5px]">
          Ver los {practicas.length} diagramas
        </Link>
      ) : null}
      <p className="mt-2.5 text-[13px] text-tinta-3">Diagramas propios, sin revisión automática.</p>
    </section>
  );
}

function Bloque({ titulo, children, accion }: { titulo: string; children: ReactNode; accion: ReactNode }) {
  return (
    <section className="flex flex-col items-start gap-3 border-[1.5px] border-tinta bg-superficie px-6 py-7 sm:px-8">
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
