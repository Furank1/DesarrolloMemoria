import { ETIQUETA_DIFICULTAD, type Diagrama, type Resolucion } from "@der/shared";
import { CircleCheck, PanelLeftClose, PanelLeftOpen } from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";
import { Link, useLocation, useParams } from "react-router-dom";
import { api, mensajeDe } from "../../api/cliente";
import { avisar } from "../../componentes/Avisos";
import { EsqueletoEditor } from "../../componentes/Esqueletos";
import { Etiqueta } from "../../componentes/Etiqueta";
import { Boton, clasesBoton } from "../../componentes/Formulario";
import { EstadoIlustrado, IlustracionError } from "../../componentes/Ilustraciones";
import { Pista } from "../../componentes/Pista";
import { Diagramador } from "../../diagramador/Diagramador";
import { useGuardado } from "../../diagramador/useGuardado";
import { useSesion } from "../../estado/sesion";
import { nombreTransicionTitulo } from "../../utilidades/transiciones";

/** HU-13. Resolver un ejercicio: el minimundo junto al diagramador, con guardado automático. */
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

function Resolver({ resolucion }: { resolucion: Resolucion }) {
  const usuario = useSesion((s) => s.usuario);
  const { ejercicio, diagrama } = resolucion;
  const [terminadoEn, setTerminadoEn] = useState(resolucion.terminadoEn);
  const [verColumna, setVerColumna] = useState(true);
  const [marcando, setMarcando] = useState(false);
  const actual = useRef<Diagrama>(diagrama.contenido);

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
    },
    [alCambiar],
  );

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
          <Pista texto={verColumna ? "Ocultar el minimundo" : "Ver el minimundo"}>
            <button
              type="button"
              onClick={() => setVerColumna((v) => !v)}
              aria-expanded={verColumna}
              aria-controls="columna-ejercicio"
              aria-label={verColumna ? "Ocultar el minimundo" : "Ver el minimundo"}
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
          <aside
            id="columna-ejercicio"
            aria-label="Minimundo"
            className="flex w-[340px] shrink-0 flex-col overflow-hidden rounded-lg border border-linea bg-superficie shadow-hoja"
          >
            <h2 className="border-b border-linea px-4 py-2.5 text-[12.5px] font-medium text-tinta-2">Minimundo</h2>
            <div className="min-h-0 flex-1 overflow-y-auto px-4 py-3 font-serif text-[14.5px] leading-relaxed whitespace-pre-wrap text-tinta">{ejercicio.minimundo}</div>
          </aside>
        ) : null}
        <div className="min-w-0 flex-1">
          <Diagramador
            inicial={diagrama.contenido}
            onCambio={alCambiarDiagrama}
            titulo="Tu solución"
            guardado={{ estado, onGuardar: guardarAhora }}
            recorrido={`der.recorrido.${usuario?.id ?? "anonimo"}`}
          />
        </div>
      </div>
    </div>
  );
}
