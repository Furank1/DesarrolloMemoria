import { render, screen, within } from "@testing-library/react";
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
  it("propone retomar el último diagrama de un ejercicio, con su grupo, su nivel y su última retroalimentación", async () => {
    ultimas = [ultimaDeHotel(["falta", "revisar", "acierto"])];
    montar("/estudiante");
    const tarjeta = (await screen.findByRole("heading", { name: "Hotel", level: 2 })).closest("section")!;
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
    expect(within(tarjeta).getByRole("link", { name: "Continuar" })).toHaveAttribute("href", "/estudiante/ejercicios/2");
    expect(within(tarjeta).queryByRole("link", { name: /Ver la ruta/ })).toBeNull();
  });

  it("si lo último fue una práctica libre, la retoma sin nivel ni revisión", async () => {
    ultimoDiagrama = guardado(31, "Ensayo de clínica", null);
    montar("/estudiante");
    const tarjeta = (await screen.findByRole("heading", { name: "Ensayo de clínica", level: 2 })).closest("section")!;
    expect(within(tarjeta).getByText("Práctica libre")).toBeInTheDocument();
    expect(within(tarjeta).queryByText("Básico")).toBeNull();
    expect(within(tarjeta).queryByRole("list", { name: "Observaciones" })).toBeNull();
    expect(within(tarjeta).getByRole("link", { name: "Continuar" })).toHaveAttribute("href", "/estudiante/practica/31");
    // Hotel sigue en curso, así que pasa a los pendientes.
    expect(within(screen.getByRole("region", { name: /Pendientes/ })).getByText("Hotel")).toBeInTheDocument();
  });

  it("sin diagramas trabajados, dice que el último aparecerá ahí", async () => {
    ultimoDiagrama = null;
    montar("/estudiante");
    expect(await screen.findByRole("heading", { name: "Aún no trabajas en ningún diagrama" })).toBeInTheDocument();
    expect(screen.getByText(/aparecerá aquí para que lo retomes/)).toBeInTheDocument();
  });

  it("sin grupos lo dice en los pendientes", async () => {
    grupos = [];
    ultimoDiagrama = guardado(31, "Ensayo de clínica", null);
    montar("/estudiante");
    expect(await screen.findByText(/Aún no integras ningún grupo/)).toBeInTheDocument();
  });

  it("no lista lo bloqueado: dice qué falta para desbloquearlo", async () => {
    montar("/estudiante");
    expect(await screen.findByText("Te falta 1 ejercicio para desbloquear Intermedio.")).toBeInTheDocument();
    expect(screen.queryByText(/Clínica/)).toBeNull();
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
