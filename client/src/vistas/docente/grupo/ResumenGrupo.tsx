import { ETIQUETA_DIFICULTAD, type Dificultad, type ResumenGrupoPanel } from "@der/shared";
import { m } from "motion/react";
import { Link } from "react-router-dom";
import { filaAnimada } from "../../../movimiento";
import { plural } from "../../../utilidades/texto";

/*
 * Un grupo en una fila: integrantes y actividad de la semana, el nivel que
 * alcanzó cada integrante y el avance promedio. Lo usan el inicio (sobre el
 * fondo) y la lista de grupos (en un panel).
 */

/** Tono de cada nivel en la distribución: el mismo azul, más intenso cuanto más difícil. */
const TONO_NIVEL: Record<Dificultad, string> = { basico: "bg-nivel-3", intermedio: "bg-nivel-2", avanzado: "bg-nivel-1" };

export function LeyendaNiveles({ className = "" }: { className?: string }) {
  return (
    <span aria-hidden="true" className={`flex gap-3.5 text-[13px] text-tinta-3 ${className}`}>
      {(["basico", "intermedio", "avanzado"] as const).map((n) => (
        <span key={n} className="inline-flex items-center gap-[5px]">
          <i className={`inline-block h-2 w-2 rounded-[2px] ${TONO_NIVEL[n]}`} />
          {ETIQUETA_DIFICULTAD[n]}
        </span>
      ))}
    </span>
  );
}

const porcentaje = (fraccion: number) => `${Math.round(fraccion * 100)} %`;

/**
 * `resumen` trae el avance del panel; sin él (si el panel no cargó) la fila
 * muestra solo los integrantes. Un grupo con integrantes y sin ejercicios
 * invita a armar su ruta.
 */
export function ResumenGrupo({
  grupo: g,
  resumen,
  indice,
  enPanel = false,
}: {
  grupo: { id: number; nombre: string; integrantes: number; ejercicios: number };
  resumen?: ResumenGrupoPanel;
  indice: number;
  enPanel?: boolean;
}) {
  // Solo hay avance que mostrar si el grupo tiene integrantes y ruta.
  const datos = resumen && resumen.avance !== null ? { ...resumen, avance: resumen.avance } : null;
  const sinRuta = g.ejercicios === 0;
  const descripcion = datos?.porNivel.map((n) => `${n.integrantes} en ${ETIQUETA_DIFICULTAD[n.nivel]}`).join(", ");
  const actividad = sinRuta && g.integrantes ? ", sin ruta todavía" : !datos ? "" : datos.activos === 0 ? ", nadie trabajó esta semana" : `, ${datos.activos} ${datos.activos === 1 ? "trabajó" : "trabajaron"} esta semana`;
  return (
    <m.li {...filaAnimada(indice)} className={enPanel ? "border-linea [&+&]:border-t" : ""}>
      <Link
        to={`/docente/grupos/${g.id}${datos ? "?vista=avance" : sinRuta && g.integrantes ? "?vista=ruta" : ""}`}
        className={`group grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-7 gap-y-3 py-[22px] lg:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)_auto] ${enPanel ? "px-6 transition-colors hover:bg-superficie-2" : ""}`}
      >
        <span className="min-w-0">
          <span className={`titular block text-[18.4px] font-bold text-tinta ${enPanel ? "" : "transition-colors group-hover:text-acento"}`}>{g.nombre}</span>
          <span className="block text-[14px] text-tinta-3">
            {plural(g.integrantes, "integrante", "integrantes")}
            {!sinRuta && ` · ${plural(g.ejercicios, "ejercicio", "ejercicios")}`}
            {actividad}
          </span>
        </span>
        <span className="col-span-full row-start-2 empty:hidden lg:col-span-1 lg:row-start-auto lg:empty:block">
          {datos?.porNivel.some((n) => n.integrantes > 0) ? (
            <span role="img" aria-label={`Nivel alcanzado: ${descripcion}.`} className="flex h-2.5 gap-[2px] overflow-hidden rounded-[5px] bg-superficie-2">
              {datos.porNivel
                .filter((n) => n.integrantes > 0)
                .map((n) => (
                  <span key={n.nivel} title={`${ETIQUETA_DIFICULTAD[n.nivel]}: ${n.integrantes}`} className={TONO_NIVEL[n.nivel]} style={{ flex: `${n.integrantes} 0 0` }} />
                ))}
            </span>
          ) : !g.integrantes ? (
            <span className="text-[14px] text-tinta-3">Sin integrantes</span>
          ) : null}
        </span>
        <span className="text-right">
          {sinRuta && g.integrantes ? (
            <span className="text-[14px] font-semibold text-acento">Armar ruta</span>
          ) : (
            <>
              <strong className="titular block text-[28px] font-normal leading-[1.1] tabular-nums text-tinta">{datos ? porcentaje(datos.avance) : "—"}</strong>
              <span className="text-[13px] text-tinta-3">avance promedio</span>
            </>
          )}
        </span>
      </Link>
    </m.li>
  );
}
