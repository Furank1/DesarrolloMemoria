import { ETIQUETA_DIFICULTAD, requisitosPublicacion, type Diagrama, type Dificultad, type Ejercicio, type EstadoEjercicio } from "@der/shared";
import { useCallback, useEffect, useRef, useState } from "react";
import { Link, useLocation, useParams } from "react-router-dom";
import { api, ErrorDeApi, mensajeDe } from "../../api/cliente";
import { avisar } from "../../componentes/Avisos";
import { EsqueletoEditor } from "../../componentes/Esqueletos";
import { Etiqueta } from "../../componentes/Etiqueta";
import { Aviso, Boton, clasesBoton, Seleccion } from "../../componentes/Formulario";
import { EstadoIlustrado, IlustracionError } from "../../componentes/Ilustraciones";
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
    <div className="flex h-screen flex-col px-7 pb-5 pt-5">
      <header className="mb-3 flex items-end justify-between gap-4">
        <div className="min-w-0 flex-1">
          <nav aria-label="Migas" className="text-[12.5px] text-tinta-3">
            <Link to="/docente/ejercicios" className="hover:text-acento hover:underline">
              Ejercicios
            </Link>
            <span className="mx-1.5">/</span>
            <span>{titulo.trim() || "Sin título"}</span>
          </nav>
          <div className="flex items-center gap-3">
            <input
              aria-label="Título del ejercicio"
              style={{ viewTransitionName: nombreTransicionTitulo("ejercicio", ejercicio.id) }}
              value={titulo}
              maxLength={120}
              onChange={(e) => {
                setTitulo(e.target.value);
                cambiar({ titulo: e.target.value });
              }}
              onBlur={() => {
                if (!titulo.trim()) setTitulo(ejercicio.titulo);
              }}
              className="-ml-1 min-w-0 flex-1 rounded-md border border-transparent bg-transparent px-1 font-serif text-[26px] font-normal leading-tight tracking-[-0.015em] outline-none hover:border-linea focus:border-acento focus:bg-superficie"
            />
            {estado === "publicado" ? <Etiqueta tono="ok">Publicado</Etiqueta> : <Etiqueta tono="aviso">Borrador</Etiqueta>}
          </div>
        </div>
        {estado === "borrador" ? (
          <Boton onClick={() => void cambiarEstado("publicado")} disabled={!listo || cambiandoEstado} title={listo ? undefined : "Completa lo que indica «Para publicar»"}>
            Publicar
          </Boton>
        ) : (
          <Boton variante="normal" onClick={() => void cambiarEstado("borrador")} disabled={cambiandoEstado}>
            Despublicar
          </Boton>
        )}
      </header>

      {aviso ? <Aviso tipo={aviso.tipo}>{aviso.texto}</Aviso> : null}

      <div className="flex min-h-0 flex-1 gap-4">
        <section aria-label="Enunciado del ejercicio" className="flex w-[380px] shrink-0 flex-col gap-3">
          <div className="flex flex-col gap-1.5">
            <label htmlFor="dificultad" className="text-[13px] font-medium text-tinta">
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
          <div className="flex min-h-0 flex-1 flex-col overflow-hidden rounded-lg border border-linea bg-superficie shadow-hoja">
            <div className="flex items-baseline justify-between border-b border-linea px-4 py-2.5">
              <label htmlFor="minimundo" className="text-[12.5px] font-medium text-tinta-2">
                Minimundo
              </label>
              <span className="font-mono text-[11px] tabular-nums text-tinta-3">{minimundo.length} caracteres</span>
            </div>
            <textarea
              id="minimundo"
              value={minimundo}
              maxLength={10000}
              placeholder="Describe en lenguaje natural la realidad que los estudiantes deben modelar."
              onChange={(e) => {
                setMinimundo(e.target.value);
                cambiar({ minimundo: e.target.value });
              }}
              className="min-h-0 flex-1 resize-none bg-transparent px-4 py-3 font-serif text-[14.5px] leading-relaxed text-tinta outline-none placeholder:font-sans placeholder:text-tinta-3"
            />
          </div>
        </section>

        <section aria-label="Diagrama de referencia" className="flex min-w-0 flex-1 flex-col gap-2">
          <div className="flex items-center justify-between">
            <h2 className="text-[13px] font-medium text-tinta">
              Diagrama de referencia <span className="font-normal text-tinta-3">· no visible para los estudiantes</span>
            </h2>
            <button
              type="button"
              disabled
              title="La importación desde una imagen se incorpora en una iteración posterior."
              className="inline-flex cursor-not-allowed items-center gap-1.5 rounded-md border border-linea px-2.5 py-1 text-[12px] text-tinta-3"
            >
              Importar desde imagen
            </button>
          </div>
          <div className="min-h-0 flex-1">
            <Diagramador
              inicial={ejercicio.referencia}
              onCambio={alCambiarReferencia}
              titulo="Referencia"
              guardado={{ estado: guardado.estado, onGuardar: guardado.guardarAhora }}
            />
          </div>
        </section>
      </div>

      <footer aria-label="Para publicar" className="mt-3 flex flex-wrap items-center gap-x-6 gap-y-1.5 rounded-lg border border-linea bg-superficie px-5 py-3 text-[13px] shadow-hoja">
        <span className="font-medium text-tinta">Para publicar</span>
        {requisitos.map((r) => (
          <span key={r.campo} className={`inline-flex items-center gap-1.5 ${r.cumple ? "text-ok" : "text-tinta-3"}`}>
            <span className={`grid h-4 w-4 place-items-center rounded-full border ${r.cumple ? "border-ok" : "border-linea-2"}`} aria-hidden="true">
              {r.cumple ? <Icono nombre="check" className="h-3 w-3" /> : null}
            </span>
            {r.texto}
            <span className="sr-only">{r.cumple ? " (listo)" : " (pendiente)"}</span>
          </span>
        ))}
      </footer>
    </div>
  );
}
