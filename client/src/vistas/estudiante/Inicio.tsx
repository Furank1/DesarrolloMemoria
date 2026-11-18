import { type DiagramaGuardado, type DiagramaResumen, type RutaEstudiante } from "@der/shared";
import { ETIQUETA_DIFICULTAD, accesoEnUso } from "@der/shared";
import { ArrowRight, CircleAlert } from "lucide-react";
import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { api, mensajeDe } from "../../api/cliente";
import { Hueso } from "../../componentes/Esqueletos";
import { MarcasDificultad } from "../../componentes/MarcasDificultad";
import { Pista } from "../../componentes/Pista";
import { Pagina } from "../../componentes/Shell";
import { MiniaturaDiagrama } from "../../diagramador/Miniatura";
import { useSesion } from "../../estado/sesion";
import { useAccesoIA } from "../../ia/estado";
import { fechaRelativa } from "../../utilidades/fechas";
import { plural } from "../../utilidades/texto";
import { nombreTransicionTitulo, useNavegarConTransicion } from "../../utilidades/transiciones";
import { BarraNiveles, ejerciciosDeRutas, nivelesDe, pendientesDelUltimoGrupo, type EjercicioDeRuta, type PendientesDelGrupo } from "./avance";

/*
 * Inicio del estudiante. Responde, en este orden, lo que un estudiante del
 * ramo busca al entrar: dónde lo dejó (el último diagrama en que trabajó, de
 * un ejercicio o de práctica libre, dibujado tal como quedó), cuánto le queda
 * y si puede recibir retroalimentación; debajo, sus diagramas de práctica y
 * sus grupos. El acceso a IA solo se muestra como un estado, sin aviso:
 * configurarlo no es urgente para modelar.
 */

/** Inicio del estudiante (HU-09, HU-10, HU-16 y HU-18). */
export function InicioEstudiante() {
  const usuario = useSesion((s) => s.usuario)!;
  const nombre = usuario.nombre.split(" ")[0];
  const [grupos, setGrupos] = useState<RutaEstudiante[] | null>(null);
  const [error, setError] = useState<string | null>(null);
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
  const pendientes = grupos ? pendientesDelUltimoGrupo(grupos) : undefined;

  return (
    <Pagina titulo={`Hola, ${nombre}`}>
      <section aria-label="Donde lo dejaste" className="grid items-stretch gap-5 lg:grid-cols-[minmax(0,1fr)_260px]">
        {error || errorUltimo ? (
          <p role="alert" className="rounded-xl border border-linea bg-superficie p-6 text-[14px] text-error">
            {error ?? errorUltimo}
          </p>
        ) : !grupos || ultimo === undefined ? (
          <div aria-label="Cargando" className="overflow-hidden rounded-xl border border-linea bg-superficie">
            <Hueso className="h-[210px] w-full rounded-none" />
            <div className="px-6 py-4">
              <Hueso className="h-6 w-64 rounded" />
              <Hueso className="mt-2 h-4 w-80 rounded" />
            </div>
          </div>
        ) : ultimo ? (
          <Continuar diagrama={ultimo} ejercicio={ejercicioUltimo} />
        ) : (
          <SinDiagramas />
        )}

        <div className="grid gap-3 max-lg:grid-cols-2 lg:grid-rows-[1fr_1fr_auto]">
          <BloqueCifra
            a={pendientes ? `/estudiante/grupos/${pendientes.ruta.grupo.id}` : "/estudiante/grupos"}
            nombre={["Ejercicios", "pendientes"]}
            valor={pendientes === undefined ? undefined : (pendientes?.faltan ?? 0)}
            explicacion={pendientes === undefined ? undefined : explicacionPendientes(pendientes)}
          />
          <BloqueCifra a="/estudiante/practica" nombre={["Ejercicios en", "práctica libre"]} valor={practicas?.length} />
          <EstadoIA estado={acceso ? (accesoEnUso(acceso)?.origen ?? "sin-configurar") : null} />
        </div>
      </section>

      <div className="mt-14 grid items-start gap-12 lg:grid-cols-[minmax(0,1fr)_340px]">
        <PracticaReciente practicas={practicas} />
        <MisGrupos grupos={grupos} />
      </div>
    </Pagina>
  );
}

/**
 * HU-09 y HU-16. El último diagrama en que trabajó, sea la solución de un
 * ejercicio o una práctica libre: arriba el dibujo tal como lo dejó, sobre el
 * lienzo punteado y con un rótulo que dice qué es; abajo, lo justo para
 * reconocerlo (título, grupo, cuándo lo editó y su nivel). Toda la tarjeta
 * abre el diagrama.
 */
function Continuar({ diagrama: d, ejercicio: e }: { diagrama: DiagramaGuardado; ejercicio: EjercicioDeRuta | null }) {
  const abrirConTransicion = useNavegarConTransicion();
  const destino = d.ejercicioId !== null ? `/estudiante/ejercicios/${d.ejercicioId}` : `/estudiante/practica/${d.id}`;
  // `desde` hace que el botón de volver del diagrama regrese aquí y no a la lista de la que vendría.
  const estado = e ? { titulo: e.titulo, grupo: e.grupo, desde: "inicio" } : { titulo: d.titulo, desde: "inicio" };
  const transicionTitulo = d.ejercicioId !== null ? nombreTransicionTitulo("ejercicio", d.ejercicioId) : nombreTransicionTitulo("diagrama", d.id);
  return (
    <Link
      to={destino}
      state={estado}
      onClick={(ev) => abrirConTransicion(ev, destino, { state: estado })}
      aria-label={`Seguir con ${d.titulo}`}
      className="group flex flex-col overflow-hidden rounded-xl border border-linea bg-superficie shadow-suave transition-colors duration-[var(--dur-rapida)] hover:border-linea-2"
    >
      <div className="lienzo-punteado relative min-h-[210px] flex-1 border-b border-linea">
        <span className="absolute left-5 top-4 z-[1] text-[14px] font-semibold text-tinta-2">Donde lo dejaste</span>
        {d.contenido.nodos.length ? (
          <MiniaturaDiagrama diagrama={d.contenido} className="absolute inset-x-6 bottom-4 top-11 h-[calc(100%-60px)] w-[calc(100%-48px)]" />
        ) : (
          <p className="absolute inset-0 grid place-items-center text-[14px] text-tinta-3">Diagrama vacío</p>
        )}
      </div>
      <div className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-5 py-4 pl-6 pr-[18px]">
        <div className="min-w-0 overflow-hidden">
          <h2 style={{ viewTransitionName: transicionTitulo }} className="titular truncate text-[20.8px] font-bold leading-[1.2] text-tinta">
            {d.titulo}
          </h2>
          <ul className="datos-punteados mt-1 text-[14px] text-tinta-2">
            <li>{e ? e.grupo.nombre : d.ejercicioId !== null ? "Ejercicio" : "Práctica libre"}</li>
            <li data-fecha>Editado {fechaRelativa(d.actualizadoEn)}</li>
            {e ? (
              <li>
                <MarcasDificultad nivel={e.dificultad} />
              </li>
            ) : null}
          </ul>
        </div>
        <span
          aria-hidden="true"
          className="grid h-10 w-10 place-items-center rounded-md border border-linea text-tinta-2 transition-colors duration-[var(--dur-rapida)] group-hover:border-acento group-hover:bg-acento group-hover:text-superficie"
        >
          <ArrowRight className="h-[18px] w-[18px] transition-transform duration-[var(--dur-rapida)] group-hover:translate-x-0.5" strokeWidth={1.8} />
        </span>
      </div>
    </Link>
  );
}

/** Mientras no trabaje en ningún diagrama, el lugar de la tarjeta dice qué aparecerá ahí. */
function SinDiagramas() {
  return (
    <section aria-labelledby="titulo-sin-diagramas" className="flex flex-col overflow-hidden rounded-xl border border-linea bg-superficie">
      <div className="lienzo-punteado grid min-h-[210px] flex-1 place-items-center border-b border-linea">
        {/* Una entidad y una relación por dibujar, en punteado. */}
        <svg aria-hidden="true" viewBox="0 0 260 80" className="w-[220px]">
          <g fill="none" stroke="var(--color-linea-2)" strokeWidth="1.5" strokeDasharray="5 4">
            <rect x="2" y="18" width="110" height="44" rx="2" />
            <path d="M112 40 L152 40" />
            <path d="M206 6 L258 40 L206 74 L154 40 Z" strokeLinejoin="round" />
          </g>
        </svg>
      </div>
      <div className="px-6 py-4">
        <h2 id="titulo-sin-diagramas" className="titular text-[20.8px] font-bold leading-[1.2] text-tinta">
          Aún no trabajas en ningún diagrama
        </h2>
        <p className="mt-1 text-[14px] text-tinta-2">Cuando empieces uno, de un ejercicio o de práctica libre, aparecerá aquí para que lo retomes.</p>
      </div>
    </section>
  );
}

/** Qué cuenta la cifra de pendientes: el nivel y el grupo de donde sale, o por qué es cero. */
function explicacionPendientes(p: PendientesDelGrupo | null): string {
  if (!p) return "Cuando tu docente te asigne ejercicios en un grupo, aquí verás cuántos te faltan.";
  const donde = `en el nivel ${ETIQUETA_DIFICULTAD[p.nivel]} de ${p.ruta.grupo.nombre}`;
  return p.trabajado ? `Ejercicios que te faltan ${donde}, el último grupo en que trabajaste.` : `Ejercicios que te faltan ${donde}. Al trabajar en otro grupo, contará ese.`;
}

/**
 * Una cifra que lleva a su lista: el nombre a la izquierda en dos líneas y el
 * número a la derecha. El enlace cubre la tarjeta desde un pseudoelemento,
 * para que el ícono de la explicación no quede dentro del enlace.
 */
function BloqueCifra({ a, nombre, valor, explicacion }: { a: string; nombre: [string, string]; valor: number | undefined; explicacion?: string }) {
  return (
    <div className="relative flex items-center justify-between gap-4 rounded-xl border border-linea bg-superficie px-[22px] py-5 transition-colors duration-[var(--dur-rapida)] has-[a:hover]:border-linea-2">
      <span className="text-[16px] leading-[1.35] text-tinta-2">
        {nombre[0]}
        <br />
        <span className="inline-flex items-center gap-1.5">
          <Link
            to={a}
            aria-label={valor === undefined ? nombre.join(" ") : `${nombre.join(" ")}: ${valor}`}
            className="after:absolute after:inset-0 after:rounded-xl after:content-['']"
          >
            {nombre[1]}
          </Link>
          {explicacion ? (
            <Pista texto={<span className="block max-w-[240px] py-0.5 leading-snug">{explicacion}</span>}>
              <button type="button" aria-label={explicacion} className="relative z-[1] grid h-5 w-5 place-items-center rounded-full text-tinta-3 transition-colors hover:text-tinta">
                <CircleAlert aria-hidden="true" className="h-4 w-4" strokeWidth={1.75} />
              </button>
            </Pista>
          ) : null}
        </span>
      </span>
      {valor === undefined ? <Hueso className="h-12 w-12 rounded" /> : <span className="titular text-[51.2px] font-normal leading-none tabular-nums text-tinta">{valor}</span>}
    </div>
  );
}

/** HU-18. Si puede recibir retroalimentación: el acceso a IA y su estado, que lleva a configurarlo. */
function EstadoIA({ estado }: { estado: "propio" | "universidad" | "sin-configurar" | null }) {
  const listo = estado === "propio" || estado === "universidad";
  return (
    <Link
      to="/acceso-ia"
      className={`flex items-center justify-between gap-3 rounded-md border px-4 py-3 text-[14px] font-semibold text-tinta transition-colors duration-[var(--dur-rapida)] max-lg:col-span-2 ${
        estado === null || listo ? "border-linea bg-superficie hover:border-linea-2" : "border-aviso-linea bg-aviso-suave"
      }`}
    >
      Acceso a IA
      {estado === null ? (
        <Hueso className="h-4 w-20 rounded" />
      ) : (
        <span className={`inline-flex items-center gap-2 ${listo ? "text-acento-tinta" : "text-aviso"}`}>
          <span aria-hidden="true" className="h-1.5 w-1.5 rounded-full bg-current" />
          {estado === "propio" ? "Configurado" : estado === "universidad" ? "Por defecto" : "Sin configurar"}
        </span>
      )}
    </Link>
  );
}

/** Cabecera de una sección: el título en Times y, a la derecha, un enlace a la lista completa. */
function CabeceraSeccion({ id, titulo, enlace }: { id: string; titulo: string; enlace?: { a: string; texto: string } }) {
  return (
    <div className="mb-4 flex items-baseline justify-between gap-4">
      <h2 id={id} className="titular text-[22.4px] font-bold text-tinta">
        {titulo}
      </h2>
      {enlace ? (
        <Link to={enlace.a} className="enlace text-[14px]">
          {enlace.texto}
        </Link>
      ) : null}
    </div>
  );
}

/** HU-10. Sus diagramas de práctica libre más recientes, sobre el fondo y separados por líneas finas. */
function PracticaReciente({ practicas }: { practicas: DiagramaResumen[] | null }) {
  const recientes = practicas ? [...practicas].sort((a, b) => b.actualizadoEn.localeCompare(a.actualizadoEn)).slice(0, 3) : null;
  return (
    <section aria-labelledby="titulo-practica" className="min-w-0">
      <CabeceraSeccion id="titulo-practica" titulo="Práctica libre" enlace={practicas?.length ? { a: "/estudiante/practica", texto: "Ver todos" } : undefined} />
      {!recientes ? (
        <Hueso className="h-[72px] w-full rounded" />
      ) : recientes.length ? (
        <ul className="border-t border-linea">
          {recientes.map((d) => (
            <li key={d.id} className="border-b border-linea">
              <Link to={`/estudiante/practica/${d.id}`} state={{ titulo: d.titulo, desde: "inicio" }} className="group grid grid-cols-[44px_minmax(0,1fr)_auto] items-center gap-4 py-3.5">
                <span aria-hidden="true" className="grid h-11 w-11 place-items-center rounded-md border border-linea bg-superficie text-tinta-2">
                  <svg viewBox="0 0 26 18" fill="none" stroke="currentColor" strokeWidth="1.4" className="h-[18px] w-[26px]">
                    <rect x="1" y="5" width="9" height="8" rx="1" />
                    <path d="M10 9h3M19 4l6 5-6 5-6-5z" />
                  </svg>
                </span>
                <span className="min-w-0">
                  <span className="block truncate text-[16px] font-semibold text-tinta transition-colors group-hover:text-acento">{d.titulo}</span>
                  <span className="block text-[14px] text-tinta-3">{d.elementos ? plural(d.elementos, "elemento", "elementos") : "Vacío"}</span>
                </span>
                <span data-fecha className="text-[14px] text-tinta-3">
                  {fechaRelativa(d.actualizadoEn)}
                </span>
              </Link>
            </li>
          ))}
        </ul>
      ) : (
        <p className="border-y border-linea py-4 text-[14px] text-tinta-2">
          Aún no tienes diagramas de práctica.{" "}
          <Link to="/estudiante/practica" className="enlace">
            Crea uno
          </Link>{" "}
          para modelar lo que quieras.
        </p>
      )}
    </section>
  );
}

/**
 * HU-16. Sus grupos, cada uno con el nivel al que llegó y una barra con un
 * tramo por nivel, lleno según lo que terminó en él.
 */
function MisGrupos({ grupos }: { grupos: RutaEstudiante[] | null }) {
  return (
    <aside aria-labelledby="titulo-grupos" className="min-w-0">
      <CabeceraSeccion id="titulo-grupos" titulo="Mis grupos" />
      {!grupos ? (
        <Hueso className="h-[96px] w-full rounded" />
      ) : grupos.length ? (
        <ul className="border-t border-linea">
          {grupos.map((r) => {
            const { niveles, alcanzado } = nivelesDe(r);
            return (
              <li key={r.grupo.id} className="border-b border-linea">
                <Link to={`/estudiante/grupos/${r.grupo.id}`} className="group block py-[18px]">
                  <span className="titular block text-[18.4px] font-bold text-tinta transition-colors group-hover:text-acento">{r.grupo.nombre}</span>
                  {r.total ? (
                    <>
                      <span className="mt-4 flex justify-between text-[13px] text-tinta-2">
                        <span>
                          Nivel {alcanzado} de {niveles.length}
                        </span>
                        <span className="tabular-nums">
                          {r.completados} de {plural(r.total, "ejercicio", "ejercicios")}
                        </span>
                      </span>
                      <BarraNiveles ruta={r} className="mt-2" />
                    </>
                  ) : (
                    <span className="mt-1 block text-[14px] text-tinta-3">El docente aún no asigna ejercicios.</span>
                  )}
                </Link>
              </li>
            );
          })}
        </ul>
      ) : (
        <p className="border-y border-linea py-4 text-[14px] text-tinta-2">Aún no integras ningún grupo. Tu docente te agrega al de tu sección; desde ahí tendrás la ruta de ejercicios.</p>
      )}
    </aside>
  );
}
