import {
  DIAS_SIN_ACTIVIDAD,
  ETIQUETA_DIFICULTAD,
  type CifraSemanal,
  type PanelDocente,
  type ResumenGrupoPanel,
} from "@der/shared";
import { m } from "motion/react";
import type { ReactNode } from "react";
import { Link } from "react-router-dom";
import { useCarga } from "../../api/useCarga";
import { Hueso } from "../../componentes/Esqueletos";
import { Aviso } from "../../componentes/Formulario";
import { filaAnimada } from "../../movimiento";
import { plural } from "../../utilidades/texto";

/*
 * Inicio del docente (mejora sin historia propia): la actividad de la semana,
 * lo que puede resolver ahora, cómo avanza cada grupo y dónde se traban los
 * estudiantes. Como en una lámina, todo va en filas y tablas con reglas, y
 * cada dato lleva a la vista donde se actúa sobre él. De las
 * retroalimentaciones solo se muestra el total: el historial de cada
 * estudiante es privado.
 */

/** Gris de cada nivel en la barra del nivel alcanzado: un solo tono que se oscurece con la dificultad. */
const TONO_NIVEL: Record<string, string> = { basico: "bg-linea-2", intermedio: "bg-tinta-4", avanzado: "bg-tinta" };

/** "Ana, Beto y 3 más". */
function enumerar(nombres: string[], maximo = 3): string {
  if (nombres.length <= maximo) return nombres.length > 1 ? `${nombres.slice(0, -1).join(", ")} y ${nombres.at(-1)}` : (nombres[0] ?? "");
  return `${nombres.slice(0, maximo).join(", ")} y ${nombres.length - maximo} más`;
}

const porcentaje = (fraccion: number) => `${Math.round(fraccion * 100)} %`;

/** "del 14 al 20 de octubre": los últimos siete días, contando hoy. */
function rangoSemana(hoy = new Date()): string {
  const desde = new Date(hoy);
  desde.setDate(hoy.getDate() - 6);
  const mes = (f: Date) => f.toLocaleDateString("es-CL", { month: "long" });
  return mes(desde) === mes(hoy) ? `del ${desde.getDate()} al ${hoy.getDate()} de ${mes(hoy)}` : `del ${desde.getDate()} de ${mes(desde)} al ${hoy.getDate()} de ${mes(hoy)}`;
}

export function InicioDocente() {
  const { datos, error } = useCarga<{ panel: PanelDocente }>("/panel", { mensajeError: "No se pudo cargar el resumen del curso." });
  const panel = datos?.panel;

  return (
    <div className="mx-auto flex max-w-[1264px] flex-col gap-12 px-4 pb-16 pt-10 sm:px-8">
      {/* El título de la semana está desde el primer momento; las cifras llegan con el panel. */}
      <Semana semana={panel?.semana ?? null} />
      {error ? <Aviso>{error}</Aviso> : !panel ? <EsqueletoPanel /> : <Contenido panel={panel} />}
    </div>
  );
}

function Contenido({ panel }: { panel: PanelDocente }) {
  return (
    <>
      <Atencion panel={panel} />
      <Seccion titulo="Grupos" id="titulo-grupos" extra={<LeyendaNiveles />}>
        {panel.grupos.length ? (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[760px] border-collapse text-left text-[14px]">
              <thead>
                <tr className="border-b border-tinta">
                  <th className="py-2 pr-3">Grupo</th>
                  <th className="py-2 pr-3 text-right">Integr.</th>
                  <th className="py-2 pr-3 text-right">Ejerc.</th>
                  <th className="w-[280px] py-2 pr-3">Nivel alcanzado</th>
                  <th className="py-2 pr-3 text-right">Avance</th>
                  <th className="py-2 text-right">Activos 7 d</th>
                </tr>
              </thead>
              <tbody>
                {panel.grupos.map((g, i) => (
                  <FilaGrupo key={g.id} grupo={g} indice={i} />
                ))}
              </tbody>
            </table>
          </div>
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
      <Seccion titulo="Dónde se traban" id="titulo-trabados" bajada="Soluciones empezadas y sin terminar, por ejercicio.">
        {panel.trabados.length ? (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[640px] border-collapse text-left text-[14px]">
              <thead>
                <tr className="border-b border-tinta">
                  <th className="py-2 pr-3">Ejercicio</th>
                  <th className="py-2 pr-3">Nivel</th>
                  <th className="w-2/5 py-2 pr-3">Sin terminar</th>
                  <th className="py-2 text-right">de</th>
                </tr>
              </thead>
              <tbody>
                {panel.trabados.map((e, i) => {
                  const sin = e.empezados - e.terminados;
                  return (
                    <m.tr key={e.id} {...filaAnimada(i)} className="h-12 border-b border-linea">
                      <td className="pr-3">
                        <Link to={`/docente/ejercicios/${e.id}`} className="font-medium text-tinta hover:underline hover:underline-offset-[3px]">
                          {e.titulo}
                        </Link>
                      </td>
                      <td className="pr-3 text-tinta-2">{ETIQUETA_DIFICULTAD[e.dificultad]}</td>
                      <td className="pr-3">
                        <div className="flex items-center gap-2.5">
                          <span className="min-w-[22px] text-right font-mono tabular-nums">{sin}</span>
                          <span role="img" aria-label={`${sin} de ${e.empezados} sin terminar`} className="flex h-2 flex-1 bg-linea-suave">
                            <span className="bg-tinta" style={{ width: `${Math.round((sin / e.empezados) * 100)}%` }} />
                          </span>
                        </div>
                      </td>
                      <td className="text-right font-mono tabular-nums text-tinta-3">{e.empezados}</td>
                    </m.tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        ) : (
          <Vacio>No hay soluciones empezadas sin terminar.</Vacio>
        )}
      </Seccion>
    </>
  );
}

function Seccion({ titulo, id, bajada, extra, children }: { titulo: string; id: string; bajada?: string; extra?: ReactNode; children: ReactNode }) {
  return (
    <section aria-labelledby={id} className="flex flex-col gap-1.5">
      <div className="flex flex-wrap items-baseline justify-between gap-3">
        <h2 id={id} className="text-[20px] font-semibold text-tinta">
          {titulo}
        </h2>
        {extra}
      </div>
      {bajada ? <p className="mb-2 text-[13px] text-tinta-2">{bajada}</p> : null}
      {children}
    </section>
  );
}

function Vacio({ children }: { children: ReactNode }) {
  return <p className="border-y border-dashed border-tinta-4 py-5 text-[13.5px] text-tinta-2">{children}</p>;
}

/**
 * La semana en una franja: cada cifra con su diferencia respecto de los siete
 * días anteriores. Que suba siempre es bueno: es actividad.
 */
function Semana({ semana }: { semana: PanelDocente["semana"] | null }) {
  const cifras: [string, CifraSemanal][] = semana
    ? [
        ["Ejercicios completados", semana.completados],
        ["Niveles desbloqueados", semana.niveles],
        ["Estudiantes con actividad", semana.estudiantesActivos],
        ["Retroalimentaciones pedidas", semana.retroalimentaciones],
      ]
    : [];
  return (
    <section aria-label="Esta semana" className="flex flex-col gap-3.5">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h1 className="titular text-[32px] leading-[1.1] text-tinta">Semana {rangoSemana()}</h1>
        <span className="font-mono text-[12px] text-tinta-3">comparado con los 7 días anteriores</span>
      </div>
      <dl className="grid min-h-[86px] grid-cols-[repeat(auto-fit,minmax(200px,1fr))] border-b border-t-[1.5px] border-b-tinta border-t-tinta">
        {cifras.map(([nombre, c]) => {
          const diferencia = c.actual - c.anterior;
          return (
            <div key={nombre} className="mr-4 flex flex-col gap-0.5 border-r border-linea py-3.5 pr-4 last:border-r-0">
              <dt className="text-[13px] text-tinta-2">{nombre}</dt>
              <dd className="flex items-baseline gap-2.5">
                <span className="font-mono text-[28px] font-medium tabular-nums text-tinta">{c.actual}</span>
                <span className="font-mono text-[12px] text-tinta-3">
                  <span aria-hidden="true">{diferencia === 0 ? "=" : diferencia > 0 ? `+${diferencia}` : `−${Math.abs(diferencia)}`}</span>
                  <span className="sr-only">{diferencia === 0 ? "Igual que la semana anterior" : `${Math.abs(diferencia)} ${diferencia > 0 ? "más" : "menos"} que la semana anterior`}</span>
                </span>
              </dd>
            </div>
          );
        })}
      </dl>
    </section>
  );
}

/**
 * Lo que el docente puede resolver ahora, numerado: cada fila con su cifra, qué
 * pasa y dónde se resuelve. Si no hay nada, el bloque no aparece.
 */
function Atencion({ panel }: { panel: PanelDocente }) {
  const { sinGrupo, rutasVacias, sinActividad, borradores } = panel.atencion;
  const pendientes: { clave: string; cifra: number; titulo: string; detalle: string; a: string; accion: string }[] = [];

  if (sinGrupo.length)
    pendientes.push({
      clave: "sin-grupo",
      cifra: sinGrupo.length,
      titulo: `${plural(sinGrupo.length, "estudiante", "estudiantes")} sin grupo`,
      detalle: `${sinGrupo.length === 1 ? "No puede" : "No pueden"} resolver ejercicios hasta integrar uno: ${enumerar(sinGrupo.map((e) => e.nombre))}.`,
      a: "/docente/grupos",
      accion: "Ir a grupos",
    });
  for (const g of rutasVacias)
    pendientes.push({
      clave: `ruta-${g.id}`,
      cifra: g.integrantes,
      titulo: `${g.nombre} no tiene ejercicios en su ruta`,
      detalle: `${g.integrantes === 1 ? "Su integrante no tiene" : `Sus ${g.integrantes} integrantes no tienen`} nada que resolver.`,
      a: `/docente/grupos/${g.id}?vista=ruta`,
      accion: "Armar la ruta",
    });
  for (const g of sinActividad) {
    const nunca = g.estudiantes.filter((e) => !e.ultimaActividad).length;
    pendientes.push({
      clave: `actividad-${g.grupo.id}`,
      cifra: g.estudiantes.length,
      titulo: `${plural(g.estudiantes.length, "integrante", "integrantes")} de ${g.grupo.nombre} sin actividad hace más de ${DIAS_SIN_ACTIVIDAD} días`,
      detalle: `${enumerar(g.estudiantes.map((e) => e.nombre))}.${nunca ? ` ${nunca === g.estudiantes.length ? (nunca === 1 ? "No ha empezado" : "Ninguno ha empezado") : `${nunca} no ha${nunca === 1 ? "" : "n"} empezado`} la ruta.` : ""}`,
      a: `/docente/grupos/${g.grupo.id}?vista=avance`,
      accion: "Ver el avance",
    });
  }
  if (borradores.length)
    pendientes.push({
      clave: "borradores",
      cifra: borradores.length,
      titulo: `${plural(borradores.length, "ejercicio", "ejercicios")} en borrador`,
      detalle: `${enumerar(borradores.map((e) => e.titulo))}. Los estudiantes no los ven hasta que se publican.`,
      a: "/docente/ejercicios?estado=borrador",
      accion: "Revisar",
    });

  if (!pendientes.length) return null;
  return (
    <section aria-labelledby="titulo-atencion" className="flex flex-col">
      <h2 id="titulo-atencion" className="mb-1 text-[20px] font-semibold text-tinta">
        Requiere atención{" "}
        <span aria-hidden="true" className="font-mono text-[14px] font-normal text-tinta-3">
          {pendientes.length}
        </span>
      </h2>
      <ol className="border-t-[1.5px] border-tinta">
        {pendientes.map((p, i) => (
          <m.li
            key={p.clave}
            {...filaAnimada(i)}
            className="grid min-h-16 grid-cols-[36px_56px_minmax(0,1fr)] items-center gap-x-3 gap-y-1 border-b border-linea py-2 sm:grid-cols-[44px_72px_minmax(0,1fr)_auto]"
          >
            <span className="font-mono text-[12px] text-tinta-3">{String(i + 1).padStart(2, "0")}</span>
            <span aria-hidden="true" className="font-mono text-[22px] font-medium tabular-nums text-tinta">
              {p.cifra}
            </span>
            <span className="flex min-w-0 flex-col">
              <span className="font-medium text-tinta">{p.titulo}</span>
              <span className="text-[13px] text-tinta-2">{p.detalle}</span>
            </span>
            <Link to={p.a} className="enlace col-start-3 whitespace-nowrap text-[13px] sm:col-start-auto">
              {p.accion}
            </Link>
          </m.li>
        ))}
      </ol>
    </section>
  );
}

function LeyendaNiveles() {
  return (
    <span aria-hidden="true" className="inline-flex gap-4 font-mono text-[12px] text-tinta-2">
      {(["basico", "intermedio", "avanzado"] as const).map((n) => (
        <span key={n} className="inline-flex items-center gap-1.5">
          <span className={`h-2.5 w-2.5 ${TONO_NIVEL[n]}`} />
          {ETIQUETA_DIFICULTAD[n]}
        </span>
      ))}
    </span>
  );
}

/** Un grupo en la tabla: integrantes, ruta, nivel alcanzado (barra apilada en grises), avance y actividad. */
function FilaGrupo({ grupo: g, indice }: { grupo: ResumenGrupoPanel; indice: number }) {
  const conDatos = g.avance !== null;
  const descripcion = g.porNivel.map((n) => `${n.integrantes} en ${ETIQUETA_DIFICULTAD[n.nivel]}`).join(", ");
  return (
    <m.tr {...filaAnimada(indice)} className="h-12 border-b border-linea">
      <td className="pr-3">
        <Link to={`/docente/grupos/${g.id}${conDatos ? "?vista=avance" : ""}`} className="font-medium text-tinta hover:underline hover:underline-offset-[3px]">
          {g.nombre}
          <span className="sr-only">
            {conDatos ? `, ${porcentaje(g.avance!)} de avance. ` : ". "}
            {g.activos === 0 ? "Nadie trabajó en la ruta esta semana." : `${plural(g.activos, "integrante trabajó", "integrantes trabajaron")} en la ruta esta semana.`}
          </span>
        </Link>
      </td>
      <td className="pr-3 text-right font-mono tabular-nums">{g.integrantes}</td>
      <td className="pr-3 text-right font-mono tabular-nums">{g.ejercicios}</td>
      <td className="pr-3">
        {conDatos && g.porNivel.some((n) => n.integrantes > 0) ? (
          <div role="img" aria-label={`Nivel alcanzado: ${descripcion}.`} className="flex h-3 w-full gap-[2px]">
            {g.porNivel
              .filter((n) => n.integrantes > 0)
              .map((n) => (
                <span key={n.nivel} title={`${ETIQUETA_DIFICULTAD[n.nivel]}: ${n.integrantes}`} className={TONO_NIVEL[n.nivel]} style={{ flexGrow: n.integrantes }} />
              ))}
          </div>
        ) : (
          <span className="text-[13px] text-tinta-3">{g.integrantes ? "Ruta vacía" : "Sin integrantes"}</span>
        )}
      </td>
      <td className="pr-3 text-right font-mono tabular-nums">{conDatos ? porcentaje(g.avance!) : "—"}</td>
      <td className="text-right font-mono tabular-nums">{conDatos ? g.activos : "—"}</td>
    </m.tr>
  );
}

function EsqueletoPanel() {
  return (
    <div role="status" aria-label="Cargando el resumen" className="flex flex-col gap-10">
      <div className="flex flex-col gap-3">
        <Hueso className="h-5 w-48" />
        <Hueso className="h-12 w-full" />
        <Hueso className="h-12 w-full" />
      </div>
    </div>
  );
}
