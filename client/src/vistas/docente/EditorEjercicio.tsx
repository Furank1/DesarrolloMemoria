import { ETIQUETA_DIFICULTAD, requisitosPublicacion, type Diagrama, type Dificultad, type Ejercicio, type EstadoEjercicio } from "@der/shared";
import { useCallback, useEffect, useRef, useState } from "react";
import { Link, useLocation, useParams } from "react-router-dom";
import { api, ErrorDeApi, mensajeDe } from "../../api/cliente";
import { avisar } from "../../componentes/Avisos";
import { EyeOff, ImageUp } from "lucide-react";
import { MarcoEditor, ROTULO_VENTANA, SeparadorEstado, TituloEditable, VentanaFija } from "../../componentes/Editor";
import { EsqueletoEditor } from "../../componentes/Esqueletos";
import { Etiqueta } from "../../componentes/Etiqueta";
import { Aviso, Boton, clasesBoton, Seleccion } from "../../componentes/Formulario";
import { EstadoIlustrado, IlustracionError } from "../../componentes/Ilustraciones";
import { EstadoDelGuardado } from "../../diagramador/Barras";
import { Diagramador } from "../../diagramador/Diagramador";
import { Icono } from "../../diagramador/Iconos";
import { useGuardado } from "../../diagramador/useGuardado";
import { nombreTransicionTitulo } from "../../utilidades/transiciones";

/** Lo que se guarda de un ejercicio mientras se edita. */
interface Borrador {
  titulo: string;
  minimundo: string;
  dificultad: Dificultad | null;
  referencia: Diagrama;
}

/** HU-11. Editor de un ejercicio: minimundo, dificultad y diagrama de referencia, con guardado automático. */
export function EditorEjercicio() {
  const { id } = useParams();
  const ubicacion = useLocation();
  const [ejercicio, setEjercicio] = useState<Ejercicio | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    setEjercicio(null);
    setError(null);
    api<{ ejercicio: Ejercicio }>(`/ejercicios/${id}`)
      .then((r) => setEjercicio(r.ejercicio))
      .catch((err: unknown) => setError(mensajeDe(err, "No se pudo abrir el ejercicio.")));
  }, [id]);

  if (error) {
    return (
      <div className="mx-auto max-w-[720px] px-9 pt-16">
        <EstadoIlustrado
          ilustracion={<IlustracionError />}
          titulo="No se pudo abrir el ejercicio"
          accion={
            <Link to="/docente/ejercicios" className={clasesBoton("normal")}>
              Volver a los ejercicios
            </Link>
          }
        >
          {error}
        </EstadoIlustrado>
      </div>
    );
  }
  if (!ejercicio) {
    const titulo = (ubicacion.state as { titulo?: string } | null)?.titulo;
    return <EsqueletoEditor migas="Ejercicios" titulo={titulo} nombreTransicion={nombreTransicionTitulo("ejercicio", id ?? "")} texto="Abriendo el ejercicio…" />;
  }
  return <Editor key={ejercicio.id} ejercicio={ejercicio} />;
}

function Editor({ ejercicio }: { ejercicio: Ejercicio }) {
  const [titulo, setTitulo] = useState(ejercicio.titulo);
  const [minimundo, setMinimundo] = useState(ejercicio.minimundo);
  const [dificultad, setDificultad] = useState<Dificultad | null>(ejercicio.dificultad);
  // El editor solo se vuelve a dibujar cuando cambia si hay entidades (lo único que la lista «Para publicar»
  // mira del diagrama), no con cada movimiento dentro del diagramador.
  const [, setConEntidad] = useState(ejercicio.referencia.nodos.some((n) => n.tipo === "entidad"));
  const [estado, setEstado] = useState<EstadoEjercicio>(ejercicio.estado);
  const [aviso, setAviso] = useState<{ tipo: "ok" | "error"; texto: string } | null>(null);
  const [cambiandoEstado, setCambiandoEstado] = useState(false);
  const actual = useRef<Borrador>({ titulo: ejercicio.titulo, minimundo: ejercicio.minimundo, dificultad: ejercicio.dificultad, referencia: ejercicio.referencia });

  const guardar = useCallback(
    async (b: Borrador) => {
      const t = b.titulo.trim();
      try {
        await api(`/ejercicios/${ejercicio.id}`, {
          metodo: "PUT",
          cuerpo: { ...(t ? { titulo: t } : {}), minimundo: b.minimundo, dificultad: b.dificultad, referencia: b.referencia },
        });
        setAviso((a) => (a?.tipo === "error" ? null : a));
      } catch (err) {
        // El indicador solo dice que falló; aquí se explica por qué (por ejemplo, vaciar un ejercicio publicado).
        setAviso({ tipo: "error", texto: mensajeDe(err, "No se pudieron guardar los cambios.") });
        throw err;
      }
    },
    [ejercicio.id],
  );
  const guardado = useGuardado<Borrador>(actual.current, guardar);

  const cambiar = useCallback(
    (parcial: Partial<Borrador>) => {
      actual.current = { ...actual.current, ...parcial };
      guardado.alCambiar(actual.current);
    },
    [guardado.alCambiar],
  );
  const alCambiarReferencia = useCallback(
    (d: Diagrama) => {
      setConEntidad(d.nodos.some((n) => n.tipo === "entidad"));
      cambiar({ referencia: d });
    },
    [cambiar],
  );

  const requisitos = requisitosPublicacion({ minimundo, dificultad, referencia: actual.current.referencia });
  const listo = requisitos.every((r) => r.cumple);

  async function cambiarEstado(nuevo: EstadoEjercicio) {
    setCambiandoEstado(true);
    setAviso(null);
    // Se publica lo que está en pantalla: primero se guarda lo pendiente.
    if (!(await guardado.guardarAhora())) {
      setCambiandoEstado(false);
      return;
    }
    try {
      const r = await api<{ ejercicio: Ejercicio }>(`/ejercicios/${ejercicio.id}/estado`, { metodo: "PATCH", cuerpo: { estado: nuevo } });
      setEstado(r.ejercicio.estado);
      avisar.exito(nuevo === "publicado" ? "El ejercicio quedó publicado y visible para los estudiantes." : "El ejercicio volvió a borrador.");
    } catch (err) {
      const faltas = err instanceof ErrorDeApi ? Object.values(err.campos) : [];
      setAviso({ tipo: "error", texto: [mensajeDe(err, "No se pudo cambiar el estado."), ...faltas].join(" ") });
    }
    setCambiandoEstado(false);
  }

  return (
    <MarcoEditor>
      <div className="absolute inset-0">
        <Diagramador inicial={ejercicio.referencia} onCambio={alCambiarReferencia} guardado={{ estado: guardado.estado, onGuardar: guardado.guardarAhora }} />
      </div>

      {/* El aviso de un error ocupa el lugar de la nota sobre quién ve el diagrama. */}
      <div className="pointer-events-none absolute inset-x-0 top-4 z-30 flex justify-center px-4">
        {aviso ? (
          <div className="pointer-events-auto w-full max-w-[520px] [&>*]:mb-0">
            <Aviso tipo={aviso.tipo}>{aviso.texto}</Aviso>
          </div>
        ) : (
          <p className="inline-flex items-center gap-1.5 rounded-full border border-linea bg-superficie/90 px-3 py-1 text-[12.5px] text-tinta-2 shadow-hoja backdrop-blur">
            <EyeOff aria-hidden="true" className="h-3.5 w-3.5 text-tinta-3" strokeWidth={1.9} />
            Diagrama de referencia: no visible para los estudiantes
          </p>
        )}
      </div>

      <VentanaFija
        etiqueta={titulo.trim() || ejercicio.titulo}
        ancho={360}
        volver={{ a: "/docente/ejercicios", texto: "Volver a los ejercicios" }}
        migas={
          <>
            <Link to="/docente/ejercicios" className="hover:text-acento hover:underline">
              Ejercicios
            </Link>
            <span className="mx-1.5">/</span>
            <span>Diagrama de referencia</span>
          </>
        }
        titulo={
          <TituloEditable
            etiqueta="Título del ejercicio"
            valor={titulo}
            nombreTransicion={nombreTransicionTitulo("ejercicio", ejercicio.id)}
            onCambio={(v) => {
              setTitulo(v);
              cambiar({ titulo: v });
            }}
            onSalir={() => {
              if (!titulo.trim()) setTitulo(ejercicio.titulo);
            }}
          />
        }
        estado={
          <>
            {estado === "publicado" ? <Etiqueta tono="ok">Publicado</Etiqueta> : <Etiqueta tono="aviso">Borrador</Etiqueta>}
            <SeparadorEstado />
            <EstadoDelGuardado estado={guardado.estado} onGuardar={guardado.guardarAhora} />
          </>
        }
        pie={
          <div className="flex flex-col gap-3 px-4 py-3">
            <div role="group" aria-label="Para publicar" className="flex flex-col gap-1.5 text-[12.5px]">
              <span className="font-medium text-tinta">Para publicar</span>
              {requisitos.map((r) => (
                <span key={r.campo} className={`inline-flex items-center gap-2 ${r.cumple ? "text-ok" : "text-tinta-3"}`}>
                  <span className={`grid h-4 w-4 shrink-0 place-items-center rounded-full border ${r.cumple ? "border-ok" : "border-linea-2"}`} aria-hidden="true">
                    {r.cumple ? <Icono nombre="check" className="h-3 w-3" /> : null}
                  </span>
                  {r.texto}
                  <span className="sr-only">{r.cumple ? " (listo)" : " (pendiente)"}</span>
                </span>
              ))}
            </div>
            <div className="flex items-center gap-2">
              {estado === "borrador" ? (
                <Boton
                  className="flex-1"
                  onClick={() => void cambiarEstado("publicado")}
                  disabled={!listo || cambiandoEstado}
                  title={listo ? undefined : "Completa lo que indica «Para publicar»"}
                >
                  Publicar
                </Boton>
              ) : (
                <Boton variante="normal" className="flex-1" onClick={() => void cambiarEstado("borrador")} disabled={cambiandoEstado}>
                  Despublicar
                </Boton>
              )}
              <button
                type="button"
                disabled
                aria-label="Importar desde imagen"
                title="La importación desde una imagen se incorpora en una iteración posterior."
                className="grid h-10 w-10 shrink-0 cursor-not-allowed place-items-center rounded-md border border-linea text-tinta-3"
              >
                <ImageUp aria-hidden="true" className="h-4 w-4" strokeWidth={1.75} />
              </button>
            </div>
          </div>
        }
      >
        <div className="flex flex-col gap-1.5 px-4 pt-3">
          <label htmlFor="dificultad" className={ROTULO_VENTANA}>
            Dificultad
          </label>
          <Seleccion
            id="dificultad"
            value={dificultad ?? ""}
            onChange={(e) => {
              const d = (e.target.value || null) as Dificultad | null;
              setDificultad(d);
              cambiar({ dificultad: d });
            }}
          >
            <option value="">Sin indicar</option>
            {(Object.keys(ETIQUETA_DIFICULTAD) as Dificultad[]).map((d) => (
              <option key={d} value={d}>
                {ETIQUETA_DIFICULTAD[d]}
              </option>
            ))}
          </Seleccion>
        </div>
        <div className="mt-4 flex items-baseline justify-between px-4">
          <label htmlFor="minimundo" className={ROTULO_VENTANA}>
            Minimundo
          </label>
          <span className="font-mono text-[11px] tabular-nums text-tinta-3">{minimundo.length} caracteres</span>
        </div>
        {/* El campo crece con el texto: un minimundo corto deja libre el lienzo. */}
        <textarea
          id="minimundo"
          value={minimundo}
          maxLength={10000}
          placeholder="Describe en lenguaje natural la realidad que los estudiantes deben modelar."
          onChange={(e) => {
            setMinimundo(e.target.value);
            cambiar({ minimundo: e.target.value });
          }}
          className="block min-h-[120px] w-full resize-none bg-transparent px-4 pb-3.5 pt-1.5 font-serif text-[14.5px] leading-relaxed text-tinta outline-none [field-sizing:content] placeholder:font-sans placeholder:text-tinta-3"
        />
      </VentanaFija>
    </MarcoEditor>
  );
}
