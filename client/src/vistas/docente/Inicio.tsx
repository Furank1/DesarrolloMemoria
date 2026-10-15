import {
  DIAS_SIN_ACTIVIDAD,
  ETIQUETA_DIFICULTAD,
  type CifraSemanal,
  type PanelDocente,
  type ResumenGrupoPanel,
} from "@der/shared";
import { ArrowDown, ArrowRight, ArrowUp } from "lucide-react";
import { m } from "motion/react";
import type { ReactNode } from "react";
import { Link } from "react-router-dom";
import { useCarga } from "../../api/useCarga";
import { GlifoChen, type FiguraChen } from "../../componentes/Accesos";
import { Hueso } from "../../componentes/Esqueletos";
import { Aviso } from "../../componentes/Formulario";
import { Pagina } from "../../componentes/Shell";
import { filaAnimada, transicion } from "../../movimiento";
import { useSesion } from "../../estado/sesion";
import { plural } from "../../utilidades/texto";

/*
 * Inicio del docente (mejora sin historia propia): primero lo que puede
 * resolver ahora, luego cómo avanza cada grupo, dónde se traban los
 * estudiantes y la actividad de la semana. Cada dato lleva a la vista donde
 * se actúa sobre él. De las retroalimentaciones solo se muestra el total: el
 * historial de cada estudiante es privado.
 */

const ACCESOS: { a: string; titulo: string; figura: FiguraChen }[] = [
  { a: "/docente/ejercicios", titulo: "Ejercicios", figura: "entidad" },
  { a: "/docente/grupos", titulo: "Grupos", figura: "relacion" },
  { a: "/docente/cuentas", titulo: "Cuentas de estudiante", figura: "atributo" },
];

/** Opacidad del acento por nivel: un solo tono que se intensifica con la dificultad. */
const TONO_NIVEL = ["bg-acento/35", "bg-acento/65", "bg-acento"];

/** "Ana, Beto y 3 más". */
function enumerar(nombres: string[], maximo = 3): string {
  if (nombres.length <= maximo) return nombres.length > 1 ? `${nombres.slice(0, -1).join(", ")} y ${nombres.at(-1)}` : (nombres[0] ?? "");
  return `${nombres.slice(0, maximo).join(", ")} y ${nombres.length - maximo} más`;
}

const porcentaje = (fraccion: number) => `${Math.round(fraccion * 100)} %`;

export function InicioDocente() {
  const usuario = useSesion((s) => s.usuario)!;
  const nombre = usuario.nombre.split(" ")[0];
  const { datos, error } = useCarga<{ panel: PanelDocente }>("/panel", { mensajeError: "No se pudo cargar el resumen del curso." });
  const panel = datos?.panel;

  return (
    <Pagina titulo={`Buenas, ${nombre}`} bajada="Lo que conviene atender y cómo avanzan tus grupos.">
      {error ? <Aviso>{error}</Aviso> : !panel ? <EsqueletoPanel /> : <Contenido panel={panel} />}
      <nav aria-label="Accesos" className="mt-12 flex flex-wrap gap-3 border-t border-linea pt-6">
        {ACCESOS.map((x) => (
          <Link
            key={x.a}
            to={x.a}
            className="group inline-flex items-center gap-2.5 rounded-lg border border-linea bg-superficie py-2 pl-2.5 pr-4 text-[14px] text-tinta shadow-hoja transition-colors hover:border-linea-2"
          >
            <GlifoChen figura={x.figura} className="!h-5 !w-7" />
            {x.titulo}
            <ArrowRight aria-hidden="true" strokeWidth={1.75} className="h-3.5 w-3.5 text-tinta-3 transition group-hover:translate-x-0.5 group-hover:text-acento" />
          </Link>
        ))}
      </nav>
    </Pagina>
  );
}

function Contenido({ panel }: { panel: PanelDocente }) {
  return (
    <div className="space-y-10">
      <Atencion panel={panel} />
      <Seccion titulo="Grupos" id="titulo-grupos">
        {panel.grupos.length ? (
          <div className="grid gap-4 md:grid-cols-2">
            {panel.grupos.map((g, i) => (
              <TarjetaGrupo key={g.id} grupo={g} indice={i} />
            ))}
          </div>
        ) : (
          <Vacio>
            Todavía no hay grupos.{" "}
            <Link to="/docente/grupos" state={{ crear: true }} className="text-acento hover:underline">
              Crea el primero
            </Link>{" "}
            para armarle una ruta de ejercicios.
          </Vacio>
        )}
      </Seccion>
      <Seccion titulo="Dónde se traban" id="titulo-trabados" bajada="Ejercicios con más soluciones empezadas y sin terminar.">
        {panel.trabados.length ? (
          <ul className="overflow-hidden rounded-lg border border-linea bg-superficie shadow-hoja">
            {panel.trabados.map((e, i) => (
              <m.li key={e.id} {...filaAnimada(i)} className="flex flex-wrap items-center gap-x-6 gap-y-2 border-t border-linea px-5 py-3.5 first:border-t-0">
                <div className="min-w-0 flex-1">
                  <Link to={`/docente/ejercicios/${e.id}`} className="font-medium text-tinta hover:text-acento hover:underline">
                    {e.titulo}
                  </Link>
                  <span className="ml-2 text-[12.5px] text-tinta-3">{ETIQUETA_DIFICULTAD[e.dificultad]}</span>
                </div>
                <div className="flex w-full items-center gap-3 sm:w-80">
                  {/* La barra muestra lo mismo que la cifra: la parte de quienes lo empezaron que no lo termina. */}
                  <Medidor fraccion={(e.empezados - e.terminados) / e.empezados} etiqueta={`${e.empezados - e.terminados} de ${e.empezados} sin terminar`} />
                  <span className="w-36 shrink-0 text-nowrap text-[13px] text-tinta-2">
                    <strong className="font-semibold text-tinta">{e.empezados - e.terminados}</strong> de {e.empezados} sin terminar
                  </span>
                </div>
              </m.li>
            ))}
          </ul>
        ) : (
          <Vacio>No hay soluciones empezadas sin terminar.</Vacio>
        )}
      </Seccion>
      <Seccion titulo="Esta semana" id="titulo-semana" bajada="Últimos siete días, comparados con los siete anteriores.">
        <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
          <Cifra etiqueta="Ejercicios completados" cifra={panel.semana.completados} />
          <Cifra etiqueta="Niveles desbloqueados" cifra={panel.semana.niveles} />
          <Cifra etiqueta="Estudiantes con actividad" cifra={panel.semana.estudiantesActivos} />
          <Cifra etiqueta="Retroalimentaciones pedidas" cifra={panel.semana.retroalimentaciones} />
        </div>
      </Seccion>
    </div>
  );
}

function Seccion({ titulo, id, bajada, children }: { titulo: string; id: string; bajada?: string; children: ReactNode }) {
  return (
    <section aria-labelledby={id}>
      <div className="mb-4">
        <h2 id={id} className="font-serif text-[22px] font-normal leading-tight tracking-[-0.01em] text-tinta">
          {titulo}
        </h2>
        {bajada ? <p className="mt-1 text-[13.5px] text-tinta-2">{bajada}</p> : null}
      </div>
      {children}
    </section>
  );
}

function Vacio({ children }: { children: ReactNode }) {
  return <p className="rounded-lg border border-dashed border-linea-2 bg-superficie/70 px-6 py-6 text-[13.5px] text-tinta-2">{children}</p>;
}

/** Lo que el docente puede resolver ahora. Si no hay nada, el bloque no aparece. */
function Atencion({ panel }: { panel: PanelDocente }) {
  const { sinGrupo, rutasVacias, sinActividad, borradores } = panel.atencion;
  const pendientes: { clave: string; titulo: string; detalle: string; a: string; accion: string }[] = [];

  if (sinGrupo.length)
    pendientes.push({
      clave: "sin-grupo",
      titulo: `${plural(sinGrupo.length, "estudiante", "estudiantes")} sin grupo`,
      detalle: `${sinGrupo.length === 1 ? "No puede" : "No pueden"} resolver ejercicios hasta integrar uno: ${enumerar(sinGrupo.map((e) => e.nombre))}.`,
      a: "/docente/grupos",
      accion: "Ir a grupos",
    });
  for (const g of rutasVacias)
    pendientes.push({
      clave: `ruta-${g.id}`,
      titulo: `${g.nombre} no tiene ejercicios en su ruta`,
      detalle: `${g.integrantes === 1 ? "Su integrante no tiene" : `Sus ${g.integrantes} integrantes no tienen`} nada que resolver.`,
      a: `/docente/grupos/${g.id}?vista=ruta`,
      accion: "Armar la ruta",
    });
  for (const g of sinActividad) {
    const nunca = g.estudiantes.filter((e) => !e.ultimaActividad).length;
    pendientes.push({
      clave: `actividad-${g.grupo.id}`,
      titulo: `${plural(g.estudiantes.length, "integrante", "integrantes")} de ${g.grupo.nombre} sin actividad hace más de ${DIAS_SIN_ACTIVIDAD} días`,
      detalle: `${enumerar(g.estudiantes.map((e) => e.nombre))}.${nunca ? ` ${nunca === g.estudiantes.length ? (nunca === 1 ? "No ha empezado" : "Ninguno ha empezado") : `${nunca} no ha${nunca === 1 ? "" : "n"} empezado`} la ruta.` : ""}`,
      a: `/docente/grupos/${g.grupo.id}?vista=avance`,
      accion: "Ver el avance",
    });
  }
  if (borradores.length)
    pendientes.push({
      clave: "borradores",
      titulo: `${plural(borradores.length, "ejercicio", "ejercicios")} en borrador`,
      detalle: `${enumerar(borradores.map((e) => e.titulo))}. Los estudiantes no los ven hasta que se publican.`,
      a: "/docente/ejercicios?estado=borrador",
      accion: "Revisar",
    });

  if (!pendientes.length) return null;
  return (
    <Seccion titulo="Requiere atención" id="titulo-atencion">
      <ul className="overflow-hidden rounded-lg border border-linea bg-superficie shadow-hoja">
        {pendientes.map((p, i) => (
          <m.li key={p.clave} {...filaAnimada(i)} className="flex flex-wrap items-start gap-x-4 gap-y-2 border-t border-linea px-5 py-4 first:border-t-0">
            {/* En pantallas angostas la acción baja bajo el texto en vez de estrecharlo. */}
            <div className="flex min-w-0 flex-1 basis-64 gap-4">
              <span className="mt-[7px] h-2 w-2 shrink-0 rounded-full bg-aviso" aria-hidden="true" />
              <div className="min-w-0">
                <p className="text-[14.5px] font-medium text-tinta">{p.titulo}</p>
                <p className="mt-0.5 text-[13.5px] leading-relaxed text-tinta-2">{p.detalle}</p>
              </div>
            </div>
            <Link to={p.a} className="group ml-6 inline-flex items-center gap-1 self-center text-[13.5px] font-medium text-acento hover:underline">
              {p.accion}
              <ArrowRight aria-hidden="true" strokeWidth={1.75} className="h-3.5 w-3.5 transition-transform group-hover:translate-x-0.5" />
            </Link>
          </m.li>
        ))}
      </ul>
    </Seccion>
  );
}

/** Una fracción sobre una pista del mismo tono, más suave. */
function Medidor({ fraccion, etiqueta }: { fraccion: number; etiqueta: string }) {
  return (
    <div role="img" aria-label={etiqueta} title={etiqueta} className="h-2 min-w-16 flex-1 overflow-hidden rounded-full bg-acento-suave">
      <div className="h-full rounded-full bg-acento" style={{ width: `${Math.round(fraccion * 100)}%` }} />
    </div>
  );
}

function TarjetaGrupo({ grupo: g, indice }: { grupo: ResumenGrupoPanel; indice: number }) {
  const conDatos = g.avance !== null;
  return (
    <m.div initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={transicion("lenta", 0.04 + indice * 0.05)} className="flex">
      <Link
        to={`/docente/grupos/${g.id}${conDatos ? "?vista=avance" : ""}`}
        className="group flex w-full flex-col rounded-lg border border-linea bg-superficie p-5 shadow-hoja transition-[border-color,box-shadow] duration-200 hover:border-linea-2 hover:shadow-suave"
      >
        <div className="flex items-baseline justify-between gap-4">
          <h3 className="font-serif text-[19px] font-normal leading-snug text-tinta group-hover:text-acento">{g.nombre}</h3>
          {conDatos ? <span className="shrink-0 text-[19px] font-semibold text-tinta">{porcentaje(g.avance!)}</span> : null}
        </div>
        <p className="mt-0.5 text-[13px] text-tinta-3">
          {plural(g.integrantes, "integrante", "integrantes")} · {plural(g.ejercicios, "ejercicio", "ejercicios")} en la ruta
        </p>
        {conDatos ? (
          <>
            <div className="mt-4 flex items-center gap-3">
              <span className="w-28 shrink-0 text-[12.5px] text-tinta-2">Avance promedio</span>
              <Medidor fraccion={g.avance!} etiqueta={`Avance promedio de la ruta: ${porcentaje(g.avance!)}`} />
            </div>
            <NivelesAlcanzados grupo={g} />
            <p className="mt-4 border-t border-linea pt-3 text-[13px] text-tinta-2">
              {g.activos === 0 ? "Nadie trabajó en la ruta esta semana." : `${plural(g.activos, "integrante trabajó", "integrantes trabajaron")} en la ruta esta semana.`}
            </p>
          </>
        ) : (
          <p className="mt-4 text-[13px] text-tinta-2">{g.integrantes ? "Sin ejercicios en la ruta todavía." : "Sin integrantes todavía."}</p>
        )}
      </Link>
    </m.div>
  );
}

/** Integrantes según el nivel más alto que desbloquearon: una barra apilada de un solo tono, con su leyenda. */
function NivelesAlcanzados({ grupo }: { grupo: ResumenGrupoPanel }) {
  const descripcion = grupo.porNivel.map((n) => `${n.integrantes} en ${ETIQUETA_DIFICULTAD[n.nivel]}`).join(", ");
  // El tono sigue al nivel y no a su posición: una ruta sin básico empieza en el tono de intermedio.
  const tono = (nivel: string) => TONO_NIVEL[["basico", "intermedio", "avanzado"].indexOf(nivel)];
  return (
    <div className="mt-3 flex items-start gap-3">
      <span className="w-28 shrink-0 text-[12.5px] leading-4 text-tinta-2">Nivel alcanzado</span>
      <div className="min-w-0 flex-1">
        <div role="img" aria-label={`Nivel alcanzado: ${descripcion}.`} className="flex h-2 gap-[2px] overflow-hidden rounded-full">
          {grupo.porNivel
            .filter((n) => n.integrantes > 0)
            .map((n) => (
              <div key={n.nivel} title={`${ETIQUETA_DIFICULTAD[n.nivel]}: ${n.integrantes}`} className={tono(n.nivel)} style={{ flexGrow: n.integrantes }} />
            ))}
        </div>
        <ul className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-[12.5px] text-tinta-2" aria-hidden="true">
          {grupo.porNivel.map((n) => (
            <li key={n.nivel} className="inline-flex items-center gap-1.5">
              <span className={`h-2 w-2 rounded-full ${tono(n.nivel)}`} />
              {ETIQUETA_DIFICULTAD[n.nivel]} <span className="font-semibold text-tinta">{n.integrantes}</span>
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}

/** Una cifra de la semana y su diferencia con la anterior. Que suba siempre es bueno: es actividad. */
function Cifra({ etiqueta, cifra }: { etiqueta: string; cifra: CifraSemanal }) {
  const diferencia = cifra.actual - cifra.anterior;
  const Flecha = diferencia > 0 ? ArrowUp : ArrowDown;
  return (
    <div className="rounded-lg border border-linea bg-superficie p-5 shadow-hoja">
      <p className="text-[13px] text-tinta-2">{etiqueta}</p>
      <p className="mt-2 text-[30px] font-semibold leading-none text-tinta">{cifra.actual}</p>
      <p className={`mt-2.5 flex items-start gap-1 text-[12.5px] leading-snug ${diferencia > 0 ? "text-ok" : diferencia < 0 ? "text-aviso" : "text-tinta-3"}`}>
        {diferencia !== 0 ? <Flecha aria-hidden="true" strokeWidth={2} className="mt-px h-3.5 w-3.5 shrink-0" /> : null}
        {diferencia === 0 ? "Igual que la semana anterior" : `${Math.abs(diferencia)} ${diferencia > 0 ? "más" : "menos"} que la semana anterior`}
      </p>
    </div>
  );
}

function EsqueletoPanel() {
  return (
    <div role="status" aria-label="Cargando el resumen" className="space-y-10">
      <div className="rounded-lg border border-linea bg-superficie p-5 shadow-hoja">
        <Hueso className="h-4 w-72 rounded" />
        <Hueso className="mt-3 h-3.5 w-96 max-w-full rounded" />
      </div>
      <div className="grid gap-4 md:grid-cols-2">
        {[0, 1].map((i) => (
          <div key={i} className="rounded-lg border border-linea bg-superficie p-5 shadow-hoja">
            <Hueso className="h-5 w-48 rounded" />
            <Hueso className="mt-4 h-2 w-full rounded-full" />
            <Hueso className="mt-4 h-2 w-full rounded-full" />
          </div>
        ))}
      </div>
    </div>
  );
}
