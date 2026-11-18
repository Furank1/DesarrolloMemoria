import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { App } from "../src/App";
import { guardarToken } from "../src/api/cliente";
import { useSesion } from "../src/estado/sesion";

function respuesta(estado: number, cuerpo?: unknown) {
  return Promise.resolve(
    estado === 204 ? new Response(null, { status: 204 }) : new Response(JSON.stringify(cuerpo), { status: estado, headers: { "Content-Type": "application/json" } }),
  );
}

const docente = { id: 1, nombre: "Renzo Angles", correo: "r@u.cl", rol: "docente", estado: "activa" };
const vacio = { version: 1, nodos: [], aristas: [] };

const resumenes = [
  { id: 1, titulo: "Biblioteca", dificultad: "basico", estado: "publicado", grupos: 1, soluciones: 4, actualizadoEn: "2026-09-28 12:00:00" },
  { id: 2, titulo: "Clínica veterinaria", dificultad: null, estado: "borrador", grupos: 0, soluciones: 0, actualizadoEn: "2026-09-28 11:00:00" },
];
const ejercicio2 = { id: 2, titulo: "Clínica veterinaria", minimundo: "", dificultad: null, referencia: vacio, estado: "borrador", actualizadoEn: "2026-09-28 11:00:00" };

const cuentas = [
  { id: 5, nombre: "Camila Rojas", correo: "camila@u.cl", estado: "activa", creadoEn: "2026-09-10 12:00:00", desactivadoEn: null, grupos: [] },
  { id: 6, nombre: "Carla Díaz", correo: "carla@u.cl", estado: "desactivada", creadoEn: "2026-09-10 12:00:00", desactivadoEn: "2026-09-20 12:00:00", grupos: [] },
  { id: 7, nombre: "Tomás Muñoz", correo: "tomas@u.cl", estado: "activa", creadoEn: "2026-09-10 12:00:00", desactivadoEn: null, grupos: [{ id: 4, nombre: "Sección 2" }] },
];

type EnRuta = { id: number; titulo: string; nivel: string; soluciones: number };
const nivelesVacios = () => [
  { nivel: "basico", ejercicios: [] as EnRuta[] },
  { nivel: "intermedio", ejercicios: [] as EnRuta[] },
  { nivel: "avanzado", ejercicios: [] as EnRuta[] },
];

let grupo: {
  id: number;
  nombre: string;
  descripcion: string;
  ejercicios: number;
  creadoEn: string;
  integrantes: { id: number; nombre: string; correo: string; agregadoEn: string }[];
  ruta: ReturnType<typeof nivelesVacios>;
};
let peticiones: { metodo: string; url: string; cuerpo: unknown }[];
let avance: { integrantes: unknown[]; ejercicios: unknown[] };
/** Lo que devuelve GET /ejercicios; algunas pruebas de la ruta agregan publicados. */
let listaEjercicios: typeof resumenes;

/** La referencia de Hotel: solo el docente la ve, junto a la solución de un integrante. */
const REFERENCIA_HOTEL = { version: 1, nodos: [{ id: "r", tipo: "entidad", nombre: "Habitación", x: 0, y: 0, debil: false }], aristas: [] };

const SOLUCION = {
  grupo: { id: 3, nombre: "Sección 1" },
  integrante: { id: 5, nombre: "Camila Rojas" },
  ejercicio: { id: 7, titulo: "Hotel", minimundo: "Un hotel registra a sus huéspedes.", dificultad: "basico" },
  contenido: { version: 1, nodos: [{ id: "h", tipo: "entidad", nombre: "Huésped", x: 0, y: 0, debil: false }], aristas: [] },
  terminadoEn: "2026-10-10 12:00:00",
  actualizadoEn: "2026-10-10 12:00:00",
};

beforeEach(() => {
  guardarToken("t");
  useSesion.setState({ usuario: null, cargando: true });
  peticiones = [];
  avance = { integrantes: [], ejercicios: [] };
  listaEjercicios = resumenes;
  grupo = { id: 3, nombre: "Sección 1", descripcion: "Primer semestre", ejercicios: 0, creadoEn: "2026-09-28 10:00:00", integrantes: [], ruta: nivelesVacios() };
  vi.spyOn(globalThis, "fetch").mockImplementation((entrada, init) => {
    const url = String(entrada);
    const metodo = init?.method ?? "GET";
    peticiones.push({ metodo, url, cuerpo: init?.body ? JSON.parse(String(init.body)) : undefined });
    if (url.endsWith("/auth/yo")) return respuesta(200, { usuario: docente });
    if (url.endsWith("/ejercicios") && metodo === "GET") return respuesta(200, { ejercicios: listaEjercicios });
    if (url.endsWith("/ejercicios/2/estado")) return respuesta(400, { error: "Todavía no se puede publicar este ejercicio.", campos: { dificultad: "Falta: dificultad indicada." } });
    if (url.endsWith("/ejercicios/2") && metodo === "GET") return respuesta(200, { ejercicio: ejercicio2 });
    if (url.endsWith("/ejercicios/2") && metodo === "PUT") return respuesta(200, { ejercicio: ejercicio2 });
    if (url.endsWith("/cuentas")) return respuesta(200, { cuentas });
    if (url.endsWith("/grupos/3") && metodo === "GET") return respuesta(200, { grupo });
    if (url.endsWith("/grupos/3/integrantes") && metodo === "POST") {
      const { usuarioIds } = JSON.parse(String(init!.body)) as { usuarioIds: number[] };
      const nuevos = cuentas.filter((c) => usuarioIds.includes(c.id)).map((c) => ({ id: c.id, nombre: c.nombre, correo: c.correo, agregadoEn: "2026-09-28 12:00:00" }));
      grupo = { ...grupo, integrantes: [...grupo.integrantes, ...nuevos] };
      return respuesta(201, { grupo });
    }
    if (url.endsWith("/grupos/3/avance")) return respuesta(200, { avance });
    if (url.endsWith("/grupos/3/integrantes/5/soluciones/7")) return respuesta(200, { solucion: SOLUCION });
    if (url.endsWith("/ejercicios/7") && metodo === "GET") return respuesta(200, { ejercicio: { ...ejercicio2, id: 7, titulo: "Hotel", referencia: REFERENCIA_HOTEL } });
    if (url.endsWith("/grupos/3/ruta") && metodo === "POST") return respuesta(201, { grupo });
    if (url.endsWith("/grupos/3/ruta/orden")) return respuesta(200, { grupo });
    return respuesta(404, { error: "no" });
  });
});
afterEach(() => vi.restoreAllMocks());

function montar(ruta: string) {
  return render(
    <MemoryRouter initialEntries={[ruta]}>
      <Routes>
        <Route path="/*" element={<App />} />
      </Routes>
    </MemoryRouter>,
  );
}

describe("HU-12 ejercicios (cliente)", () => {
  it("lista con estado y dificultad, y filtra por título, dificultad y estado", async () => {
    montar("/docente/ejercicios");
    expect(await screen.findByRole("link", { name: "Biblioteca" })).toBeInTheDocument();
    expect(screen.getByText("Sin indicar")).toBeInTheDocument();

    fireEvent.click(screen.getByRole("radio", { name: /Borradores/ }));
    expect(screen.queryByRole("link", { name: "Biblioteca" })).toBeNull();
    expect(screen.getByRole("link", { name: "Clínica veterinaria" })).toBeInTheDocument();

    fireEvent.click(screen.getByRole("radio", { name: /Todos/ }));
    fireEvent.change(screen.getByLabelText("Filtrar por dificultad"), { target: { value: "basico" } });
    expect(screen.queryByRole("link", { name: "Clínica veterinaria" })).toBeNull();

    fireEvent.change(screen.getByLabelText("Filtrar por dificultad"), { target: { value: "todas" } });
    fireEvent.change(screen.getByLabelText("Buscar por título"), { target: { value: "CLÍN" } });
    expect(screen.queryByRole("link", { name: "Biblioteca" })).toBeNull();
  });

  it("al no poder publicar, explica qué falta", async () => {
    montar("/docente/ejercicios");
    fireEvent.click(await screen.findByRole("button", { name: "Publicar Clínica veterinaria" }));
    expect(await screen.findByText(/Falta: dificultad indicada/)).toBeInTheDocument();
  });
});

describe("HU-11 editor de ejercicio (cliente)", () => {
  it("muestra lo que falta para publicar y habilita Publicar al completarlo", async () => {
    montar("/docente/ejercicios/2");
    const publicar = await screen.findByRole("button", { name: "Publicar" });
    expect(publicar).toBeDisabled();
    const lista = screen.getByRole("group", { name: "Para publicar" });
    expect(within(lista).getByText(/Minimundo redactado/)).toHaveTextContent("(pendiente)");

    fireEvent.change(screen.getByLabelText("Minimundo"), { target: { value: "La clínica atiende mascotas." } });
    fireEvent.change(screen.getByLabelText("Dificultad"), { target: { value: "intermedio" } });
    expect(within(lista).getByText(/Minimundo redactado/)).toHaveTextContent("(listo)");
    expect(within(lista).getByText(/Dificultad indicada/)).toHaveTextContent("(listo)");
    // Falta todavía una entidad en la referencia.
    expect(publicar).toBeDisabled();
    fireEvent.click(screen.getByRole("button", { name: "Entidad fuerte" }));
    expect(publicar).toBeEnabled();

    await waitFor(() => expect(peticiones.some((p) => p.metodo === "PUT")).toBe(true), { timeout: 3000 });
    const put = peticiones.filter((p) => p.metodo === "PUT").at(-1)!;
    expect(put.cuerpo).toMatchObject({ minimundo: "La clínica atiende mascotas.", dificultad: "intermedio" });
    expect((put.cuerpo as { referencia: { nodos: unknown[] } }).referencia.nodos).toHaveLength(1);
  }, 15_000); // Monta el diagramador completo: con toda la suite en paralelo puede pasar de los 5 s por defecto.
});

describe("HU-14 grupo (cliente)", () => {
  it("muestra a todos los candidatos, primero los sin grupo, y agrega varios de una vez", async () => {
    montar("/docente/grupos/3");
    expect(await screen.findByRole("heading", { name: "Sección 1" })).toBeInTheDocument();
    expect(screen.getByText(/aún no tiene integrantes/)).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Agregar estudiantes" }));
    const panel = await screen.findByRole("dialog", { name: "Agregar estudiantes" });
    // Sin escribir nada ya se ven todos; la cuenta desactivada no aparece.
    expect(within(within(panel).getByRole("region", { name: "Sin grupo" })).getByText("Camila Rojas")).toBeInTheDocument();
    const enOtros = within(panel).getByRole("region", { name: "En otros grupos" });
    expect(within(enOtros).getByText("Tomás Muñoz")).toBeInTheDocument();
    expect(within(enOtros).getByText("tomas@u.cl")).toBeInTheDocument();
    // Solo el correo: el grupo en que ya está no se muestra.
    expect(within(panel).queryByText("Sección 2")).toBeNull();
    expect(within(panel).queryByText("Carla Díaz")).toBeNull();

    // El filtro acota sin importar las tildes, y elegir los que coinciden marca solo esos.
    const filtro = within(panel).getByLabelText("Filtrar por nombre o correo");
    fireEvent.change(filtro, { target: { value: "tomas" } });
    expect(within(panel).queryByText("Camila Rojas")).toBeNull();
    fireEvent.click(within(panel).getByLabelText(/Elegir los 1 que coinciden/));
    fireEvent.change(filtro, { target: { value: "" } });
    fireEvent.click(within(panel).getByLabelText("Camila Rojas"));
    fireEvent.click(within(panel).getByRole("button", { name: "Agregar 2 estudiantes" }));

    expect(await screen.findByRole("button", { name: "Quitar a Camila Rojas" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Quitar a Tomás Muñoz" })).toBeInTheDocument();
    expect(screen.queryByRole("dialog")).toBeNull();
    // Una sola petición, en el orden de la lista (los sin grupo primero), no en el que se marcaron.
    expect(peticiones.filter((p) => p.metodo === "POST").map((p) => p.cuerpo)).toEqual([{ usuarioIds: [5, 7] }]);

    // Ya no queda nadie por agregar.
    fireEvent.click(screen.getByRole("button", { name: "Agregar estudiantes" }));
    expect(await screen.findByText("Todos los estudiantes activos ya integran este grupo.")).toBeInTheDocument();
  });
});

describe("HU-15 ruta del grupo (cliente)", () => {
  it("asigna ejercicios publicados y no deja quitar el único de un nivel intermedio", async () => {
    grupo.ruta = nivelesVacios();
    grupo.ruta[0]!.ejercicios = [
      { id: 7, titulo: "Hotel", nivel: "basico", soluciones: 0 },
      { id: 8, titulo: "Cine", nivel: "basico", soluciones: 2 },
    ];
    grupo.ruta[1]!.ejercicios = [{ id: 9, titulo: "Clínica", nivel: "intermedio", soluciones: 0 }];
    grupo.ruta[2]!.ejercicios = [{ id: 10, titulo: "Aerolínea", nivel: "avanzado", soluciones: 0 }];
    montar("/docente/grupos/3?vista=ruta");
    const intermedio = await screen.findByRole("listitem", { name: "Nivel Intermedio" });
    expect(within(intermedio).getByRole("button", { name: "Quitar «Clínica» de la ruta" })).toBeDisabled();
    expect(within(intermedio).getByText(/no puede quedar vacío/)).toBeInTheDocument();

    // Reordenar envía el nivel completo en el nuevo orden.
    fireEvent.click(screen.getByRole("button", { name: "Bajar «Hotel»" }));
    await waitFor(() => expect(peticiones.find((p) => p.url.endsWith("/ruta/orden"))?.cuerpo).toEqual({ nivel: "basico", ejercicios: [8, 7] }));

    // Solo se ofrecen los publicados (el borrador no aparece), agrupados por nivel.
    fireEvent.click(screen.getByRole("button", { name: "Agregar ejercicios" }));
    const panel = await screen.findByRole("dialog", { name: "Agregar ejercicios" });
    expect(within(panel).queryByText("Clínica veterinaria")).toBeNull();
    fireEvent.click(within(within(panel).getByRole("region", { name: "Nivel Básico" })).getByLabelText("Biblioteca"));
    fireEvent.click(within(panel).getByRole("button", { name: "Agregar 1 ejercicio" }));
    await waitFor(() => expect(peticiones.find((p) => p.url.endsWith("/grupos/3/ruta"))?.cuerpo).toEqual({ ejercicioIds: [1] }));
  });

  it("revisa el hueco sobre la selección completa: un Avanzado solo no, con un Intermedio sí", async () => {
    const publicado = (id: number, titulo: string, dificultad: string) => ({ ...resumenes[0]!, id, titulo, dificultad, grupos: 0 });
    listaEjercicios = [...resumenes, publicado(9, "Clínica", "intermedio"), publicado(10, "Aerolínea", "avanzado")];
    grupo.ruta = nivelesVacios();
    grupo.ruta[0]!.ejercicios = [{ id: 7, titulo: "Hotel", nivel: "basico", soluciones: 0 }];
    montar("/docente/grupos/3?vista=ruta");
    fireEvent.click(await screen.findByRole("button", { name: "Agregar ejercicios" }));
    const panel = await screen.findByRole("dialog", { name: "Agregar ejercicios" });

    fireEvent.click(within(panel).getByLabelText("Aerolínea"));
    expect(within(panel).getByText(/nivel Intermedio quedaría vacío/)).toBeInTheDocument();
    expect(within(panel).getByRole("button", { name: "Agregar 1 ejercicio" })).toBeDisabled();

    fireEvent.click(within(panel).getByLabelText("Clínica"));
    expect(within(panel).queryByText(/quedaría vacío/)).toBeNull();
    fireEvent.click(within(panel).getByRole("button", { name: "Agregar 2 ejercicios" }));
    // Por nivel, como se ven en la lista.
    await waitFor(() => expect(peticiones.find((p) => p.url.endsWith("/grupos/3/ruta"))?.cuerpo).toEqual({ ejercicioIds: [9, 10] }));
  });

  it("pide confirmación antes de quitar un ejercicio con soluciones", async () => {
    grupo.ruta = nivelesVacios();
    grupo.ruta[0]!.ejercicios = [{ id: 8, titulo: "Cine", nivel: "basico", soluciones: 2 }];
    montar("/docente/grupos/3?vista=ruta");
    fireEvent.click(await screen.findByRole("button", { name: "Quitar «Cine» de la ruta" }));
    expect(await screen.findByText(/2 integrantes ya tienen una solución/)).toBeInTheDocument();
    expect(peticiones.some((p) => p.metodo === "DELETE")).toBe(false);
  });
});

describe("HU-17 avance del grupo (cliente)", () => {
  beforeEach(() => {
    avance = {
      integrantes: [
        { id: 5, nombre: "Camila Rojas", correo: "camila@u.cl", nivel: "intermedio", completados: 1, estados: { 7: "terminado", 9: "sin-empezar" } },
        { id: 6, nombre: "Ana Pérez", correo: "ana@u.cl", nivel: "basico", completados: 0, estados: { 7: "en-curso", 9: "sin-empezar" } },
      ],
      ejercicios: [
        { id: 7, titulo: "Hotel", nivel: "basico", completados: 1 },
        { id: 9, titulo: "Clínica", nivel: "intermedio", completados: 0 },
      ],
    };
  });

  it("muestra el avance por integrante y por ejercicio, ordenable, con enlace a cada solución empezada", async () => {
    montar("/docente/grupos/3");
    fireEvent.mouseDown(await screen.findByRole("tab", { name: "Avance" }));
    const seccion = await screen.findByRole("region", { name: "Avance del grupo" });
    // Dos filas de encabezado: los niveles y, debajo, sus ejercicios.
    const filas = await within(seccion).findAllByRole("row");
    expect(within(filas[2]!).getByText("Ana Pérez")).toBeInTheDocument();
    // Nivel alcanzado (el primero de dos) y completados.
    expect(within(filas[2]!).getByText("1 de 2")).toBeInTheDocument();
    expect(within(filas[2]!).getByText("0", { selector: "strong" })).toBeInTheDocument();
    expect(within(seccion).getByRole("columnheader", { name: "Hotel" })).toBeInTheDocument();
    // Al pie, cuántos completaron cada ejercicio.
    expect(within(filas.at(-1)!).getByTitle("Hotel: 1 de 2")).toHaveTextContent("1");
    // Clínica es de un nivel que Ana todavía no abre.
    expect(within(filas[2]!).getByRole("img", { name: "Ana Pérez en «Clínica»: nivel bloqueado" })).toBeInTheDocument();
    expect(within(seccion).getByRole("link", { name: /Ver la solución de Camila Rojas en «Hotel»/ })).toHaveAttribute("href", "/docente/grupos/3/soluciones/5/7");
    // Sin empezar no hay nada que abrir.
    expect(within(seccion).queryByRole("link", { name: /«Clínica»/ })).toBeNull();

    fireEvent.click(within(seccion).getByRole("radio", { name: "Por avance" }));
    expect(within(within(seccion).getAllByRole("row")[2]!).getByText("Camila Rojas")).toBeInTheDocument();

    // La búsqueda deja solo a quien coincide.
    fireEvent.change(within(seccion).getByLabelText("Buscar integrante"), { target: { value: "ana" } });
    expect(within(seccion).queryByText("Camila Rojas")).toBeNull();
    expect(within(seccion).getByText(/Mostrando 1 de 2 integrantes/)).toBeInTheDocument();
  });

  it("sin pestaña indicada, un grupo con integrantes y ruta abre en el avance", async () => {
    grupo = { ...grupo, ejercicios: 2, integrantes: [{ id: 5, nombre: "Camila Rojas", correo: "camila@u.cl", agregadoEn: "2026-09-28 12:00:00" }] };
    montar("/docente/grupos/3");
    expect(await screen.findByRole("tab", { name: "Avance" })).toHaveAttribute("aria-selected", "true");
  });

  it("dice cuándo trabajó cada integrante y ordena por actividad", async () => {
    avance = {
      ...avance,
      integrantes: [
        { ...(avance.integrantes[0] as object), ultimaActividad: "2026-01-01 10:00:00" },
        { ...(avance.integrantes[1] as object), ultimaActividad: null },
      ],
    };
    montar("/docente/grupos/3?vista=avance");
    const seccion = await screen.findByRole("region", { name: "Avance del grupo" });
    expect(await within(seccion).findByText("Aún no empieza la ruta")).toBeInTheDocument();
    expect(within(seccion).getByText("Última actividad: 01-01-2026")).toBeInTheDocument();
    fireEvent.click(within(seccion).getByRole("radio", { name: "Por actividad" }));
    expect(within(within(seccion).getAllByRole("row")[2]!).getByText("Ana Pérez")).toBeInTheDocument();
  });

  it("abre la pestaña que indica la dirección", async () => {
    montar("/docente/grupos/3?vista=avance");
    expect(await screen.findByRole("tab", { name: "Avance" })).toHaveAttribute("aria-selected", "true");
    expect(await screen.findByRole("region", { name: "Avance del grupo" })).toBeInTheDocument();
    expect(screen.queryByLabelText("Buscar estudiantes para agregar")).toBeNull();
  });

  it("abre la solución de un integrante en solo lectura, con el minimundo", async () => {
    montar("/docente/grupos/3/soluciones/5/7");
    expect(await screen.findByText("Un hotel registra a sus huéspedes.", {}, { timeout: 5000 })).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "Hotel" })).toBeInTheDocument();
    expect(screen.getByText("Huésped")).toBeInTheDocument();
    expect(screen.queryByRole("group", { name: "Elementos" })).toBeNull();
    expect(screen.getByRole("link", { name: "Volver al avance del grupo" })).toHaveAttribute("href", "/docente/grupos/3?vista=avance");
  }, 15_000);

  it("alterna la solución con la referencia y pasa a la del integrante siguiente", async () => {
    montar("/docente/grupos/3/soluciones/5/7");
    expect(await screen.findByText("Huésped", {}, { timeout: 5000 })).toBeInTheDocument();
    const referencia = screen.getByRole("button", { name: "Referencia" });
    await waitFor(() => expect(referencia).toBeEnabled());
    fireEvent.click(referencia);
    expect(await screen.findByText("Habitación")).toBeInTheDocument();
    expect(screen.queryByText("Huésped")).toBeNull();
    // Camila y Ana tienen solución en Hotel, en el orden del avance: de Camila se pasa a Ana.
    expect(await screen.findByRole("link", { name: "Solución siguiente: Ana Pérez" })).toHaveAttribute("href", "/docente/grupos/3/soluciones/6/7");
    expect(screen.getByText("Solución 1 de 2 en este ejercicio")).toBeInTheDocument();
  }, 15_000);
});
