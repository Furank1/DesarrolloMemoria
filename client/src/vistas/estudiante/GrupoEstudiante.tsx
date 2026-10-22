import {
  ETIQUETA_DIFICULTAD,
  ETIQUETA_RESOLUCION,
  type Dificultad,
  type EjercicioDisponible,
  type NivelEstudiante,
  type RutaEstudiante,
  type UltimaRetroalimentacion,
} from "@der/shared";
import { m } from "motion/react";
import { Lock } from "lucide-react";
import { useEffect, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { api, mensajeDe } from "../../api/cliente";
import { GlifoChen } from "../../componentes/Accesos";
import { EsqueletoPagina } from "../../componentes/Esqueletos";
import { clasesBoton } from "../../componentes/Formulario";
import { EstadoIlustrado, IlustracionError, IlustracionVacio } from "../../componentes/Ilustraciones";
import { Pagina } from "../../componentes/Shell";
import { useAccesoIA } from "../../ia/estado";
import { filaAnimada } from "../../movimiento";
import { nombreTransicionTitulo, useNavegarConTransicion } from "../../utilidades/transiciones";
import { AvisoIA, BarraAvance, claseMarca, detalleDe, FIGURA_NIVEL, textoSiguiente, useUltimasRetroalimentaciones } from "./avance";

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
    <Pagina
      titulo={ruta.grupo.nombre}
      bajada={ruta.grupo.descripcion || undefined}
      rotulo={
        <nav aria-label="Migas">
          <Link to="/estudiante/grupos" className="hover:underline">
            Mis grupos
          </Link>{" "}
          / Ruta
        </nav>
      }
    >
      {/* Igual que en el inicio: el acceso a IA aparece solo cuando impide recibir retroalimentación. */}
      {ruta.total && acceso && acceso.estado !== "listo" ? <AvisoIA ilegible={acceso.estado === "ilegible"} className="mb-8" /> : null}

      {ruta.total === 0 ? (
        <EstadoIlustrado ilustracion={<IlustracionVacio />} titulo="Aún no hay ejercicios en este grupo">
          Cuando el docente asigne ejercicios a la ruta, aparecerán aquí por nivel.
        </EstadoIlustrado>
      ) : (
        <>
          <div className="mb-8 flex flex-wrap items-end justify-between gap-4 border-b-[1.5px] border-tinta pb-3">
            <p className="text-[18px] font-semibold text-tinta">{textoSiguiente(ruta)}</p>
            <BarraAvance ruta={ruta} />
          </div>
          <div className="grid gap-8 [grid-template-columns:repeat(auto-fit,minmax(320px,1fr))]">
            {ruta.niveles.map((nivel, i) => (
              <Nivel key={nivel.nivel} nivel={nivel} anterior={ruta.niveles[i - 1]?.nivel} grupo={ruta.grupo} ultimas={ultimas} />
            ))}
          </div>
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
    <section aria-labelledby={`nivel-${n.nivel}`} className="flex min-w-0 flex-col">
      <h2 id={`nivel-${n.nivel}`} className="flex items-center gap-2.5 border-b border-tinta py-2 text-[15px] font-semibold text-tinta">
        <GlifoChen figura={FIGURA_NIVEL[n.nivel]} className={`h-4 w-6 ${n.desbloqueado ? "" : "opacity-40 grayscale"}`} />
        <span className="flex-1">{ETIQUETA_DIFICULTAD[n.nivel]}</span>
        <span className="font-mono text-[12px] font-normal tabular-nums text-tinta-3">
          {listos}/{n.ejercicios.length}
        </span>
      </h2>
      {n.desbloqueado ? (
        <ul>
          {n.ejercicios.map((e, i) => (
            <FilaEjercicio key={e.id} ejercicio={e} indice={i} grupo={grupo} ultima={ultimas.get(e.id)} />
          ))}
        </ul>
      ) : (
        <NivelBloqueado ejercicios={n.ejercicios} anterior={anterior} />
      )}
    </section>
  );
}

/**
 * Un ejercicio disponible, como fila: su marca de estado, el título (en
 * negrita si está en curso), el comienzo del minimundo y qué dijo su última
 * revisión (HU-21).
 */
function FilaEjercicio({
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
  // El estado se lee en la marca: aquí solo lo que dijo la retroalimentación.
  const detalle = e.estado === "terminado" ? "terminado" : ultima ? detalleDe(e, ultima) : e.estado === "en-curso" ? "sin revisión" : "sin abrir";
  return (
    <m.li {...filaAnimada(indice)}>
      <Link
        to={destino}
        state={estado}
        onClick={(ev) => abrirConTransicion(ev, destino, { state: estado })}
        className="group flex min-h-12 items-start gap-3 border-b border-linea py-3"
      >
        <span aria-hidden="true" className={`${claseMarca(e.estado)} mt-[5px]`} />
        <span className="flex min-w-0 flex-1 flex-col gap-1">
          <span className="flex items-baseline justify-between gap-3">
            <span
              style={{ viewTransitionName: nombreTransicionTitulo("ejercicio", e.id) }}
              className={`text-[14.5px] text-tinta group-hover:underline group-hover:underline-offset-[3px] ${e.estado === "en-curso" ? "font-semibold" : ""}`}
            >
              {e.titulo}
            </span>
            <span className="sr-only">, {ETIQUETA_RESOLUCION[e.estado].toLowerCase()}.</span>
            <span className="shrink-0 font-mono text-[12px] text-tinta-3">{detalle}</span>
          </span>
          {e.extracto ? <span className="line-clamp-2 font-serif text-[14px] leading-snug text-tinta-2">{e.extracto}</span> : null}
        </span>
      </Link>
    </m.li>
  );
}

/** Un nivel bloqueado: qué falta para abrirlo y sus títulos con la marca punteada, sin enlace ni minimundo. */
function NivelBloqueado({ ejercicios, anterior }: { ejercicios: EjercicioDisponible[]; anterior?: Dificultad }) {
  return (
    <div>
      <p className="flex items-center gap-2 border-b border-linea py-2.5 text-[13px] text-tinta-2">
        <Lock aria-hidden="true" className="h-3.5 w-3.5 shrink-0 text-tinta-3" strokeWidth={1.75} />
        Bloqueado{anterior ? `: completa ${ETIQUETA_DIFICULTAD[anterior]} para desbloquearlo` : ""}
      </p>
      <ul>
        {ejercicios.map((e) => (
          <li
            key={e.id}
            aria-label={`${e.titulo}, ${e.estado === "terminado" ? "terminado" : "bloqueado"}`}
            className="flex min-h-11 items-center gap-3 border-b border-linea text-[14px] text-tinta-3"
          >
            <span aria-hidden="true" className={claseMarca(e.estado, true)} />
            <span className="flex-1">{e.titulo}</span>
            <span aria-hidden="true" className="font-mono text-[12px]">
              cerrado
            </span>
          </li>
        ))}
      </ul>
    </div>
  );
}
