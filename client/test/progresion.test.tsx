import { fireEvent, render, screen, within } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { App } from "../src/App";
import { guardarToken } from "../src/api/cliente";
import { useSesion } from "../src/estado/sesion";
import { useAccesoIA } from "../src/ia/estado";

function respuesta(estado: number, cuerpo?: unknown) {
  return Promise.resolve(new Response(JSON.stringify(cuerpo), { status: estado, headers: { "Content-Type": "application/json" } }));
}

const estudiante = { id: 2, nombre: "Camila Rojas", correo: "camila@u.cl", rol: "estudiante", estado: "activa" };
const ejercicio = (id: number, titulo: string, dificultad: string, estado: string, retroalimentaciones = 0) => ({
  id,
  titulo,
  dificultad,
  estado,
  actualizadoEn: estado === "sin-empezar" ? null : "2026-10-08 12:00:00",
  retroalimentaciones,
  // Lo bloqueado no trae minimundo; aquí solo Clínica está en un nivel bloqueado.
  extracto: dificultad === "intermedio" ? null : `Minimundo de ${titulo}.`,
});
const RUTA = {
  grupo: { id: 4, nombre: "Sección 1", descripcion: "Primer semestre" },
  niveles: [
    { nivel: "basico", desbloqueado: true, faltan: 1, ejercicios: [ejercicio(1, "Biblioteca", "basico", "terminado", 2), ejercicio(2, "Hotel", "basico", "en-curso")] },
    { nivel: "intermedio", desbloqueado: false, faltan: 1, ejercicios: [ejercicio(3, "Clínica", "intermedio", "sin-empezar")] },
  ],
  completados: 1,
  total: 3,
};

let grupos: unknown[];
let ultimas: unknown[];
let ultimoDiagrama: unknown;

/** Un diagrama guardado con una entidad, como lo devuelve /diagramas/ultimo. */
const guardado = (id: number, titulo: string, ejercicioId: number | null) => ({
  id,
  titulo,
  enunciado: "",
  ejercicioId,
  contenido: { version: 1, nodos: [{ id: "e1", tipo: "entidad", nombre: "Huésped", x: 0, y: 0, debil: false }], aristas: [] },
  actualizadoEn: "2026-10-08 12:00:00",
});

/** La última retroalimentación de Hotel (ejercicio 2), con las observaciones indicadas. */
const ultimaDeHotel = (tipos: string[], vigente = true) => ({
  ejercicioId: 2,
  vigente,
  retroalimentacion: {
    id: 7,
    creadoEn: "2026-10-08 12:00:00",
    proveedor: "gemini",
    modelo: "gemini-2.5-flash",
    resumen: "Vas bien: revisa cómo se identifica cada huésped.",
    observaciones: tipos.map((tipo) => ({ tipo, aspecto: "clave", pista: "Pista.", elementos: [] })),
    huella: "h",
  },
});

beforeEach(() => {
  guardarToken("t");
  useSesion.setState({ usuario: null, cargando: true });
  useAccesoIA.setState({ acceso: null, error: null, cargando: false });
  grupos = [RUTA];
  ultimas = [];
  ultimoDiagrama = guardado(20, "Hotel", 2);
  vi.spyOn(globalThis, "fetch").mockImplementation((entrada) => {
    const url = String(entrada);
    if (url.endsWith("/auth/yo")) return respuesta(200, { usuario: estudiante });
    if (url.endsWith("/acceso-ia")) return respuesta(200, { acceso: { estado: "sin-configurar", proveedor: null, modelo: null, sufijo: null, verificadoEn: null, actualizadoEn: null } });
    if (url.endsWith("/progresion")) return respuesta(200, { grupos });
    if (url.endsWith("/progresion/4")) return respuesta(200, { ruta: RUTA });
    if (url.endsWith("/diagramas")) return respuesta(200, { diagramas: [] });
    if (url.endsWith("/diagramas/ultimo")) return respuesta(200, { diagrama: ultimoDiagrama });
    if (url.endsWith("/retroalimentacion/ultimas")) return respuesta(200, { ultimas });
    return respuesta(404, { error: "No integras un grupo con ese identificador." });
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

describe("HU-16 mis grupos (cliente)", () => {
  it("lista los grupos con su avance y lo que falta para el nivel siguiente", async () => {
    montar("/estudiante/grupos");
    const enlace = await screen.findByRole("link", { name: /Sección 1/ });
    expect(enlace).toHaveAttribute("href", "/estudiante/grupos/4");
    expect(within(enlace).getByRole("img", { name: "1 de 3 ejercicios terminados" })).toBeInTheDocument();
    expect(within(enlace).getByText(/Te falta 1 ejercicio para desbloquear Intermedio/)).toBeInTheDocument();
  });

  it("sin grupos explica que el docente debe agregarlo", async () => {
    grupos = [];
    montar("/estudiante/grupos");
    expect(await screen.findByRole("heading", { name: "Aún no integras ningún grupo" })).toBeInTheDocument();
  });

  it("muestra la ruta por nivel: los disponibles se abren y los bloqueados no", async () => {
    ultimas = [ultimaDeHotel(["falta", "revisar"])];
    montar("/estudiante/grupos/4");
    expect(await screen.findByRole("heading", { name: "Sección 1", level: 1 })).toBeInTheDocument();
    const hotel = screen.getByRole("link", { name: /Hotel/ });
    expect(hotel).toHaveAttribute("href", "/estudiante/ejercicios/2");
    // Cada disponible muestra el comienzo de su minimundo y qué dijo su última revisión.
    expect(within(hotel).getByText("Minimundo de Hotel.")).toBeInTheDocument();
    expect(await within(hotel).findByText("2 observaciones por atender")).toBeInTheDocument();
    const intermedio = screen.getByRole("region", { name: /Intermedio/ });
    expect(within(intermedio).getByText(/Bloqueado: completa Básico para desbloquearlo/)).toBeInTheDocument();
    expect(within(intermedio).getByLabelText("Clínica, bloqueado")).toBeInTheDocument();
    expect(within(intermedio).queryByRole("link")).toBeNull();
    expect(within(intermedio).queryByText(/Minimundo/)).toBeNull();
    expect(await screen.findByRole("link", { name: "Configurar el acceso" })).toHaveAttribute("href", "/acceso-ia");
  });

  it("un grupo que no integra muestra un error con la vuelta a sus grupos", async () => {
    montar("/estudiante/grupos/9");
    expect(await screen.findByRole("heading", { name: "No se pudo abrir el grupo" })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Volver a mis grupos" })).toHaveAttribute("href", "/estudiante/grupos");
  });
});

describe("HU-09, HU-16 y HU-21 inicio del estudiante", () => {
  /** La tarjeta del último diagrama: la sección cuyo título es el del diagrama. */
  const tarjetaDe = async (titulo: string) => (await screen.findByRole("heading", { name: titulo, level: 2 })).closest("section")!;

  it("toda la tarjeta retoma el último diagrama de un ejercicio, con su grupo, su nivel y su última retroalimentación", async () => {
    ultimas = [ultimaDeHotel(["falta", "revisar", "acierto"])];
    montar("/estudiante");
    const tarjeta = await tarjetaDe("Hotel");
    expect(within(tarjeta).getByText("Lo último que editaste")).toBeInTheDocument();
    expect(within(tarjeta).getByRole("img", { name: "Diagrama con 1 elemento" })).toBeInTheDocument();
    expect(within(tarjeta).getByText("Sección 1")).toBeInTheDocument();
    expect(within(tarjeta).getByText("Básico")).toBeInTheDocument();
    // Ni el minimundo ni los datos de guardado: el dibujo dice dónde quedó.
    expect(within(tarjeta).queryByText("Minimundo de Hotel.")).toBeNull();
    expect(within(tarjeta).queryByText("Revisiones")).toBeNull();
    expect(await within(tarjeta).findByText("Vas bien: revisa cómo se identifica cada huésped.")).toBeInTheDocument();
    const observaciones = within(tarjeta).getByRole("list", { name: "Observaciones" });
    expect(observaciones).toHaveTextContent("1 algo que falta");
    expect(observaciones).toHaveTextContent("1 para revisar");
    // Un solo enlace, el título, cuya área cubre la tarjeta: sin botón aparte.
    const enlaces = within(tarjeta).getAllByRole("link");
    expect(enlaces).toHaveLength(1);
    expect(enlaces[0]).toHaveAccessibleName("Hotel");
    expect(enlaces[0]).toHaveAttribute("href", "/estudiante/ejercicios/2");
    expect(within(tarjeta).queryByRole("link", { name: "Continuar" })).toBeNull();
  });

  it("si lo último fue una práctica libre, la retoma sin nivel ni revisión", async () => {
    ultimoDiagrama = guardado(31, "Ensayo de clínica", null);
    montar("/estudiante");
    const tarjeta = await tarjetaDe("Ensayo de clínica");
    expect(within(tarjeta).getByText("Práctica libre")).toBeInTheDocument();
    expect(within(tarjeta).queryByText("Básico")).toBeNull();
    expect(within(tarjeta).queryByRole("list", { name: "Observaciones" })).toBeNull();
    expect(within(tarjeta).getByRole("link", { name: "Ensayo de clínica" })).toHaveAttribute("href", "/estudiante/practica/31");
  });

  it("sin diagramas trabajados, dice que el último aparecerá ahí", async () => {
    ultimoDiagrama = null;
    montar("/estudiante");
    expect(await screen.findByRole("heading", { name: "Aún no trabajas en ningún diagrama" })).toBeInTheDocument();
    expect(screen.getByText(/aparecerá aquí para que lo retomes/)).toBeInTheDocument();
  });

  it("muestra la ruta del grupo por nivel: lo disponible se abre y lo bloqueado no", async () => {
    montar("/estudiante");
    const ruta = (await screen.findByRole("heading", { name: "Sección 1", level: 2 })).closest("section")!;
    expect(within(ruta).getByText("Te falta 1 ejercicio para desbloquear Intermedio.")).toBeInTheDocument();
    expect(within(ruta).getByRole("link", { name: "Hotel" })).toHaveAttribute("href", "/estudiante/ejercicios/2");
    const intermedio = within(ruta).getByRole("region", { name: "Intermedio" });
    expect(within(intermedio).getByText("Clínica")).toBeInTheDocument();
    expect(within(intermedio).queryByRole("link")).toBeNull();
    // Una sola ruta: no hay flechas.
    expect(within(ruta).queryByRole("button", { name: "Grupo siguiente" })).toBeNull();
  });

  it("con varios grupos, las flechas pasan de una ruta a otra y parte en la del diagrama que se retoma", async () => {
    const taller = {
      grupo: { id: 5, nombre: "Taller", descripcion: "" },
      niveles: [{ nivel: "basico", desbloqueado: true, faltan: 1, ejercicios: [ejercicio(8, "Aerolínea", "basico", "sin-empezar")] }],
      completados: 0,
      total: 1,
    };
    grupos = [taller, RUTA];
    montar("/estudiante");
    expect(await screen.findByRole("heading", { name: "Sección 1", level: 2 })).toBeInTheDocument();
    expect(screen.getByText("Grupo 2 de 2")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Grupo siguiente" })).toBeDisabled();
    fireEvent.click(screen.getByRole("button", { name: "Grupo anterior" }));
    expect(await screen.findByRole("heading", { name: "Taller", level: 2 })).toBeInTheDocument();
    expect(await screen.findByRole("link", { name: "Aerolínea" })).toHaveAttribute("href", "/estudiante/ejercicios/8");
    expect(screen.getByRole("button", { name: "Grupo anterior" })).toBeDisabled();
  });

  it("sin grupos lo dice donde iría la ruta", async () => {
    grupos = [];
    ultimoDiagrama = guardado(31, "Ensayo de clínica", null);
    montar("/estudiante");
    expect(await screen.findByText(/Aún no integras ningún grupo/)).toBeInTheDocument();
  });

  it("resume los ejercicios terminados, los diagramas de práctica y el estado del acceso a IA", async () => {
    montar("/estudiante");
    const resumen = await screen.findByRole("complementary", { name: "Resumen" });
    expect(await within(resumen).findByText("de 3")).toBeInTheDocument();
    expect(within(resumen).getByText("Ejercicios terminados").nextElementSibling).toHaveTextContent("1de 3");
    expect(within(resumen).getByText("Práctica libre").nextElementSibling).toHaveTextContent("0diagramas");
    const ia = await within(resumen).findByRole("link", { name: /Acceso a IA/ });
    expect(ia).toHaveAttribute("href", "/acceso-ia");
    expect(ia).toHaveTextContent("Sin configurar");
  });

  it("si la última revisión no dejó nada por atender, sugiere marcarlo como terminado", async () => {
    ultimas = [ultimaDeHotel(["acierto"])];
    montar("/estudiante");
    expect(await screen.findByText("No quedaron observaciones pendientes.")).toBeInTheDocument();
  });

  it("si el diagrama cambió después de la revisión, lo advierte en vez de sugerir terminar", async () => {
    ultimas = [ultimaDeHotel(["acierto"], false)];
    montar("/estudiante");
    expect(await screen.findByText(/Cambiaste el diagrama después de esta revisión/)).toBeInTheDocument();
    expect(screen.queryByText("No quedaron observaciones pendientes.")).toBeNull();
  });

  it("sin acceso a IA lo avisa, porque impide recibir retroalimentación", async () => {
    montar("/estudiante");
    expect(await screen.findByRole("link", { name: "Configurar el acceso" })).toHaveAttribute("href", "/acceso-ia");
  });
});
