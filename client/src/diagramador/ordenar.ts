import type { Caja, Punto } from "./geometria";

/*
 * Orden automático del diagrama con ELK (algoritmo "stress"): acomoda las
 * figuras de modo que las conexiones tengan un largo parejo y no se
 * amontonen, lo que en un DER de Chen deja los atributos alrededor de su
 * entidad. ELK pesa bastante, así que se carga solo al usarlo.
 */

export interface ElementoOrden extends Caja {
  id: string;
}

export async function calcularOrden(elementos: readonly ElementoOrden[], conexiones: readonly { id: string; source: string; target: string }[]): Promise<Map<string, Punto>> {
  const { default: ELK } = await import("elkjs/lib/elk.bundled.js");
  const elk = new ELK();
  const resultado = await elk.layout({
    id: "diagrama",
    layoutOptions: {
      "elk.algorithm": "org.eclipse.elk.stress",
      "org.eclipse.elk.stress.desiredEdgeLength": "130",
      "org.eclipse.elk.spacing.nodeNode": "36",
    },
    children: elementos.map((e) => ({ id: e.id, width: e.ancho, height: e.alto })),
    edges: conexiones.map((c) => ({ id: c.id, sources: [c.source], targets: [c.target] })),
  });

  // ELK entrega la esquina superior izquierda; el diagramador usa el centro.
  const centros = new Map<string, Punto>();
  for (const n of resultado.children ?? []) {
    centros.set(n.id, { x: (n.x ?? 0) + (n.width ?? 0) / 2, y: (n.y ?? 0) + (n.height ?? 0) / 2 });
  }

  // El conjunto se mantiene donde estaba: se traslada al centro del diagrama original.
  const promedio = (lista: readonly Punto[]) => ({ x: lista.reduce((s, p) => s + p.x, 0) / (lista.length || 1), y: lista.reduce((s, p) => s + p.y, 0) / (lista.length || 1) });
  const antes = promedio(elementos);
  const despues = promedio([...centros.values()]);
  const destino = new Map<string, Punto>();
  for (const [id, p] of centros) {
    destino.set(id, { x: Math.round((p.x - despues.x + antes.x) / 10) * 10, y: Math.round((p.y - despues.y + antes.y) / 10) * 10 });
  }
  return destino;
}

/** Interpolación con salida rápida y llegada suave, para animar el reacomodo. */
export function suavizar(t: number): number {
  return 1 - Math.pow(1 - t, 3);
}
