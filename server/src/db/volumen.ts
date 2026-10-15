import bcrypt from "bcrypt";
import crypto from "node:crypto";
import path from "node:path";
import {
  DiagramaCoherente,
  Dificultad,
  type Arista,
  type ContenidoDiagrama,
  type ElementoCitado,
  type Nodo,
  type ObservacionIA,
  type ProveedorIA,
} from "@der/shared";
import { config } from "../config.js";
import { cifrar, contextoClave } from "../ia/cifrado.js";
import { calcularNiveles } from "../progresion/calculo.js";
import { VERSION_PROMPT } from "../retroalimentacion/prompt.js";
import { db } from "./conexion.js";
import { asegurarDocente } from "./semilla.js";

/*
 * `npm run db:volumen -w server`: llena una base vacía con el volumen de un
 * semestre real, para ver cómo se comporta la plataforma con datos de verdad:
 * 72 estudiantes en tres secciones y una ayudantía, 12 ejercicios publicados
 * con su referencia, rutas por nivel, soluciones en distintos grados de
 * avance, retroalimentaciones e intentos fallidos repartidos en las últimas
 * semanas, y diagramas de práctica libre.
 *
 * Es determinista (la misma semilla da los mismos datos) y escribe directo en
 * SQLite, con fechas en el pasado, porque la API fecha todo "ahora" y limita
 * los registros por IP. Las reglas que la API exige se respetan igual: los
 * diagramas pasan por DiagramaCoherente, las rutas no tienen huecos y los
 * desbloqueos salen de calcularNiveles. Nunca toca la base de desarrollo
 * (plataforma.db) ni una base que ya tenga estudiantes. Las claves de IA son
 * inventadas: sirven para que la vista de Acceso a IA tenga algo que mostrar,
 * no para llamar a un proveedor.
 */

const CONTRASENA_EJEMPLO = process.env.EJEMPLO_CONTRASENA ?? "Marfil-Arcilla-2026";

// ---------------------------------------------------------------------------
// Azar reproducible y fechas

function mulberry32(semilla: number) {
  return () => {
    semilla |= 0;
    semilla = (semilla + 0x6d2b79f5) | 0;
    let t = Math.imul(semilla ^ (semilla >>> 15), 1 | semilla);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const azar = mulberry32(2026);
const entre = (min: number, max: number) => min + azar() * (max - min);
const entero = (min: number, max: number) => Math.floor(entre(min, max + 1));
const uno = <T>(lista: readonly T[]): T => lista[Math.floor(azar() * lista.length)]!;
const probable = (p: number) => azar() < p;

const AHORA = Date.now();
const DIA = 24 * 60 * 60 * 1000;
/** Fecha en el formato de datetime('now') de SQLite (UTC). */
const sqlite = (ms: number) => new Date(Math.min(ms, AHORA - 60_000)).toISOString().slice(0, 19).replace("T", " ");
const haceDias = (dias: number) => AHORA - dias * DIA;
/** Una hora razonable del día (entre las 9 y las 23, hora de Chile aproximada). */
const enHorario = (ms: number) => {
  const d = new Date(ms);
  d.setUTCHours(entero(12, 26) % 24, entero(0, 59), entero(0, 59));
  return d.getTime();
};

// ---------------------------------------------------------------------------
// Ejercicios: una descripción compacta que se convierte en un diagrama de Chen

type Atributo = string | { nombre: string; sub: string[] };
interface Entidad {
  nombre: string;
  atributos: Atributo[];
  debil?: boolean;
}
interface Relacion {
  nombre: string;
  /** [entidad, cardinalidad, participación total, rol] */
  entre: [string, "1" | "N", boolean?, string?][];
  atributos?: Atributo[];
  identificadora?: boolean;
}
interface Ejercicio {
  titulo: string;
  dificultad: Dificultad | null;
  minimundo: string;
  entidades?: Entidad[];
  relaciones?: Relacion[];
  publicado: boolean;
}

/*
 * Prefijos de los atributos: * clave, ~ clave parcial, + multivaluado,
 * / derivado. Un objeto con `sub` es un atributo compuesto.
 */
const EJERCICIOS: Ejercicio[] = [
  {
    titulo: "Biblioteca universitaria",
    dificultad: "basico",
    publicado: true,
    minimundo:
      "Una biblioteca presta libros a sus socios. De cada socio se registra su RUT, su nombre y su correo; de cada libro, su ISBN, su título y su año de publicación. Un socio puede tener varios préstamos y un libro puede prestarse muchas veces; cada préstamo guarda la fecha en que se realizó.",
    entidades: [
      { nombre: "Socio", atributos: ["*rut", "nombre", "correo"] },
      { nombre: "Libro", atributos: ["*isbn", "título", "año"] },
    ],
    relaciones: [{ nombre: "Presta", entre: [["Socio", "N"], ["Libro", "N"]], atributos: ["fecha"] }],
  },
  {
    titulo: "Hotel boutique",
    dificultad: "basico",
    publicado: true,
    minimundo:
      "Un hotel registra a sus huéspedes por RUT, con su nombre, y sus habitaciones por número, con su tipo y su precio por noche. Cada reserva une a un huésped con una habitación y guarda la fecha de llegada y la de salida. Un huésped puede reservar varias habitaciones a lo largo del tiempo.",
    entidades: [
      { nombre: "Huésped", atributos: ["*rut", "nombre"] },
      { nombre: "Habitación", atributos: ["*número", "tipo", "precio"] },
    ],
    relaciones: [{ nombre: "Reserva", entre: [["Huésped", "N"], ["Habitación", "N"]], atributos: ["llegada", "salida"] }],
  },
  {
    titulo: "Tienda de discos",
    dificultad: "basico",
    publicado: true,
    minimundo:
      "Una tienda vende discos a sus clientes. Cada disco tiene un código, un título y un precio, y lo grabó un solo artista; un artista puede grabar muchos discos. De cada artista se guarda un identificador y su nombre artístico. De cada cliente se registra su RUT y su nombre, y de cada compra la fecha en que se hizo.",
    entidades: [
      { nombre: "Cliente", atributos: ["*rut", "nombre"] },
      { nombre: "Disco", atributos: ["*código", "título", "precio"] },
      { nombre: "Artista", atributos: ["*id", "nombre artístico"] },
    ],
    relaciones: [
      { nombre: "Compra", entre: [["Cliente", "N"], ["Disco", "N"]], atributos: ["fecha"] },
      { nombre: "Graba", entre: [["Artista", "1"], ["Disco", "N", true]] },
    ],
  },
  {
    titulo: "Club deportivo",
    dificultad: "basico",
    publicado: true,
    minimundo:
      "Un club deportivo registra a sus socios con su RUT, su nombre y uno o más teléfonos. El club ofrece disciplinas, cada una con un código y un nombre. Un socio puede inscribirse en varias disciplinas y se guarda la fecha de inscripción. Cada disciplina está a cargo de un entrenador, que puede dirigir varias; del entrenador se guarda su RUT y su nombre.",
    entidades: [
      { nombre: "Socio", atributos: ["*rut", "nombre", "+teléfono"] },
      { nombre: "Disciplina", atributos: ["*código", "nombre"] },
      { nombre: "Entrenador", atributos: ["*rut", "nombre"] },
    ],
    relaciones: [
      { nombre: "Inscribe", entre: [["Socio", "N"], ["Disciplina", "N"]], atributos: ["fecha"] },
      { nombre: "Dirige", entre: [["Entrenador", "1"], ["Disciplina", "N", true]] },
    ],
  },
  {
    titulo: "Cine de barrio",
    dificultad: "basico",
    publicado: true,
    minimundo:
      "Un cine exhibe películas en sus salas. De cada película se conoce un código, su título y su duración; de cada sala, su número y su capacidad. Una película se exhibe en distintas salas y en una sala se exhiben muchas películas; de cada exhibición se registra la fecha y la hora.",
    entidades: [
      { nombre: "Película", atributos: ["*código", "título", "duración"] },
      { nombre: "Sala", atributos: ["*número", "capacidad"] },
    ],
    relaciones: [{ nombre: "Exhibe", entre: [["Película", "N"], ["Sala", "N"]], atributos: ["fecha", "hora"] }],
  },
  {
    titulo: "Clínica veterinaria",
    dificultad: "intermedio",
    publicado: true,
    minimundo:
      "Una clínica atiende mascotas. Cada mascota tiene un número de chip, un nombre, una especie y una fecha de nacimiento, de la que se calcula su edad, y pertenece a un solo dueño; un dueño puede tener varias mascotas. Del dueño se registra su RUT, su nombre y su dirección (calle, número y comuna). Los veterinarios, con RUT y nombre, atienden mascotas; de cada atención se guarda la fecha y el diagnóstico.",
    entidades: [
      { nombre: "Dueño", atributos: ["*rut", "nombre", { nombre: "dirección", sub: ["calle", "número", "comuna"] }] },
      { nombre: "Mascota", atributos: ["*chip", "nombre", "especie", "nacimiento", "/edad"] },
      { nombre: "Veterinario", atributos: ["*rut", "nombre"] },
    ],
    relaciones: [
      { nombre: "Pertenece", entre: [["Dueño", "1"], ["Mascota", "N", true]] },
      { nombre: "Atiende", entre: [["Veterinario", "N"], ["Mascota", "N"]], atributos: ["fecha", "diagnóstico"] },
    ],
  },
  {
    titulo: "Registro académico",
    dificultad: "intermedio",
    publicado: true,
    minimundo:
      "Una universidad registra a sus estudiantes por matrícula, con su nombre y uno o más correos. Las asignaturas tienen un código, un nombre y sus créditos, y cada una la dicta un solo profesor, que puede dictar varias. Del profesor se guarda su RUT y su nombre. Un estudiante inscribe asignaturas cada semestre y al cerrar el semestre recibe una nota final en cada una.",
    entidades: [
      { nombre: "Estudiante", atributos: ["*matrícula", "nombre", "+correo"] },
      { nombre: "Asignatura", atributos: ["*código", "nombre", "créditos"] },
      { nombre: "Profesor", atributos: ["*rut", "nombre"] },
    ],
    relaciones: [
      { nombre: "Inscribe", entre: [["Estudiante", "N"], ["Asignatura", "N"]], atributos: ["semestre", "nota"] },
      { nombre: "Dicta", entre: [["Profesor", "1"], ["Asignatura", "N", true]] },
    ],
  },
  {
    titulo: "Taller mecánico",
    dificultad: "intermedio",
    publicado: true,
    minimundo:
      "Un taller repara vehículos de sus clientes. De cada cliente se registra su RUT, su nombre y su teléfono, y de cada vehículo su patente, marca y modelo; un vehículo pertenece a un solo cliente. Los mecánicos, con RUT y nombre, hacen reparaciones a los vehículos: cada reparación guarda la fecha, una descripción y su costo. En una reparación puede participar más de un mecánico.",
    entidades: [
      { nombre: "Cliente", atributos: ["*rut", "nombre", "teléfono"] },
      { nombre: "Vehículo", atributos: ["*patente", "marca", "modelo"] },
      { nombre: "Mecánico", atributos: ["*rut", "nombre"] },
    ],
    relaciones: [
      { nombre: "Posee", entre: [["Cliente", "1"], ["Vehículo", "N", true]] },
      { nombre: "Repara", entre: [["Mecánico", "N"], ["Vehículo", "N"]], atributos: ["fecha", "descripción", "costo"] },
    ],
  },
  {
    titulo: "Red de buses interurbanos",
    dificultad: "intermedio",
    publicado: true,
    minimundo:
      "Una empresa de buses tiene rutas, cada una con un código, una ciudad de origen y una de destino. Cada bus, identificado por su patente y con una capacidad, cubre una sola ruta, y una ruta la cubren varios buses. Los conductores, con RUT y nombre, se asignan a los buses por turnos: se guarda la fecha de cada asignación.",
    entidades: [
      { nombre: "Ruta", atributos: ["*código", "origen", "destino"] },
      { nombre: "Bus", atributos: ["*patente", "capacidad"] },
      { nombre: "Conductor", atributos: ["*rut", "nombre"] },
    ],
    relaciones: [
      { nombre: "Cubre", entre: [["Bus", "N", true], ["Ruta", "1"]] },
      { nombre: "Asigna", entre: [["Conductor", "N"], ["Bus", "N"]], atributos: ["fecha"] },
    ],
  },
  {
    titulo: "Hospital regional",
    dificultad: "avanzado",
    publicado: true,
    minimundo:
      "Un hospital organiza sus camas por sala. Cada sala tiene un número y un piso; cada cama se identifica por su número dentro de la sala, así que dos salas pueden tener una cama con el mismo número. Los pacientes, con RUT, nombre y fecha de nacimiento (de la que se calcula la edad), ocupan una cama desde una fecha de ingreso. Los médicos, con RUT, nombre y una o más especialidades, atienden a varios pacientes.",
    entidades: [
      { nombre: "Sala", atributos: ["*número", "piso"] },
      { nombre: "Cama", atributos: ["~número"], debil: true },
      { nombre: "Paciente", atributos: ["*rut", "nombre", "nacimiento", "/edad"] },
      { nombre: "Médico", atributos: ["*rut", "nombre", "+especialidad"] },
    ],
    relaciones: [
      { nombre: "Contiene", entre: [["Sala", "1"], ["Cama", "N", true]], identificadora: true },
      { nombre: "Ocupa", entre: [["Paciente", "N"], ["Cama", "1"]], atributos: ["ingreso"] },
      { nombre: "Atiende", entre: [["Médico", "N"], ["Paciente", "N"]] },
    ],
  },
  {
    titulo: "Aerolínea regional",
    dificultad: "avanzado",
    publicado: true,
    minimundo:
      "Una aerolínea opera vuelos con sus aviones. Cada avión tiene una matrícula y un modelo, y sus asientos se identifican por un número dentro del avión, con su clase. Cada vuelo tiene un código y una fecha, y lo opera un solo avión. Los pasajeros, con pasaporte y nombre, reservan vuelos; en cada reserva se asigna un asiento y se guarda el precio pagado.",
    entidades: [
      { nombre: "Avión", atributos: ["*matrícula", "modelo"] },
      { nombre: "Asiento", atributos: ["~número", "clase"], debil: true },
      { nombre: "Vuelo", atributos: ["*código", "fecha"] },
      { nombre: "Pasajero", atributos: ["*pasaporte", "nombre"] },
    ],
    relaciones: [
      { nombre: "Tiene", entre: [["Avión", "1"], ["Asiento", "N", true]], identificadora: true },
      { nombre: "Opera", entre: [["Avión", "1"], ["Vuelo", "N", true]] },
      { nombre: "Reserva", entre: [["Pasajero", "N"], ["Vuelo", "N"]], atributos: ["precio"] },
    ],
  },
  {
    titulo: "Empresa consultora",
    dificultad: "avanzado",
    publicado: true,
    minimundo:
      "Una consultora registra a sus empleados con RUT, nombre y sueldo. Cada empleado trabaja en un solo departamento (código y nombre) y algunos supervisan a otros empleados: un supervisor tiene a cargo a varios, y cada empleado tiene a lo más un supervisor. Los empleados participan en proyectos (código y nombre) y se registran las horas que dedica cada uno. De los familiares que dependen de un empleado se guarda el nombre y el parentesco; dos empleados pueden tener familiares con el mismo nombre.",
    entidades: [
      { nombre: "Empleado", atributos: ["*rut", "nombre", "sueldo"] },
      { nombre: "Departamento", atributos: ["*código", "nombre"] },
      { nombre: "Proyecto", atributos: ["*código", "nombre"] },
      { nombre: "Familiar", atributos: ["~nombre", "parentesco"], debil: true },
    ],
    relaciones: [
      { nombre: "Trabaja", entre: [["Empleado", "N", true], ["Departamento", "1"]] },
      { nombre: "Supervisa", entre: [["Empleado", "1", false, "supervisor"], ["Empleado", "N", false, "supervisado"]] },
      { nombre: "Participa", entre: [["Empleado", "N"], ["Proyecto", "N"]], atributos: ["horas"] },
      { nombre: "Depende", entre: [["Empleado", "1"], ["Familiar", "N", true]], identificadora: true },
    ],
  },
  {
    titulo: "Agencia de viajes",
    dificultad: "intermedio",
    publicado: false,
    minimundo: "Una agencia vende paquetes turísticos que incluyen vuelos y alojamiento. Cada cliente puede comprar varios paquetes…",
  },
  { titulo: "Inventario de bodega", dificultad: null, publicado: false, minimundo: "" },
  {
    titulo: "Campeonato escolar",
    dificultad: "basico",
    publicado: false,
    minimundo: "Un campeonato reúne equipos de distintos colegios. De cada equipo se registra su nombre y su colegio, y de cada partido la fecha y el resultado.",
    entidades: [
      { nombre: "Equipo", atributos: ["*nombre", "colegio"] },
      { nombre: "Partido", atributos: ["*número", "fecha", "resultado"] },
    ],
    relaciones: [{ nombre: "Juega", entre: [["Equipo", "N"], ["Partido", "N"]] }],
  },
];

const slug = (texto: string) =>
  texto
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/(^-|-$)/g, "");

/** Convierte la descripción en un diagrama de Chen, con las figuras repartidas en una grilla. */
function construir(e: Ejercicio): ContenidoDiagrama {
  const nodos: Nodo[] = [];
  const aristas: Arista[] = [];
  const pos = new Map<string, { x: number; y: number }>();
  const entidades = e.entidades ?? [];
  const columnas = Math.min(entidades.length, 3);
  entidades.forEach((ent, i) => {
    const id = `e-${slug(ent.nombre)}`;
    const p = { x: 200 + (i % columnas) * 460, y: 200 + Math.floor(i / columnas) * 420 };
    pos.set(ent.nombre, p);
    nodos.push({ id, tipo: "entidad", nombre: ent.nombre, ...p, debil: !!ent.debil });
  });

  function atributos(duenioId: string, centro: { x: number; y: number }, lista: Atributo[], arriba: boolean) {
    lista.forEach((a, i) => {
      const angulo = (arriba ? Math.PI : 0) + ((i + 1) / (lista.length + 1)) * Math.PI;
      const x = Math.round(centro.x + Math.cos(angulo) * 150);
      const y = Math.round(centro.y - Math.abs(Math.sin(angulo)) * (arriba ? 120 : -110));
      const texto = typeof a === "string" ? a : a.nombre;
      const nombre = texto.replace(/^[*~+/]/, "");
      const id = `a-${duenioId.slice(2)}-${slug(nombre)}`;
      nodos.push({
        id,
        tipo: "atributo",
        nombre,
        x,
        y,
        clave: texto.startsWith("*") ? "clave" : texto.startsWith("~") ? "parcial" : "ninguna",
        multivaluado: texto.startsWith("+"),
        derivado: texto.startsWith("/"),
        compuesto: typeof a !== "string",
      });
      aristas.push({ id: `p-${id}`, tipo: "pertenencia", duenio: duenioId, atributo: id });
      if (typeof a !== "string") atributos(id, { x, y }, a.sub, arriba);
    });
  }
  entidades.forEach((ent) => atributos(`e-${slug(ent.nombre)}`, pos.get(ent.nombre)!, ent.atributos, true));

  (e.relaciones ?? []).forEach((r, i) => {
    const id = `r-${slug(r.nombre)}`;
    const extremos = r.entre.map(([nombre]) => pos.get(nombre)!);
    const recursiva = new Set(r.entre.map(([n]) => n)).size === 1;
    const p = recursiva
      ? { x: extremos[0]!.x + 230, y: extremos[0]!.y + 150 }
      : { x: Math.round(extremos.reduce((s, q) => s + q.x, 0) / extremos.length), y: Math.round(extremos.reduce((s, q) => s + q.y, 0) / extremos.length) + (i % 2 ? 60 : 0) };
    nodos.push({ id, tipo: "relacion", nombre: r.nombre, ...p, identificadora: !!r.identificadora });
    r.entre.forEach(([entidad, cardinalidad, total, rol], j) =>
      aristas.push({
        id: `q-${slug(r.nombre)}-${j}`,
        tipo: "participacion",
        relacion: id,
        entidad: `e-${slug(entidad)}`,
        participacion: total ? "total" : "parcial",
        cardinalidad,
        ...(rol ? { rol } : {}),
      }),
    );
    if (r.atributos) atributos(id, p, r.atributos, false);
  });
  return DiagramaCoherente.parse({ version: 1, nodos, aristas });
}

// ---------------------------------------------------------------------------
// Soluciones: la referencia con los errores típicos de un estudiante

const SINONIMOS: Record<string, string[]> = {
  Socio: ["Usuario", "Lector"],
  Libro: ["Ejemplar"],
  Huésped: ["Cliente", "Pasajero"],
  Cliente: ["Comprador", "Usuario"],
  Estudiante: ["Alumno"],
  Profesor: ["Docente"],
  Película: ["Film"],
  Mecánico: ["Técnico"],
  Médico: ["Doctor"],
  Empleado: ["Trabajador"],
  Pasajero: ["Viajero"],
  Dueño: ["Propietario"],
};

/** Copia de la referencia con algunos errores: cuantos más, menor la calidad (0 a 1). */
function solucionDesde(referencia: ContenidoDiagrama, calidad: number, parcial: number): ContenidoDiagrama {
  let nodos = referencia.nodos.map((n) => ({ ...n, x: n.x + entero(-25, 25), y: n.y + entero(-25, 25) }));
  let aristas = referencia.aristas.map((a) => ({ ...a }));
  const errores = Math.round((1 - calidad) * 4 + entre(0, 1));
  for (let i = 0; i < errores; i++) {
    const tipo = entero(0, 4);
    if (tipo === 0) {
      // Un atributo que no está: lo olvidó.
      const candidatos = nodos.filter((n) => n.tipo === "atributo" && n.clave === "ninguna" && !aristas.some((a) => a.tipo === "pertenencia" && a.duenio === n.id));
      const quitado = candidatos.length ? uno(candidatos) : null;
      if (quitado) {
        nodos = nodos.filter((n) => n.id !== quitado.id);
        aristas = aristas.filter((a) => !(a.tipo === "pertenencia" && a.atributo === quitado.id));
      }
    } else if (tipo === 1) {
      // Clave equivocada: subraya otro atributo de la misma entidad.
      const clave = nodos.find((n) => n.tipo === "atributo" && n.clave === "clave");
      const duenio = clave && aristas.find((a): a is Extract<Arista, { tipo: "pertenencia" }> => a.tipo === "pertenencia" && a.atributo === clave.id);
      const otro = duenio && nodos.find((n) => n.tipo === "atributo" && n.id !== clave.id && aristas.some((a) => a.tipo === "pertenencia" && a.duenio === duenio.duenio && a.atributo === n.id));
      if (clave && otro && clave.tipo === "atributo" && otro.tipo === "atributo") {
        clave.clave = "ninguna";
        otro.clave = "clave";
      }
    } else if (tipo === 2) {
      // Cardinalidad invertida.
      const p = uno(aristas.filter((a) => a.tipo === "participacion"));
      if (p?.tipo === "participacion") p.cardinalidad = p.cardinalidad === "1" ? "N" : "1";
    } else if (tipo === 3) {
      // Participación total olvidada.
      const p = aristas.find((a) => a.tipo === "participacion" && a.participacion === "total");
      if (p?.tipo === "participacion") p.participacion = "parcial";
    } else {
      // Un sinónimo válido, que no debería contar como error.
      const e = nodos.find((n) => n.tipo === "entidad" && SINONIMOS[n.nombre]);
      if (e) e.nombre = uno(SINONIMOS[e.nombre]!);
    }
  }
  if (parcial < 1) {
    // Una solución en curso: el estudiante dibujó solo parte del diagrama.
    const entidades = nodos.filter((n) => n.tipo === "entidad");
    const quedan = new Set(entidades.slice(0, Math.max(1, Math.round(entidades.length * parcial))).map((n) => n.id));
    const relaciones = new Set(
      nodos.filter((n) => n.tipo === "relacion" && aristas.every((a) => a.tipo !== "participacion" || a.relacion !== n.id || quedan.has(a.entidad))).map((n) => n.id),
    );
    if (parcial < 0.5) relaciones.clear();
    const visibles = new Set([...quedan, ...relaciones]);
    // Los atributos siguen a su dueño, también los subatributos de un compuesto.
    let cambio = true;
    while (cambio) {
      cambio = false;
      for (const a of aristas) {
        if (a.tipo === "pertenencia" && visibles.has(a.duenio) && !visibles.has(a.atributo)) {
          visibles.add(a.atributo);
          cambio = true;
        }
      }
    }
    nodos = nodos.filter((n) => visibles.has(n.id));
    aristas = aristas.filter((a) => (a.tipo === "participacion" ? visibles.has(a.relacion) && visibles.has(a.entidad) : visibles.has(a.duenio) && visibles.has(a.atributo)));
  }
  return DiagramaCoherente.parse({ version: 1, nodos, aristas });
}

// ---------------------------------------------------------------------------
// Retroalimentaciones simuladas, con el formato que guarda el servidor

function citado(d: ContenidoDiagrama, id: string): ElementoCitado | null {
  const n = d.nodos.find((x) => x.id === id);
  if (n) return { id: n.id, nombre: n.nombre, tipo: n.tipo };
  const a = d.aristas.find((x) => x.id === id);
  if (a?.tipo !== "participacion") return null;
  const nombre = (x: string) => d.nodos.find((n) => n.id === x)?.nombre ?? "";
  return { id: a.id, nombre: `${nombre(a.entidad)} – ${nombre(a.relacion)}`, tipo: "participacion" };
}

function observaciones(d: ContenidoDiagrama): ObservacionIA[] {
  const entidades = d.nodos.filter((n) => n.tipo === "entidad");
  const relaciones = d.nodos.filter((n) => n.tipo === "relacion");
  const atributos = d.nodos.filter((n) => n.tipo === "atributo");
  const participaciones = d.aristas.filter((a) => a.tipo === "participacion");
  const lista: ObservacionIA[] = [];
  const e = uno(entidades);
  if (e) lista.push({ tipo: "acierto", aspecto: "entidad", pista: `«${e.nombre}» representa bien a uno de los actores del minimundo.`, elementos: [citado(d, e.id)!] });
  const p = uno(participaciones);
  if (p?.tipo === "participacion" && probable(0.7)) {
    const c = citado(d, p.id)!;
    lista.push({ tipo: "revisar", aspecto: "cardinalidad", pista: `Relee el enunciado: ¿con cuántos elementos del otro lado se asocia cada uno en ${c.nombre}?`, elementos: [c] });
  }
  const sinClave = entidades.find((x) => !d.aristas.some((a) => a.tipo === "pertenencia" && a.duenio === x.id && d.nodos.some((n) => n.id === a.atributo && n.tipo === "atributo" && n.clave !== "ninguna")));
  const conClave = uno(entidades);
  if (probable(0.6) && (sinClave ?? conClave)) {
    const x = (sinClave ?? conClave)!;
    lista.push({ tipo: "falta", aspecto: "clave", pista: `¿Qué dato distingue a cada «${x.nombre}» de todos los demás según el minimundo?`, elementos: [citado(d, x.id)!] });
  }
  const r = uno(relaciones);
  if (r && probable(0.5)) lista.push({ tipo: "revisar", aspecto: "relacion", pista: `¿Dónde guardarías la fecha de cada «${r.nombre}»: en una entidad o en la relación?`, elementos: [citado(d, r.id)!] });
  const a = uno(atributos);
  if (a && probable(0.3)) lista.push({ tipo: "sobra", aspecto: "atributo", pista: `¿«${a.nombre}» aparece en el minimundo, o se puede obtener de otro dato?`, elementos: [citado(d, a.id)!] });
  return lista;
}

const RESUMENES = [
  "Vas bien encaminada: las entidades principales están. Revisa con calma las claves y las cardinalidades.",
  "Tu diagrama recoge buena parte del minimundo. Vale la pena releer cómo se relacionan los conceptos entre sí.",
  "Buen avance. Hay algunos detalles de la notación y de las cardinalidades que conviene repasar.",
  "La estructura general es razonable. Fíjate en qué dato identifica a cada entidad y en dónde van los atributos de las relaciones.",
  "Lograste modelar los actores del enunciado. Antes de darlo por terminado, revisa las restricciones de participación.",
];

const MODELOS: { proveedor: ProveedorIA; modelo: string; prefijo: string }[] = [
  { proveedor: "openrouter", modelo: "meta-llama/llama-3.3-70b-instruct:free", prefijo: "sk-or-v1-" },
  { proveedor: "gemini", modelo: "gemini-2.5-flash", prefijo: "AIza" },
  { proveedor: "openrouter", modelo: "google/gemma-3-27b-it:free", prefijo: "sk-or-v1-" },
];

const FALLOS = ["cuota-agotada", "tiempo-agotado", "proveedor-no-disponible", "respuesta-invalida", "limite-local"];

// ---------------------------------------------------------------------------
// Estudiantes y grupos

const NOMBRES = [
  "Camila", "Matías", "Valentina", "Benjamín", "Martina", "Vicente", "Josefa", "Tomás", "Isidora", "Agustín", "Florencia", "Cristóbal",
  "Antonia", "Joaquín", "Catalina", "Diego", "Fernanda", "Sebastián", "Javiera", "Felipe", "Constanza", "Ignacio", "Francisca", "Nicolás",
  "Trinidad", "Maximiliano", "Amanda", "Lucas", "Emilia", "Gabriel", "Sofía", "Bastián", "Paula", "Martín", "Daniela", "Alonso",
];
const APELLIDOS = [
  "González", "Muñoz", "Rojas", "Díaz", "Pérez", "Soto", "Contreras", "Silva", "Martínez", "Sepúlveda", "Morales", "Rodríguez", "López",
  "Fuentes", "Hernández", "Torres", "Araya", "Flores", "Espinoza", "Valenzuela", "Castillo", "Tapia", "Reyes", "Gutiérrez", "Castro",
  "Pizarro", "Álvarez", "Vásquez", "Sánchez", "Fernández", "Ramírez", "Carrasco", "Gómez", "Cortés", "Herrera", "Núñez",
];

/** Cómo trabaja cada estudiante: cuántos ejercicios intenta, qué tan bien y cuánto usa la retroalimentación. */
const PERFILES = [
  { nombre: "adelantado", peso: 0.18, intentos: [8, 12], calidad: [0.75, 1], retro: [1, 3], abandona: 0.05 },
  { nombre: "regular", peso: 0.45, intentos: [4, 7], calidad: [0.5, 0.85], retro: [0, 3], abandona: 0.15 },
  { nombre: "atrasado", peso: 0.27, intentos: [1, 3], calidad: [0.3, 0.7], retro: [0, 2], abandona: 0.35 },
  { nombre: "inactivo", peso: 0.1, intentos: [0, 1], calidad: [0.2, 0.5], retro: [0, 1], abandona: 0.6 },
] as const;

function perfilAlAzar() {
  let r = azar();
  for (const p of PERFILES) if ((r -= p.peso) <= 0) return p;
  return PERFILES[1];
}

const GRUPOS: { nombre: string; descripcion: string; integrantes: [number, number]; ruta: string[] }[] = [
  {
    nombre: "Bases de Datos · Sección 1",
    descripcion: "Segundo semestre de 2026, lunes y miércoles.",
    integrantes: [0, 36],
    ruta: ["Biblioteca universitaria", "Hotel boutique", "Tienda de discos", "Club deportivo", "Clínica veterinaria", "Registro académico", "Taller mecánico", "Hospital regional", "Empresa consultora"],
  },
  {
    nombre: "Bases de Datos · Sección 2",
    descripcion: "Segundo semestre de 2026, martes y jueves.",
    integrantes: [36, 72],
    ruta: ["Biblioteca universitaria", "Cine de barrio", "Club deportivo", "Clínica veterinaria", "Red de buses interurbanos", "Taller mecánico", "Aerolínea regional", "Hospital regional"],
  },
  {
    nombre: "Ayudantía de modelamiento",
    descripcion: "Refuerzo para quienes van atrasados en la ruta.",
    integrantes: [-1, -1],
    ruta: ["Hotel boutique", "Cine de barrio", "Registro académico", "Red de buses interurbanos"],
  },
  { nombre: "Taller de nivelación", descripcion: "Grupo nuevo: la ruta todavía no tiene ejercicios.", integrantes: [-1, -1], ruta: [] },
];

// ---------------------------------------------------------------------------

function poblar(): void {
  const base = db();
  if ((base.prepare("SELECT COUNT(*) AS n FROM usuario WHERE rol = 'estudiante'").get() as { n: number }).n > 0) {
    console.log("La base ya tiene estudiantes: no se agregan datos de volumen.");
    return;
  }
  asegurarDocente(base);
  const hash = bcrypt.hashSync(CONTRASENA_EJEMPLO, 10);
  const inicioSemestre = haceDias(62);

  const insertar = {
    usuario: base.prepare("INSERT INTO usuario (nombre, correo, contrasena_hash, rol, estado, creado_en, desactivado_en) VALUES (?, ?, ?, 'estudiante', ?, ?, ?)"),
    acceso: base.prepare(
      "UPDATE usuario SET ia_proveedor = ?, ia_modelo = ?, ia_clave_cifrada = ?, ia_clave_sufijo = ?, ia_verificado_en = ?, ia_actualizado_en = ? WHERE id = ?",
    ),
    ejercicio: base.prepare("INSERT INTO ejercicio (titulo, minimundo, dificultad, referencia_json, estado, creado_en, actualizado_en) VALUES (?, ?, ?, ?, ?, ?, ?)"),
    grupo: base.prepare("INSERT INTO grupo (nombre, descripcion, creado_en) VALUES (?, ?, ?)"),
    pertenencia: base.prepare("INSERT INTO pertenencia (grupo_id, usuario_id, agregado_en) VALUES (?, ?, ?)"),
    ruta: base.prepare("INSERT INTO grupo_ejercicio (grupo_id, ejercicio_id, nivel, orden) VALUES (?, ?, ?, ?)"),
    desbloqueo: base.prepare("INSERT OR IGNORE INTO nivel_desbloqueado (grupo_id, usuario_id, nivel, desbloqueado_en) VALUES (?, ?, ?, ?)"),
    diagrama: base.prepare(
      "INSERT INTO diagrama (usuario_id, ejercicio_id, titulo, enunciado, contenido_json, terminado_en, creado_en, actualizado_en) VALUES (?, ?, ?, ?, ?, ?, ?, ?)",
    ),
    retro: base.prepare(
      `INSERT INTO retroalimentacion (diagrama_id, instantanea_json, texto, proveedor, modelo, contenido_json, modelo_respuesta, version_prompt,
         huella_ejercicio, duracion_ms, tokens_entrada, tokens_salida, cortada, descartadas, creado_en)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    ),
    intento: base.prepare(
      "INSERT INTO retroalimentacion_intento (diagrama_id, proveedor, modelo, codigo, version_prompt, duracion_ms, creado_en) VALUES (?, ?, ?, ?, ?, ?, ?)",
    ),
  };

  base.transaction(() => {
    // Ejercicios.
    const ejercicios = new Map<string, { id: number; nivel: Dificultad; referencia: ContenidoDiagrama; huella: string }>();
    for (const e of EJERCICIOS) {
      const referencia = e.entidades ? construir(e) : null;
      const creado = enHorario(inicioSemestre - entero(5, 20) * DIA);
      const id = Number(
        insertar.ejercicio.run(
          e.titulo,
          e.minimundo,
          e.dificultad,
          referencia ? JSON.stringify(referencia) : null,
          e.publicado ? "publicado" : "borrador",
          sqlite(creado),
          sqlite(e.publicado ? creado + entero(1, 4) * DIA : haceDias(entero(1, 10))),
        ).lastInsertRowid,
      );
      if (e.publicado && referencia && e.dificultad) {
        const huella = crypto.createHash("sha256").update(`${e.minimundo}\n${JSON.stringify(referencia)}`).digest("hex");
        ejercicios.set(e.titulo, { id, nivel: e.dificultad, referencia, huella });
      }
    }

    // Estudiantes: 72, tres desactivados. Los nombres se combinan sin repetirse.
    const estudiantes: { id: number; nombre: string; perfil: (typeof PERFILES)[number]; activo: boolean; desde: number }[] = [];
    for (let i = 0; i < 72; i++) {
      // Desde el estudiante 37 los apellidos se corren, para que ningún nombre se repita.
      const vuelta = Math.floor(i / NOMBRES.length) * 13;
      const nombre = `${NOMBRES[i % NOMBRES.length]} ${APELLIDOS[(i * 7 + vuelta) % APELLIDOS.length]} ${APELLIDOS[(i * 11 + 5 + vuelta) % APELLIDOS.length]}`;
      const correo = `${slug(nombre.split(" ")[0]!)}.${slug(nombre.split(" ")[1]!)}${i + 1}@alumnos.local.test`;
      const desde = enHorario(inicioSemestre + entre(-3, 10) * DIA);
      const activo = ![17, 44, 63].includes(i);
      const id = Number(
        insertar.usuario.run(nombre, correo, hash, activo ? "activa" : "desactivada", sqlite(desde), activo ? null : sqlite(haceDias(entero(3, 20)))).lastInsertRowid,
      );
      estudiantes.push({ id, nombre, perfil: perfilAlAzar(), activo, desde });
    }

    // Grupos. La ayudantía reúne a los más atrasados de ambas secciones; el taller, a unos pocos sin ruta.
    const atrasados = estudiantes.filter((e) => e.activo && (e.perfil.nombre === "atrasado" || e.perfil.nombre === "inactivo")).slice(0, 14);
    const taller = estudiantes.filter((e) => e.activo).slice(5, 11);
    const gruposCreados: { id: number; ruta: number[]; integrantes: typeof estudiantes; creado: number }[] = [];
    GRUPOS.forEach((g, i) => {
      const creado = enHorario(inicioSemestre - (3 - i) * DIA + (i >= 2 ? 25 * DIA : 0));
      const id = Number(insertar.grupo.run(g.nombre, g.descripcion, sqlite(creado)).lastInsertRowid);
      const integrantes = i === 2 ? atrasados : i === 3 ? taller : estudiantes.slice(g.integrantes[0], g.integrantes[1]).filter((e) => e.activo);
      for (const e of integrantes) insertar.pertenencia.run(id, e.id, sqlite(Math.max(creado, e.desde) + entre(0, 2) * DIA));
      // El orden de la ruta es el de la lista dentro de cada nivel.
      const ruta = g.ruta.map((t) => ejercicios.get(t)!);
      const orden = new Map<Dificultad, number>();
      for (const e of ruta) {
        insertar.ruta.run(id, e.id, e.nivel, orden.get(e.nivel) ?? 0);
        orden.set(e.nivel, (orden.get(e.nivel) ?? 0) + 1);
      }
      gruposCreados.push({ id, ruta: ruta.map((e) => e.id), integrantes, creado });
    });

    // Acceso a IA: la mayoría de los activos lo configuró; la clave es inventada.
    for (const e of estudiantes) {
      if (!e.activo || e.perfil.nombre === "inactivo" || probable(0.15)) continue;
      const m = uno(MODELOS);
      const clave = `${m.prefijo}${crypto.randomBytes(20).toString("hex")}`;
      const cuando = sqlite(e.desde + entre(1, 12) * DIA);
      insertar.acceso.run(m.proveedor, m.modelo, cifrar(clave, contextoClave(e.id, m.proveedor)), clave.slice(-4), cuando, cuando, e.id);
    }

    // Avance: cada estudiante recorre sus rutas a su ritmo, desbloqueando niveles con la misma regla que la plataforma.
    const porId = new Map([...ejercicios.values()].map((e) => [e.id, e]));
    let soluciones = 0;
    let retroalimentaciones = 0;
    for (const est of estudiantes) {
      if (!est.activo) continue;
      const completados = new Map<number, number>();
      /** Soluciones que quedaron en curso, por ejercicio: otro grupo puede llevar de nuevo a ellas. */
      const enCurso = new Map<number, number>();
      let presupuesto = entero(est.perfil.intentos[0], est.perfil.intentos[1]);
      let reloj = est.desde + entre(2, 6) * DIA;
      // El ritmo reparte sus intentos hasta hoy, para que haya actividad reciente.
      const ritmo = (AHORA - reloj) / (presupuesto + 1);
      const acceso = base.prepare("SELECT ia_proveedor, ia_modelo FROM usuario WHERE id = ?").get(est.id) as { ia_proveedor: string | null; ia_modelo: string | null };
      for (const g of gruposCreados.filter((x) => x.integrantes.includes(est))) {
        reloj = Math.max(reloj, g.creado + DIA);
        // La ayudantía suma intentos a quienes la integran: para eso existe.
        if (g === gruposCreados[2]) presupuesto += entero(1, 3);
        const registrados = new Map<Dificultad, number>();
        while (presupuesto > 0) {
          const { niveles, nuevos } = calcularNiveles(
            g.ruta.map((id) => ({ id, nivel: porId.get(id)!.nivel, completado: completados.has(id) })),
            new Set(registrados.keys()),
          );
          for (const nivel of nuevos) {
            const cuando = Math.max(reloj, g.creado);
            registrados.set(nivel, cuando);
            insertar.desbloqueo.run(g.id, est.id, nivel, sqlite(cuando));
          }
          const siguiente = niveles.filter((n) => n.desbloqueado).flatMap((n) => n.ejercicios).find((e) => !e.completado);
          if (!siguiente) break;
          const ej = porId.get(siguiente.id)!;
          presupuesto--;
          const pendiente = enCurso.get(ej.id);
          if (pendiente !== undefined) {
            // La retoma desde este grupo: la termina o vuelve a dejarla.
            if (probable(est.perfil.abandona) || reloj > AHORA - DIA / 4) break;
            const fin = enHorario(reloj);
            const contenido = solucionDesde(ej.referencia, entre(est.perfil.calidad[0], est.perfil.calidad[1]), 1);
            base.prepare("UPDATE diagrama SET contenido_json = ?, terminado_en = ?, actualizado_en = ? WHERE id = ?").run(JSON.stringify(contenido), sqlite(fin), sqlite(fin), pendiente);
            enCurso.delete(ej.id);
            completados.set(ej.id, fin);
            reloj = fin + ritmo * entre(0.4, 1.1);
            continue;
          }
          const abierto = enHorario(reloj);
          const calidad = entre(est.perfil.calidad[0], est.perfil.calidad[1]);
          if (abierto > AHORA - DIA / 4) break;
          const calculado = probable(est.perfil.abandona) ? null : abierto + entre(0.2, 4) * DIA;
          // Lo que terminaría en el futuro queda en curso.
          const terminado = calculado !== null && calculado < AHORA - DIA / 6 ? calculado : null;
          const termina = terminado !== null;
          const contenido = solucionDesde(ej.referencia, calidad, termina ? 1 : uno([0.3, 0.6, 0.9]));
          const fin = terminado ?? Math.min(abierto + entre(0.1, 3) * DIA, AHORA - DIA / 6);
          const diagramaId = Number(
            insertar.diagrama.run(est.id, ej.id, null, null, JSON.stringify(contenido), terminado ? sqlite(terminado) : null, sqlite(abierto), sqlite(fin)).lastInsertRowid,
          );
          soluciones++;
          // Retroalimentaciones entre que lo abrió y su último guardado.
          const pedidas = acceso.ia_proveedor ? entero(est.perfil.retro[0], est.perfil.retro[1]) : 0;
          for (let k = 0; k < pedidas; k++) {
            const cuando = sqlite(abierto + ((k + 1) / (pedidas + 1)) * (fin - abierto));
            if (probable(0.08)) {
              insertar.intento.run(diagramaId, acceso.ia_proveedor, acceso.ia_modelo, uno(FALLOS), VERSION_PROMPT, entero(800, 90_000), cuando);
              continue;
            }
            const descartadas = probable(0.1) ? 1 : 0;
            const obs = observaciones(contenido);
            insertar.retro.run(
              diagramaId,
              JSON.stringify(contenido),
              uno(RESUMENES),
              acceso.ia_proveedor,
              acceso.ia_modelo,
              JSON.stringify({ observaciones: obs, descartadas }),
              acceso.ia_modelo,
              VERSION_PROMPT,
              ej.huella,
              entero(3500, 28_000),
              entero(900, 2600),
              entero(150, 650),
              0,
              descartadas,
              cuando,
            );
            retroalimentaciones++;
          }
          reloj = fin + ritmo * entre(0.4, 1.1);
          if (terminado) completados.set(ej.id, terminado);
          else {
            enCurso.set(ej.id, diagramaId);
            break;
          }
          if (reloj > AHORA) break;
        }
      }

      // Práctica libre: algunos diagramas propios.
      for (let k = entero(0, est.perfil.nombre === "adelantado" ? 3 : 2); k > 0; k--) {
        const modelo = uno([...ejercicios.values()]);
        const creado = enHorario(est.desde + entre(1, 40) * DIA);
        const contenido = solucionDesde(modelo.referencia, entre(0.3, 0.9), uno([0.5, 1]));
        insertar.diagrama.run(
          est.id,
          null,
          uno(["Repaso para el certamen", "Ejercicio de la clase", "Tienda online", "Mi primer diagrama", "Guía 3", "Práctica de cardinalidades"]),
          probable(0.5) ? "Modelar el caso visto en clases, con sus claves y cardinalidades." : "",
          JSON.stringify(contenido),
          null,
          sqlite(creado),
          sqlite(Math.min(creado + entre(0, 5) * DIA, AHORA - DIA / 6)),
        );
      }
    }

    const ruta = path.relative(process.cwd(), config.dbRuta);
    console.log(
      `Datos de volumen cargados en ${ruta}: ${estudiantes.length} estudiantes, ${EJERCICIOS.length} ejercicios, ${GRUPOS.length} grupos, ${soluciones} soluciones y ${retroalimentaciones} retroalimentaciones.`,
    );
  })();
}

if (config.esProduccion) {
  console.error("db:volumen no se ejecuta en producción.");
  process.exit(1);
}
if (config.dbRuta === ":memory:" || path.basename(config.dbRuta) === "plataforma.db") {
  console.error("Usa una base aparte, por ejemplo DB_RUTA=./data/volumen.db: los datos de volumen no van en la base de desarrollo ni en memoria.");
  process.exit(1);
}
poblar();
