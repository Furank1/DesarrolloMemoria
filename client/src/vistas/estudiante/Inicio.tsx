import {
  ETIQUETA_DIFICULTAD,
  ETIQUETA_TIPO_OBSERVACION,
  type DiagramaGuardado,
  type DiagramaResumen,
  type RutaEstudiante,
  type UltimaRetroalimentacion,
} from "@der/shared";
import { useEffect, useState, type ReactNode } from "react";
import { Link } from "react-router-dom";
import { api, mensajeDe } from "../../api/cliente";
import { GlifoChen } from "../../componentes/Accesos";
import { MiniaturaDiagrama } from "../../diagramador/Miniatura";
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
 * ramo busca al entrar: dónde lo dejé (el último diagrama en que trabajó, de
 * un ejercicio o de práctica libre, con lo que dijo su última
 * retroalimentación), qué más tengo pendiente, cuánto me falta para el nivel
 * siguiente y mis diagramas de práctica. Lo que no ayuda a decidir (atajos del diagramador, el detalle del
 * acceso a IA cuando funciona) vive en su propia vista.
 */

/** Cuántos pendientes y diagramas de práctica se listan; el resto, en sus vistas. */
const PENDIENTES_VISIBLES = 5;
const PRACTICAS_RECIENTES = 3;

/** Inicio del estudiante (HU-09, HU-13, HU-16 y HU-21). */
export function InicioEstudiante() {
  const usuario = useSesion((s) => s.usuario)!;
  const nombre = usuario.nombre.split(" ")[0];
  const [grupos, setGrupos] = useState<RutaEstudiante[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const ultimas = useUltimasRetroalimentaciones();
  const [practicas, setPracticas] = useState<DiagramaResumen[] | null>(null);
  /** undefined mientras carga; null si aún no trabaja en ningún diagrama. */
  const [ultimo, setUltimo] = useState<DiagramaGuardado | null | undefined>(undefined);
  const [errorUltimo, setErrorUltimo] = useState<string | null>(null);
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

  useEffect(() => {
    api<{ diagrama: DiagramaGuardado | null }>("/diagramas/ultimo")
      .then((r) => setUltimo(r.diagrama))
      .catch((err: unknown) => setErrorUltimo(mensajeDe(err, "No se pudo cargar tu último diagrama.")));
  }, []);

  const ejercicios = grupos ? ejerciciosDeRutas(grupos) : null;
  const todosPendientes = ejercicios ? pendientesDe(ejercicios) : [];
  // La solución que ya se muestra para retomar no se repite en los pendientes.
  const pendientes = todosPendientes.filter((e) => e.id !== ultimo?.ejercicioId);
  const conEjercicios = !!ejercicios?.length;

  return (
    <Pagina titulo={`Hola, ${nombre}`}>
      {/* El acceso a IA aparece solo cuando impide recibir retroalimentación. */}
      {conEjercicios && acceso && acceso.estado !== "listo" ? <AvisoIA ilegible={acceso.estado === "ilegible"} className="mb-10" /> : null}

      <div className="grid gap-x-12 gap-y-12 lg:grid-cols-[minmax(0,1fr)_minmax(280px,340px)]">
        <div className="flex min-w-0 flex-col gap-12">
          {error || errorUltimo ? (
            <p role="alert" className="border-[1.5px] border-tinta bg-superficie p-6 text-[14px] text-error">
              {error ?? errorUltimo}
            </p>
          ) : !grupos || ultimo === undefined ? (
            <section aria-label="Cargando" className="border-[1.5px] border-tinta bg-superficie">
              <Hueso className="h-[240px] w-full rounded-none" />
              <div className="p-8">
                <Hueso className="h-4 w-32 rounded" />
                <Hueso className="mt-4 h-8 w-72 rounded" />
              </div>
            </section>
          ) : ultimo ? (
            <Retomar diagrama={ultimo} ejercicio={ejercicios?.find((e) => e.id === ultimo.ejercicioId) ?? null} ultimas={ultimas} puedePedir={acceso?.estado === "listo"} />
          ) : (
            <SinDiagramas />
          )}

          {/* Si lo único pendiente es lo que se retoma arriba, no hay nada más que listar. */}
          {grupos && (pendientes.length || !todosPendientes.length) ? (
            <Pendientes ejercicios={pendientes} sinGrupos={!grupos.length} completoTodo={conEjercicios && !!ejercicios?.every((e) => e.estado === "terminado")} ultimas={ultimas} />
          ) : null}
        </div>

        <aside className="flex min-w-0 flex-col gap-10">
          {grupos?.map((ruta) => <Avance key={ruta.grupo.id} ruta={ruta} />)}
          <Practica practicas={practicas} />
        </aside>
      </div>
    </Pagina>
  );
}

/**
 * HU-09, HU-13 y HU-21. El último diagrama en que trabajó, sea la solución de
 * un ejercicio o una práctica libre, como una lámina: arriba el dibujo tal
 * como lo dejó, con un rótulo discreto que dice que es lo último editado, y
 * abajo de dónde viene, su título y, en un ejercicio en curso, lo que le
 * señaló la última retroalimentación, para saber por dónde seguir sin abrir
 * el panel. El nivel solo existe en los ejercicios de un grupo.
 */
function Retomar({
  diagrama: d,
  ejercicio: e,
  ultimas,
  puedePedir,
}: {
  diagrama: DiagramaGuardado;
  ejercicio: EjercicioDeRuta | null;
  ultimas: Map<number, UltimaRetroalimentacion>;
  puedePedir: boolean;
}) {
  const abrirConTransicion = useNavegarConTransicion();
  const destino = d.ejercicioId !== null ? `/estudiante/ejercicios/${d.ejercicioId}` : `/estudiante/practica/${d.id}`;
  const estado = e ? { titulo: e.titulo, grupo: e.grupo } : { titulo: d.titulo };
  return (
    <section aria-labelledby="titulo-retomar" className="border-[1.5px] border-tinta bg-superficie">
      <div className="cuadriculado relative h-[240px] border-b-[1.5px] border-tinta">
        <span className="rotulo absolute left-4 top-3 text-[10px] text-tinta-3">Lo último que editaste</span>
        {d.contenido.nodos.length ? (
          <MiniaturaDiagrama diagrama={d.contenido} className="h-full w-full px-6 pb-5 pt-9" />
        ) : (
          <p className="grid h-full place-items-center font-mono text-[12px] text-tinta-3">Diagrama vacío</p>
        )}
      </div>
      <div className="flex flex-col gap-[18px] px-6 py-7 sm:px-8">
        <div className="flex flex-col gap-2.5">
          <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5">
            <span className="border border-tinta px-2 py-0.5 font-mono text-[11.5px] leading-4 text-tinta">{e ? e.grupo.nombre : d.ejercicioId !== null ? "Ejercicio" : "Práctica libre"}</span>
            {e ? (
              <span className="inline-flex items-center gap-1.5 text-[13px] text-tinta-2">
                <GlifoChen figura={FIGURA_NIVEL[e.dificultad]} className="h-3.5 w-5" />
                {ETIQUETA_DIFICULTAD[e.dificultad]}
              </span>
            ) : null}
          </div>
          {/* La práctica libre no lleva nombre de transición: el mismo diagrama ya lo usa en la lista de la derecha. */}
          <h2 id="titulo-retomar" style={e ? { viewTransitionName: nombreTransicionTitulo("ejercicio", e.id) } : undefined} className="titular max-w-[28ch] text-[32px] leading-[1.1] text-tinta">
            {d.titulo}
          </h2>
        </div>
        {e?.estado === "en-curso" ? <UltimaRevision ultima={ultimas.get(e.id) ?? null} puedePedir={puedePedir} /> : null}
        <div>
          <Link to={destino} state={estado} onClick={(ev) => abrirConTransicion(ev, destino, { state: estado })} className={`${clasesBoton("primario")} h-11 px-5`}>
            Continuar
          </Link>
        </div>
      </div>
    </section>
  );
}

/** Mientras no trabaje en ningún diagrama, el lugar de la lámina queda en blanco y dice qué aparecerá ahí. */
function SinDiagramas() {
  return (
    <section aria-labelledby="titulo-sin-diagramas" className="border-[1.5px] border-tinta bg-superficie">
      <div className="cuadriculado grid h-[240px] place-items-center border-b-[1.5px] border-tinta">
        {/* Una entidad y una relación por dibujar, en punteado. */}
        <svg aria-hidden="true" viewBox="0 0 260 80" className="w-[220px]">
          <g fill="none" stroke="var(--color-tinta-3)" strokeWidth="1.5" strokeDasharray="5 4">
            <rect x="2" y="18" width="110" height="44" rx="2" />
            <path d="M112 40 L152 40" />
            <path d="M206 6 L258 40 L206 74 L154 40 Z" strokeLinejoin="round" />
          </g>
        </svg>
      </div>
      <div className="flex flex-col gap-2 px-6 py-7 sm:px-8">
        <h2 id="titulo-sin-diagramas" className="titular text-[24px] text-tinta">
          Aún no trabajas en ningún diagrama
        </h2>
        <p className="max-w-[56ch] text-[14.5px] leading-relaxed text-tinta-2">Cuando empieces uno, de un ejercicio o de práctica libre, aparecerá aquí para que lo retomes.</p>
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

/**
 * HU-16. Los ejercicios disponibles que no ha terminado, como filas con regla.
 * Sin pendientes, dice por qué: no integra ningún grupo, terminó la ruta o el
 * docente aún no publica más.
 */
function Pendientes({
  ejercicios,
  sinGrupos,
  completoTodo,
  ultimas,
}: {
  ejercicios: EjercicioDeRuta[];
  sinGrupos: boolean;
  completoTodo: boolean;
  ultimas: Map<number, UltimaRetroalimentacion>;
}) {
  const abrirConTransicion = useNavegarConTransicion();
  const visibles = ejercicios.slice(0, PENDIENTES_VISIBLES);
  return (
    <section aria-labelledby="titulo-pendientes" className="flex flex-col">
      <Encabezado id="titulo-pendientes" titulo="Pendientes" cuenta={ejercicios.length || undefined} />
      {!ejercicios.length ? (
        <p className="max-w-[60ch] pt-3 text-[14px] leading-relaxed text-tinta-2">
          {sinGrupos
            ? "Aún no integras ningún grupo. Tu docente te agrega al de tu sección; desde ahí tendrás la ruta de ejercicios."
            : completoTodo
              ? "Terminaste todos tus ejercicios. Si el docente agrega más a tu ruta, aparecerán aquí."
              : "Estás al día: no tienes ejercicios disponibles por hacer. Cuando el docente publique más, aparecerán aquí."}
        </p>
      ) : null}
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

