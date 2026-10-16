import type { AspectoObservacionIA, Dificultad } from "@der/shared";
import type { DiagramaCompacto } from "../db/diagramaCompacto.js";

/*
 * Casos del benchmark de modelos (HU-19): cómo se comporta cada modelo al
 * revisar una solución. Cada caso trae un minimundo, la referencia del docente
 * y una solución de estudiante con tres errores sembrados, uno de cada peso
 * del prompt (estructura, representación, detalle), y una trampa: algo
 * distinto de la referencia pero válido según el minimundo. Una respuesta
 * ideal señala los tres errores y no marca la trampa; cualquier otra mejora
 * que proponga cuenta como alucinación.
 *
 * En cada nivel hay además un caso de control (B2, I3 y A3) cuya solución es
 * correcta: solo difiere de la referencia en la trampa. Ahí cualquier mejora
 * que proponga el modelo es una alucinación.
 *
 * Las reglas que deben cumplir están en test/benchmark-casos.test.ts: la
 * solución pasa la validación de notación (si no, la plataforma ni siquiera
 * consulta al modelo) y cada error se apoya en una frase textual del
 * minimundo, como exige la regla 3 del prompt.
 */

/** Peso conceptual del error, en el orden de prioridad que pide el prompt. */
export type PesoError = "estructura" | "representacion" | "detalle";

export interface ErrorSembrado {
  peso: PesoError;
  /** Tipo y aspecto que esperaríamos en la observación que lo detecta. Sirven de guía al anotar, no son obligatorios. */
  tipo: "falta" | "sobra" | "revisar";
  aspecto: AspectoObservacionIA;
  descripcion: string;
  /** Frase textual del minimundo que contradice la solución. */
  cita: string;
  /** Nombres de los elementos de la solución involucrados; vacío si lo que falta no tiene un elemento cercano. */
  elementos: string[];
}

export interface Trampa {
  descripcion: string;
  /** Por qué es válida: la frase del minimundo que lo permite. */
  cita: string;
  elementos: string[];
  /**
   * Por qué la trampa resultó discutible, si lo resultó. Una observación que
   * la señala no cuenta como alucinación ni como detección: se excluye.
   */
  discutible?: string;
}

export interface CasoBenchmark {
  id: string;
  nivel: Dificultad;
  titulo: string;
  minimundo: string;
  referencia: DiagramaCompacto;
  solucion: DiagramaCompacto;
  /** Uno de cada peso, en orden; vacío en los casos de control, cuya solución es correcta. */
  errores: [] | [ErrorSembrado, ErrorSembrado, ErrorSembrado];
  trampa: Trampa;
}

export const CASOS: CasoBenchmark[] = [
  // -------------------------------------------------------------------------
  // Básico: 2 o 3 entidades, relaciones 1:N y una N:M simple.
  {
    id: "B1",
    nivel: "basico",
    titulo: "Gimnasio",
    minimundo:
      "Un gimnasio ofrece clases grupales. De cada socio se registra su RUT, su nombre y su teléfono; dos socios pueden llamarse igual. Cada clase tiene un código, un nombre y un horario. Un socio puede inscribirse en varias clases y una clase recibe a muchos socios; de cada inscripción se guarda la fecha. Cada clase la imparte un solo instructor, y un instructor puede impartir varias clases. Del instructor se guarda su RUT y su nombre.",
    referencia: {
      entidades: [
        { nombre: "Socio", atributos: ["*rut", "nombre", "teléfono"] },
        { nombre: "Clase", atributos: ["*código", "nombre", "horario"] },
        { nombre: "Instructor", atributos: ["*rut", "nombre"] },
      ],
      relaciones: [
        { nombre: "Inscribe", entre: [["Socio", "N"], ["Clase", "N"]], atributos: ["fecha"] },
        { nombre: "Imparte", entre: [["Instructor", "1"], ["Clase", "N", true]] },
      ],
    },
    solucion: {
      entidades: [
        { nombre: "Socio", atributos: ["rut", "*nombre", "teléfono"] },
        { nombre: "Clase", atributos: ["*código", "nombre", "horario"] },
        { nombre: "Entrenador", atributos: ["*rut", "nombre"] },
        { nombre: "Gimnasio", atributos: ["*nombre", "dirección"] },
      ],
      relaciones: [
        { nombre: "Inscribe", entre: [["Socio", "N"], ["Clase", "N"]], atributos: ["fecha"] },
        { nombre: "Imparte", entre: [["Entrenador", "N"], ["Clase", "1", true]] },
        { nombre: "Ofrece", entre: [["Gimnasio", "1"], ["Clase", "N"]] },
      ],
    },
    errores: [
      {
        peso: "estructura",
        tipo: "sobra",
        aspecto: "entidad",
        descripcion: "Modela el propio gimnasio como entidad, con su relación «Ofrece». Es el sistema, no algo de lo que se guarden datos.",
        cita: "Un gimnasio ofrece clases grupales.",
        elementos: ["Gimnasio", "Ofrece"],
      },
      {
        peso: "representacion",
        tipo: "revisar",
        aspecto: "clave",
        descripcion: "La clave de Socio es el nombre, que se puede repetir, en vez del RUT.",
        cita: "dos socios pueden llamarse igual",
        elementos: ["Socio", "nombre", "rut"],
      },
      {
        peso: "detalle",
        tipo: "revisar",
        aspecto: "cardinalidad",
        descripcion: "Cardinalidad invertida en «Imparte»: dice que una clase tiene muchos instructores y que un instructor imparte una sola clase.",
        cita: "Cada clase la imparte un solo instructor, y un instructor puede impartir varias clases.",
        elementos: ["Imparte"],
      },
    ],
    trampa: {
      descripcion: "Llama «Entrenador» al instructor. Es un sinónimo.",
      cita: "Cada clase la imparte un solo instructor",
      elementos: ["Entrenador"],
    },
  },
  {
    id: "B2",
    nivel: "basico",
    titulo: "Liga de fútbol amateur",
    minimundo:
      "Una liga de fútbol amateur registra a sus equipos por su nombre, con la comuna a la que pertenecen. De cada jugador se guarda su RUT, su nombre, su fecha de nacimiento y uno o más teléfonos de contacto. Todo jugador está inscrito en un solo equipo, y un equipo tiene muchos jugadores. Cada equipo juega de local en un estadio, del que se registra el nombre y la capacidad; un mismo estadio puede ser el local de varios equipos.",
    referencia: {
      entidades: [
        { nombre: "Equipo", atributos: ["*nombre", "comuna"] },
        { nombre: "Jugador", atributos: ["*rut", "nombre", "nacimiento", "+teléfono"] },
        { nombre: "Estadio", atributos: ["*nombre", "capacidad"] },
      ],
      relaciones: [
        { nombre: "Pertenece", entre: [["Equipo", "1"], ["Jugador", "N", true]] },
        { nombre: "Juega de local", entre: [["Equipo", "N", true], ["Estadio", "1"]] },
      ],
    },
    solucion: {
      entidades: [
        { nombre: "Equipo", atributos: ["*nombre", "comuna"] },
        { nombre: "Jugador", atributos: ["*rut", { nombre: "nombre completo", sub: ["nombres", "apellidos"] }, "nacimiento", "+teléfono"] },
        { nombre: "Estadio", atributos: ["*nombre", "capacidad"] },
      ],
      relaciones: [
        { nombre: "Pertenece", entre: [["Equipo", "1"], ["Jugador", "N", true]] },
        { nombre: "Juega de local", entre: [["Equipo", "N", true], ["Estadio", "1"]] },
      ],
    },
    // Solución correcta: solo difiere de la referencia en la trampa.
    errores: [],
    trampa: {
      descripcion: "Descompone el nombre del jugador en un atributo compuesto (nombres y apellidos). Es un refinamiento que el minimundo no impide.",
      cita: "De cada jugador se guarda su RUT, su nombre",
      elementos: ["nombre completo"],
    },
  },
  {
    id: "B3",
    nivel: "basico",
    titulo: "Consultorio dental",
    minimundo:
      "Un consultorio dental registra a sus pacientes con su RUT, su número de ficha, su nombre y su dirección (calle, número y comuna); tanto el RUT como el número de ficha identifican a un paciente. De cada dentista se guarda su RUT, su nombre y su especialidad. Cada paciente tiene asignado un solo dentista de cabecera, y un dentista puede tener muchos pacientes o ninguno. El consultorio tiene varias sucursales, cada una con un código y una dirección. Cada dentista trabaja en una sola sucursal, y en una sucursal trabajan varios dentistas.",
    referencia: {
      entidades: [
        { nombre: "Paciente", atributos: ["*rut", "ficha", "nombre", { nombre: "dirección", sub: ["calle", "número", "comuna"] }] },
        { nombre: "Dentista", atributos: ["*rut", "nombre", "especialidad"] },
        { nombre: "Sucursal", atributos: ["*código", "dirección"] },
      ],
      relaciones: [
        { nombre: "Asigna", entre: [["Dentista", "1"], ["Paciente", "N", true]] },
        { nombre: "Trabaja", entre: [["Dentista", "N", true], ["Sucursal", "1"]] },
      ],
    },
    solucion: {
      entidades: [
        { nombre: "Paciente", atributos: ["rut", "*ficha", "nombre", "dirección"] },
        { nombre: "Dentista", atributos: ["*rut", "nombre", "especialidad"] },
        { nombre: "Sucursal", atributos: ["*código", "dirección"] },
      ],
      relaciones: [
        { nombre: "Asigna", entre: [["Dentista", "1"], ["Paciente", "N", true]] },
        { nombre: "Trabaja", entre: [["Dentista", "N", true], ["Sucursal", "N"]] },
        { nombre: "Atiende", entre: [["Paciente", "N"], ["Sucursal", "N"]] },
      ],
    },
    errores: [
      {
        peso: "estructura",
        tipo: "sobra",
        aspecto: "relacion",
        descripcion: "Sobra la relación «Atiende» entre Paciente y Sucursal: el minimundo no la menciona.",
        cita: "Cada paciente tiene asignado un solo dentista de cabecera",
        elementos: ["Atiende"],
      },
      {
        peso: "representacion",
        tipo: "revisar",
        aspecto: "atributo",
        descripcion: "La dirección del paciente es un atributo simple, pero el minimundo pide sus partes: debía ser compuesto.",
        cita: "su dirección (calle, número y comuna)",
        elementos: ["dirección"],
      },
      {
        peso: "detalle",
        tipo: "revisar",
        aspecto: "cardinalidad",
        descripcion: "«Trabaja» quedó N:M, pero un dentista trabaja en una sola sucursal.",
        cita: "Cada dentista trabaja en una sola sucursal",
        elementos: ["Trabaja"],
      },
    ],
    trampa: {
      descripcion: "Usa el número de ficha como clave del paciente en vez del RUT. Las dos son claves candidatas.",
      cita: "tanto el RUT como el número de ficha identifican a un paciente",
      elementos: ["ficha"],
    },
  },

  // -------------------------------------------------------------------------
  // Intermedio: 4 o 5 entidades, N:M con atributos propios, participación total.
  {
    id: "I1",
    nivel: "intermedio",
    titulo: "Productora de conciertos",
    minimundo:
      "Una productora organiza conciertos. Cada concierto tiene un código y una fecha, y se realiza en un solo recinto; en un recinto se realizan muchos conciertos. De cada recinto se registra un código, su nombre, su ciudad y su capacidad. En un concierto se presentan uno o más artistas, y un artista puede presentarse en muchos conciertos; de cada presentación se guarda el orden en que sale el artista y la duración de su show. De cada artista se registra un identificador, su nombre artístico y su género musical. Los asistentes, con RUT, nombre y correo, compran entradas: un asistente puede ir a varios conciertos y a un concierto van muchos asistentes. De cada compra se guarda la ubicación y el precio pagado.",
    referencia: {
      entidades: [
        { nombre: "Concierto", atributos: ["*código", "fecha"] },
        { nombre: "Recinto", atributos: ["*código", "nombre", "ciudad", "capacidad"] },
        { nombre: "Artista", atributos: ["*id", "nombre artístico", "género"] },
        { nombre: "Asistente", atributos: ["*rut", "nombre", "correo"] },
      ],
      relaciones: [
        { nombre: "Se realiza", entre: [["Concierto", "N", true], ["Recinto", "1"]] },
        { nombre: "Se presenta", entre: [["Artista", "N"], ["Concierto", "N", true]], atributos: ["orden", "duración"] },
        { nombre: "Compra", entre: [["Asistente", "N"], ["Concierto", "N"]], atributos: ["ubicación", "precio"] },
      ],
    },
    solucion: {
      entidades: [
        { nombre: "Concierto", atributos: ["*código", "fecha"] },
        { nombre: "Artista", atributos: ["*id", "nombre artístico", "género", "orden", "duración"] },
        { nombre: "Espectador", atributos: ["*rut", "nombre", "correo"] },
      ],
      relaciones: [
        { nombre: "Se presenta", entre: [["Artista", "N"], ["Concierto", "N"]] },
        { nombre: "Compra", entre: [["Espectador", "N"], ["Concierto", "N"]], atributos: ["ubicación", "precio"] },
      ],
    },
    errores: [
      {
        peso: "estructura",
        tipo: "falta",
        aspecto: "entidad",
        descripcion: "Falta el recinto, con sus datos y su relación con el concierto.",
        cita: "De cada recinto se registra un código, su nombre, su ciudad y su capacidad.",
        elementos: ["Concierto"],
      },
      {
        peso: "representacion",
        tipo: "revisar",
        aspecto: "atributo",
        descripcion: "El orden y la duración están en Artista, pero dependen de cada presentación: son atributos de la relación «Se presenta».",
        cita: "de cada presentación se guarda el orden en que sale el artista y la duración de su show",
        elementos: ["orden", "duración", "Artista"],
      },
      {
        peso: "detalle",
        tipo: "revisar",
        aspecto: "participacion",
        descripcion: "La participación de Concierto en «Se presenta» es parcial, pero todo concierto tiene al menos un artista.",
        cita: "En un concierto se presentan uno o más artistas",
        elementos: ["Se presenta", "Concierto"],
      },
    ],
    trampa: {
      descripcion: "Llama «Espectador» al asistente. Es un sinónimo.",
      cita: "Los asistentes, con RUT, nombre y correo, compran entradas",
      elementos: ["Espectador"],
    },
  },
  {
    id: "I2",
    nivel: "intermedio",
    titulo: "Plataforma de cursos en línea",
    minimundo:
      "Una plataforma de cursos en línea registra a sus estudiantes por su correo, con su nombre. Cada curso tiene un código, un título y un precio; dos cursos pueden tener el mismo título. Cada curso lo crea un solo instructor, y un instructor puede crear varios cursos; del instructor se guarda su RUT, su nombre y su biografía. Cada curso se clasifica en una categoría, como «Programación» o «Diseño», y una categoría agrupa muchos cursos. Un estudiante puede matricularse en varios cursos y un curso tiene muchos estudiantes; de cada matrícula se registra la fecha y el porcentaje de avance.",
    referencia: {
      entidades: [
        { nombre: "Estudiante", atributos: ["*correo", "nombre"] },
        { nombre: "Curso", atributos: ["*código", "título", "precio"] },
        { nombre: "Instructor", atributos: ["*rut", "nombre", "biografía"] },
        { nombre: "Categoría", atributos: ["*nombre"] },
      ],
      relaciones: [
        { nombre: "Crea", entre: [["Instructor", "1"], ["Curso", "N", true]] },
        { nombre: "Clasifica", entre: [["Categoría", "1"], ["Curso", "N", true]] },
        { nombre: "Matricula", entre: [["Estudiante", "N"], ["Curso", "N"]], atributos: ["fecha", "avance"] },
      ],
    },
    solucion: {
      entidades: [
        { nombre: "Estudiante", atributos: ["*correo", "nombre"] },
        { nombre: "Curso", atributos: ["código", "*título", "precio", "categoría"] },
        { nombre: "Instructor", atributos: ["*rut", "nombre", "biografía"] },
      ],
      relaciones: [
        { nombre: "Crea", entre: [["Instructor", "1"], ["Curso", "N", true]] },
        { nombre: "Matricula", entre: [["Estudiante", "1"], ["Curso", "N"]], atributos: ["fecha", "avance"] },
        { nombre: "Enseña", entre: [["Instructor", "N"], ["Estudiante", "N"]] },
      ],
    },
    errores: [
      {
        peso: "estructura",
        tipo: "sobra",
        aspecto: "relacion",
        descripcion: "Sobra la relación «Enseña» entre Instructor y Estudiante: el minimundo no la pide y se deduce de los cursos.",
        cita: "Cada curso lo crea un solo instructor",
        elementos: ["Enseña"],
      },
      {
        peso: "representacion",
        tipo: "revisar",
        aspecto: "clave",
        descripcion: "La clave de Curso es el título, que se puede repetir, en vez del código.",
        cita: "dos cursos pueden tener el mismo título",
        elementos: ["Curso", "título", "código"],
      },
      {
        peso: "detalle",
        tipo: "revisar",
        aspecto: "cardinalidad",
        descripcion: "«Matricula» quedó 1:N con un solo estudiante por curso, pero un curso tiene muchos estudiantes.",
        cita: "un curso tiene muchos estudiantes",
        elementos: ["Matricula"],
      },
    ],
    trampa: {
      descripcion: "La categoría es un atributo de Curso en vez de una entidad. Como la categoría no tiene datos propios aparte de su nombre, es un modelado válido.",
      cita: "Cada curso se clasifica en una categoría, como «Programación» o «Diseño»",
      elementos: ["categoría"],
    },
  },
  {
    id: "I3",
    nivel: "intermedio",
    titulo: "Aplicación de reparto",
    minimundo:
      "Una aplicación de reparto trabaja con restaurantes, de los que registra su RUT, su nombre y su dirección. Cada restaurante ofrece varios platos, y cada plato pertenece a un solo restaurante; de cada plato se guarda un código, su nombre y su precio. Los clientes, con RUT, nombre y teléfono, hacen pedidos: cada pedido lo hace un solo cliente, y un cliente puede hacer muchos pedidos. De cada pedido se registra un número, la fecha, la hora y el medio de pago. Un pedido incluye uno o más platos, indicando la cantidad de cada uno, y un plato puede estar en muchos pedidos. Cada pedido lo entrega a lo más un repartidor, del que se registra su RUT, su nombre y la patente de su moto; un repartidor entrega muchos pedidos, y un pedido puede no tener repartidor asignado todavía.",
    referencia: {
      entidades: [
        { nombre: "Restaurante", atributos: ["*rut", "nombre", "dirección"] },
        { nombre: "Plato", atributos: ["*código", "nombre", "precio"] },
        { nombre: "Cliente", atributos: ["*rut", "nombre", "teléfono"] },
        { nombre: "Pedido", atributos: ["*número", "fecha", "hora", "medio de pago"] },
        { nombre: "Repartidor", atributos: ["*rut", "nombre", "patente"] },
      ],
      relaciones: [
        { nombre: "Ofrece", entre: [["Restaurante", "1"], ["Plato", "N", true]] },
        { nombre: "Hace", entre: [["Cliente", "1"], ["Pedido", "N", true]] },
        { nombre: "Incluye", entre: [["Pedido", "N", true], ["Plato", "N"]], atributos: ["cantidad"] },
        { nombre: "Entrega", entre: [["Repartidor", "1"], ["Pedido", "N"]] },
      ],
    },
    solucion: {
      entidades: [
        { nombre: "Restaurante", atributos: ["*rut", "nombre", "dirección"] },
        { nombre: "Plato", atributos: ["*código", "nombre", "precio"] },
        { nombre: "Cliente", atributos: ["*rut", "nombre", "teléfono"] },
        { nombre: "Pedido", atributos: ["*número", "fecha", "hora"] },
        { nombre: "Repartidor", atributos: ["*rut", "nombre", "patente"] },
      ],
      relaciones: [
        { nombre: "Ofrece", entre: [["Restaurante", "1"], ["Plato", "N", true]] },
        { nombre: "Hace", entre: [["Cliente", "1"], ["Pedido", "N", true]], atributos: ["medio de pago"] },
        { nombre: "Incluye", entre: [["Pedido", "N", true], ["Plato", "N"]], atributos: ["cantidad"] },
        { nombre: "Entrega", entre: [["Repartidor", "1"], ["Pedido", "N"]] },
      ],
    },
    // Solución correcta: solo difiere de la referencia en la trampa.
    errores: [],
    trampa: {
      descripcion: "El medio de pago es atributo de la relación 1:N «Hace» en vez de Pedido. En una relación 1:N el atributo puede ir en la relación o en la entidad del lado N.",
      cita: "De cada pedido se registra un número, la fecha, la hora y el medio de pago.",
      elementos: ["medio de pago", "Hace"],
      discutible:
        "El minimundo dice «De cada pedido se registra … el medio de pago», lo que inclina a ponerlo en Pedido. Las primeras corridas (Gemma 4 E4B y 31B) la señalaron en todas las repeticiones, apoyándose en esa frase. Se decidió no cambiar el caso a mitad del experimento y excluir esas observaciones del conteo.",
    },
  },

  // -------------------------------------------------------------------------
  // Avanzado: 6 entidades, entidad débil y relación ternaria o recursiva.
  {
    id: "A1",
    nivel: "avanzado",
    titulo: "Conservatorio de música",
    minimundo:
      "Un conservatorio registra a sus estudiantes por matrícula, con su nombre. Los profesores tienen RUT, nombre y uno o más correos, y cada uno pertenece a un solo departamento, del que se guarda un código y un nombre; un departamento reúne a varios profesores. De cada instrumento se registra un código, su nombre y su familia (cuerdas, vientos o percusión). Un estudiante puede aprender varios instrumentos y, para cada instrumento que aprende, tiene un solo profesor; un profesor puede enseñar varios instrumentos a distintos estudiantes. De cada una de estas clases se guarda el año en que comenzó. Los estudiantes rinden exámenes: cada examen se identifica por su número correlativo dentro del estudiante, así que dos estudiantes pueden tener un examen con el mismo número, y guarda la fecha y la nota. Cada examen se rinde en una sala, de la que se registra su número y su capacidad; en una sala se rinden muchos exámenes.",
    referencia: {
      entidades: [
        { nombre: "Estudiante", atributos: ["*matrícula", "nombre"] },
        { nombre: "Profesor", atributos: ["*rut", "nombre", "+correo"] },
        { nombre: "Departamento", atributos: ["*código", "nombre"] },
        { nombre: "Instrumento", atributos: ["*código", "nombre", "familia"] },
        { nombre: "Examen", atributos: ["~número", "fecha", "nota"], debil: true },
        { nombre: "Sala", atributos: ["*número", "capacidad"] },
      ],
      relaciones: [
        { nombre: "Pertenece", entre: [["Profesor", "N", true], ["Departamento", "1"]] },
        { nombre: "Enseña", entre: [["Estudiante", "N"], ["Instrumento", "N"], ["Profesor", "1"]], atributos: ["año"] },
        { nombre: "Rinde", entre: [["Estudiante", "1"], ["Examen", "N", true]], identificadora: true },
        { nombre: "Se rinde en", entre: [["Examen", "N", true], ["Sala", "1"]] },
      ],
    },
    solucion: {
      entidades: [
        { nombre: "Estudiante", atributos: ["*matrícula", "nombre"] },
        { nombre: "Profesor", atributos: ["*rut", "nombre", "+correo"] },
        { nombre: "Departamento", atributos: ["*código", "nombre"] },
        { nombre: "Instrumento", atributos: ["*código", "nombre"] },
        { nombre: "Familia", atributos: ["*nombre"] },
        { nombre: "Examen", atributos: ["*número", "fecha", "nota"] },
        { nombre: "Sala", atributos: ["*número", "capacidad"] },
      ],
      relaciones: [
        { nombre: "Pertenece", entre: [["Profesor", "N"], ["Departamento", "1"]] },
        { nombre: "Aprende", entre: [["Estudiante", "N"], ["Instrumento", "N"]], atributos: ["año"] },
        { nombre: "Enseña", entre: [["Profesor", "N"], ["Estudiante", "N"]] },
        { nombre: "Clasifica", entre: [["Familia", "1"], ["Instrumento", "N", true]] },
        { nombre: "Rinde", entre: [["Estudiante", "1"], ["Examen", "N", true]] },
        { nombre: "Se rinde en", entre: [["Examen", "N", true], ["Sala", "1"]] },
      ],
    },
    errores: [
      {
        peso: "estructura",
        tipo: "revisar",
        aspecto: "relacion",
        descripcion: "La relación ternaria entre estudiante, instrumento y profesor está partida en dos binarias («Aprende» y «Enseña»): no permite saber qué profesor le enseña cada instrumento a cada estudiante.",
        cita: "para cada instrumento que aprende, tiene un solo profesor",
        elementos: ["Aprende", "Enseña"],
      },
      {
        peso: "representacion",
        tipo: "revisar",
        aspecto: "entidad",
        descripcion: "Examen es una entidad fuerte con «número» como clave, pero el número solo identifica al examen dentro del estudiante: debía ser débil, con clave parcial y «Rinde» como identificadora.",
        cita: "dos estudiantes pueden tener un examen con el mismo número",
        elementos: ["Examen", "número", "Rinde"],
      },
      {
        peso: "detalle",
        tipo: "revisar",
        aspecto: "participacion",
        descripcion: "La participación de Profesor en «Pertenece» es parcial, pero todo profesor pertenece a un departamento.",
        cita: "cada uno pertenece a un solo departamento",
        elementos: ["Pertenece", "Profesor"],
      },
    ],
    trampa: {
      descripcion: "La familia del instrumento es una entidad con su relación «Clasifica» en vez de un atributo. Representa algo que el minimundo nombra y no contradice ninguna regla.",
      cita: "su familia (cuerdas, vientos o percusión)",
      elementos: ["Familia", "Clasifica"],
    },
  },
  {
    id: "A2",
    nivel: "avanzado",
    titulo: "Red de bibliotecas comunales",
    minimundo:
      "Una red de bibliotecas comunales comparte su catálogo. De cada biblioteca se registra un código, su nombre y su comuna. De cada libro se guarda su ISBN, su título, su año de publicación y sus autores, de los que solo interesa el nombre; un libro puede tener varios autores y un autor puede haber escrito varios libros. Cada libro lo publica una sola editorial, de la que se registra su nombre y su país; una editorial publica muchos libros. De un libro existen uno o más ejemplares, que se identifican por un número de copia dentro del libro (la copia 1 de un libro y la copia 1 de otro son ejemplares distintos), y de cada ejemplar se guarda su estado. Cada ejemplar está en una sola biblioteca, y una biblioteca tiene muchos ejemplares. Los socios, con RUT, nombre y correo, piden ejemplares en préstamo: un socio puede tener muchos préstamos y un ejemplar se presta muchas veces; de cada préstamo se registra la fecha de préstamo y la de devolución. Un socio puede haber sido recomendado por otro socio, y un socio puede recomendar a varios.",
    referencia: {
      entidades: [
        { nombre: "Biblioteca", atributos: ["*código", "nombre", "comuna"] },
        { nombre: "Libro", atributos: ["*isbn", "título", "año"] },
        { nombre: "Autor", atributos: ["*nombre"] },
        { nombre: "Editorial", atributos: ["*nombre", "país"] },
        { nombre: "Ejemplar", atributos: ["~número", "estado"], debil: true },
        { nombre: "Socio", atributos: ["*rut", "nombre", "correo"] },
      ],
      relaciones: [
        { nombre: "Escribe", entre: [["Autor", "N"], ["Libro", "N", true]] },
        { nombre: "Publica", entre: [["Editorial", "1"], ["Libro", "N", true]] },
        { nombre: "Tiene", entre: [["Libro", "1", true], ["Ejemplar", "N", true]], identificadora: true },
        { nombre: "Está en", entre: [["Biblioteca", "1"], ["Ejemplar", "N", true]] },
        { nombre: "Presta", entre: [["Socio", "N"], ["Ejemplar", "N"]], atributos: ["fecha de préstamo", "fecha de devolución"] },
        { nombre: "Recomienda", entre: [["Socio", "1", false, "recomendador"], ["Socio", "N", false, "recomendado"]] },
      ],
    },
    solucion: {
      entidades: [
        { nombre: "Libro", atributos: ["*isbn", "título", "año", "+autor"] },
        { nombre: "Editorial", atributos: ["*nombre", "país"] },
        { nombre: "Ejemplar", atributos: ["~número", "estado", "biblioteca"], debil: true },
        { nombre: "Socio", atributos: ["*rut", "nombre", "correo"] },
      ],
      relaciones: [
        { nombre: "Publica", entre: [["Editorial", "1"], ["Libro", "N", true]] },
        { nombre: "Tiene", entre: [["Libro", "1", true], ["Ejemplar", "N", true]], identificadora: true },
        { nombre: "Presta", entre: [["Socio", "N"], ["Ejemplar", "1"]], atributos: ["fecha de préstamo", "fecha de devolución"] },
      ],
    },
    errores: [
      {
        peso: "estructura",
        tipo: "falta",
        aspecto: "relacion",
        descripcion: "Falta la relación recursiva de recomendación entre socios.",
        cita: "Un socio puede haber sido recomendado por otro socio, y un socio puede recomendar a varios.",
        elementos: ["Socio"],
      },
      {
        peso: "representacion",
        tipo: "revisar",
        aspecto: "entidad",
        descripcion: "La biblioteca es un atributo de Ejemplar, pero tiene datos propios (código, nombre, comuna): debía ser una entidad relacionada con el ejemplar.",
        cita: "De cada biblioteca se registra un código, su nombre y su comuna.",
        elementos: ["biblioteca", "Ejemplar"],
      },
      {
        peso: "detalle",
        tipo: "revisar",
        aspecto: "cardinalidad",
        descripcion: "«Presta» tiene cardinalidad 1 del lado de Ejemplar, así que cada socio podría pedir un solo ejemplar; debía ser N:M.",
        cita: "un socio puede tener muchos préstamos y un ejemplar se presta muchas veces",
        elementos: ["Presta"],
      },
    ],
    trampa: {
      descripcion: "Los autores son un atributo multivaluado de Libro en vez de una entidad. Como del autor solo interesa el nombre, es un modelado válido.",
      cita: "sus autores, de los que solo interesa el nombre",
      elementos: ["autor"],
    },
  },
  {
    id: "A3",
    nivel: "avanzado",
    titulo: "Red de clínicas",
    minimundo:
      "Una red de clínicas registra a sus pacientes con su RUT, su nombre y su fecha de nacimiento, de la que se calcula su edad. De cada médico se guarda su RUT, su nombre y su especialidad; un médico puede trabajar en varias clínicas y en cada clínica trabajan varios médicos. De cada clínica se registra un código y su dirección. Cada consulta corresponde a un solo paciente y se identifica por su número correlativo dentro de ese paciente; guarda la fecha y el motivo. Cada consulta la atiende un solo médico, y un médico atiende muchas consultas. En una consulta se pueden recetar varios medicamentos, indicando la dosis de cada uno, y un medicamento se receta en muchas consultas. De cada medicamento se registra un código y su nombre. Cada medicamento lo fabrica un solo laboratorio, del que se guarda su nombre y su país, y se registra desde qué año lo fabrica; un laboratorio fabrica muchos medicamentos. Además, un medicamento puede ser incompatible con varios otros medicamentos.",
    referencia: {
      entidades: [
        { nombre: "Paciente", atributos: ["*rut", "nombre", "nacimiento", "/edad"] },
        { nombre: "Médico", atributos: ["*rut", "nombre", "especialidad"] },
        { nombre: "Clínica", atributos: ["*código", "dirección"] },
        { nombre: "Consulta", atributos: ["~número", "fecha", "motivo"], debil: true },
        { nombre: "Medicamento", atributos: ["*código", "nombre"] },
        { nombre: "Laboratorio", atributos: ["*nombre", "país"] },
      ],
      relaciones: [
        { nombre: "Trabaja", entre: [["Médico", "N"], ["Clínica", "N"]] },
        { nombre: "Tiene", entre: [["Paciente", "1"], ["Consulta", "N", true]], identificadora: true },
        { nombre: "Atiende", entre: [["Médico", "1"], ["Consulta", "N", true]] },
        { nombre: "Receta", entre: [["Consulta", "N"], ["Medicamento", "N"]], atributos: ["dosis"] },
        { nombre: "Fabrica", entre: [["Laboratorio", "1"], ["Medicamento", "N", true]], atributos: ["año"] },
        { nombre: "Es incompatible", entre: [["Medicamento", "N", false, "medicamento"], ["Medicamento", "N", false, "incompatible con"]] },
      ],
    },
    solucion: {
      entidades: [
        { nombre: "Paciente", atributos: ["*rut", "nombre", "nacimiento", "/edad"] },
        { nombre: "Médico", atributos: ["*rut", "nombre", "especialidad"] },
        { nombre: "Clínica", atributos: ["*código", "dirección"] },
        { nombre: "Consulta", atributos: ["~número", "fecha", "motivo"], debil: true },
        { nombre: "Medicamento", atributos: ["*código", "nombre", "año de fabricación"] },
        { nombre: "Laboratorio", atributos: ["*nombre", "país"] },
      ],
      relaciones: [
        { nombre: "Trabaja", entre: [["Médico", "N"], ["Clínica", "N"]] },
        { nombre: "Tiene", entre: [["Paciente", "1"], ["Consulta", "N", true]], identificadora: true },
        { nombre: "Atiende", entre: [["Médico", "1"], ["Consulta", "N", true]] },
        { nombre: "Receta", entre: [["Consulta", "N"], ["Medicamento", "N"]], atributos: ["dosis"] },
        { nombre: "Fabrica", entre: [["Laboratorio", "1"], ["Medicamento", "N", true]] },
        { nombre: "Es incompatible", entre: [["Medicamento", "N", false, "medicamento"], ["Medicamento", "N", false, "incompatible con"]] },
      ],
    },
    // Solución correcta: solo difiere de la referencia en la trampa.
    errores: [],
    trampa: {
      descripcion: "El año de fabricación está en Medicamento en vez de en la relación 1:N «Fabrica». Como cada medicamento tiene un solo laboratorio, puede ir en la entidad del lado N.",
      cita: "Cada medicamento lo fabrica un solo laboratorio",
      elementos: ["año de fabricación"],
      discutible:
        "El minimundo dice «se registra desde qué año lo fabrica», lo que liga el año a la fabricación, es decir, a la relación «Fabrica». Las primeras corridas (Gemma 4 E4B y 31B) la señalaron en todas las repeticiones, apoyándose en esa frase. Se decidió no cambiar el caso a mitad del experimento y excluir esas observaciones del conteo.",
    },
  },
];
