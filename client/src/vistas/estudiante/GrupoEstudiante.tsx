import { ETIQUETA_DIFICULTAD, ETIQUETA_RESOLUCION, type Dificultad, type EjercicioDisponible, type NivelEstudiante, type RutaEstudiante, type UltimaRetroalimentacion } from "@der/shared";
import { m } from "motion/react";
import { Check, Lock } from "lucide-react";
import { useEffect, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { api, mensajeDe } from "../../api/cliente";
import { EsqueletoPagina } from "../../componentes/Esqueletos";
import { clasesBoton } from "../../componentes/Formulario";
import { EstadoIlustrado, IlustracionError, IlustracionVacio } from "../../componentes/Ilustraciones";
import { Pagina } from "../../componentes/Shell";
import { filaAnimada } from "../../movimiento";
import { nombreTransicionTitulo, useNavegarConTransicion } from "../../utilidades/transiciones";
import { BarraNiveles, claseMarca, detalleDe, textoSiguiente, useUltimasRetroalimentaciones } from "./avance";

/**
 * HU-16. La ruta de un grupo. A la izquierda, fijo, cuánto lleva y qué le
 * falta; a la derecha, los niveles en orden, unidos por una línea que se
 * colorea al completarlos. El nivel en que está va en un panel; los demás,
 * sobre el fondo. Cada ejercicio disponible muestra el comienzo de su
 * minimundo y, si está en curso, qué dijo su última revisión (HU-21). De un
 * nivel bloqueado se ven solo los títulos.
 */
export function GrupoEstudiante() {
  const { id } = useParams();
  const [ruta, setRuta] = useState<RutaEstudiante | null>(null);
  const [error, setError] = useState<string | null>(null);
  const ultimas = useUltimasRetroalimentaciones();

  useEffect(() => {
    api<{ ruta: RutaEstudiante }>(`/progresion/${id}`)
      .then((r) => setRuta(r.ruta))
      .catch((err: unknown) => setError(mensajeDe(err, "No se pudo abrir el grupo.")));
  }, [id]);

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

  const niveles = ruta.niveles.filter((n) => n.ejercicios.length);
  // El nivel en que está: el primero abierto que todavía tiene ejercicios por completar.
  const actual = niveles.find((n) => n.desbloqueado && n.faltan > 0)?.nivel;

  return (
    <Pagina
      titulo={ruta.grupo.nombre}
      bajada={ruta.grupo.descripcion || "Cada nivel se abre al completar todos los ejercicios del anterior."}
      rotulo={
        <nav aria-label="Migas" className="flex flex-wrap gap-2">
          <Link to="/estudiante/grupos" className="text-tinta-2 hover:text-acento">
            Mis grupos
          </Link>
          <span aria-hidden="true" className="text-linea-2">
            /
          </span>
          <span>{ruta.grupo.nombre}</span>
        </nav>
      }
    >
      {ruta.total === 0 ? (
        <EstadoIlustrado ilustracion={<IlustracionVacio />} titulo="Aún no hay ejercicios en este grupo">
          Cuando el docente asigne ejercicios a la ruta, aparecerán aquí por nivel.
        </EstadoIlustrado>
      ) : (
        <div className="grid items-start gap-10 lg:grid-cols-[280px_minmax(0,1fr)] lg:gap-14">
          <aside aria-label="Tu avance" className="lg:sticky lg:top-[100px]">
            <p className="titular text-[70.4px] font-normal leading-none tabular-nums text-tinta">
              {ruta.completados}
              <small className="font-sans text-[24px] font-medium tracking-[-0.02em] text-tinta-3"> de {ruta.total}</small>
            </p>
            <p className="mt-2.5 text-[16px] text-tinta-2">ejercicios completados. {textoSiguiente(ruta)}</p>
            <BarraNiveles ruta={ruta} className="mt-5" />
          </aside>

          <div>
            {niveles.map((nivel, i) => (
              <Nivel key={nivel.nivel} nivel={nivel} numero={i + 1} ultimo={i === niveles.length - 1} actual={nivel.nivel === actual} anterior={niveles[i - 1]?.nivel} grupo={ruta.grupo} ultimas={ultimas} />
            ))}
          </div>
        </div>
      )}
    </Pagina>
  );
}

function Nivel({
  nivel: n,
  numero,
  ultimo,
  actual,
  anterior,
  grupo,
  ultimas,
}: {
  nivel: NivelEstudiante;
  numero: number;
  ultimo: boolean;
  actual: boolean;
  anterior?: Dificultad;
  grupo: RutaEstudiante["grupo"];
  ultimas: Map<number, UltimaRetroalimentacion>;
}) {
  const listos = n.ejercicios.length - n.faltan;
  const completo = n.desbloqueado && n.faltan === 0;
  return (
    <section aria-labelledby={`nivel-${n.nivel}`} className="relative pl-[52px] [&+&]:mt-10">
      {/* La línea que une los niveles: el camino del grupo. */}
      {ultimo ? null : <span aria-hidden="true" className={`absolute -bottom-10 left-[15px] top-9 w-0.5 ${completo ? "bg-acento" : "bg-linea"}`} />}
      <span
        aria-hidden="true"
        className={`absolute left-0 top-0 grid h-8 w-8 place-items-center rounded-full border-2 text-[14px] font-bold ${
          completo ? "border-acento bg-acento text-superficie" : actual ? "border-acento bg-superficie text-acento shadow-[0_0_0_5px_var(--color-acento-suave)]" : "border-linea-2 bg-superficie text-tinta-2"
        }`}
      >
        {numero}
      </span>
      <div className="mb-3.5 flex min-h-8 flex-wrap items-baseline gap-x-3">
        <h2 id={`nivel-${n.nivel}`} className="titular text-[27.2px] font-bold text-tinta">
          {ETIQUETA_DIFICULTAD[n.nivel]}
        </h2>
        <span className="text-[14px] text-tinta-3">
          {n.desbloqueado ? `${listos} de ${n.ejercicios.length} completados` : anterior ? `Se abre al completar ${ETIQUETA_DIFICULTAD[anterior]}` : "Bloqueado"}
        </span>
      </div>
      <ul className={actual ? "overflow-hidden rounded-xl border border-linea bg-superficie shadow-suave" : ""}>
        {n.ejercicios.map((e, i) => (
          <FilaEjercicio key={e.id} ejercicio={e} indice={i} grupo={grupo} ultima={ultimas.get(e.id)} bloqueado={!n.desbloqueado} enPanel={actual} />
        ))}
      </ul>
    </section>
  );
}

const ACCION = { terminado: "Abrir", "en-curso": "Seguir", "sin-empezar": "Empezar" } as const;

/**
 * Un ejercicio de la ruta: su marca de estado, el título, el comienzo del
 * minimundo (con lo que dijo su última revisión si está en curso) y qué se
 * hace al abrirlo. En un nivel bloqueado no lleva enlace.
 */
function FilaEjercicio({
  ejercicio: e,
  indice,
  grupo,
  ultima,
  bloqueado,
  enPanel,
}: {
  ejercicio: EjercicioDisponible;
  indice: number;
  grupo: RutaEstudiante["grupo"];
  ultima: UltimaRetroalimentacion | undefined;
  bloqueado: boolean;
  enPanel: boolean;
}) {
  const abrirConTransicion = useNavegarConTransicion();
  const marca = (
    <span aria-hidden="true" className={claseMarca(e.estado, bloqueado)}>
      {bloqueado && e.estado !== "terminado" ? (
        <Lock className="h-3.5 w-3.5" strokeWidth={1.6} />
      ) : e.estado === "terminado" ? (
        <Check className="h-3.5 w-3.5" strokeWidth={2.4} />
      ) : e.estado === "en-curso" ? (
        <span className="h-[5px] w-[5px] rounded-full bg-current" />
      ) : null}
    </span>
  );
  const detalle = e.estado === "en-curso" ? [ultima ? detalleDe(e, ultima) : "En curso", e.extracto].filter(Boolean).join(". ") : e.extracto;
  const clase = `grid grid-cols-[28px_minmax(0,1fr)_auto] items-center gap-4 py-[18px] ${enPanel ? "px-5" : ""}`;
  const borde = enPanel ? "border-linea [&+&]:border-t" : "";

  if (bloqueado) {
    return (
      <li aria-label={`${e.titulo}, ${e.estado === "terminado" ? "terminado" : "bloqueado"}`} className={`${clase} ${borde}`}>
        {marca}
        <span className="min-w-0">
          <span className="block font-semibold text-tinta-2">{e.titulo}</span>
          {e.extracto ? <span className="line-clamp-1 text-[14px] text-tinta-3">{e.extracto}</span> : null}
        </span>
        <span />
      </li>
    );
  }

  const destino = `/estudiante/ejercicios/${e.id}`;
  // El grupo viaja con la navegación para que el ejercicio vuelva a esta ruta.
  const estado = { titulo: e.titulo, grupo: { id: grupo.id, nombre: grupo.nombre } };
  return (
    <m.li {...filaAnimada(indice)} className={borde}>
      <Link to={destino} state={estado} onClick={(ev) => abrirConTransicion(ev, destino, { state: estado })} className={`group ${clase} ${enPanel ? "hover:bg-superficie-2" : ""}`}>
        {marca}
        <span className="min-w-0">
          <span style={{ viewTransitionName: nombreTransicionTitulo("ejercicio", e.id) }} className={`block font-semibold text-tinta ${enPanel ? "" : "transition-colors group-hover:text-acento"}`}>
            {e.titulo}
          </span>
          <span className="sr-only">, {ETIQUETA_RESOLUCION[e.estado].toLowerCase()}. </span>
          {detalle ? <span className="line-clamp-1 text-[14px] text-tinta-3">{detalle}</span> : null}
        </span>
        <span className="text-[14px] font-semibold text-acento">{ACCION[e.estado]}</span>
      </Link>
    </m.li>
  );
}
