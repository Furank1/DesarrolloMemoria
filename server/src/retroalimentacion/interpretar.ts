import {
  AspectoObservacionIA,
  LIMITES_RETROALIMENTACION,
  TipoObservacionIA,
  normalizarNombre,
  type ContenidoDiagrama,
  type ElementoCitado,
  type ObservacionIA,
} from "@der/shared";
import { z } from "zod";
import { ErrorIA } from "../ia/errores.js";

/*
 * De la respuesta del modelo a observaciones seguras para mostrar. El modelo
 * puede equivocarse de formato o desobedecer: aquí se valida con tolerancia,
 * se recorta lo que sobra y se descarta lo que no corresponde.
 */

/** Forma esperada, con tolerancia: tipos o aspectos desconocidos se corrigen en vez de rechazar la respuesta. */
const RespuestaModelo = z.object({
  resumen: z.string(),
  observaciones: z
    .array(
      z.object({
        tipo: z.string().optional(),
        aspecto: z.string().optional(),
        pista: z.string(),
        elementos: z.array(z.union([z.string(), z.number()])).optional(),
      }),
    )
    .default([]),
});

/** Extrae el objeto JSON aunque venga dentro de un bloque ```json o con texto alrededor. */
export function extraerJson(texto: string): unknown {
  const limpio = texto.trim();
  const intentos = [limpio, limpio.replace(/^```(?:json)?\s*/i, "").replace(/\s*```$/, "")];
  const inicio = limpio.indexOf("{");
  const fin = limpio.lastIndexOf("}");
  if (inicio !== -1 && fin > inicio) intentos.push(limpio.slice(inicio, fin + 1));
  for (const intento of intentos) {
    try {
      return JSON.parse(intento);
    } catch {
      /* se prueba la siguiente forma */
    }
  }
  return null;
}

const recortar = (texto: string, largo: number) => {
  const t = texto.replace(/\s+/g, " ").trim();
  return t.length > largo ? `${t.slice(0, largo - 1).trimEnd()}…` : t;
};

/** Palabras de un texto, normalizadas, de cuatro letras o más: las cortas ("id", "rut") darían falsos positivos. */
function palabras(texto: string): Set<string> {
  return new Set(
    normalizarNombre(texto)
      .split(/[^a-z0-9ñ]+/)
      .filter((p) => p.length >= 4),
  );
}

function nombresDe(d: ContenidoDiagrama): string {
  return [...d.nodos.map((n) => n.nombre), ...d.aristas.map((a) => (a.tipo === "participacion" ? (a.rol ?? "") : ""))].join(" ");
}

/**
 * Palabras que aparecen en los nombres de la referencia pero no en el
 * minimundo ni en la solución del estudiante. Si el modelo las usa, está
 * revelando la referencia. Es una defensa razonable, no una garantía: un
 * sinónimo o un nombre partido la eluden.
 */
export function palabrasSoloDeReferencia(referencia: ContenidoDiagrama, minimundo: string, solucion: ContenidoDiagrama): Set<string> {
  const permitidas = new Set([...palabras(minimundo), ...palabras(nombresDe(solucion))]);
  return new Set([...palabras(nombresDe(referencia))].filter((p) => !permitidas.has(p)));
}

const revela = (texto: string, prohibidas: Set<string>) => [...palabras(texto)].some((p) => prohibidas.has(p));

function citado(d: ContenidoDiagrama, id: string): ElementoCitado | null {
  const nodo = d.nodos.find((n) => n.id === id);
  if (nodo) return { id, nombre: nodo.nombre.trim() || "(sin nombre)", tipo: nodo.tipo };
  const arista = d.aristas.find((a) => a.id === id);
  if (arista?.tipo === "participacion") {
    const entidad = d.nodos.find((n) => n.id === arista.entidad)?.nombre.trim() || "?";
    const relacion = d.nodos.find((n) => n.id === arista.relacion)?.nombre.trim() || "?";
    return { id, nombre: `${entidad} – ${relacion}`, tipo: "participacion" };
  }
  return null;
}

export interface Interpretacion {
  resumen: string;
  observaciones: ObservacionIA[];
  /** Observaciones descartadas por nombrar elementos que solo están en la referencia. */
  descartadas: number;
}

export function interpretarRespuesta(
  texto: string,
  { aReal, solucion, prohibidas }: { aReal: Record<string, string>; solucion: ContenidoDiagrama; prohibidas: Set<string> },
): Interpretacion {
  const datos = RespuestaModelo.safeParse(extraerJson(texto));
  if (!datos.success) throw new ErrorIA("respuesta-invalida");

  let descartadas = 0;
  const observaciones: ObservacionIA[] = [];
  for (const o of datos.data.observaciones) {
    const pista = recortar(o.pista, LIMITES_RETROALIMENTACION.pista);
    if (!pista) continue;
    if (revela(pista, prohibidas)) {
      descartadas++;
      continue;
    }
    const ids = new Set<string>();
    for (const e of o.elementos ?? []) {
      const corto = String(e).replace(/[[\]\s]/g, "").toUpperCase();
      const real = aReal[corto];
      if (real) ids.add(real);
    }
    const tipo = TipoObservacionIA.safeParse(o.tipo);
    const aspecto = AspectoObservacionIA.safeParse(o.aspecto);
    observaciones.push({
      tipo: tipo.success ? tipo.data : "revisar",
      aspecto: aspecto.success ? aspecto.data : "general",
      pista,
      elementos: [...ids].map((id) => citado(solucion, id)).filter((c): c is ElementoCitado => c !== null),
    });
    if (observaciones.length >= LIMITES_RETROALIMENTACION.observaciones) break;
  }

  // Del resumen se quitan las frases que revelen la referencia.
  const frases = datos.data.resumen.split(/(?<=[.!?])\s+/).filter((f) => !revela(f, prohibidas));
  const resumen = recortar(frases.join(" "), LIMITES_RETROALIMENTACION.resumen);
  if (!resumen && !observaciones.length) throw new ErrorIA("respuesta-invalida");

  return { resumen: resumen || "Revisa las observaciones sobre tu diagrama.", observaciones, descartadas };
}
