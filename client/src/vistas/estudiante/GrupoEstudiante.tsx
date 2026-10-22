import {
  ETIQUETA_DIFICULTAD,
  ETIQUETA_RESOLUCION,
  type Dificultad,
  type EjercicioDisponible,
  type EstadoResolucion,
  type NivelEstudiante,
  type RutaEstudiante,
  type UltimaRetroalimentacion,
} from "@der/shared";
import { m } from "motion/react";
import { ArrowRight, Check, Lock } from "lucide-react";
import { useEffect, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { api, mensajeDe } from "../../api/cliente";
import { GlifoChen } from "../../componentes/Accesos";
import { EsqueletoPagina } from "../../componentes/Esqueletos";
import { Etiqueta } from "../../componentes/Etiqueta";
import { clasesBoton } from "../../componentes/Formulario";
import { EstadoIlustrado, IlustracionError, IlustracionVacio } from "../../componentes/Ilustraciones";
import { Pagina } from "../../componentes/Shell";
import { useAccesoIA } from "../../ia/estado";
import { filaAnimada } from "../../movimiento";
import { nombreTransicionTitulo, useNavegarConTransicion } from "../../utilidades/transiciones";
import { AvisoIA, BarraAvance, detalleDe, FIGURA_NIVEL, textoSiguiente, useUltimasRetroalimentaciones } from "./avance";

const TONO: Record<EstadoResolucion, "ok" | "destacado" | "neutro"> = {
  terminado: "ok",
  "en-curso": "destacado",
  "sin-empezar": "neutro",
};

/**
 * HU-16. La ruta de un grupo: sus niveles en orden de dificultad, con lo
 * completado, lo disponible y lo bloqueado. Cada ejercicio disponible muestra
 * el comienzo de su minimundo y qué dijo su última revisión (HU-21), para
 * elegir qué abrir sin tener que entrar a cada uno. De un nivel bloqueado se
 * ven solo los títulos.
 */
export function GrupoEstudiante() {
  const { id } = useParams();
  const [ruta, setRuta] = useState<RutaEstudiante | null>(null);
  const [error, setError] = useState<string | null>(null);
  const acceso = useAccesoIA((s) => s.acceso);
  const cargarAcceso = useAccesoIA((s) => s.cargar);
  const ultimas = useUltimasRetroalimentaciones();

  useEffect(() => {
    api<{ ruta: RutaEstudiante }>(`/progresion/${id}`)
      .then((r) => setRuta(r.ruta))
      .catch((err: unknown) => setError(mensajeDe(err, "No se pudo abrir el grupo.")));
    void cargarAcceso();
  }, [id, cargarAcceso]);

  if (error) {
    return (
      <Pagina titulo="Grupo">
        <EstadoIlustrado
          ilustracion={<IlustracionError />}
          titulo="No se pudo abrir el grupo"
          accion={
            <Link to="/estudiante/grupos" className={clasesBoton("normal")}>
              Volver a mis grupos
            </Link>
          }
        >
          {error}
        </EstadoIlustrado>
      </Pagina>
    );
  }
  if (!ruta) return <EsqueletoPagina texto="Abriendo el grupo…" />;

  return (
    <Pagina titulo={ruta.grupo.nombre} bajada={ruta.grupo.descripcion || undefined}>
      <nav aria-label="Migas" className="-mt-3 mb-5 text-[12.5px] text-tinta-3">
        <Link to="/estudiante/grupos" className="hover:text-acento hover:underline">
          Mis grupos
        </Link>
        <span className="mx-1.5">/</span>
        <span>{ruta.grupo.nombre}</span>
      </nav>

      {/* Igual que en el inicio: el acceso a IA aparece solo cuando impide recibir retroalimentación. */}
      {ruta.total && acceso && acceso.estado !== "listo" ? <AvisoIA ilegible={acceso.estado === "ilegible"} className="mb-8" /> : null}

      {ruta.total === 0 ? (
        <EstadoIlustrado ilustracion={<IlustracionVacio />} titulo="Aún no hay ejercicios en este grupo">
          Cuando el docente asigne ejercicios a la ruta, aparecerán aquí por nivel.
        </EstadoIlustrado>
      ) : (
        <>
          <div className="mb-8 max-w-[520px]">
            <BarraAvance completados={ruta.completados} total={ruta.total} />
            <p className="mt-2 text-[13.5px] text-tinta-2">{textoSiguiente(ruta)}</p>
          </div>
          {ruta.niveles.map((nivel, i) => (
            <Nivel key={nivel.nivel} nivel={nivel} anterior={ruta.niveles[i - 1]?.nivel} grupo={ruta.grupo} ultimas={ultimas} />
          ))}
        </>
      )}
    </Pagina>
  );
}

function Nivel({
  nivel: n,
  anterior,
  grupo,
  ultimas,
}: {
  nivel: NivelEstudiante;
  anterior?: Dificultad;
  grupo: RutaEstudiante["grupo"];
  ultimas: Map<number, UltimaRetroalimentacion>;
}) {
  const listos = n.ejercicios.length - n.faltan;
  return (
    <section aria-labelledby={`nivel-${n.nivel}`} className="mb-10">
      <h2 id={`nivel-${n.nivel}`} className="mb-3.5 flex flex-wrap items-center gap-2.5 text-[14px] font-semibold text-tinta">
        <GlifoChen figura={FIGURA_NIVEL[n.nivel]} className={`h-5 w-7 ${n.desbloqueado ? "" : "opacity-40 grayscale"}`} />
        {ETIQUETA_DIFICULTAD[n.nivel]}
        <span className="font-normal tabular-nums text-tinta-3">
          {listos} de {n.ejercicios.length}
        </span>
      </h2>
      {n.desbloqueado ? (
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          {n.ejercicios.map((e, i) => (
            <TarjetaEjercicio key={e.id} ejercicio={e} indice={i} grupo={grupo} ultima={ultimas.get(e.id)} />
          ))}
        </div>
      ) : (
        <NivelBloqueado ejercicios={n.ejercicios} anterior={anterior} />
      )}
    </section>
  );
}

function TarjetaEjercicio({
  ejercicio: e,
  indice,
  grupo,
  ultima,
}: {
  ejercicio: EjercicioDisponible;
  indice: number;
  grupo: RutaEstudiante["grupo"];
  ultima: UltimaRetroalimentacion | undefined;
}) {
  const abrirConTransicion = useNavegarConTransicion();
  const destino = `/estudiante/ejercicios/${e.id}`;
  // El grupo viaja con la navegación para que el ejercicio vuelva a esta ruta.
  const estado = { titulo: e.titulo, grupo: { id: grupo.id, nombre: grupo.nombre } };
  const accion = e.estado === "sin-empezar" ? "Empezar" : e.estado === "en-curso" ? "Continuar" : "Ver tu solución";
  return (
    <m.div {...filaAnimada(indice)} className="flex">
      <Link
        to={destino}
        state={estado}
        onClick={(ev) => abrirConTransicion(ev, destino, { state: estado })}
        className="group flex min-h-[176px] w-full flex-col rounded-xl border border-linea bg-superficie p-5 transition-colors duration-200 hover:border-tinta-3"
      >
        <div className="flex items-start justify-between gap-3">
          <h3 style={{ viewTransitionName: nombreTransicionTitulo("ejercicio", e.id) }} className="titular text-[18px] leading-snug text-tinta">
            {e.titulo}
          </h3>
          <Etiqueta tono={TONO[e.estado]}>{ETIQUETA_RESOLUCION[e.estado]}</Etiqueta>
        </div>
        {e.extracto ? <p className="mt-2 line-clamp-3 text-[13.5px] leading-relaxed text-tinta-2">{e.extracto}</p> : null}
        <span className="flex-1" />
        <div className="mt-4 flex items-center gap-3 border-t border-linea pt-3 text-[13px]">
          {/* El estado ya está en la etiqueta: aquí solo lo que dijo la retroalimentación. */}
          {e.estado === "terminado" ? null : ultima ? (
            <span className="min-w-0 truncate text-tinta-2">{detalleDe(e, ultima)}</span>
          ) : e.estado === "en-curso" ? (
            <span className="min-w-0 truncate text-tinta-3">Sin retroalimentación todavía</span>
          ) : null}
          <span className="ml-auto inline-flex shrink-0 items-center gap-1 font-medium text-tinta-3 transition group-hover:text-acento">
            {accion}
            <ArrowRight aria-hidden="true" strokeWidth={1.75} className="h-3.5 w-3.5 transition-transform duration-200 group-hover:translate-x-1" />
          </span>
        </div>
      </Link>
    </m.div>
  );
}

/** Un nivel bloqueado, en una línea: qué falta para abrirlo y los títulos que trae, sin enlace ni minimundo. */
function NivelBloqueado({ ejercicios, anterior }: { ejercicios: EjercicioDisponible[]; anterior?: Dificultad }) {
  return (
    <div className="rounded-xl border border-dashed border-linea-2 px-5 py-4">
      <p className="flex items-center gap-2 text-[13.5px] text-tinta-2">
        <Lock aria-hidden="true" className="h-4 w-4 shrink-0 text-tinta-3" strokeWidth={1.75} />
        Bloqueado{anterior ? `: completa ${ETIQUETA_DIFICULTAD[anterior]} para desbloquearlo` : ""}
      </p>
      <ul className="mt-2 flex flex-wrap gap-x-5 gap-y-1 pl-6 text-[13.5px] text-tinta-3">
        {ejercicios.map((e) => (
          <li key={e.id} aria-label={`${e.titulo}, ${e.estado === "terminado" ? "terminado" : "bloqueado"}`} className="inline-flex items-center gap-1.5">
            {e.estado === "terminado" ? <Check aria-hidden="true" className="h-3.5 w-3.5 text-ok" strokeWidth={2.25} /> : null}
            {e.titulo}
          </li>
        ))}
      </ul>
    </div>
  );
}
