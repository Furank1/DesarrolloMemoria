import {
  ETIQUETA_DIFICULTAD,
  ETIQUETA_RESOLUCION,
  type Dificultad,
  type EjercicioDisponible,
  type EstadoResolucion,
  type NivelEstudiante,
  type RutaEstudiante,
} from "@der/shared";
import { m } from "motion/react";
import { ArrowRight, Lock, Sparkles } from "lucide-react";
import { useEffect, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { api, mensajeDe } from "../../api/cliente";
import { GlifoChen, type FiguraChen } from "../../componentes/Accesos";
import { EsqueletoPagina } from "../../componentes/Esqueletos";
import { Etiqueta } from "../../componentes/Etiqueta";
import { clasesBoton } from "../../componentes/Formulario";
import { EstadoIlustrado, IlustracionError, IlustracionVacio } from "../../componentes/Ilustraciones";
import { Pagina } from "../../componentes/Shell";
import { useAccesoIA } from "../../ia/estado";
import { filaAnimada, RESORTE } from "../../movimiento";
import { formatearFecha } from "../../utilidades/fechas";
import { plural } from "../../utilidades/texto";
import { nombreTransicionTitulo, useNavegarConTransicion } from "../../utilidades/transiciones";
import { BarraAvance, textoSiguiente } from "./avance";

const FIGURA: Record<Dificultad, FiguraChen> = { basico: "entidad", intermedio: "relacion", avanzado: "atributo" };

const TONO: Record<EstadoResolucion, "ok" | "aviso" | "neutro"> = {
  terminado: "ok",
  "en-curso": "aviso",
  "sin-empezar": "neutro",
};

/**
 * HU-16. La ruta de un grupo: sus niveles en orden de dificultad, con lo
 * completado, lo disponible y lo bloqueado. Los ejercicios de un nivel
 * bloqueado se ven, pero no se pueden abrir.
 */
export function GrupoEstudiante() {
  const { id } = useParams();
  const [ruta, setRuta] = useState<RutaEstudiante | null>(null);
  const [error, setError] = useState<string | null>(null);
  const acceso = useAccesoIA((s) => s.acceso);
  const cargarAcceso = useAccesoIA((s) => s.cargar);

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

  const sinIA = acceso?.estado === "sin-configurar";

  return (
    <Pagina
      titulo={ruta.grupo.nombre}
      bajada={ruta.grupo.descripcion || undefined}
      acciones={
        sinIA ? (
          <Link
            to="/acceso-ia"
            className="inline-flex items-center gap-2 rounded-full border border-acento-linea bg-acento-suave/60 px-3.5 py-1.5 text-[13px] font-medium text-acento transition-colors hover:bg-acento-suave"
          >
            <Sparkles aria-hidden="true" className="h-4 w-4" strokeWidth={1.75} />
            Configura tu acceso a IA
          </Link>
        ) : null
      }
    >
      <nav aria-label="Migas" className="-mt-3 mb-5 text-[12.5px] text-tinta-3">
        <Link to="/estudiante/grupos" className="hover:text-acento hover:underline">
          Mis grupos
        </Link>
        <span className="mx-1.5">/</span>
        <span>{ruta.grupo.nombre}</span>
      </nav>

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
            <Nivel key={nivel.nivel} nivel={nivel} anterior={ruta.niveles[i - 1]?.nivel} grupo={ruta.grupo} />
          ))}
        </>
      )}
    </Pagina>
  );
}

function Nivel({ nivel: n, anterior, grupo }: { nivel: NivelEstudiante; anterior?: Dificultad; grupo: RutaEstudiante["grupo"] }) {
  const listos = n.ejercicios.length - n.faltan;
  return (
    <section aria-labelledby={`nivel-${n.nivel}`} className="mb-9">
      <h2 id={`nivel-${n.nivel}`} className="mb-3.5 flex flex-wrap items-center gap-2.5 text-[13px] font-medium uppercase tracking-[0.06em] text-tinta-2">
        <GlifoChen figura={FIGURA[n.nivel]} className={`h-5 w-7 ${n.desbloqueado ? "" : "opacity-50"}`} />
        {ETIQUETA_DIFICULTAD[n.nivel]}
        <span className="font-normal normal-case tracking-normal text-tinta-3">
          · {listos} de {plural(n.ejercicios.length, "ejercicio", "ejercicios")}
        </span>
        {n.desbloqueado ? null : (
          <span className="inline-flex items-center gap-1 font-normal normal-case tracking-normal text-tinta-3">
            <Lock aria-hidden="true" className="h-3.5 w-3.5" strokeWidth={1.75} />
            Bloqueado{anterior ? `: completa ${ETIQUETA_DIFICULTAD[anterior]} para desbloquearlo` : ""}
          </span>
        )}
      </h2>
      <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
        {n.ejercicios.map((e, i) =>
          n.desbloqueado ? <TarjetaEjercicio key={e.id} ejercicio={e} indice={i} grupo={grupo} /> : <TarjetaBloqueada key={e.id} ejercicio={e} indice={i} />,
        )}
      </div>
    </section>
  );
}

function TarjetaEjercicio({ ejercicio: e, indice, grupo }: { ejercicio: EjercicioDisponible; indice: number; grupo: RutaEstudiante["grupo"] }) {
  const abrirConTransicion = useNavegarConTransicion();
  const destino = `/estudiante/ejercicios/${e.id}`;
  // El grupo viaja con la navegación para que el ejercicio vuelva a esta ruta.
  const estado = { titulo: e.titulo, grupo: { id: grupo.id, nombre: grupo.nombre } };
  return (
    <m.div {...filaAnimada(indice)} whileHover={{ y: -3, transition: RESORTE.firme }} className="flex">
      <Link
        to={destino}
        state={estado}
        onClick={(ev) => abrirConTransicion(ev, destino, { state: estado })}
        className="group flex min-h-[156px] w-full flex-col rounded-lg border border-linea bg-superficie p-5 shadow-hoja transition-[border-color,box-shadow] duration-200 hover:border-linea-2 hover:shadow-suave"
      >
        <div className="flex items-start justify-between gap-3">
          <h3
            style={{ viewTransitionName: nombreTransicionTitulo("ejercicio", e.id) }}
            className="font-serif text-[19px] font-normal leading-snug tracking-[-0.01em] text-tinta"
          >
            {e.titulo}
          </h3>
          <Etiqueta tono={TONO[e.estado]}>{ETIQUETA_RESOLUCION[e.estado]}</Etiqueta>
        </div>
        <span className="flex-1" />
        <div className="mt-5 flex items-center gap-3 text-[12.5px] text-tinta-3">
          <span>{e.actualizadoEn ? `Guardado el ${formatearFecha(e.actualizadoEn)}` : "Aún sin abrir"}</span>
          {e.retroalimentaciones > 0 ? (
            <span className="inline-flex items-center gap-1">
              <Sparkles aria-hidden="true" className="h-3.5 w-3.5 text-acento" strokeWidth={1.75} />
              {plural(e.retroalimentaciones, "retroalimentación", "retroalimentaciones")}
            </span>
          ) : null}
          <span className="ml-auto inline-flex items-center gap-1 font-medium text-tinta-3 transition group-hover:text-acento">
            {e.estado === "sin-empezar" ? "Empezar" : "Continuar"}
            <ArrowRight aria-hidden="true" strokeWidth={1.75} className="h-3.5 w-3.5 transition-transform duration-200 group-hover:translate-x-1" />
          </span>
        </div>
      </Link>
    </m.div>
  );
}

/** Un ejercicio de un nivel bloqueado: se ve su título, pero no se puede abrir. */
function TarjetaBloqueada({ ejercicio: e, indice }: { ejercicio: EjercicioDisponible; indice: number }) {
  return (
    <m.div
      {...filaAnimada(indice)}
      aria-label={`${e.titulo}, bloqueado`}
      className="flex min-h-[156px] flex-col rounded-lg border border-dashed border-linea-2 bg-superficie/60 p-5"
    >
      <div className="flex items-start justify-between gap-3">
        <h3 className="font-serif text-[19px] font-normal leading-snug tracking-[-0.01em] text-tinta-3">{e.titulo}</h3>
        {e.estado === "terminado" ? (
          <Etiqueta tono="ok">{ETIQUETA_RESOLUCION.terminado}</Etiqueta>
        ) : (
          <Lock aria-hidden="true" className="mt-1 h-4 w-4 shrink-0 text-tinta-3" strokeWidth={1.75} />
        )}
      </div>
      <span className="flex-1" />
      <p className="mt-5 text-[12.5px] text-tinta-3">Se desbloquea al completar el nivel anterior.</p>
    </m.div>
  );
}
