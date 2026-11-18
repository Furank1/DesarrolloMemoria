// Carga datos de ejemplo en la instancia de verificación (scripts/dev-verificacion.mjs),
// que usa una base en memoria: estudiantes, ejercicios, un grupo con su ruta y un
// diagrama de práctica. Así todas las vistas se pueden revisar con contenido. Uso:
//   node scripts/sembrar-verificacion.mjs
// Todas las cuentas y contraseñas son de prueba y solo existen en esa base.
// El despliegue (scripts/iniciar-produccion.mjs) lo reutiliza con la cuenta de
// docente del servicio y, si se define EJEMPLO_CONTRASENA, otra contraseña
// para los estudiantes de ejemplo.

const API = process.env.API ?? "http://localhost:3002/api";
const DOCENTE = {
  correo: process.env.DOCENTE_CORREO ?? "docente.prueba@local.test",
  contrasena: process.env.DOCENTE_CONTRASENA ?? "Pizarra-Docente-2026",
};
const CONTRASENA_EJEMPLO = process.env.EJEMPLO_CONTRASENA ?? "Marfil-Arcilla-2026";
const ESTUDIANTES = [
  { nombre: "Camila Estética", correo: "estetica.prueba@local.test", contrasena: CONTRASENA_EJEMPLO },
  { nombre: "Tomás Rivas", correo: "tomas.rivas@local.test", contrasena: CONTRASENA_EJEMPLO },
  { nombre: "Valentina Soto", correo: "valentina.soto@local.test", contrasena: CONTRASENA_EJEMPLO },
];

async function pedir(ruta, { metodo = "GET", cuerpo, token } = {}) {
  const r = await fetch(API + ruta, {
    method: metodo,
    headers: { "Content-Type": "application/json", ...(token ? { Authorization: `Bearer ${token}` } : {}) },
    body: cuerpo === undefined ? undefined : JSON.stringify(cuerpo),
  });
  const datos = r.status === 204 ? null : await r.json().catch(() => null);
  if (!r.ok && r.status !== 409) throw new Error(`${metodo} ${ruta}: ${r.status} ${JSON.stringify(datos)}`);
  return datos;
}

const entrar = async (c) => (await pedir("/auth/login", { metodo: "POST", cuerpo: { correo: c.correo, contrasena: c.contrasena } })).token;

// Socio –(Presta)– Libro, con claves y un atributo de la relación.
function diagramaBiblioteca() {
  return {
    version: 1,
    nodos: [
      { id: "socio", tipo: "entidad", nombre: "Socio", x: 120, y: 220, debil: false },
      { id: "presta", tipo: "relacion", nombre: "Presta", x: 400, y: 220, identificadora: false },
      { id: "libro", tipo: "entidad", nombre: "Libro", x: 680, y: 220, debil: false },
      { id: "rut", tipo: "atributo", nombre: "rut", x: 60, y: 100, clave: "clave", multivaluado: false, derivado: false, compuesto: false },
      { id: "nombre", tipo: "atributo", nombre: "nombre", x: 190, y: 90, clave: "ninguna", multivaluado: false, derivado: false, compuesto: false },
      { id: "fecha", tipo: "atributo", nombre: "fecha", x: 400, y: 340, clave: "ninguna", multivaluado: false, derivado: false, compuesto: false },
      { id: "isbn", tipo: "atributo", nombre: "isbn", x: 620, y: 100, clave: "clave", multivaluado: false, derivado: false, compuesto: false },
      { id: "titulo", tipo: "atributo", nombre: "título", x: 750, y: 90, clave: "ninguna", multivaluado: false, derivado: false, compuesto: false },
    ],
    aristas: [
      { id: "p1", tipo: "participacion", relacion: "presta", entidad: "socio", participacion: "parcial", cardinalidad: "N" },
      { id: "p2", tipo: "participacion", relacion: "presta", entidad: "libro", participacion: "total", cardinalidad: "N" },
      { id: "a1", tipo: "pertenencia", duenio: "socio", atributo: "rut" },
      { id: "a2", tipo: "pertenencia", duenio: "socio", atributo: "nombre" },
      { id: "a3", tipo: "pertenencia", duenio: "presta", atributo: "fecha" },
      { id: "a4", tipo: "pertenencia", duenio: "libro", atributo: "isbn" },
      { id: "a5", tipo: "pertenencia", duenio: "libro", atributo: "titulo" },
    ],
  };
}

// Huésped –(Reserva)– Habitación, con la fecha de llegada en la relación.
function diagramaHotel() {
  return {
    version: 1,
    nodos: [
      { id: "huesped", tipo: "entidad", nombre: "Huésped", x: 120, y: 220, debil: false },
      { id: "reserva", tipo: "relacion", nombre: "Reserva", x: 400, y: 220, identificadora: false },
      { id: "habitacion", tipo: "entidad", nombre: "Habitación", x: 680, y: 220, debil: false },
      { id: "rut", tipo: "atributo", nombre: "rut", x: 120, y: 100, clave: "clave", multivaluado: false, derivado: false, compuesto: false },
      { id: "llegada", tipo: "atributo", nombre: "llegada", x: 400, y: 340, clave: "ninguna", multivaluado: false, derivado: false, compuesto: false },
      { id: "numero", tipo: "atributo", nombre: "número", x: 680, y: 100, clave: "clave", multivaluado: false, derivado: false, compuesto: false },
    ],
    aristas: [
      { id: "p1", tipo: "participacion", relacion: "reserva", entidad: "huesped", participacion: "parcial", cardinalidad: "N" },
      { id: "p2", tipo: "participacion", relacion: "reserva", entidad: "habitacion", participacion: "parcial", cardinalidad: "N" },
      { id: "a1", tipo: "pertenencia", duenio: "huesped", atributo: "rut" },
      { id: "a2", tipo: "pertenencia", duenio: "reserva", atributo: "llegada" },
      { id: "a3", tipo: "pertenencia", duenio: "habitacion", atributo: "numero" },
    ],
  };
}

// Una solución de estudiante a "Biblioteca" con errores a propósito, para probar la
// retroalimentación (HU-19, HU-20): "Alumno" es un sinónimo válido de "Socio", pero
// su clave es el nombre y no el RUT, la cardinalidad del lado del alumno quedó en 1 y
// la fecha del préstamo está en Libro en vez de en la relación. La notación está
// completa, porque con observaciones de notación no se puede pedir retroalimentación.
function solucionConErrores() {
  return {
    version: 1,
    nodos: [
      { id: "alumno", tipo: "entidad", nombre: "Alumno", x: 120, y: 220, debil: false },
      { id: "pide", tipo: "relacion", nombre: "Pide", x: 400, y: 220, identificadora: false },
      { id: "libro", tipo: "entidad", nombre: "Libro", x: 680, y: 220, debil: false },
      { id: "nombre", tipo: "atributo", nombre: "nombre", x: 120, y: 90, clave: "clave", multivaluado: false, derivado: false, compuesto: false },
      { id: "isbn", tipo: "atributo", nombre: "isbn", x: 620, y: 100, clave: "clave", multivaluado: false, derivado: false, compuesto: false },
      { id: "titulo", tipo: "atributo", nombre: "título", x: 750, y: 90, clave: "ninguna", multivaluado: false, derivado: false, compuesto: false },
      { id: "fecha", tipo: "atributo", nombre: "fecha", x: 760, y: 340, clave: "ninguna", multivaluado: false, derivado: false, compuesto: false },
    ],
    aristas: [
      { id: "p1", tipo: "participacion", relacion: "pide", entidad: "alumno", participacion: "parcial", cardinalidad: "1" },
      { id: "p2", tipo: "participacion", relacion: "pide", entidad: "libro", participacion: "parcial", cardinalidad: "N" },
      { id: "a1", tipo: "pertenencia", duenio: "alumno", atributo: "nombre" },
      { id: "a2", tipo: "pertenencia", duenio: "libro", atributo: "isbn" },
      { id: "a3", tipo: "pertenencia", duenio: "libro", atributo: "titulo" },
      { id: "a4", tipo: "pertenencia", duenio: "libro", atributo: "fecha" },
    ],
  };
}

const docente = await entrar(DOCENTE);
// Idempotente: si la base ya tiene los datos (otra corrida), no los duplica.
const existentes = await pedir("/ejercicios", { token: docente });
if (existentes.ejercicios.length > 0) {
  console.log("Los datos de verificación ya estaban cargados.");
  process.exit(0);
}

for (const e of ESTUDIANTES) await pedir("/auth/registro", { metodo: "POST", cuerpo: e });

const ejercicios = [
  {
    titulo: "Biblioteca universitaria",
    minimundo:
      "Una biblioteca presta libros a sus socios. De cada socio se registra su RUT y su nombre; de cada libro, su ISBN y su título. Un socio puede tener varios préstamos y cada préstamo guarda la fecha en que se realizó.",
    dificultad: "basico",
    referencia: diagramaBiblioteca,
  },
  {
    titulo: "Hotel boutique",
    minimundo:
      "Un hotel registra a sus huéspedes por RUT y sus habitaciones por número. Cada reserva une a un huésped con una habitación y guarda la fecha de llegada.",
    dificultad: "intermedio",
    referencia: diagramaHotel,
  },
  { titulo: "Clínica veterinaria", minimundo: "Una clínica atiende mascotas de distintos dueños y registra cada consulta con su fecha y diagnóstico.", dificultad: "intermedio" },
  { titulo: "Aerolínea regional", minimundo: "", dificultad: null },
];
// Los que tienen referencia se publican y van a la ruta del grupo, en este orden.
const publicados = [];
for (const e of ejercicios) {
  const { ejercicio } = await pedir("/ejercicios", { metodo: "POST", cuerpo: { titulo: e.titulo }, token: docente });
  await pedir(`/ejercicios/${ejercicio.id}`, {
    metodo: "PUT",
    cuerpo: { minimundo: e.minimundo, dificultad: e.dificultad, ...(e.referencia ? { referencia: e.referencia() } : {}) },
    token: docente,
  });
  if (e.referencia) {
    await pedir(`/ejercicios/${ejercicio.id}/estado`, { metodo: "PATCH", cuerpo: { estado: "publicado" }, token: docente });
    publicados.push(ejercicio.id);
  }
}
const [biblioteca] = publicados;

const { grupo } = await pedir("/grupos", {
  metodo: "POST",
  cuerpo: { nombre: "Bases de Datos · Sección 1", descripcion: "Curso del segundo semestre de 2026." },
  token: docente,
});
const { cuentas } = await pedir("/cuentas", { token: docente });
const integrantes = cuentas.filter((c) => c.correo !== "valentina.soto@local.test").map((c) => c.id);
await pedir(`/grupos/${grupo.id}/integrantes`, { metodo: "POST", cuerpo: { usuarioIds: integrantes }, token: docente });
// Ruta del grupo (HU-15): Biblioteca en Básico y Hotel en Intermedio, que empieza bloqueado.
await pedir(`/grupos/${grupo.id}/ruta`, { metodo: "POST", cuerpo: { ejercicioIds: publicados }, token: docente });

const camila = await entrar(ESTUDIANTES[0]);
const { diagrama } = await pedir("/diagramas", {
  metodo: "POST",
  cuerpo: { titulo: "Biblioteca", enunciado: "Socios que piden libros prestados; cada préstamo guarda su fecha." },
  token: camila,
});
await pedir(`/diagramas/${diagrama.id}`, { metodo: "PUT", cuerpo: { contenido: diagramaBiblioteca() }, token: camila });
await pedir("/diagramas", { metodo: "POST", cuerpo: { titulo: "Hospital" }, token: camila });

// Camila ya empezó el ejercicio básico, con errores para probar la retroalimentación.
const resolucion = await pedir(`/resolucion/${biblioteca}`, { metodo: "POST", token: camila });
await pedir(`/diagramas/${resolucion.diagrama.id}`, { metodo: "PUT", cuerpo: { contenido: solucionConErrores() }, token: camila });

console.log("Datos de verificación cargados.");
