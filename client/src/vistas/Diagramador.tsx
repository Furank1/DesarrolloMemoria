import {
  Background,
  BackgroundVariant,
  Controls,
  Handle,
  Position,
  ReactFlow,
  addEdge,
  useEdgesState,
  useNodesState,
  type Connection,
  type Edge,
  type EdgeProps,
  type Node,
  type NodeProps,
  BaseEdge,
  EdgeLabelRenderer,
  getStraightPath,
} from "@xyflow/react";
import { useCallback } from "react";
import { Pagina } from "../componentes/Shell";

/*
 * Prueba de concepto del arranque técnico: comprobar que React Flow sirve para
 * la notación de Chen antes de comprometer la iteración 2. Tres cosas que había
 * que ver: nodos con forma propia (rectángulo, rombo, óvalo), aristas rectas sin
 * flecha, y etiquetas de cardinalidad pegadas a la arista. Las tres funcionan.
 * El diagramador real (HU-06 en adelante) se construye sobre esto.
 */

type DatosNodo = { nombre: string };

function Entidad({ data, selected }: NodeProps<Node<DatosNodo>>) {
  return (
    <div className={`min-w-[120px] border-[1.8px] bg-superficie px-4 py-2.5 text-center text-[13px] font-semibold ${selected ? "border-tinta" : "border-entidad"}`}>
      {data.nombre}
      <Handle type="source" position={Position.Right} className="!h-2 !w-2 !bg-entidad" />
      <Handle type="target" position={Position.Left} className="!h-2 !w-2 !bg-entidad" />
      <Handle id="abajo" type="source" position={Position.Bottom} className="!h-2 !w-2 !bg-entidad" />
    </div>
  );
}

function Relacion({ data, selected }: NodeProps<Node<DatosNodo>>) {
  return (
    <div className="relative h-[64px] w-[120px]">
      <svg viewBox="0 0 120 64" className="absolute inset-0 h-full w-full" aria-hidden="true">
        <path d="M60 2 L118 32 L60 62 L2 32 Z" fill="var(--color-superficie)" stroke={selected ? "var(--color-tinta)" : "var(--color-relacion)"} strokeWidth="1.8" />
      </svg>
      <div className="absolute inset-0 grid place-items-center text-[12.5px] font-semibold">{data.nombre}</div>
      <Handle type="target" position={Position.Left} className="!h-2 !w-2 !bg-relacion" />
      <Handle type="source" position={Position.Right} className="!h-2 !w-2 !bg-relacion" />
    </div>
  );
}

function Atributo({ data, selected }: NodeProps<Node<DatosNodo>>) {
  return (
    <div className={`rounded-full border-[1.6px] bg-superficie px-4 py-1.5 text-[11.5px] text-tinta-2 ${selected ? "border-tinta" : "border-atributo"}`}>
      {data.nombre}
      <Handle type="target" position={Position.Top} className="!h-2 !w-2 !bg-atributo" />
    </div>
  );
}

/** Arista recta, sin flecha, con la cardinalidad como etiqueta cerca del extremo de la entidad. */
function AristaChen({ id, sourceX, sourceY, targetX, targetY, label }: EdgeProps) {
  const [ruta] = getStraightPath({ sourceX, sourceY, targetX, targetY });
  const x = sourceX + (targetX - sourceX) * 0.25;
  const y = sourceY + (targetY - sourceY) * 0.25 - 12;
  return (
    <>
      <BaseEdge id={id} path={ruta} style={{ stroke: "var(--color-linea-2)", strokeWidth: 1.4 }} />
      {label ? (
        <EdgeLabelRenderer>
          <div style={{ position: "absolute", transform: `translate(-50%, -50%) translate(${x}px, ${y}px)` }} className="pointer-events-none font-mono text-[11px] text-tinta-2">
            {label}
          </div>
        </EdgeLabelRenderer>
      ) : null}
    </>
  );
}

const tiposNodo = { entidad: Entidad, relacion: Relacion, atributo: Atributo };
const tiposArista = { chen: AristaChen };

const nodosIniciales: Node<DatosNodo>[] = [
  { id: "socio", type: "entidad", position: { x: 80, y: 160 }, data: { nombre: "Socio" } },
  { id: "presta", type: "relacion", position: { x: 320, y: 158 }, data: { nombre: "Presta" } },
  { id: "libro", type: "entidad", position: { x: 560, y: 160 }, data: { nombre: "Libro" } },
  { id: "rut", type: "atributo", position: { x: 96, y: 260 }, data: { nombre: "RUT" } },
];

const aristasIniciales: Edge[] = [
  { id: "e1", source: "socio", target: "presta", type: "chen", label: "(0,N)" },
  { id: "e2", source: "presta", target: "libro", type: "chen", label: "(1,1)" },
  { id: "e3", source: "socio", sourceHandle: "abajo", target: "rut", type: "chen" },
];

export function Diagramador() {
  const [nodos, setNodos, onNodesChange] = useNodesState(nodosIniciales);
  const [aristas, setAristas, onEdgesChange] = useEdgesState(aristasIniciales);
  const conectar = useCallback((c: Connection) => setAristas((a) => addEdge({ ...c, type: "chen" }, a)), [setAristas]);
  void setNodos;

  return (
    <Pagina titulo="Diagramador" bajada="Prueba de concepto de React Flow con la notación de Chen. El diagramador completo llega en las iteraciones 2 y 3." ancho="completo">
      <div className="h-[600px] overflow-hidden rounded-lg border border-linea">
        <ReactFlow
          nodes={nodos}
          edges={aristas}
          onNodesChange={onNodesChange}
          onEdgesChange={onEdgesChange}
          onConnect={conectar}
          nodeTypes={tiposNodo}
          edgeTypes={tiposArista}
          fitView
          className="lienzo-der"
          proOptions={{ hideAttribution: true }}
        >
          <Background variant={BackgroundVariant.Dots} gap={20} size={1} color="var(--color-cuadricula)" />
          <Controls showInteractive={false} />
        </ReactFlow>
      </div>
    </Pagina>
  );
}
