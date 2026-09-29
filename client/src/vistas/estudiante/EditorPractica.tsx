import type { Diagrama, DiagramaGuardado } from "@der/shared";
import { useCallback, useEffect, useRef, useState } from "react";
import { Link, useLocation, useParams } from "react-router-dom";
import { api, mensajeDe } from "../../api/cliente";
import { EsqueletoEditor } from "../../componentes/Esqueletos";
import { clasesBoton } from "../../componentes/Formulario";
import { EstadoIlustrado, IlustracionError } from "../../componentes/Ilustraciones";
import { Diagramador } from "../../diagramador/Diagramador";
import { useGuardado } from "../../diagramador/useGuardado";
import { useSesion } from "../../estado/sesion";
import { nombreTransicionTitulo } from "../../utilidades/transiciones";

/** Lo que se guarda de un diagrama de práctica libre. */
interface Practica {
  titulo: string;
  enunciado: string;
  contenido: Diagrama;
}

/** HU-09 y HU-10. Un diagrama de práctica libre, con su enunciado y guardado automático. */
export function EditorPractica() {
  const { id } = useParams();
  const ubicacion = useLocation();
  const [diagrama, setDiagrama] = useState<DiagramaGuardado | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    setDiagrama(null);
    setError(null);
    api<{ diagrama: DiagramaGuardado }>(`/diagramas/${id}`)
      .then((r) => setDiagrama(r.diagrama))
      .catch((err: unknown) => setError(mensajeDe(err, "No se pudo abrir el diagrama.")));
  }, [id]);

  if (error) {
    return (
      <div className="mx-auto max-w-[720px] px-9 pt-16">
        <EstadoIlustrado
          ilustracion={<IlustracionError />}
          titulo="No se pudo abrir el diagrama"
          accion={
            <Link to="/estudiante/practica" className={clasesBoton("normal")}>
              Volver a la práctica libre
            </Link>
          }
        >
          {error}
        </EstadoIlustrado>
      </div>
    );
  }
  if (!diagrama) {
    const titulo = (ubicacion.state as { titulo?: string } | null)?.titulo;
    return <EsqueletoEditor migas="Práctica libre" titulo={titulo} nombreTransicion={nombreTransicionTitulo("diagrama", id ?? "")} texto="Abriendo el diagrama…" />;
  }
  // La clave reinicia el editor si se navega a otro diagrama sin salir de la vista.
  return <Editor key={diagrama.id} diagrama={diagrama} />;
}

function Editor({ diagrama }: { diagrama: DiagramaGuardado }) {
  const usuario = useSesion((s) => s.usuario);
  const [titulo, setTitulo] = useState(diagrama.titulo);
  const [enunciado, setEnunciado] = useState(diagrama.enunciado);
  const [verEnunciado, setVerEnunciado] = useState(true);
  const actual = useRef<Practica>({ titulo: diagrama.titulo, enunciado: diagrama.enunciado, contenido: diagrama.contenido });

  const guardar = useCallback(
    async (p: Practica) => {
      // Un título vacío no se envía: queda el anterior hasta que se escriba uno.
      const t = p.titulo.trim();
      await api(`/diagramas/${diagrama.id}`, { metodo: "PUT", cuerpo: { ...(t ? { titulo: t } : {}), enunciado: p.enunciado, contenido: p.contenido } });
    },
    [diagrama.id],
  );
  const { estado, alCambiar, guardarAhora } = useGuardado<Practica>(actual.current, guardar);

  const cambiar = useCallback(
    (parcial: Partial<Practica>) => {
      actual.current = { ...actual.current, ...parcial };
      alCambiar(actual.current);
    },
    [alCambiar],
  );
  const alCambiarDiagrama = useCallback((contenido: Diagrama) => cambiar({ contenido }), [cambiar]);

  return (
    <div className="flex h-screen flex-col px-7 pb-6 pt-5">
      <header className="mb-3.5 flex items-end justify-between gap-4">
        <div className="min-w-0 flex-1">
          <nav aria-label="Migas" className="text-[12.5px] text-tinta-3">
            <Link to="/estudiante/practica" className="hover:text-acento hover:underline">
              Práctica libre
            </Link>
            <span className="mx-1.5">/</span>
            <span>{titulo.trim() || "Sin título"}</span>
          </nav>
          <input
            aria-label="Título del diagrama"
            style={{ viewTransitionName: nombreTransicionTitulo("diagrama", diagrama.id) }}
            value={titulo}
            maxLength={120}
            onChange={(e) => {
              setTitulo(e.target.value);
              cambiar({ titulo: e.target.value });
            }}
            onBlur={() => {
              if (!titulo.trim()) setTitulo(diagrama.titulo);
            }}
            className="-ml-1 w-full max-w-[640px] rounded-md border border-transparent bg-transparent px-1 font-serif text-[26px] font-normal leading-tight tracking-[-0.015em] outline-none hover:border-linea focus:border-acento focus:bg-superficie"
          />
        </div>
        <button type="button" onClick={() => setVerEnunciado((v) => !v)} aria-expanded={verEnunciado} className="text-[12.5px] font-medium text-acento hover:underline">
          {verEnunciado ? "Ocultar enunciado" : "Ver enunciado"}
        </button>
      </header>
      <div className="flex min-h-0 flex-1 gap-4">
        {verEnunciado ? (
          <aside aria-label="Enunciado" className="flex w-[300px] shrink-0 flex-col overflow-hidden rounded-lg border border-linea bg-superficie shadow-hoja">
            <label htmlFor="enunciado" className="border-b border-linea px-4 py-2.5 text-[12.5px] font-medium text-tinta-2">
              Enunciado propio
            </label>
            <textarea
              id="enunciado"
              value={enunciado}
              maxLength={5000}
              placeholder="Anota aquí lo que quieres modelar. Es solo una nota de apoyo."
              onChange={(e) => {
                setEnunciado(e.target.value);
                cambiar({ enunciado: e.target.value });
              }}
              className="min-h-0 flex-1 resize-none bg-transparent px-4 py-3 font-serif text-[14px] leading-relaxed text-tinta outline-none placeholder:font-sans placeholder:text-tinta-3"
            />
          </aside>
        ) : null}
        <div className="min-w-0 flex-1">
          <Diagramador
            inicial={diagrama.contenido}
            onCambio={alCambiarDiagrama}
            titulo={titulo.trim() || "Sin título"}
            guardado={{ estado, onGuardar: guardarAhora }}
            recorrido={`der.recorrido.${usuario?.id ?? "anonimo"}`}
          />
        </div>
      </div>
    </div>
  );
}
