import { ETIQUETA_DIFICULTAD, huellaSemantica, validarDiagrama, type Diagrama, type Dificultad, type Observacion, type Resolucion, type RutaEstudiante } from "@der/shared";
import { AnimatePresence, m } from "motion/react";
import { ArrowRight, Check, Loader2, Sparkles } from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";
import { Link, useLocation, useParams } from "react-router-dom";
import { api, mensajeDe } from "../../api/cliente";
import { useCarga } from "../../api/useCarga";
import { avisar } from "../../componentes/Avisos";
import { CLASES_TITULO_VENTANA, MarcoEditor, ROTULO_VENTANA, SeparadorEstado, VentanaDesplegable, VentanaFija } from "../../componentes/Editor";
import { EsqueletoEditor } from "../../componentes/Esqueletos";
import { clasesBoton } from "../../componentes/Formulario";
import { EstadoIlustrado, IlustracionError } from "../../componentes/Ilustraciones";
import { Pista } from "../../componentes/Pista";
import type { PasoRecorrido } from "../../componentes/Recorrido";
import { EstadoDelGuardado, type IndicadorGuardado } from "../../diagramador/Barras";
import { Diagramador, type ControlDiagramador } from "../../diagramador/Diagramador";
import { useGuardado } from "../../diagramador/useGuardado";
import { useSesion } from "../../estado/sesion";
import { useAccesoIA } from "../../ia/estado";
import { RESORTE } from "../../movimiento";
import { PanelRetroalimentacion } from "../../retroalimentacion/PanelRetroalimentacion";
import { useRetroalimentacion } from "../../retroalimentacion/useRetroalimentacion";
import { plural } from "../../utilidades/texto";
import { nombreTransicionTitulo } from "../../utilidades/transiciones";
import { ejerciciosDeRutas, pendientesDe, type EjercicioDeRuta } from "./avance";

/** Ancho de la ventana de retroalimentación; el panel de propiedades se corre a su izquierda para no quedar tapado. */
const ANCHO_RETRO = 400;

/** Con la ventana cerrada, el panel de propiedades baja para dejar a la vista el botón flotante (16 + 44 + 12). */
const PROPIEDADES_CON_BOTON = { derecha: 16, arriba: 72 };
const PROPIEDADES_CON_VENTANA = { derecha: ANCHO_RETRO + 32, arriba: 16 };

const PASO_IA: PasoRecorrido[] = [
  {
    selector: '[data-recorrido="ia"]',
    lado: "izquierda",
    titulo: "Retroalimentación con IA",
    texto: "Aquí se abre la retroalimentación. Cuando quieras, pulsa Revisar (o Ctrl+Enter) para recibir pistas sobre tu solución con tu propio acceso a IA. Al pasar el cursor por una observación, se marcan en el lienzo los elementos que menciona.",
  },
];

/** A dónde vuelve la vista: al grupo desde cuya ruta se abrió el ejercicio (HU-16), o a la lista de grupos. */
function useVolver() {
  const grupo = (useLocation().state as { grupo?: { id: number; nombre: string } } | null)?.grupo;
  return grupo
    ? { a: `/estudiante/grupos/${grupo.id}`, texto: `Volver a ${grupo.nombre}`, miga: grupo.nombre }
    : { a: "/estudiante/grupos", texto: "Volver a mis grupos", miga: "Mis grupos" };
}

/**
 * HU-13. Resolver un ejercicio: el diagramador ocupa todo bajo la barra
 * superior; el ejercicio (título, guardado, terminado y minimundo) va en una
 * ventana fija, y la retroalimentación (HU-19) se despliega desde un botón.
 */
export function ResolverEjercicio() {
  const { id } = useParams();
  const ubicacion = useLocation();
  // Abrir crea la solución vacía la primera vez, por eso es POST.
  const { datos: resolucion, error } = useCarga<Resolucion>(`/resolucion/${id}`, { metodo: "POST", mensajeError: "No se pudo abrir el ejercicio." });
  const volver = useVolver();

  if (error) {
    return (
      <div className="mx-auto max-w-[720px] px-9 pt-16">
        <EstadoIlustrado
          ilustracion={<IlustracionError />}
          titulo="No se pudo abrir el ejercicio"
          accion={
            <Link to={volver.a} className={clasesBoton("normal")}>
              {volver.texto}
            </Link>
          }
        >
          {error}
        </EstadoIlustrado>
      </div>
    );
  }
  if (!resolucion) {
    const titulo = (ubicacion.state as { titulo?: string } | null)?.titulo;
    return <EsqueletoEditor migas={volver.miga} titulo={titulo} nombreTransicion={nombreTransicionTitulo("ejercicio", id ?? "")} texto="Abriendo el ejercicio…" />;
  }
  return <Resolver key={resolucion.diagrama.id} resolucion={resolucion} />;
}

/** Lo que el panel necesita saber del diagrama actual. Cambia solo si cambia el significado. */
function resumenDe(d: Diagrama) {
  return {
    huella: huellaSemantica(d),
    ids: new Set([...d.nodos.map((n) => n.id), ...d.aristas.map((a) => a.id)]),
    vacio: d.nodos.length === 0,
  };
}

/** Niveles desbloqueados de cada grupo, como "grupo:nivel", para saber cuáles se abrieron al terminar. */
const abiertos = (rutas: RutaEstudiante[]) => new Set(rutas.flatMap((r) => r.niveles.filter((n) => n.desbloqueado).map((n) => `${r.grupo.id}:${n.nivel}`)));

/** Las observaciones de notación cambian de objeto con cada movimiento; esta clave dice si cambiaron de verdad. */
const claveNotacion = (obs: readonly Observacion[]) => obs.map((o) => `${o.codigo}:${o.elementos.join()}`).join("|");

function Resolver({ resolucion }: { resolucion: Resolucion }) {
  const usuario = useSesion((s) => s.usuario);
  const { ejercicio, diagrama } = resolucion;
  const [terminado, setTerminado] = useState(resolucion.terminadoEn !== null);
  const [verRetro, setVerRetro] = useState(false);
  const [marcando, setMarcando] = useState(false);
  const actual = useRef<Diagrama>(diagrama.contenido);
  const [resumen, setResumen] = useState(() => resumenDe(diagrama.contenido));
  // Las calcula el diagramador (HU-08); aquí solo se reciben.
  const [notacion, setNotacion] = useState<readonly Observacion[]>(() => validarDiagrama(diagrama.contenido));
  const notacionActual = useRef(notacion);
  const alCambiarNotacion = useCallback((obs: Observacion[]) => {
    notacionActual.current = obs;
    setNotacion((previa) => (claveNotacion(previa) === claveNotacion(obs) ? previa : obs));
  }, []);
  const control = useRef<ControlDiagramador>(null);
  const acceso = useAccesoIA((s) => s.acceso);
  const cargarAcceso = useAccesoIA((s) => s.cargar);
  // HU-16. Las rutas del estudiante: de ahí salen el siguiente pendiente y los niveles que se abren al terminar.
  const [rutas, setRutas] = useState<RutaEstudiante[] | null>(null);
  const [desbloqueados, setDesbloqueados] = useState<Dificultad[]>([]);

  useEffect(() => {
    void cargarAcceso(true);
    api<{ grupos: RutaEstudiante[] }>("/progresion")
      .then((r) => setRutas(r.grupos))
      .catch(() => undefined);
  }, [cargarAcceso]);

  /** Vuelve a pedir las rutas después de terminar: el servidor desbloquea al calcularlas. */
  async function actualizarRutas() {
    try {
      const { grupos } = await api<{ grupos: RutaEstudiante[] }>("/progresion");
      const antes = rutas ? abiertos(rutas) : null;
      if (antes) {
        const nuevos = grupos.flatMap((r) => r.niveles.filter((n) => n.desbloqueado && !antes.has(`${r.grupo.id}:${n.nivel}`)).map((n) => n.nivel));
        setDesbloqueados([...new Set(nuevos)]);
      }
      setRutas(grupos);
    } catch {
      // Sin la ruta solo se pierde la sugerencia del siguiente ejercicio.
    }
  }

  const guardar = useCallback(
    async (contenido: Diagrama) => {
      await api(`/diagramas/${diagrama.id}`, { metodo: "PUT", cuerpo: { contenido } });
    },
    [diagrama.id],
  );
  const { estado, alCambiar, guardarAhora } = useGuardado<Diagrama>(actual.current, guardar);
  const alCambiarDiagrama = useCallback(
    (contenido: Diagrama) => {
      actual.current = contenido;
      alCambiar(contenido);
      const nuevo = resumenDe(contenido);
      setResumen((previo) =>
        previo.huella === nuevo.huella && previo.ids.size === nuevo.ids.size ? previo : nuevo,
      );
    },
    [alCambiar],
  );

  const mostrarRetroalimentacion = useCallback(() => setVerRetro(true), []);

  const retro = useRetroalimentacion(diagrama.id, { guardar: guardarAhora, alLlegar: mostrarRetroalimentacion });
  const pedirRetro = retro.pedir;
  const generando = retro.peticion.fase === "generando";
  const listo = acceso?.estado === "listo";

  /**
   * HU-19. Con observaciones de notación no se pide: el panel las lista para
   * corregirlas primero, sin gastar una consulta al modelo en ellas.
   */
  const pedir = useCallback(() => {
    mostrarRetroalimentacion();
    if (!listo || generando || actual.current.nodos.length === 0) return;
    if (notacionActual.current.length > 0) return;
    void pedirRetro();
  }, [generando, listo, mostrarRetroalimentacion, pedirRetro]);

  // Ctrl+Enter pide la retroalimentación desde cualquier parte de la vista.
  useEffect(() => {
    function alPresionar(e: KeyboardEvent) {
      if ((e.ctrlKey || e.metaKey) && e.key === "Enter" && !e.defaultPrevented) {
        e.preventDefault();
        pedir();
      }
    }
    document.addEventListener("keydown", alPresionar);
    return () => document.removeEventListener("keydown", alPresionar);
  }, [pedir]);

  /** El interruptor cambia al instante y vuelve atrás si el servidor no confirma. */
  async function marcar(nuevo: boolean) {
    if (marcando) return;
    setMarcando(true);
    setTerminado(nuevo);
    try {
      if (nuevo && !(await guardarAhora())) {
        setTerminado(!nuevo);
        avisar.error("No se pudo guardar tu solución.", "Revisa tu conexión antes de marcarla como terminada.");
        return;
      }
      const r = await api<{ terminadoEn: string | null }>(`/resolucion/${ejercicio.id}/terminado`, { metodo: "PUT", cuerpo: { terminado: nuevo } });
      setTerminado(r.terminadoEn !== null);
      setDesbloqueados([]);
      if (r.terminadoEn) void actualizarRutas();
    } catch (err) {
      setTerminado(!nuevo);
      avisar.error("No se pudo actualizar el ejercicio.", mensajeDe(err, ""));
    } finally {
      setMarcando(false);
    }
  }

  const total = retro.historial?.length ?? 0;
  // El siguiente pendiente, sin contar este: lo que conviene abrir al terminarlo.
  const siguiente = rutas ? (pendientesDe(ejerciciosDeRutas(rutas)).find((e) => e.id !== ejercicio.id) ?? null) : undefined;

  return (
    <MarcoEditor>
      <div className="absolute inset-0">
        <Diagramador
          ref={control}
          inicial={diagrama.contenido}
          onCambio={alCambiarDiagrama}
          onObservaciones={alCambiarNotacion}
          guardado={{ estado, onGuardar: guardarAhora }}
          recorrido={`der.recorrido.resolver.${usuario?.id ?? "anonimo"}`}
          pasosExtra={PASO_IA}
          posicionPropiedades={verRetro ? PROPIEDADES_CON_VENTANA : PROPIEDADES_CON_BOTON}
        />
      </div>
      <VentanaEjercicio
        titulo={ejercicio.titulo}
        nombreTransicion={nombreTransicionTitulo("ejercicio", ejercicio.id)}
        nivel={ETIQUETA_DIFICULTAD[ejercicio.dificultad]}
        minimundo={ejercicio.minimundo}
        guardado={{ estado, onGuardar: guardarAhora }}
        terminado={terminado}
        marcando={marcando}
        onMarcar={(v) => void marcar(v)}
        cierre={terminado && siguiente !== undefined ? <CierreEjercicio desbloqueados={desbloqueados} siguiente={siguiente} /> : null}
      />
      <VentanaDesplegable
        abierta={verRetro}
        onAbrir={mostrarRetroalimentacion}
        ancho={ANCHO_RETRO}
        idVentana="ventana-retroalimentacion"
        recorrido="ia"
        texto="Retroalimentación"
        etiquetaBoton={total ? `Retroalimentación: ${plural(total, "recibida", "recibidas")}` : "Retroalimentación"}
        insignia={total}
        icono={
          generando ? (
            <Loader2 aria-hidden="true" className="h-[18px] w-[18px] animate-spin" strokeWidth={2} />
          ) : (
            <Sparkles aria-hidden="true" className="h-[18px] w-[18px]" strokeWidth={1.75} />
          )
        }
      >
        <PanelRetroalimentacion
          id="ventana-retroalimentacion"
          onCerrar={() => setVerRetro(false)}
          acceso={acceso}
          historial={retro.historial}
          errorHistorial={retro.errorHistorial}
          peticion={retro.peticion}
          onPedir={() => pedir()}
          onCancelar={retro.cancelar}
          huellaActual={resumen.huella}
          idsActuales={resumen.ids}
          diagramaVacio={resumen.vacio}
          notacion={notacion}
          control={control}
          terminado={terminado}
          onMarcarTerminado={() => void marcar(true)}
        />
      </VentanaDesplegable>
    </MarcoEditor>
  );
}

/**
 * HU-13. Ventana fija del ejercicio: el título con el estado del guardado y el
 * interruptor de terminado, y debajo el minimundo.
 */
function VentanaEjercicio({
  titulo,
  nombreTransicion,
  nivel,
  minimundo,
  guardado,
  terminado,
  marcando,
  onMarcar,
  cierre,
}: {
  titulo: string;
  nombreTransicion: string;
  nivel: string;
  minimundo: string;
  guardado: IndicadorGuardado;
  terminado: boolean;
  marcando: boolean;
  onMarcar: (terminado: boolean) => void;
  /** Al pie, con el ejercicio terminado: lo que se desbloqueó y el siguiente. */
  cierre: React.ReactNode;
}) {
  const volver = useVolver();
  return (
    <VentanaFija
      etiqueta={titulo}
      volver={{ a: volver.a, texto: volver.texto }}
      migas={
        <>
          <Link to={volver.a} className="hover:text-acento hover:underline">
            {volver.miga}
          </Link>
          <span className="mx-1.5">/</span>
          <span>{nivel}</span>
        </>
      }
      titulo={
        <h1 style={{ viewTransitionName: nombreTransicion }} className={CLASES_TITULO_VENTANA}>
          {titulo}
        </h1>
      }
      pie={cierre}
      estado={
        <>
          <EstadoDelGuardado {...guardado} />
          <SeparadorEstado />
          <InterruptorTerminado terminado={terminado} ocupado={marcando} onCambiar={onMarcar} />
        </>
      }
    >
      <div className="px-4 pb-4 pt-3">
        <h2 className={ROTULO_VENTANA}>Minimundo</h2>
        <p className="mt-1.5 whitespace-pre-wrap font-serif text-[14.5px] leading-relaxed text-tinta">{minimundo}</p>
      </div>
    </VentanaFija>
  );
}

/**
 * HU-13. Marcar el ejercicio como terminado, junto al estado del guardado: un
 * interruptor con su rótulo, para que se lea como «terminado: sí / no». Al
 * activarlo, la perilla se desliza y la píldora toma el color de lo logrado.
 */
function InterruptorTerminado({ terminado, ocupado, onCambiar }: { terminado: boolean; ocupado: boolean; onCambiar: (terminado: boolean) => void }) {
  return (
    <Pista texto={terminado ? "Desmárcalo si quieres seguir trabajando en él" : "Márcalo cuando tu solución esté lista"}>
      <button
        type="button"
        role="switch"
        aria-checked={terminado}
        aria-busy={ocupado || undefined}
        onClick={() => onCambiar(!terminado)}
        className={`inline-flex h-7 shrink-0 items-center gap-2 whitespace-nowrap rounded-full border pl-[5px] pr-2.5 text-[12.5px] font-medium transition-colors duration-200 ${
          terminado ? "border-ok/30 bg-ok-suave text-ok" : "border-linea text-tinta-2 hover:bg-superficie-2 hover:text-tinta"
        }`}
      >
        <span aria-hidden="true" className={`relative h-4 w-[26px] shrink-0 rounded-full transition-colors duration-200 ${terminado ? "bg-ok" : "bg-linea-2"}`}>
          <m.span
            initial={false}
            animate={{ x: terminado ? 10 : 0 }}
            transition={RESORTE.firme}
            className="absolute left-0.5 top-0.5 grid h-3 w-3 place-items-center rounded-full bg-superficie shadow-hoja"
          >
            <AnimatePresence initial={false}>
              {terminado ? (
                <m.span
                  key="check"
                  initial={{ scale: 0.4, opacity: 0 }}
                  animate={{ scale: 1, opacity: 1 }}
                  exit={{ scale: 0.4, opacity: 0 }}
                  transition={RESORTE.firme}
                  className="grid place-items-center"
                >
                  <Check className="h-2.5 w-2.5 text-ok" strokeWidth={3.5} />
                </m.span>
              ) : null}
            </AnimatePresence>
          </m.span>
        </span>
        Terminado
      </button>
    </Pista>
  );
}

/**
 * HU-13 y HU-16. Al terminar un ejercicio: si con eso se abrió un nivel, se
 * dice cuál, y se ofrece el siguiente pendiente para no tener que volver a la
 * ruta a buscarlo.
 */
function CierreEjercicio({ desbloqueados, siguiente }: { desbloqueados: Dificultad[]; siguiente: EjercicioDeRuta | null }) {
  const niveles = desbloqueados.map((n) => ETIQUETA_DIFICULTAD[n]).join(" y ");
  return (
    <div role="status" className="px-4 py-3.5">
      <p className="text-[13.5px] font-medium text-tinta">
        {desbloqueados.length ? <span className="destacado">Desbloqueaste {desbloqueados.length === 1 ? `el nivel ${niveles}` : `los niveles ${niveles}`}.</span> : "Terminaste este ejercicio."}
      </p>
      {siguiente ? (
        <Link
          to={`/estudiante/ejercicios/${siguiente.id}`}
          state={{ titulo: siguiente.titulo, grupo: siguiente.grupo }}
          className="group mt-1.5 flex items-center gap-1.5 text-[13.5px] font-medium text-acento underline-offset-4 hover:underline"
        >
          <span className="min-w-0 truncate">
            {siguiente.estado === "en-curso" ? "Retomar" : "Siguiente"}: {siguiente.titulo}
          </span>
          <ArrowRight aria-hidden="true" className="h-4 w-4 shrink-0 transition-transform duration-200 group-hover:translate-x-0.5" strokeWidth={2} />
        </Link>
      ) : (
        <p className="mt-1 text-[13px] text-tinta-2">No te quedan ejercicios disponibles por ahora.</p>
      )}
    </div>
  );
}
