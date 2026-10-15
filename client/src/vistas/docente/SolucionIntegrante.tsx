import { ETIQUETA_DIFICULTAD, type SolucionIntegrante as Solucion } from "@der/shared";
import { Link, useParams } from "react-router-dom";
import { useCarga } from "../../api/useCarga";
import { CLASES_TITULO_VENTANA, MarcoEditor, ROTULO_VENTANA, SeparadorEstado, VentanaFija } from "../../componentes/Editor";
import { EsqueletoEditor } from "../../componentes/Esqueletos";
import { Etiqueta } from "../../componentes/Etiqueta";
import { clasesBoton } from "../../componentes/Formulario";
import { EstadoIlustrado, IlustracionError } from "../../componentes/Ilustraciones";
import { Diagramador } from "../../diagramador/Diagramador";
import { formatearFecha } from "../../utilidades/fechas";

/**
 * HU-17. La solución de un integrante, solo para mirarla: el diagramador en
 * solo lectura y el minimundo del ejercicio. El docente no puede modificarla
 * ni ve las retroalimentaciones que recibió el estudiante.
 */
export function SolucionIntegrante() {
  const { id, usuarioId, ejercicioId } = useParams();
  const volver = { a: `/docente/grupos/${id}?vista=avance`, texto: "Volver al avance del grupo" };
  const { datos, error } = useCarga<{ solucion: Solucion }>(`/grupos/${id}/integrantes/${usuarioId}/soluciones/${ejercicioId}`, {
    mensajeError: "No se pudo abrir la solución.",
  });

  if (error) {
    return (
      <div className="mx-auto max-w-[720px] px-9 pt-16">
        <EstadoIlustrado
          ilustracion={<IlustracionError />}
          titulo="No se pudo abrir la solución"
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
  if (!datos) return <EsqueletoEditor migas="Grupos" texto="Abriendo la solución…" />;

  const { grupo, integrante, ejercicio, contenido, terminadoEn, actualizadoEn } = datos.solucion;
  return (
    <MarcoEditor>
      <div className="absolute inset-0">
        <Diagramador inicial={contenido} soloLectura />
      </div>
      <VentanaFija
        etiqueta={`Solución de ${integrante.nombre}`}
        volver={volver}
        migas={
          <>
            <Link to="/docente/grupos" className="hover:text-acento hover:underline">
              Grupos
            </Link>
            <span className="mx-1.5">/</span>
            <Link to={volver.a} className="hover:text-acento hover:underline">
              {grupo.nombre}
            </Link>
            <span className="mx-1.5">/</span>
            <span>{integrante.nombre}</span>
          </>
        }
        titulo={<h1 className={CLASES_TITULO_VENTANA}>{ejercicio.titulo}</h1>}
        estado={
          <>
            {terminadoEn ? <Etiqueta tono="ok">Terminado</Etiqueta> : <Etiqueta tono="aviso">En curso</Etiqueta>}
            <SeparadorEstado />
            <span className="text-[12.5px] text-tinta-3">Guardado el {formatearFecha(actualizadoEn)}</span>
          </>
        }
      >
        <div className="px-4 pb-4 pt-3">
          <p className="mb-3 text-[12.5px] text-tinta-3">
            Solución de {integrante.nombre} · {ETIQUETA_DIFICULTAD[ejercicio.dificultad]}. Solo lectura.
          </p>
          <h2 className={ROTULO_VENTANA}>Minimundo</h2>
          <p className="mt-1.5 whitespace-pre-wrap font-serif text-[14.5px] leading-relaxed text-tinta">{ejercicio.minimundo}</p>
        </div>
      </VentanaFija>
    </MarcoEditor>
  );
}
