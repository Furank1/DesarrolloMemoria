import type { Arista, Diagrama, Nodo } from "@der/shared";
import { desplazar, direccion, extremos, normal, SEPARACION_PARALELAS, type Caja } from "./geometria";

/*
 * Dibujo estático de un diagrama guardado, para mostrarlo fuera del
 * diagramador (el inicio del estudiante) sin cargar React Flow. Usa la misma
 * geometría de conexiones y los mismos colores por tipo de figura que el
 * lienzo, para que se reconozca igual que al editarlo. Como no hay DOM
 * que medir, el tamaño de cada figura se estima por su nombre,
 * igual que crecen en el lienzo.
 */

/** Tamaño mínimo de cada figura y cuánto agrega cada carácter del nombre y el relleno a los lados. */
const FIGURA = {
  entidad: { ancho: 116, alto: 46, caracter: 7.8, relleno: 48 },
  relacion: { ancho: 128, alto: 70, caracter: 7.5, relleno: 88 },
  atributo: { ancho: 92, alto: 40, caracter: 6.9, relleno: 48 },
} as const;

/** El mismo grosor de borde que las figuras del lienzo (nodos/Formas.tsx). */
const TRAZO = 1.6;
const MARGEN = 28;
const SEPARACION_DOBLE = 4.5;
const LETRAS_MUCHOS = ["M", "N", "P", "Q", "R", "S"];

function cajaDe(n: Nodo): Caja {
  const f = FIGURA[n.tipo];
  const porNombre = n.nombre.length * f.caracter + f.relleno;
  return { x: n.x, y: n.y, ancho: Math.max(n.ancho ?? f.ancho, porNombre), alto: n.alto ?? f.alto };
}

/** La letra de cardinalidad de cada participación, como en el lienzo: 1, N, o M, N, P… si la relación tiene varios lados "muchos". */
function letras(aristas: readonly Arista[]): Map<string, string> {
  const muchos = new Map<string, string[]>();
  for (const a of aristas) if (a.tipo === "participacion" && a.cardinalidad === "N") muchos.set(a.relacion, [...(muchos.get(a.relacion) ?? []), a.id]);
  const resultado = new Map<string, string>();
  for (const a of aristas) {
    if (a.tipo !== "participacion") continue;
    const lados = muchos.get(a.relacion) ?? [];
    resultado.set(a.id, a.cardinalidad === "1" ? "1" : lados.length === 1 ? "N" : (LETRAS_MUCHOS[lados.indexOf(a.id)] ?? "N"));
  }
  return resultado;
}

/** Miniatura de un diagrama, escalada para caber en su contenedor. Un diagrama vacío no dibuja nada. */
export function MiniaturaDiagrama({ diagrama, className = "" }: { diagrama: Diagrama; className?: string }) {
  if (!diagrama.nodos.length) return null;
  const cajas = new Map(diagrama.nodos.map((n) => [n.id, cajaDe(n)]));
  const tipos = new Map(diagrama.nodos.map((n) => [n.id, n.tipo]));
  const letra = letras(diagrama.aristas);

  // Dos conexiones flotantes entre la misma pareja (relación recursiva) se separan en paralelo.
  const pareja = new Map<string, string[]>();
  for (const a of diagrama.aristas) {
    if (a.tipo !== "participacion" || a.anclaRelacion || a.anclaEntidad) continue;
    const clave = `${a.relacion}|${a.entidad}`;
    pareja.set(clave, [...(pareja.get(clave) ?? []), a.id]);
  }

  const xs = [...cajas.values()].flatMap((c) => [c.x - c.ancho / 2, c.x + c.ancho / 2]);
  const ys = [...cajas.values()].flatMap((c) => [c.y - c.alto / 2, c.y + c.alto / 2]);
  const x0 = Math.min(...xs) - MARGEN;
  const y0 = Math.min(...ys) - MARGEN;
  const ancho = Math.max(...xs) - x0 + MARGEN;
  const alto = Math.max(...ys) - y0 + MARGEN;

  const etiqueta = `Diagrama con ${diagrama.nodos.length} ${diagrama.nodos.length === 1 ? "elemento" : "elementos"}`;

  return (
    <svg role="img" aria-label={etiqueta} viewBox={`${x0} ${y0} ${ancho} ${alto}`} preserveAspectRatio="xMidYMid meet" className={className}>
      {diagrama.aristas.map((a) => {
        const [idA, idB, anclaA, anclaB] = a.tipo === "participacion" ? [a.relacion, a.entidad, a.anclaRelacion, a.anclaEntidad] : [a.duenio, a.atributo, a.anclaDuenio, a.anclaAtributo];
        const cajaA = cajas.get(idA);
        const cajaB = cajas.get(idB);
        if (!cajaA || !cajaB) return null;
        const grupo = a.tipo === "participacion" ? (pareja.get(`${a.relacion}|${a.entidad}`) ?? []) : [];
        const desplazamiento = grupo.length > 1 ? (grupo.indexOf(a.id) === 0 ? -1 : 1) * SEPARACION_PARALELAS : 0;
        const t = extremos({ forma: tipos.get(idA)!, caja: cajaA, ancla: anclaA }, { forma: tipos.get(idB)!, caja: cajaB, ancla: anclaB }, desplazamiento);
        const ruta = `M ${t.desde.x},${t.desde.y} L ${t.hasta.x},${t.hasta.y}`;
        if (a.tipo !== "participacion") return <path key={a.id} d={ruta} fill="none" stroke="var(--color-tinta-2)" strokeWidth={1.5} />;
        // La letra va junto al rombo, del lado de afuera en las recursivas.
        const u = direccion(t.bordeDesde, t.bordeHasta);
        const n = normal(t.bordeDesde, t.bordeHasta);
        const p = desplazar(desplazar(t.bordeDesde, u, 15), n, 11 * (desplazamiento < 0 ? -1 : 1));
        return (
          <g key={a.id}>
            {a.participacion === "total" ? (
              <>
                <path d={ruta} fill="none" stroke="var(--color-tinta-2)" strokeWidth={4.8} />
                <path d={ruta} fill="none" stroke="var(--color-lienzo)" strokeWidth={1.8} />
              </>
            ) : (
              <path d={ruta} fill="none" stroke="var(--color-tinta-2)" strokeWidth={1.5} />
            )}
            <text x={p.x} y={p.y} dy="0.35em" textAnchor="middle" className="fill-tinta-2 font-mono text-[12px] font-medium">
              {letra.get(a.id)}
            </text>
          </g>
        );
      })}
      {diagrama.nodos.map((nodo) => (
        <Figura key={nodo.id} nodo={nodo} caja={cajas.get(nodo.id)!} />
      ))}
    </svg>
  );
}

function Figura({ nodo, caja: c }: { nodo: Nodo; caja: Caja }) {
  const izq = c.x - c.ancho / 2;
  const arr = c.y - c.alto / 2;
  let forma;
  if (nodo.tipo === "entidad") {
    forma = (
      <>
        <rect x={izq} y={arr} width={c.ancho} height={c.alto} rx={2} fill="var(--color-entidad-fondo)" stroke="var(--color-entidad)" strokeWidth={TRAZO} />
        {nodo.debil ? (
          <rect x={izq + SEPARACION_DOBLE} y={arr + SEPARACION_DOBLE} width={c.ancho - 2 * SEPARACION_DOBLE} height={c.alto - 2 * SEPARACION_DOBLE} rx={1} fill="none" stroke="var(--color-entidad)" strokeWidth={1.4} />
        ) : null}
      </>
    );
  } else if (nodo.tipo === "relacion") {
    const a = c.ancho / 2;
    const b = c.alto / 2;
    const rombo = (fa: number, fb: number) => `${c.x},${c.y - fb} ${c.x + fa},${c.y} ${c.x},${c.y + fb} ${c.x - fa},${c.y}`;
    // Rombo interior paralelo, a distancia fija del exterior, como en el lienzo.
    const k = 1 - (SEPARACION_DOBLE * Math.hypot(a, b)) / (a * b);
    forma = (
      <>
        <polygon points={rombo(a, b)} fill="var(--color-relacion-fondo)" stroke="var(--color-relacion)" strokeWidth={TRAZO} strokeLinejoin="round" />
        {nodo.identificadora ? <polygon points={rombo(a * k, b * k)} fill="none" stroke="var(--color-relacion)" strokeWidth={1.4} strokeLinejoin="round" /> : null}
      </>
    );
  } else {
    const rx = c.ancho / 2;
    const ry = c.alto / 2;
    const guiones = nodo.derivado ? "5 3.5" : undefined;
    forma = (
      <>
        <ellipse cx={c.x} cy={c.y} rx={rx} ry={ry} fill="var(--color-atributo-fondo)" stroke="var(--color-atributo)" strokeWidth={TRAZO} strokeDasharray={guiones} />
        {nodo.multivaluado ? (
          <ellipse cx={c.x} cy={c.y} rx={Math.max(rx - SEPARACION_DOBLE, 0)} ry={Math.max(ry - SEPARACION_DOBLE, 0)} fill="none" stroke="var(--color-atributo)" strokeWidth={1.3} strokeDasharray={guiones} />
        ) : null}
      </>
    );
  }
  const clave = nodo.tipo === "atributo" && nodo.clave !== "ninguna" ? nodo.clave : null;
  return (
    <g>
      {forma}
      <text
        x={c.x}
        y={c.y}
        dy="0.35em"
        textAnchor="middle"
        className={`fill-tinta font-sans ${nodo.tipo === "atributo" ? "text-[12.5px]" : nodo.tipo === "relacion" ? "text-[13px] font-semibold" : "text-[13.5px] font-semibold"}`}
        style={clave ? { textDecoration: "underline", textDecorationStyle: clave === "parcial" ? "dashed" : "solid" } : undefined}
      >
        {nodo.nombre}
      </text>
    </g>
  );
}
