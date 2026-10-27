import type { CifraSemanal, PanelDocente } from "@der/shared";
import type { ReactNode } from "react";
import { Link } from "react-router-dom";
import { useCarga } from "../../api/useCarga";
import { Hueso } from "../../componentes/Esqueletos";
import { Aviso } from "../../componentes/Formulario";
import { Pagina } from "../../componentes/Shell";
import { useSesion } from "../../estado/sesion";
import { LeyendaNiveles, ResumenGrupo } from "./grupo/ResumenGrupo";

/*
 * Inicio del docente (mejora sin historia propia). Primero, cómo avanza cada
 * grupo, que es desde donde se actúa; debajo, la actividad de la semana. Lo
 * que antes se listaba como pendiente ya lo dice otra vista: un grupo sin
 * ruta lo señala su fila, los estudiantes sin grupo el filtro "Sin grupo"
 * de Cuentas y los borradores el filtro de Ejercicios. De las
 * retroalimentaciones solo se muestra el total: el historial de cada
 * estudiante es privado.
 */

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

export function InicioDocente() {
  const usuario = useSesion((s) => s.usuario)!;
  const { datos, error } = useCarga<{ panel: PanelDocente }>("/panel", { mensajeError: "No se pudo cargar el resumen del curso." });
  const panel = datos?.panel;

  return (
    <Pagina titulo={`${saludo()}, ${usuario.nombre.split(" ")[0]}`}>
      {error ? <Aviso>{error}</Aviso> : !panel ? <EsqueletoPanel /> : <Contenido panel={panel} />}
    </Pagina>
  );
}

function Contenido({ panel }: { panel: PanelDocente }) {
  return (
    <>
      <Seccion titulo="Grupos" id="titulo-grupos" extra={<LeyendaNiveles />}>
        {panel.grupos.length ? (
          <ul>
            {panel.grupos.map((g, i) => (
              <ResumenGrupo key={g.id} grupo={g} resumen={g} indice={i} />
            ))}
          </ul>
        ) : (
          <p className="rounded-xl border border-dashed border-linea-2 px-5 py-6 text-[14px] text-tinta-2">
            Todavía no hay grupos.{" "}
            <Link to="/docente/grupos" state={{ crear: true }} className="enlace">
              Crea el primero
            </Link>{" "}
            para armarle una ruta de ejercicios.
          </p>
        )}
      </Seccion>
      <Semana semana={panel.semana} />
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

/**
 * La semana en una franja: cada cifra con su diferencia respecto de los siete
 * días anteriores. Que suba siempre es bueno: es actividad.
 */
function Semana({ semana }: { semana: PanelDocente["semana"] }) {
  const cifras: [string, CifraSemanal][] = [
    ["estudiantes con actividad", semana.estudiantesActivos],
    ["ejercicios completados", semana.completados],
    ["retroalimentaciones pedidas", semana.retroalimentaciones],
  ];
  return (
    <Seccion titulo="Esta semana" id="titulo-semana" nota={`${rangoSemana()}, comparado con la semana anterior`} className="mt-14">
      <div className="grid border-y border-linea sm:grid-cols-3">
        {cifras.map(([nombre, c]) => {
          const diferencia = c.actual - c.anterior;
          return (
            <div key={nombre} className="border-linea pb-6 pt-[22px] sm:px-6 sm:first:pl-0 [&+&]:border-t sm:[&+&]:border-l sm:[&+&]:border-t-0">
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
    <div role="status" aria-label="Cargando el resumen" className="flex flex-col gap-3">
      <Hueso className="h-6 w-32" />
      <Hueso className="h-[76px] w-full" />
      <Hueso className="h-[76px] w-full" />
      <Hueso className="h-[76px] w-full" />
    </div>
  );
}
