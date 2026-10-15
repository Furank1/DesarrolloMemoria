import {
  ETIQUETA_DIFICULTAD,
  ETIQUETA_RESOLUCION,
  PROVEEDORES,
  type DiagramaResumen,
  type Dificultad,
  type EjercicioDisponible,
  type EstadoResolucion,
  type RutaEstudiante,
} from "@der/shared";
import { m } from "motion/react";
import { ArrowRight, Lock, Plus } from "lucide-react";
import { useEffect, useState, type ReactNode } from "react";
import { Link } from "react-router-dom";
import { api, mensajeDe } from "../../api/cliente";
import { GlifoChen, type FiguraChen } from "../../componentes/Accesos";
import { Hueso } from "../../componentes/Esqueletos";
import { Etiqueta } from "../../componentes/Etiqueta";
import { clasesBoton } from "../../componentes/Formulario";
import { Pagina } from "../../componentes/Shell";
import { ATAJOS_FIGURAS_SIMPLES } from "../../diagramador/atajos";
import { useAccesoIA } from "../../ia/estado";
import { useSesion } from "../../estado/sesion";
import { transicion } from "../../movimiento";
import { fechaRelativa } from "../../utilidades/fechas";
import { plural } from "../../utilidades/texto";
import { nombreTransicionTitulo, useNavegarConTransicion } from "../../utilidades/transiciones";

const NIVELES: { dificultad: Dificultad; figura: FiguraChen }[] = [
  { dificultad: "basico", figura: "entidad" },
  { dificultad: "intermedio", figura: "relacion" },
  { dificultad: "avanzado", figura: "atributo" },
];

const TONO: Record<EstadoResolucion, "ok" | "aviso" | "neutro"> = {
  terminado: "ok",
  "en-curso": "aviso",
  "sin-empezar": "neutro",
};

/** Cuántos diagramas de práctica se muestran en el inicio; el resto, en Práctica libre. */
const PRACTICAS_RECIENTES = 3;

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
 * Lo que conviene retomar: la solución en curso guardada más recientemente;
 * si no hay ninguna, el primer ejercicio disponible sin empezar (de menor a
 * mayor nivel).
 */
function siguienteEjercicio(todos: EjercicioDeRuta[]): EjercicioDeRuta | null {
  const ejercicios = todos.filter((e) => !e.bloqueado);
  const enCurso = ejercicios.filter((e) => e.estado === "en-curso").sort((a, b) => (b.actualizadoEn ?? "").localeCompare(a.actualizadoEn ?? ""));
  if (enCurso[0]) return enCurso[0];
  for (const { dificultad } of NIVELES) {
    const pendiente = ejercicios.find((e) => e.dificultad === dificultad && e.estado === "sin-empezar");
    if (pendiente) return pendiente;
  }
  return null;
}

/** Inicio del estudiante: qué retomar, su avance por nivel, el acceso a IA y la práctica libre. */
export function InicioEstudiante() {
  const usuario = useSesion((s) => s.usuario)!;
  const nombre = usuario.nombre.split(" ")[0];
  const [grupos, setGrupos] = useState<RutaEstudiante[] | null>(null);
  const [errorEjercicios, setErrorEjercicios] = useState<string | null>(null);
  const [practicas, setPracticas] = useState<DiagramaResumen[] | null>(null);
  const cargarAcceso = useAccesoIA((s) => s.cargar);

  useEffect(() => {
    api<{ grupos: RutaEstudiante[] }>("/progresion")
      .then((r) => setGrupos(r.grupos))
      .catch((err: unknown) => setErrorEjercicios(mensajeDe(err, "No se pudieron cargar los ejercicios.")));
    api<{ diagramas: DiagramaResumen[] }>("/diagramas")
      .then((r) => setPracticas(r.diagramas))
      .catch(() => setPracticas([]));
    void cargarAcceso();
  }, [cargarAcceso]);

  const ejercicios = grupos ? ejerciciosDeRutas(grupos) : null;
  const disponibles = ejercicios?.filter((e) => !e.bloqueado) ?? [];
  const enCurso = disponibles.filter((e) => e.estado === "en-curso").length;
  const sinEmpezar = disponibles.filter((e) => e.estado === "sin-empezar").length;
  const bajada = !grupos
    ? undefined
    : !grupos.length
      ? "Aún no integras ningún grupo. Mientras tanto, puedes practicar con tus propios diagramas."
      : enCurso || sinEmpezar
        ? `Tienes ${plural(enCurso, "ejercicio en curso", "ejercicios en curso")} y ${sinEmpezar} por empezar.`
        : ejercicios?.length
          ? ejercicios.every((e) => e.estado === "terminado")
            ? "Terminaste todos los ejercicios de tus grupos."
            : "Terminaste todo lo disponible por ahora."
          : "Tus grupos aún no tienen ejercicios.";

  return (
    <Pagina
      titulo={`Hola, ${nombre}`}
      bajada={bajada}
      acciones={
        <Link to="/estudiante/practica" state={{ crear: true }} className={clasesBoton("normal")}>
          <Plus aria-hidden="true" className="h-4 w-4" strokeWidth={2} />
          Nuevo diagrama libre
        </Link>
      }
    >
      <div className="flex flex-col gap-9">
        <div className="flex flex-wrap gap-5">
          <div className="min-w-0 flex-[999_1_620px]">
            {errorEjercicios ? (
              <Tarjeta className="p-6 text-[14px] text-error">{errorEjercicios}</Tarjeta>
            ) : !ejercicios ? (
              <Tarjeta className="p-6" aria-label="Cargando">
                <Hueso className="h-5 w-48 rounded" />
                <Hueso className="mt-4 h-3 w-72 rounded" />
                <Hueso className="mt-10 h-10 w-36 rounded-md" />
              </Tarjeta>
            ) : (
              <Continuar ejercicio={siguienteEjercicio(ejercicios)} />
            )}
          </div>
          <div className="flex min-w-0 flex-[1_1_300px] flex-col gap-5">
            <EstadoIA />
            <Atajos />
          </div>
        </div>

        {ejercicios && ejercicios.length ? <PorNivel ejercicios={ejercicios} /> : null}

        <Practicas practicas={practicas} />
      </div>
    </Pagina>
  );
}

function Tarjeta({ children, className = "", ...resto }: { children: ReactNode; className?: string } & React.HTMLAttributes<HTMLElement>) {
  return (
    <section {...resto} className={`rounded-xl border border-linea bg-superficie shadow-hoja ${className}`}>
      {children}
    </section>
  );
}

/** El ejercicio que conviene retomar, con lo esencial para decidir y un botón para seguir. */
function Continuar({ ejercicio: e }: { ejercicio: EjercicioDeRuta | null }) {
  const abrirConTransicion = useNavegarConTransicion();
  if (!e) {
    return (
      <Tarjeta className="flex h-full flex-col justify-center gap-3 p-7">
        <h2 className="font-serif text-[22px] font-normal tracking-[-0.01em] text-tinta">No tienes ejercicios pendientes</h2>
        <p className="max-w-[460px] text-[14px] leading-relaxed text-tinta-2">
          Cuando el docente asigne nuevos ejercicios a tus grupos, aparecerán aquí. Mientras tanto, puedes practicar con tus propios diagramas.
        </p>
        <Link to="/estudiante/grupos" className={`${clasesBoton("normal")} mt-2 self-start`}>
          Ver mis grupos
        </Link>
      </Tarjeta>
    );
  }
  const destino = `/estudiante/ejercicios/${e.id}`;
  const estado = { titulo: e.titulo, grupo: e.grupo };
  const figura = NIVELES.find((n) => n.dificultad === e.dificultad)?.figura ?? "entidad";
  return (
    <Tarjeta aria-labelledby="titulo-continuar" className="flex h-full flex-wrap overflow-hidden">
      <div aria-hidden="true" className="lienzo-punteado relative grid min-h-[200px] flex-[1_1_260px] place-items-center border-linea [border-right-width:1px]">
        <div className="flex items-center gap-4 opacity-90">
          <GlifoChen figura="entidad" className="h-10 w-14" />
          <span className="h-px w-8 bg-linea-2" />
          <GlifoChen figura="relacion" className="h-10 w-14" />
          <span className="h-px w-8 bg-linea-2" />
          <GlifoChen figura="atributo" className="h-10 w-14" />
        </div>
      </div>
      <div className="flex min-w-0 flex-[1_1_320px] flex-col gap-4 p-7">
        <div className="flex flex-wrap items-center gap-2">
          <Etiqueta tono={TONO[e.estado]}>{e.estado === "en-curso" ? "Para continuar" : "Siguiente ejercicio"}</Etiqueta>
          <span className="inline-flex items-center gap-1.5 text-[12.5px] text-tinta-3">
            <GlifoChen figura={figura} className="h-3.5 w-5" />
            {ETIQUETA_DIFICULTAD[e.dificultad]}
          </span>
        </div>
        <h2 id="titulo-continuar" style={{ viewTransitionName: nombreTransicionTitulo("ejercicio", e.id) }} className="font-serif text-[24px] font-normal leading-tight tracking-[-0.01em] text-tinta">
          {e.titulo}
        </h2>
        <dl className="grid grid-cols-2 gap-3 border-y border-linea py-3.5">
          <div>
            <dt className="text-[12px] text-tinta-3">Retroalimentaciones</dt>
            <dd className="mt-0.5 text-[15px] font-semibold tabular-nums text-tinta">{e.retroalimentaciones}</dd>
          </div>
          <div>
            <dt className="text-[12px] text-tinta-3">Guardado</dt>
            <dd className="mt-0.5 text-[15px] font-semibold text-tinta">{e.actualizadoEn ? fechaRelativa(e.actualizadoEn) : "Aún sin abrir"}</dd>
          </div>
        </dl>
        <div className="mt-auto flex flex-wrap gap-2.5">
          <Link to={destino} state={estado} onClick={(ev) => abrirConTransicion(ev, destino, { state: estado })} className={`${clasesBoton("primario")} group`}>
            {e.estado === "en-curso" ? "Continuar" : "Empezar"}
            <ArrowRight aria-hidden="true" className="h-4 w-4 transition-transform duration-200 group-hover:translate-x-0.5" strokeWidth={2} />
          </Link>
          <Link to={`/estudiante/grupos/${e.grupo.id}`} className={clasesBoton("normal")}>
            Ver la ruta de {e.grupo.nombre}
          </Link>
        </div>
      </div>
    </Tarjeta>
  );
}

/** Estado del acceso a IA (HU-18): listo, por configurar o por volver a registrar. Nunca muestra la clave, solo su final. */
function EstadoIA() {
  const acceso = useAccesoIA((s) => s.acceso);
  return (
    <Tarjeta aria-labelledby="titulo-ia" className="flex flex-col gap-3.5 px-6 py-5">
      <div className="flex items-center justify-between gap-3">
        <h2 id="titulo-ia" className="text-[14px] font-semibold text-tinta">
          Acceso a IA
        </h2>
        {acceso ? (
          acceso.estado === "listo" ? (
            <Etiqueta tono="ok">Listo</Etiqueta>
          ) : (
            <Etiqueta tono="aviso">{acceso.estado === "ilegible" ? "Por registrar" : "Sin configurar"}</Etiqueta>
          )
        ) : null}
      </div>
      {!acceso ? (
        <div role="status" aria-label="Consultando tu acceso a IA" className="space-y-2">
          <Hueso className="h-3 w-full rounded" />
          <Hueso className="h-3 w-2/3 rounded" />
        </div>
      ) : acceso.estado === "listo" ? (
        <>
          <dl className="flex flex-col gap-2 text-[13.5px]">
            <div className="flex justify-between gap-3">
              <dt className="text-tinta-3">Proveedor</dt>
              <dd className="font-medium text-tinta">{acceso.proveedor ? PROVEEDORES[acceso.proveedor].nombre : "—"}</dd>
            </div>
            <div className="flex justify-between gap-3">
              <dt className="shrink-0 text-tinta-3">Modelo</dt>
              <dd className="min-w-0 truncate font-mono text-[12.5px] text-tinta">{acceso.modelo}</dd>
            </div>
            <div className="flex justify-between gap-3">
              <dt className="text-tinta-3">Clave</dt>
              <dd className="font-mono text-[12.5px] text-tinta">•••• {acceso.sufijo}</dd>
            </div>
          </dl>
          <Link to="/acceso-ia" className="text-[13.5px] font-medium text-acento hover:underline">
            Cambiar proveedor o modelo
          </Link>
        </>
      ) : (
        <>
          <p className="text-[13.5px] leading-relaxed text-tinta-2">
            {acceso.estado === "ilegible"
              ? "Tu clave guardada ya no se puede leer. Regístrala de nuevo para recibir retroalimentación."
              : "Conecta tu cuenta de un proveedor de modelos de lenguaje para pedir retroalimentación sobre tus soluciones."}
          </p>
          <Link to="/acceso-ia" className={`${clasesBoton("normal")} self-start`}>
            {acceso.estado === "ilegible" ? "Volver a registrar la clave" : "Configurar el acceso"}
          </Link>
        </>
      )}
    </Tarjeta>
  );
}

function Atajos() {
  return (
    <Tarjeta aria-labelledby="titulo-atajos" className="flex flex-col gap-3 px-6 py-5">
      <h2 id="titulo-atajos" className="text-[14px] font-semibold text-tinta">
        Atajos del diagramador
      </h2>
      <ul className="grid grid-cols-2 gap-x-3 gap-y-2 text-[13px] text-tinta-2">
        {ATAJOS_FIGURAS_SIMPLES.map(({ tecla, accion }) => (
          <li key={tecla} className="flex items-center gap-2">
            <kbd className="min-w-[24px] rounded-[5px] border border-linea-2 border-b-2 px-1.5 text-center font-mono text-[11.5px] leading-5 text-tinta">{tecla}</kbd>
            {accion}
          </li>
        ))}
      </ul>
    </Tarjeta>
  );
}

/** Ícono del estado de una solución: vacío, a medias o completo. */
function IconoEstado({ estado }: { estado: EstadoResolucion }) {
  if (estado === "terminado") {
    return (
      <svg viewBox="0 0 24 24" className="h-[18px] w-[18px] shrink-0" aria-hidden="true">
        <circle cx="12" cy="12" r="10" fill="var(--color-ok)" />
        <path d="M7.5 12.5l3 3 6-6.5" fill="none" stroke="var(--color-superficie)" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" />
      </svg>
    );
  }
  return (
    <svg viewBox="0 0 24 24" className="h-[18px] w-[18px] shrink-0" aria-hidden="true">
      <circle cx="12" cy="12" r="9" fill="none" stroke={estado === "en-curso" ? "var(--color-aviso)" : "var(--color-linea-2)"} strokeWidth="2" />
      {estado === "en-curso" ? <path d="M12 3a9 9 0 0 1 0 18z" fill="var(--color-aviso)" /> : null}
    </svg>
  );
}

/**
 * HU-13 y HU-16. Avance por nivel en todos sus grupos: cuántos terminó y el
 * estado de cada ejercicio. Los de niveles bloqueados se ven, sin enlace.
 */
function PorNivel({ ejercicios }: { ejercicios: EjercicioDeRuta[] }) {
  const abrirConTransicion = useNavegarConTransicion();
  const terminados = ejercicios.filter((e) => e.estado === "terminado").length;
  const porcentaje = Math.round((terminados / ejercicios.length) * 100);
  return (
    <section aria-labelledby="titulo-niveles" className="flex flex-col gap-4">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h2 id="titulo-niveles" className="font-serif text-[22px] font-normal tracking-[-0.01em] text-tinta">
            Tus ejercicios por nivel
          </h2>
        </div>
        <div className="flex min-w-[260px] items-center gap-3">
          <div
            role="progressbar"
            aria-label="Ejercicios terminados"
            aria-valuemin={0}
            aria-valuemax={ejercicios.length}
            aria-valuenow={terminados}
            className="h-1.5 flex-1 overflow-hidden rounded-full bg-superficie-3"
          >
            <m.div className="h-full rounded-full bg-ok" initial={{ width: 0 }} animate={{ width: `${porcentaje}%` }} transition={transicion("lenta", 0.1)} />
          </div>
          <span className="whitespace-nowrap text-[13px] tabular-nums text-tinta-2">
            <strong className="font-semibold text-tinta">{terminados}</strong> de {ejercicios.length} terminados
          </span>
        </div>
      </div>
      <div className="grid gap-5 [grid-template-columns:repeat(auto-fit,minmax(280px,1fr))]">
        {NIVELES.map(({ dificultad, figura }) => {
          const delNivel = ejercicios.filter((e) => e.dificultad === dificultad);
          const listos = delNivel.filter((e) => e.estado === "terminado").length;
          return (
            <Tarjeta key={dificultad} aria-labelledby={`nivel-${dificultad}`} className="overflow-hidden">
              <div className="flex items-center justify-between border-b border-linea px-5 py-3.5">
                <h3 id={`nivel-${dificultad}`} className="flex items-center gap-2 text-[13.5px] font-semibold text-tinta">
                  <GlifoChen figura={figura} className="h-4 w-6" />
                  {ETIQUETA_DIFICULTAD[dificultad]}
                </h3>
                <span className="text-[12.5px] tabular-nums text-tinta-3">{delNivel.length ? `${listos} de ${delNivel.length}` : ""}</span>
              </div>
              {delNivel.length ? (
                <ul className="p-1.5">
                  {delNivel.map((e) => {
                    if (e.bloqueado) {
                      return (
                        <li key={e.id} aria-label={`${e.titulo}, bloqueado`} className="flex min-h-12 items-center gap-3 rounded-md px-3 text-tinta-3">
                          <Lock aria-hidden="true" className="h-[18px] w-[18px] shrink-0" strokeWidth={1.75} />
                          <span className="min-w-0 flex-1 truncate text-[14px]">{e.titulo}</span>
                          <span className="shrink-0 text-[12.5px]">Bloqueado</span>
                        </li>
                      );
                    }
                    const destino = `/estudiante/ejercicios/${e.id}`;
                    const estado = { titulo: e.titulo, grupo: e.grupo };
                    return (
                      <li key={e.id}>
                        <Link
                          to={destino}
                          state={estado}
                          onClick={(ev) => abrirConTransicion(ev, destino, { state: estado })}
                          className={`flex min-h-12 items-center gap-3 rounded-md px-3 text-tinta transition-colors hover:bg-superficie-2 ${e.estado === "en-curso" ? "bg-aviso-suave/60" : ""}`}
                        >
                          <IconoEstado estado={e.estado} />
                          <span className={`min-w-0 flex-1 truncate text-[14px] ${e.estado === "en-curso" ? "font-medium" : ""}`}>{e.titulo}</span>
                          <span className={`shrink-0 text-[12.5px] ${e.estado === "en-curso" ? "font-medium text-aviso" : "text-tinta-3"}`}>{ETIQUETA_RESOLUCION[e.estado]}</span>
                        </Link>
                      </li>
                    );
                  })}
                </ul>
              ) : (
                <p className="px-5 py-5 text-[13px] text-tinta-3">Sin ejercicios en este nivel.</p>
              )}
            </Tarjeta>
          );
        })}
      </div>
    </section>
  );
}

/** HU-10. Acceso a la práctica libre: crear un diagrama o abrir uno reciente. */
function Practicas({ practicas }: { practicas: DiagramaResumen[] | null }) {
  const abrirConTransicion = useNavegarConTransicion();
  const recientes = practicas ? [...practicas].sort((a, b) => b.actualizadoEn.localeCompare(a.actualizadoEn)).slice(0, PRACTICAS_RECIENTES) : [];
  return (
    <section aria-labelledby="titulo-practica" className="flex flex-col gap-4">
      <div className="flex items-end justify-between gap-3">
        <div>
          <h2 id="titulo-practica" className="font-serif text-[22px] font-normal tracking-[-0.01em] text-tinta">
            Práctica libre
          </h2>
        </div>
        {practicas && practicas.length > PRACTICAS_RECIENTES ? (
          <Link to="/estudiante/practica" className="text-[13.5px] font-medium text-acento hover:underline">
            Ver todos
          </Link>
        ) : null}
      </div>
      <div className="grid gap-5 [grid-template-columns:repeat(auto-fill,minmax(240px,1fr))]">
        <Link
          to="/estudiante/practica"
          state={{ crear: true }}
          className="group flex min-h-[132px] flex-col items-center justify-center gap-2.5 rounded-xl border-[1.5px] border-dashed border-linea-2 text-[14px] font-medium text-tinta-2 transition-colors hover:border-tinta-3 hover:text-tinta"
        >
          <span className="grid h-10 w-10 place-items-center rounded-full border border-linea bg-superficie text-tinta transition-transform duration-200 group-hover:scale-105">
            <Plus aria-hidden="true" className="h-[18px] w-[18px]" strokeWidth={2} />
          </span>
          Nuevo diagrama
        </Link>
        {!practicas
          ? [0, 1].map((i) => (
              <Tarjeta key={i} className="p-5" aria-label="Cargando">
                <Hueso className="h-4 w-36 rounded" />
                <Hueso className="mt-3 h-3 w-24 rounded" />
              </Tarjeta>
            ))
          : recientes.map((d) => {
              const destino = `/estudiante/practica/${d.id}`;
              return (
                <Link
                  key={d.id}
                  to={destino}
                  onClick={(ev) => abrirConTransicion(ev, destino, { state: { titulo: d.titulo } })}
                  className="group flex min-h-[132px] flex-col overflow-hidden rounded-xl border border-linea bg-superficie shadow-hoja transition-[border-color,box-shadow] duration-200 hover:border-linea-2 hover:shadow-suave"
                >
                  <div aria-hidden="true" className="lienzo-punteado grid flex-1 place-items-center border-b border-linea">
                    <GlifoChen figura="entidad" className="h-6 w-9 opacity-80 transition-transform duration-300 group-hover:scale-110" />
                  </div>
                  <div className="px-4 py-3">
                    <p style={{ viewTransitionName: nombreTransicionTitulo("diagrama", d.id) }} className="truncate text-[14px] font-medium text-tinta">
                      {d.titulo}
                    </p>
                    <p className="mt-0.5 text-[12.5px] text-tinta-3">
                      {plural(d.elementos, "elemento", "elementos")} · editado {fechaRelativa(d.actualizadoEn)}
                    </p>
                  </div>
                </Link>
              );
            })}
      </div>
    </section>
  );
}
