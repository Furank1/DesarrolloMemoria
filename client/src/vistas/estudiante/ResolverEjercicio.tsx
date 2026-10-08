import { ETIQUETA_DIFICULTAD, huellaSemantica, validarDiagrama, type Diagrama, type Resolucion } from "@der/shared";
import { m } from "motion/react";
import { CircleCheck, FileText, Loader2, PanelLeftClose, PanelLeftOpen, Sparkles } from "lucide-react";
import { Tabs } from "radix-ui";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Link, useLocation, useParams } from "react-router-dom";
import { api, mensajeDe } from "../../api/cliente";
import { avisar } from "../../componentes/Avisos";
import { useComandos, type Comando } from "../../componentes/Comandos";
import { Dialogo } from "../../componentes/Dialogo";
import { EsqueletoEditor } from "../../componentes/Esqueletos";
import { Etiqueta } from "../../componentes/Etiqueta";
import { Boton, clasesBoton } from "../../componentes/Formulario";
import { EstadoIlustrado, IlustracionError } from "../../componentes/Ilustraciones";
import { Pista } from "../../componentes/Pista";
import type { PasoRecorrido } from "../../componentes/Recorrido";
import { BotonHerramienta } from "../../diagramador/Barras";
import { Diagramador, type ControlDiagramador } from "../../diagramador/Diagramador";
import { useGuardado } from "../../diagramador/useGuardado";
import { useSesion } from "../../estado/sesion";
import { useAccesoIA } from "../../ia/estado";
import { RESORTE } from "../../movimiento";
import { PanelRetroalimentacion } from "../../retroalimentacion/PanelRetroalimentacion";
import { useRetroalimentacion } from "../../retroalimentacion/useRetroalimentacion";
import { plural } from "../../utilidades/texto";
import { nombreTransicionTitulo } from "../../utilidades/transiciones";

type Pestana = "minimundo" | "retroalimentacion";

const PASO_IA: PasoRecorrido[] = [
  {
    selector: '[data-recorrido="ia"]',
    lado: "abajo",
    titulo: "Retroalimentación con IA",
    texto: "Cuando quieras, pide pistas sobre tu solución (Ctrl+Enter). Se usa tu propio acceso a IA. Al pasar el cursor por una observación, se marcan en el lienzo los elementos que menciona.",
  },
];

/** HU-13. Resolver un ejercicio: el minimundo junto al diagramador, con guardado automático y retroalimentación (HU-19). */
export function ResolverEjercicio() {
  const { id } = useParams();
  const ubicacion = useLocation();
  const [resolucion, setResolucion] = useState<Resolucion | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    setResolucion(null);
    setError(null);
    api<Resolucion>(`/resolucion/${id}`, { metodo: "POST" })
      .then(setResolucion)
      .catch((err: unknown) => setError(mensajeDe(err, "No se pudo abrir el ejercicio.")));
  }, [id]);

  if (error) {
    return (
      <div className="mx-auto max-w-[720px] px-9 pt-16">
        <EstadoIlustrado
          ilustracion={<IlustracionError />}
          titulo="No se pudo abrir el ejercicio"
          accion={
            <Link to="/estudiante/ejercicios" className={clasesBoton("normal")}>
              Volver a los ejercicios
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
    return <EsqueletoEditor migas="Ejercicios" titulo={titulo} nombreTransicion={nombreTransicionTitulo("ejercicio", id ?? "")} texto="Abriendo el ejercicio…" />;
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

function Resolver({ resolucion }: { resolucion: Resolucion }) {
  const usuario = useSesion((s) => s.usuario);
  const { ejercicio, diagrama } = resolucion;
  const [terminadoEn, setTerminadoEn] = useState(resolucion.terminadoEn);
  const [verColumna, setVerColumna] = useState(true);
  const [pestana, setPestana] = useState<Pestana>("minimundo");
  const [marcando, setMarcando] = useState(false);
  const [avisoNotacion, setAvisoNotacion] = useState<number | null>(null);
  const actual = useRef<Diagrama>(diagrama.contenido);
  const [resumen, setResumen] = useState(() => resumenDe(diagrama.contenido));
  const control = useRef<ControlDiagramador>(null);
  const acceso = useAccesoIA((s) => s.acceso);
  const cargarAcceso = useAccesoIA((s) => s.cargar);

  useEffect(() => {
    void cargarAcceso(true);
  }, [cargarAcceso]);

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
      setResumen((previo) => (previo.huella === nuevo.huella && previo.ids.size === nuevo.ids.size ? previo : nuevo));
    },
    [alCambiar],
  );

  const mostrarRetroalimentacion = useCallback(() => {
    setVerColumna(true);
    setPestana("retroalimentacion");
  }, []);

  const retro = useRetroalimentacion(diagrama.id, { guardar: guardarAhora, alLlegar: mostrarRetroalimentacion });
  const pedirRetro = retro.pedir;
  const generando = retro.peticion.fase === "generando";
  const listo = acceso?.estado === "listo";

  /** HU-19. Si el diagrama tiene observaciones de notación, se advierte antes de enviarlo. */
  const pedir = useCallback(
    (confirmado = false) => {
      mostrarRetroalimentacion();
      if (!listo || generando || actual.current.nodos.length === 0) return;
      const notacion = validarDiagrama(actual.current).length;
      if (notacion > 0 && !confirmado) {
        setAvisoNotacion(notacion);
        return;
      }
      setAvisoNotacion(null);
      void pedirRetro();
    },
    [generando, listo, mostrarRetroalimentacion, pedirRetro],
  );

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

  const comandos = useMemo<Comando[]>(
    () => [
      {
        id: "r-pedir",
        grupo: "Retroalimentación",
        texto: "Pedir retroalimentación",
        atajo: "Ctrl+Enter",
        palabras: "ia pistas revisar",
        icono: <Sparkles className="h-4 w-4 text-tinta-3" strokeWidth={1.75} />,
        ejecutar: () => pedir(),
      },
      {
        id: "r-ver",
        grupo: "Retroalimentación",
        texto: "Ver las retroalimentaciones de este ejercicio",
        palabras: "historial",
        icono: <Sparkles className="h-4 w-4 text-tinta-3" strokeWidth={1.75} />,
        ejecutar: mostrarRetroalimentacion,
      },
      {
        id: "r-minimundo",
        grupo: "Retroalimentación",
        texto: "Ver el minimundo",
        palabras: "enunciado",
        icono: <FileText className="h-4 w-4 text-tinta-3" strokeWidth={1.75} />,
        ejecutar: () => {
          setVerColumna(true);
          setPestana("minimundo");
        },
      },
    ],
    [pedir, mostrarRetroalimentacion],
  );
  useComandos("retroalimentacion", comandos);

  async function marcar(terminado: boolean) {
    setMarcando(true);
    try {
      if (terminado && !(await guardarAhora())) {
        avisar.error("No se pudo guardar tu solución.", "Revisa tu conexión antes de marcarla como terminada.");
        return;
      }
      const r = await api<{ terminadoEn: string | null }>(`/resolucion/${ejercicio.id}/terminado`, { metodo: "PUT", cuerpo: { terminado } });
      setTerminadoEn(r.terminadoEn);
      if (terminado) avisar.conAccion("Marcaste el ejercicio como terminado.", { etiqueta: "Deshacer", alElegir: () => void marcar(false) });
    } catch (err) {
      avisar.error("No se pudo actualizar el ejercicio.", mensajeDe(err, ""));
    } finally {
      setMarcando(false);
    }
  }

  const total = retro.historial?.length ?? 0;
  const pistaBoton = !acceso
    ? "Consultando tu acceso a IA…"
    : !listo
      ? "Configura tu acceso a IA para pedir retroalimentación"
      : resumen.vacio
        ? "Agrega al menos una entidad para pedirla"
        : generando
          ? "Generando la retroalimentación…"
          : "Pedir retroalimentación";

  const botonBarra = (
    <BotonHerramienta
      etiqueta="Pedir retroalimentación"
      pista={pistaBoton}
      atajo={listo && !resumen.vacio ? "Ctrl+Enter" : undefined}
      onClick={() => pedir()}
      data-recorrido="ia"
      activo={generando}
      aria-disabled={!listo || resumen.vacio || undefined}
      className={!listo || resumen.vacio ? "opacity-50" : "text-acento hover:text-acento"}
    >
      {generando ? <Loader2 aria-hidden="true" className="h-4 w-4 animate-spin" strokeWidth={2} /> : <Sparkles aria-hidden="true" className="h-4 w-4" strokeWidth={1.75} />}
    </BotonHerramienta>
  );

  return (
    <div className="flex h-screen flex-col px-7 pb-6 pt-5">
      <header className="mb-3.5 flex items-end justify-between gap-4">
        <div className="min-w-0 flex-1">
          <nav aria-label="Migas" className="text-[12.5px] text-tinta-3">
            <Link to="/estudiante/ejercicios" className="hover:text-acento hover:underline">
              Ejercicios
            </Link>
            <span className="mx-1.5">/</span>
            <span>{ETIQUETA_DIFICULTAD[ejercicio.dificultad]}</span>
          </nav>
          <div className="flex items-center gap-3">
            <h1
              style={{ viewTransitionName: nombreTransicionTitulo("ejercicio", ejercicio.id) }}
              className="truncate px-px font-serif text-[26px] font-normal leading-tight tracking-[-0.015em] text-tinta"
            >
              {ejercicio.titulo}
            </h1>
            {terminadoEn ? <Etiqueta tono="ok">Terminado</Etiqueta> : null}
          </div>
        </div>
        <div className="flex shrink-0 items-center gap-2">
          <Pista texto={verColumna ? "Ocultar la columna" : "Ver el minimundo y la retroalimentación"}>
            <button
              type="button"
              onClick={() => setVerColumna((v) => !v)}
              aria-expanded={verColumna}
              aria-controls="columna-ejercicio"
              aria-label={verColumna ? "Ocultar la columna" : "Ver el minimundo y la retroalimentación"}
              className={clasesBoton("silencioso")}
            >
              {verColumna ? <PanelLeftClose aria-hidden="true" className="h-4 w-4" strokeWidth={1.75} /> : <PanelLeftOpen aria-hidden="true" className="h-4 w-4" strokeWidth={1.75} />}
            </button>
          </Pista>
          {terminadoEn ? (
            <Boton variante="silencioso" onClick={() => void marcar(false)} disabled={marcando}>
              Seguir trabajando
            </Boton>
          ) : (
            <Boton variante="normal" onClick={() => void marcar(true)} disabled={marcando}>
              <CircleCheck aria-hidden="true" className="h-4 w-4" strokeWidth={1.75} />
              Marcar como terminado
            </Boton>
          )}
        </div>
      </header>
      <div className="flex min-h-0 flex-1 gap-4">
        {verColumna ? (
          <Tabs.Root
            id="columna-ejercicio"
            value={pestana}
            onValueChange={(v) => setPestana(v as Pestana)}
            className="flex w-[340px] shrink-0 flex-col overflow-hidden rounded-lg border border-linea bg-superficie shadow-hoja"
          >
            <Tabs.List aria-label="Columna del ejercicio" className="flex shrink-0 gap-1 border-b border-linea p-1.5">
              <Pestania valor="minimundo" activa={pestana === "minimundo"}>
                <FileText aria-hidden="true" className="h-3.5 w-3.5" strokeWidth={1.75} />
                Minimundo
              </Pestania>
              <Pestania valor="retroalimentacion" activa={pestana === "retroalimentacion"}>
                {generando ? <Loader2 aria-hidden="true" className="h-3.5 w-3.5 animate-spin" strokeWidth={2} /> : <Sparkles aria-hidden="true" className="h-3.5 w-3.5" strokeWidth={1.75} />}
                Retroalimentación
                {total ? (
                  <span aria-label={plural(total, "retroalimentación", "retroalimentaciones")} className="rounded-full bg-superficie-2 px-1.5 text-[11px] tabular-nums text-tinta-2">
                    {total}
                  </span>
                ) : null}
              </Pestania>
            </Tabs.List>
            <Tabs.Content value="minimundo" className="min-h-0 flex-1 overflow-y-auto px-4 py-3 outline-none">
              <p className="whitespace-pre-wrap font-serif text-[14.5px] leading-relaxed text-tinta">{ejercicio.minimundo}</p>
            </Tabs.Content>
            <Tabs.Content value="retroalimentacion" className="flex min-h-0 flex-1 flex-col outline-none">
              <PanelRetroalimentacion
                acceso={acceso}
                historial={retro.historial}
                errorHistorial={retro.errorHistorial}
                peticion={retro.peticion}
                onPedir={() => pedir()}
                onCancelar={retro.cancelar}
                huellaActual={resumen.huella}
                idsActuales={resumen.ids}
                diagramaVacio={resumen.vacio}
                control={control}
              />
            </Tabs.Content>
          </Tabs.Root>
        ) : null}
        <div className="min-w-0 flex-1">
          <Diagramador
            ref={control}
            inicial={diagrama.contenido}
            onCambio={alCambiarDiagrama}
            titulo="Tu solución"
            guardado={{ estado, onGuardar: guardarAhora }}
            recorrido={`der.recorrido.resolver.${usuario?.id ?? "anonimo"}`}
            pasosExtra={PASO_IA}
            acciones={botonBarra}
          />
        </div>
      </div>

      {avisoNotacion !== null ? (
        <Dialogo
          titulo="Tu diagrama tiene observaciones de notación"
          onCerrar={() => setAvisoNotacion(null)}
          acciones={
            <>
              <Boton variante="normal" onClick={() => setAvisoNotacion(null)}>
                Revisar primero
              </Boton>
              <Boton autoFocus onClick={() => pedir(true)}>
                <Sparkles aria-hidden="true" className="h-4 w-4" strokeWidth={1.75} />
                Pedir de todos modos
              </Boton>
            </>
          }
        >
          <p>
            La barra inferior del diagramador señala {plural(avisoNotacion, "observación", "observaciones")} de notación, como una entidad sin clave o un atributo
            suelto.
          </p>
          <p className="mt-2">Puedes pedir la retroalimentación igual, pero quizá convenga corregirlas antes: cada consulta se descuenta de tu cuenta del proveedor.</p>
        </Dialogo>
      ) : null}
    </div>
  );
}

function Pestania({ valor, activa, children }: { valor: Pestana; activa: boolean; children: React.ReactNode }) {
  return (
    <Tabs.Trigger
      value={valor}
      className={`relative flex flex-1 items-center justify-center gap-1.5 rounded-md px-2 py-1.5 text-[12.5px] font-medium outline-none transition-colors focus-visible:ring-2 focus-visible:ring-acento-suave ${
        activa ? "text-tinta" : "text-tinta-3 hover:text-tinta-2"
      }`}
    >
      {activa ? <m.span layoutId="pestana-ejercicio" transition={RESORTE.suave} className="absolute inset-0 rounded-md bg-superficie-2" /> : null}
      <span className="relative inline-flex items-center gap-1.5">{children}</span>
    </Tabs.Trigger>
  );
}
