import type { Diagrama, DiagramaGuardado } from "@der/shared";
import { useCallback, useRef, useState } from "react";
import { Link, useLocation, useParams } from "react-router-dom";
import { api } from "../../api/cliente";
import { useCarga } from "../../api/useCarga";
import { MarcoEditor, ROTULO_VENTANA, TituloEditable, VentanaFija } from "../../componentes/Editor";
import { EsqueletoEditor } from "../../componentes/Esqueletos";
import { clasesBoton } from "../../componentes/Formulario";
import { EstadoIlustrado, IlustracionError } from "../../componentes/Ilustraciones";
import { EstadoDelGuardado } from "../../diagramador/Barras";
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

/** A dónde vuelve la vista: al inicio si se abrió desde ahí, o a la lista de práctica libre. */
function useVolver() {
  const desde = (useLocation().state as { desde?: string } | null)?.desde;
  return desde === "inicio"
    ? { a: "/estudiante", texto: "Volver al inicio", miga: "Inicio" }
    : { a: "/estudiante/practica", texto: "Volver a la práctica libre", miga: "Práctica libre" };
}

/** HU-09 y HU-10. Un diagrama de práctica libre, con su enunciado en la ventana fija y guardado automático. */
export function EditorPractica() {
  const { id } = useParams();
  const ubicacion = useLocation();
  const volver = useVolver();
  const { datos, error } = useCarga<{ diagrama: DiagramaGuardado }>(`/diagramas/${id}`, { mensajeError: "No se pudo abrir el diagrama." });
  const diagrama = datos?.diagrama;

  if (error) {
    return (
      <div className="mx-auto max-w-[720px] px-9 pt-16">
        <EstadoIlustrado
          ilustracion={<IlustracionError />}
          titulo="No se pudo abrir el diagrama"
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
  if (!diagrama) {
    const titulo = (ubicacion.state as { titulo?: string } | null)?.titulo;
    return <EsqueletoEditor migas={volver.miga} titulo={titulo} nombreTransicion={nombreTransicionTitulo("diagrama", id ?? "")} texto="Abriendo el diagrama…" />;
  }
  // La clave reinicia el editor si se navega a otro diagrama sin salir de la vista.
  return <Editor key={diagrama.id} diagrama={diagrama} />;
}

function Editor({ diagrama }: { diagrama: DiagramaGuardado }) {
  const usuario = useSesion((s) => s.usuario);
  const volver = useVolver();
  const [titulo, setTitulo] = useState(diagrama.titulo);
  const [enunciado, setEnunciado] = useState(diagrama.enunciado);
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
    <MarcoEditor>
      <div className="absolute inset-0">
        <Diagramador
          inicial={diagrama.contenido}
          onCambio={alCambiarDiagrama}
          guardado={{ estado, onGuardar: guardarAhora }}
          recorrido={`der.recorrido.${usuario?.id ?? "anonimo"}`}
        />
      </div>
      <VentanaFija
        etiqueta={titulo.trim() || diagrama.titulo}
        volver={{ a: volver.a, texto: volver.texto }}
        migas={
          <Link to={volver.a} className="hover:text-tinta hover:underline">
            {volver.miga}
          </Link>
        }
        titulo={
          <TituloEditable
            etiqueta="Título del diagrama"
            valor={titulo}
            nombreTransicion={nombreTransicionTitulo("diagrama", diagrama.id)}
            onCambio={(v) => {
              setTitulo(v);
              cambiar({ titulo: v });
            }}
            onSalir={() => {
              if (!titulo.trim()) setTitulo(diagrama.titulo);
            }}
          />
        }
        estado={<EstadoDelGuardado estado={estado} onGuardar={guardarAhora} />}
      >
        <h2 className={`${ROTULO_VENTANA} px-4 pt-3`}>Enunciado</h2>
        {/* El campo crece con el texto: una nota corta deja libre el lienzo. */}
        <textarea
          aria-label="Enunciado propio"
          value={enunciado}
          maxLength={5000}
          placeholder="Anota aquí lo que quieres modelar. Es solo una nota de apoyo."
          onChange={(e) => {
            setEnunciado(e.target.value);
            cambiar({ enunciado: e.target.value });
          }}
          className="block min-h-[96px] w-full resize-none bg-transparent px-4 pb-4 pt-1.5 font-serif text-[14.5px] leading-relaxed text-tinta outline-none [field-sizing:content] placeholder:font-sans placeholder:text-tinta-3"
        />
      </VentanaFija>
    </MarcoEditor>
  );
}
