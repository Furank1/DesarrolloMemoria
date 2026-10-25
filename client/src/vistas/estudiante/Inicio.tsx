import {
  ETIQUETA_DIFICULTAD,
  ETIQUETA_TIPO_OBSERVACION,
  type DiagramaGuardado,
  type DiagramaResumen,
  type EstadoAccesoIA,
  type RutaEstudiante,
  type UltimaRetroalimentacion,
} from "@der/shared";
import { AnimatePresence, m } from "motion/react";
import { ArrowRight, ChevronLeft, ChevronRight, Lock } from "lucide-react";
import { useEffect, useState, type ReactNode } from "react";
import { Link } from "react-router-dom";
import { api, mensajeDe } from "../../api/cliente";
import { GlifoChen } from "../../componentes/Accesos";
import { Hueso } from "../../componentes/Esqueletos";
import { Pagina } from "../../componentes/Shell";
import { MiniaturaDiagrama } from "../../diagramador/Miniatura";
import { useSesion } from "../../estado/sesion";
import { useAccesoIA } from "../../ia/estado";
import { transicion } from "../../movimiento";
import { fechaRelativa } from "../../utilidades/fechas";
import { nombreTransicionTitulo, useNavegarConTransicion } from "../../utilidades/transiciones";
import {
  AvisoIA,
  BarraAvance,
  claseMarca,
  ejerciciosDeRutas,
  FIGURA_NIVEL,
  pendientesDeLaRevision,
  textoSiguiente,
  useUltimasRetroalimentaciones,
  type EjercicioDeRuta,
} from "./avance";

/*
 * Inicio del estudiante. Responde, en este orden, lo que un estudiante del
 * ramo busca al entrar: dónde lo dejé (el último diagrama en que trabajó, de
 * un ejercicio o de práctica libre, con lo que dijo su última
 * retroalimentación), cómo va su ruta y, al costado, cuánto lleva hecho y si
 * puede recibir retroalimentación. Lo que no ayuda a decidir (atajos del
 * diagramador, el detalle del acceso a IA) vive en su propia vista.
 */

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
    api<{ diagrama: DiagramaGuardado | null }>("/diagramas/ultimo")
      .then((r) => setUltimo(r.diagrama))
      .catch((err: unknown) => setErrorUltimo(mensajeDe(err, "No se pudo cargar tu último diagrama.")));
    void cargarAcceso();
  }, [cargarAcceso]);

  const ejercicios = grupos ? ejerciciosDeRutas(grupos) : null;
  const ejercicioUltimo = ejercicios?.find((e) => e.id === ultimo?.ejercicioId) ?? null;

  return (
    <Pagina titulo={`Hola, ${nombre}`}>
      {/* El acceso a IA aparece solo cuando impide recibir retroalimentación. */}
      {ejercicios?.length && acceso && acceso.estado !== "listo" ? <AvisoIA ilegible={acceso.estado === "ilegible"} className="mb-10" /> : null}

      <div className="grid gap-x-12 gap-y-12 lg:grid-cols-[minmax(0,1fr)_minmax(240px,300px)]">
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
            <Retomar diagrama={ultimo} ejercicio={ejercicioUltimo} ultimas={ultimas} puedePedir={acceso?.estado === "listo"} />
          ) : (
            <SinDiagramas />
          )}

          {/* Se abre en el grupo del diagrama que se retoma, si viene de uno. */}
          {grupos ? <Rutas grupos={grupos} inicial={ejercicioUltimo?.grupo.id ?? null} /> : null}
        </div>

        <aside aria-label="Resumen" className="flex min-w-0 flex-col gap-8">
          <Cifras ejercicios={ejercicios} practicas={practicas} />
          <EstadoIA estado={acceso?.estado ?? null} />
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
 *
 * Toda la lámina abre el diagrama: el enlace es el título y su área se estira
 * sobre la tarjeta, así el lector de pantalla oye solo el título y el resto se
 * sigue leyendo como texto. Al pasar el puntero la hoja se levanta sobre una
 * sombra de tinta y la flecha avanza.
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
  const transicionTitulo = d.ejercicioId !== null ? nombreTransicionTitulo("ejercicio", d.ejercicioId) : nombreTransicionTitulo("diagrama", d.id);
  return (
    <section
      aria-labelledby="titulo-retomar"
      className="group relative border-[1.5px] border-tinta bg-superficie transition-[translate,box-shadow] duration-[var(--dur-normal)] ease-[var(--curva)] hover:-translate-x-[3px] hover:-translate-y-[3px] hover:shadow-[4px_4px_0_var(--color-tinta)] active:translate-x-0 active:translate-y-0 active:shadow-none has-[a:focus-visible]:outline-2 has-[a:focus-visible]:outline-offset-4 has-[a:focus-visible]:outline-tinta motion-reduce:hover:translate-x-0 motion-reduce:hover:translate-y-0"
    >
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
          <div className="flex items-start justify-between gap-4">
            <h2 id="titulo-retomar" style={{ viewTransitionName: transicionTitulo }} className="titular max-w-[28ch] text-[32px] leading-[1.1] text-tinta">
              <Link
                to={destino}
                state={estado}
                onClick={(ev) => abrirConTransicion(ev, destino, { state: estado })}
                className="decoration-[1.5px] underline-offset-[5px] outline-none after:absolute after:inset-0 group-hover:underline"
              >
                {d.titulo}
              </Link>
            </h2>
            <ArrowRight
              aria-hidden="true"
              className="mt-2 h-6 w-6 shrink-0 text-tinta-3 transition-[translate,color] duration-[var(--dur-normal)] ease-[var(--curva)] group-hover:translate-x-1 group-hover:text-tinta"
              strokeWidth={1.75}
            />
          </div>
        </div>
        {e?.estado === "en-curso" ? <UltimaRevision ultima={ultimas.get(e.id) ?? null} puedePedir={puedePedir} /> : null}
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

/**
 * HU-16. La ruta de sus grupos, una a la vez: los niveles en columnas con sus
 * ejercicios, como en la vista del grupo pero sin minimundos ni revisiones.
 * Con varios grupos, unas flechas pasan de uno a otro; la ruta entra desde el
 * lado hacia el que se avanzó.
 */
function Rutas({ grupos, inicial }: { grupos: RutaEstudiante[]; inicial: number | null }) {
  const [elegido, setElegido] = useState<{ id: number; sentido: number } | null>(null);
  if (!grupos.length) {
    return (
      <section aria-labelledby="titulo-ruta" className="flex flex-col">
        <h2 id="titulo-ruta" className="border-b-[1.5px] border-tinta pb-2.5 text-[18px] font-semibold text-tinta">
          Tu ruta
        </h2>
        <p className="max-w-[60ch] pt-3 text-[14px] leading-relaxed text-tinta-2">
          Aún no integras ningún grupo. Tu docente te agrega al de tu sección; desde ahí tendrás la ruta de ejercicios.
        </p>
      </section>
    );
  }
  const idActual = elegido?.id ?? inicial ?? grupos[0]!.grupo.id;
  const indice = Math.max(0, grupos.findIndex((g) => g.grupo.id === idActual));
  const ruta = grupos[indice]!;
  const sentido = elegido?.sentido ?? 0;
  const ir = (paso: number) => setElegido({ id: grupos[indice + paso]!.grupo.id, sentido: paso });

  return (
    <section aria-labelledby="titulo-ruta" aria-roledescription={grupos.length > 1 ? "carrusel" : undefined} className="flex flex-col">
      <div className="flex min-h-[46px] flex-wrap items-center justify-between gap-x-4 gap-y-2 border-b-[1.5px] border-tinta pb-2.5">
        <div className="flex min-w-0 flex-col gap-0.5">
          <span className="rotulo text-[10px]">Ruta</span>
          <h2 id="titulo-ruta" className="truncate text-[18px] font-semibold text-tinta">
            <Link to={`/estudiante/grupos/${ruta.grupo.id}`} className="hover:underline hover:underline-offset-[3px]">
              {ruta.grupo.nombre}
            </Link>
          </h2>
        </div>
        {grupos.length > 1 ? (
          <div className="flex items-center gap-1.5">
            <span aria-live="polite" className="mr-1 font-mono text-[12px] tabular-nums text-tinta-3">
              Grupo {indice + 1} de {grupos.length}
            </span>
            <BotonFlecha etiqueta="Grupo anterior" deshabilitado={indice === 0} onClick={() => ir(-1)}>
              <ChevronLeft aria-hidden="true" className="h-4 w-4" strokeWidth={2} />
            </BotonFlecha>
            <BotonFlecha etiqueta="Grupo siguiente" deshabilitado={indice === grupos.length - 1} onClick={() => ir(1)}>
              <ChevronRight aria-hidden="true" className="h-4 w-4" strokeWidth={2} />
            </BotonFlecha>
          </div>
        ) : null}
      </div>

      {/* El sentido llega por `custom` para que la ruta que sale use el del último paso, no el de cuando entró. */}
      <AnimatePresence mode="wait" initial={false} custom={sentido}>
        <m.div key={ruta.grupo.id} custom={sentido} variants={DESLIZAR} initial="entra" animate="queda" exit="sale">
          {ruta.total ? (
            <>
              <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 pt-3">
                <p className="text-[13.5px] text-tinta-2">{textoSiguiente(ruta)}</p>
                <BarraAvance ruta={ruta} />
              </div>
              <div className="mt-4 grid gap-x-8 gap-y-6 [grid-template-columns:repeat(auto-fit,minmax(200px,1fr))]">
                {ruta.niveles.map((n) => (
                  <NivelCompacto key={n.nivel} nivel={n} grupo={ruta.grupo} />
                ))}
              </div>
            </>
          ) : (
            <p className="pt-3 text-[14px] text-tinta-2">{textoSiguiente(ruta)}</p>
          )}
        </m.div>
      </AnimatePresence>
    </section>
  );
}

/** La ruta que cambia entra desde el lado hacia el que se avanzó y sale por el contrario. */
const DESLIZAR = {
  entra: (sentido: number) => ({ opacity: 0, x: sentido * 16 }),
  queda: { opacity: 1, x: 0, transition: transicion("normal") },
  sale: (sentido: number) => ({ opacity: 0, x: sentido * -16, transition: transicion("rapida") }),
};

function BotonFlecha({ etiqueta, deshabilitado, onClick, children }: { etiqueta: string; deshabilitado: boolean; onClick: () => void; children: ReactNode }) {
  return (
    <button
      type="button"
      aria-label={etiqueta}
      disabled={deshabilitado}
      onClick={onClick}
      className="grid h-8 w-8 place-items-center border-[1.5px] border-tinta text-tinta transition-colors duration-[var(--dur-rapida)] hover:bg-tinta hover:text-superficie disabled:cursor-default disabled:border-linea disabled:text-tinta-3 disabled:hover:bg-transparent"
    >
      {children}
    </button>
  );
}

/** Un nivel de la ruta en una columna: sus ejercicios con la marca de estado; los de un nivel bloqueado, sin enlace. */
function NivelCompacto({ nivel: n, grupo }: { nivel: RutaEstudiante["niveles"][number]; grupo: RutaEstudiante["grupo"] }) {
  const abrirConTransicion = useNavegarConTransicion();
  const listos = n.ejercicios.filter((e) => e.estado === "terminado").length;
  return (
    <section aria-label={ETIQUETA_DIFICULTAD[n.nivel]} className="flex min-w-0 flex-col">
      <h3 className={`flex items-center gap-2.5 border-b border-tinta py-2 text-[14px] font-semibold ${n.desbloqueado ? "text-tinta" : "text-tinta-3"}`}>
        <GlifoChen figura={FIGURA_NIVEL[n.nivel]} className={`h-4 w-6 ${n.desbloqueado ? "" : "opacity-40 grayscale"}`} />
        <span className="flex-1">{ETIQUETA_DIFICULTAD[n.nivel]}</span>
        {n.desbloqueado ? (
          <span className="font-mono text-[12px] font-normal tabular-nums text-tinta-3">
            {listos}/{n.ejercicios.length}
          </span>
        ) : (
          <Lock aria-label="Bloqueado" className="h-3.5 w-3.5 text-tinta-3" strokeWidth={1.75} />
        )}
      </h3>
      <ul>
        {n.ejercicios.map((e) => {
          if (!n.desbloqueado) {
            return (
              <li key={e.id} className="flex min-h-10 items-center gap-2.5 border-b border-linea text-[14px] text-tinta-3">
                <span aria-hidden="true" className={claseMarca(e.estado, true)} />
                <span className="truncate">{e.titulo}</span>
              </li>
            );
          }
          const destino = `/estudiante/ejercicios/${e.id}`;
          const estado = { titulo: e.titulo, grupo: { id: grupo.id, nombre: grupo.nombre } };
          return (
            <li key={e.id}>
              <Link
                to={destino}
                state={estado}
                onClick={(ev) => abrirConTransicion(ev, destino, { state: estado })}
                className="group flex min-h-10 items-center gap-2.5 border-b border-linea"
              >
                <span aria-hidden="true" className={claseMarca(e.estado)} />
                <span className={`truncate text-[14px] text-tinta group-hover:underline group-hover:underline-offset-[3px] ${e.estado === "en-curso" ? "font-semibold" : ""}`}>{e.titulo}</span>
              </Link>
            </li>
          );
        })}
      </ul>
    </section>
  );
}

/** Cuánto lleva hecho, en dos cifras: los ejercicios terminados de sus rutas y sus diagramas de práctica libre. */
function Cifras({ ejercicios, practicas }: { ejercicios: EjercicioDeRuta[] | null; practicas: DiagramaResumen[] | null }) {
  const terminados = ejercicios?.filter((e) => e.estado === "terminado").length;
  return (
    <dl className="grid grid-cols-2 border-[1.5px] border-tinta bg-superficie">
      <Cifra etiqueta="Ejercicios terminados" valor={terminados} total={ejercicios?.length} className="border-r border-tinta" />
      <Cifra etiqueta="Práctica libre" valor={practicas?.length} unidad={practicas?.length === 1 ? "diagrama" : "diagramas"} />
    </dl>
  );
}

function Cifra({ etiqueta, valor, total, unidad, className = "" }: { etiqueta: string; valor: number | undefined; total?: number; unidad?: string; className?: string }) {
  return (
    <div className={`flex flex-col justify-between gap-2 px-4 py-3.5 ${className}`}>
      <dt className="rotulo text-[10px]">{etiqueta}</dt>
      <dd className="flex items-baseline gap-1.5">
        {valor === undefined ? (
          <Hueso className="h-8 w-10 rounded" />
        ) : (
          <>
            <span className="font-mono text-[30px] leading-none tabular-nums text-tinta">{valor}</span>
            <span className="font-mono text-[12px] text-tinta-3">{total !== undefined ? `de ${total}` : unidad}</span>
          </>
        )}
      </dd>
    </div>
  );
}

/** HU-18. Si puede recibir retroalimentación: el acceso a IA y su estado, que lleva a configurarlo. */
function EstadoIA({ estado }: { estado: EstadoAccesoIA | null }) {
  const listo = estado === "listo";
  return (
    <Link to="/acceso-ia" className="group flex min-h-12 items-center justify-between gap-3 border-y-[1.5px] border-tinta py-2.5">
      <span className="text-[15px] font-semibold text-tinta group-hover:underline group-hover:underline-offset-[3px]">Acceso a IA</span>
      {estado === null ? (
        <Hueso className="h-5 w-20 rounded" />
      ) : (
        <span className="inline-flex items-center gap-1.5 border border-tinta px-2 py-0.5 font-mono text-[11.5px] leading-4 text-tinta">
          <span aria-hidden="true" className={`h-2 w-2 ${listo ? "bg-ok" : "bg-aviso"}`} />
          {listo ? "Listo" : "Sin configurar"}
        </span>
      )}
    </Link>
  );
}
