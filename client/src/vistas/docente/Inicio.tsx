import {
  DIAS_SIN_ACTIVIDAD,
  ETIQUETA_DIFICULTAD,
  type CifraSemanal,
  type PanelDocente,
} from "@der/shared";
import { m } from "motion/react";
import type { ReactNode } from "react";
import { Link } from "react-router-dom";
import { useCarga } from "../../api/useCarga";
import { Hueso } from "../../componentes/Esqueletos";
import { Aviso } from "../../componentes/Formulario";
import { Pagina } from "../../componentes/Shell";
import { useSesion } from "../../estado/sesion";
import { filaAnimada } from "../../movimiento";
import { plural } from "../../utilidades/texto";
import { LeyendaNiveles, ResumenGrupo } from "./grupo/ResumenGrupo";

/*
 * Inicio del docente (mejora sin historia propia). Arriba, lo que puede
 * resolver ahora y los ejercicios donde se traban los estudiantes; debajo, la
 * actividad de la semana y cómo avanza cada grupo. Cada dato lleva a la vista
 * donde se actúa sobre él. De las retroalimentaciones solo se muestra el
 * total: el historial de cada estudiante es privado.
 */

/** "Ana, Beto y 3 más". */
function enumerar(nombres: string[], maximo = 3): string {
  if (nombres.length <= maximo) return nombres.length > 1 ? `${nombres.slice(0, -1).join(", ")} y ${nombres.at(-1)}` : (nombres[0] ?? "");
  return `${nombres.slice(0, maximo).join(", ")} y ${nombres.length - maximo} más`;
}

const PALABRAS = ["Ningún", "Un", "Dos", "Tres", "Cuatro", "Cinco", "Seis", "Siete", "Ocho", "Nueve", "Diez"];

/** "Del 14 al 20 de octubre": los últimos siete días, contando hoy. */
function rangoSemana(hoy = new Date()): string {
  const desde = new Date(hoy);
  desde.setDate(hoy.getDate() - 6);
  const mes = (f: Date) => f.toLocaleDateString("es-CL", { month: "long" });
  return mes(desde) === mes(hoy) ? `Del ${desde.getDate()} al ${hoy.getDate()} de ${mes(hoy)}` : `Del ${desde.getDate()} de ${mes(desde)} al ${hoy.getDate()} de ${mes(hoy)}`;
}

function saludo(hora = new Date().getHours()): string {
  return hora < 12 ? "Buenos días" : hora < 20 ? "Buenas tardes" : "Buenas noches";
}

interface Pendiente {
  clave: string;
  cifra: number;
  titulo: string;
  detalle: string;
  a: string;
  accion: string;
}

/** Lo que el docente puede resolver ahora, en el orden en que bloquea a los estudiantes. */
function pendientesDe({ sinGrupo, rutasVacias, sinActividad, borradores }: PanelDocente["atencion"]): Pendiente[] {
  const pendientes: Pendiente[] = [];
  if (sinGrupo.length)
    pendientes.push({
      clave: "sin-grupo",
      cifra: sinGrupo.length,
      titulo: sinGrupo.length === 1 ? "Estudiante sin grupo" : "Estudiantes sin grupo",
      detalle: `${enumerar(sinGrupo.map((e) => e.nombre))}. ${sinGrupo.length === 1 ? "No puede" : "No pueden"} resolver ejercicios hasta integrar uno.`,
      a: "/docente/cuentas?filtro=sin-grupo",
      accion: "Asignar",
    });
  if (rutasVacias.length) {
    const uno = rutasVacias.length === 1 ? rutasVacias[0] : null;
    pendientes.push({
      clave: "rutas-vacias",
      cifra: rutasVacias.length,
      titulo: uno ? "Grupo con integrantes y sin ruta" : "Grupos con integrantes y sin ruta",
      detalle: uno
        ? `${uno.nombre} tiene ${plural(uno.integrantes, "integrante", "integrantes")} y nada que resolver.`
        : `${enumerar(rutasVacias.map((g) => g.nombre))} tienen integrantes y nada que resolver.`,
      a: uno ? `/docente/grupos/${uno.id}?vista=ruta` : "/docente/grupos",
      accion: "Armar ruta",
    });
  }
  for (const g of sinActividad) {
    const nunca = g.estudiantes.filter((e) => !e.ultimaActividad).length;
    pendientes.push({
      clave: `actividad-${g.grupo.id}`,
      cifra: g.estudiantes.length,
      titulo: `${g.estudiantes.length === 1 ? "Integrante" : "Integrantes"} de ${g.grupo.nombre} sin actividad hace más de ${DIAS_SIN_ACTIVIDAD} días`,
      detalle: `${enumerar(g.estudiantes.map((e) => e.nombre))}.${nunca ? ` ${nunca === g.estudiantes.length ? (nunca === 1 ? "No ha empezado" : "Ninguno ha empezado") : `${nunca} no ha${nunca === 1 ? "" : "n"} empezado`} la ruta.` : ""}`,
      a: `/docente/grupos/${g.grupo.id}?vista=avance&filtro=inactivos`,
      accion: "Ver quiénes",
    });
  }
  if (borradores.length)
    pendientes.push({
      clave: "borradores",
      cifra: borradores.length,
      titulo: borradores.length === 1 ? "Ejercicio en borrador" : "Ejercicios en borrador",
      detalle: `${enumerar(borradores.map((e) => e.titulo))}. Los estudiantes no ${borradores.length === 1 ? "lo ven" : "los ven"} hasta que se publica${borradores.length === 1 ? "" : "n"}.`,
      a: "/docente/ejercicios?estado=borrador",
      accion: "Revisar",
    });
  return pendientes;
}

/** "Cuatro asuntos esperan tu revisión." */
function resumenPendientes(n: number): string {
  if (n === 0) return "Nada espera tu revisión.";
  const cifra = PALABRAS[n] ?? String(n);
  return n === 1 ? "Un asunto espera tu revisión." : `${cifra} asuntos esperan tu revisión.`;
}

export function InicioDocente() {
  const usuario = useSesion((s) => s.usuario)!;
  const { datos, error } = useCarga<{ panel: PanelDocente }>("/panel", { mensajeError: "No se pudo cargar el resumen del curso." });
  const panel = datos?.panel;
  const pendientes = panel ? pendientesDe(panel.atencion) : null;

  return (
    <Pagina titulo={`${saludo()}, ${usuario.nombre.split(" ")[0]}`} bajada={pendientes ? resumenPendientes(pendientes.length) : undefined}>
      {error ? <Aviso>{error}</Aviso> : !panel || !pendientes ? <EsqueletoPanel /> : <Contenido panel={panel} pendientes={pendientes} />}
    </Pagina>
  );
}

function Contenido({ panel, pendientes }: { panel: PanelDocente; pendientes: Pendiente[] }) {
  return (
    <>
      <div className="grid items-start gap-10 lg:grid-cols-[minmax(0,1fr)_340px] lg:gap-12">
        <Atencion pendientes={pendientes} />
        <Trabas trabados={panel.trabados} />
      </div>
      <Semana semana={panel.semana} />
      <Seccion titulo="Grupos" id="titulo-grupos" extra={<LeyendaNiveles />} className="mt-14">
        {panel.grupos.length ? (
          <ul>
            {panel.grupos.map((g, i) => (
              <ResumenGrupo key={g.id} grupo={g} resumen={g} indice={i} />
            ))}
          </ul>
        ) : (
          <Vacio>
            Todavía no hay grupos.{" "}
            <Link to="/docente/grupos" state={{ crear: true }} className="enlace">
              Crea el primero
            </Link>{" "}
            para armarle una ruta de ejercicios.
          </Vacio>
        )}
      </Seccion>
    </>
  );
}

function Seccion({ titulo, id, nota, extra, className = "", children }: { titulo: string; id: string; nota?: string; extra?: ReactNode; className?: string; children: ReactNode }) {
  return (
    <section aria-labelledby={id} className={className}>
      <div className="mb-4 flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
        <h2 id={id} className="titular text-[22.4px] font-bold text-tinta">
          {titulo}
        </h2>
        {nota ? <span className="text-[14px] text-tinta-3">{nota}</span> : null}
        {extra}
      </div>
      {children}
    </section>
  );
}

function Vacio({ children }: { children: ReactNode }) {
  return <p className="rounded-xl border border-dashed border-linea-2 px-5 py-6 text-[14px] text-tinta-2">{children}</p>;
}

/**
 * Lo que el docente puede resolver ahora: cada fila con su cifra, qué pasa y
 * dónde se resuelve. La fila entera es el enlace.
 */
function Atencion({ pendientes }: { pendientes: Pendiente[] }) {
  return (
    <Seccion titulo="Requiere atención" id="titulo-atencion">
      {pendientes.length ? (
        <ul className="overflow-hidden rounded-xl border border-linea bg-superficie">
          {pendientes.map((p, i) => (
            <m.li key={p.clave} {...filaAnimada(i)} className="border-linea [&+&]:border-t">
              <Link
                to={p.a}
                className="grid grid-cols-[40px_minmax(0,1fr)] items-center gap-x-4 gap-y-1 px-5 py-[18px] transition-colors hover:bg-superficie-2 sm:grid-cols-[52px_minmax(0,1fr)_auto]"
              >
                <span className="titular text-right text-[28px] font-normal leading-none tabular-nums text-tinta">{p.cifra}</span>
                <span className="min-w-0">
                  <strong className="block font-semibold text-tinta">{p.titulo}</strong>
                  <span className="text-[14px] text-tinta-3">{p.detalle}</span>
                </span>
                <span className="col-start-2 whitespace-nowrap text-[14px] font-semibold text-acento sm:col-start-auto">{p.accion}</span>
              </Link>
            </m.li>
          ))}
        </ul>
      ) : (
        <Vacio>No hay estudiantes sin grupo, rutas vacías, integrantes inactivos ni ejercicios en borrador.</Vacio>
      )}
    </Seccion>
  );
}

/** Los ejercicios con más soluciones empezadas y sin terminar. */
function Trabas({ trabados }: { trabados: PanelDocente["trabados"] }) {
  return (
    <Seccion titulo="Dónde se traban" id="titulo-trabados" nota="Empezados sin terminar">
      {trabados.length ? (
        <ol>
          {trabados.map((e, i) => {
            const sin = e.empezados - e.terminados;
            return (
              <m.li key={e.id} {...filaAnimada(i)} className="grid grid-cols-[24px_minmax(0,1fr)_auto] items-baseline gap-3 border-linea py-3 [&+&]:border-t">
                <span aria-hidden="true" className="text-[14px] font-bold text-tinta-3">
                  {i + 1}
                </span>
                <span className="min-w-0">
                  <Link to={`/docente/ejercicios/${e.id}`} className="font-semibold text-tinta transition-colors hover:text-acento">
                    {e.titulo}
                  </Link>
                  <small className="block text-[13px] text-tinta-3">{ETIQUETA_DIFICULTAD[e.dificultad]}</small>
                </span>
                <span title={`${sin} de ${e.empezados} sin terminar`} className="text-[14px] font-semibold tabular-nums text-aviso">
                  {sin}
                  <span className="sr-only"> de {e.empezados} sin terminar</span>
                </span>
              </m.li>
            );
          })}
        </ol>
      ) : (
        <Vacio>No hay soluciones empezadas sin terminar.</Vacio>
      )}
    </Seccion>
  );
}

/** Borde de cada dato de la franja: cuatro en fila o, en pantallas angostas, dos por fila. */
const BORDE_DATO = ["pl-0", "border-l", "pl-0 border-t md:border-l md:border-t-0 md:pl-6", "border-l border-t md:border-t-0"];

/**
 * La semana en una franja: cada cifra con su diferencia respecto de los siete
 * días anteriores. Que suba siempre es bueno: es actividad.
 */
function Semana({ semana }: { semana: PanelDocente["semana"] }) {
  const cifras: [string, CifraSemanal][] = [
    ["ejercicios completados", semana.completados],
    ["niveles desbloqueados", semana.niveles],
    ["estudiantes con actividad", semana.estudiantesActivos],
    ["retroalimentaciones pedidas", semana.retroalimentaciones],
  ];
  return (
    <Seccion titulo="Esta semana" id="titulo-semana" nota={`${rangoSemana()}, comparado con la semana anterior`} className="mt-14">
      <div className="grid grid-cols-2 border-y border-linea md:grid-cols-4">
        {cifras.map(([nombre, c], i) => {
          const diferencia = c.actual - c.anterior;
          return (
            <div key={nombre} className={`border-linea px-6 pb-6 pt-[22px] ${BORDE_DATO[i]}`}>
              <p className="titular text-[44px] font-normal leading-none tabular-nums text-tinta">{c.actual}</p>
              <p className="mt-2 text-[14px] text-tinta-2">{nombre}</p>
              <p className={`mt-0.5 text-[13px] ${diferencia > 0 ? "text-acento" : "text-tinta-3"}`}>
                <span aria-hidden="true">{diferencia === 0 ? "Igual" : `${Math.abs(diferencia)} ${diferencia > 0 ? "más" : "menos"}`}</span>
                <span className="sr-only">{diferencia === 0 ? "Igual que la semana anterior" : `${Math.abs(diferencia)} ${diferencia > 0 ? "más" : "menos"} que la semana anterior`}</span>
              </p>
            </div>
          );
        })}
      </div>
    </Seccion>
  );
}

function EsqueletoPanel() {
  return (
    <div role="status" aria-label="Cargando el resumen" className="grid gap-10 lg:grid-cols-[minmax(0,1fr)_340px] lg:gap-12">
      <div className="flex flex-col gap-3">
        <Hueso className="h-6 w-48" />
        <Hueso className="h-[76px] w-full" />
        <Hueso className="h-[76px] w-full" />
      </div>
      <div className="flex flex-col gap-3">
        <Hueso className="h-6 w-40" />
        <Hueso className="h-12 w-full" />
        <Hueso className="h-12 w-full" />
      </div>
    </div>
  );
}
