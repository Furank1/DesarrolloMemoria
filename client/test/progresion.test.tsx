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
    expect(within(enlace).getByText("Nivel 1 de 2. Te falta 1 ejercicio para desbloquear Intermedio.")).toBeInTheDocument();
    expect(within(enlace).getByText("1 de 3")).toBeInTheDocument();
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
    expect(screen.getByRole("complementary", { name: "Tu avance" })).toHaveTextContent("1 de 3ejercicios completados.");
    const hotel = screen.getByRole("link", { name: /Hotel/ });
    expect(hotel).toHaveAttribute("href", "/estudiante/ejercicios/2");
    // Cada disponible muestra qué dijo su última revisión y el comienzo de su minimundo.
    expect(await within(hotel).findByText("2 observaciones por atender. Minimundo de Hotel.")).toBeInTheDocument();
    const intermedio = screen.getByRole("region", { name: "Intermedio" });
    expect(within(intermedio).getByText("Se abre al completar Básico")).toBeInTheDocument();
    expect(within(intermedio).getByLabelText("Clínica, bloqueado")).toBeInTheDocument();
    expect(within(intermedio).queryByRole("link")).toBeNull();
    expect(within(intermedio).queryByText(/Minimundo/)).toBeNull();
  });

  it("un grupo que no integra muestra un error con la vuelta a sus grupos", async () => {
    montar("/estudiante/grupos/9");
    expect(await screen.findByRole("heading", { name: "No se pudo abrir el grupo" })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Volver a mis grupos" })).toHaveAttribute("href", "/estudiante/grupos");
  });
});

describe("HU-09, HU-16 y HU-21 inicio del estudiante", () => {
  it("toda la tarjeta retoma el último diagrama de un ejercicio, con su grupo y su nivel", async () => {
    montar("/estudiante");
    const tarjeta = await screen.findByRole("link", { name: "Seguir con Hotel" });
    expect(tarjeta).toHaveAttribute("href", "/estudiante/ejercicios/2");
    expect(within(tarjeta).getByText("Donde lo dejaste")).toBeInTheDocument();
    expect(within(tarjeta).getByRole("heading", { name: "Hotel", level: 2 })).toBeInTheDocument();
    expect(within(tarjeta).getByRole("img", { name: "Diagrama con 1 elemento" })).toBeInTheDocument();
    expect(within(tarjeta).getByText("Sección 1")).toBeInTheDocument();
    expect(within(tarjeta).getByText("Básico")).toBeInTheDocument();
    // Ni el minimundo: el dibujo dice dónde quedó.
    expect(within(tarjeta).queryByText("Minimundo de Hotel.")).toBeNull();
  });

  it("si lo último fue una práctica libre, la retoma sin nivel", async () => {
    ultimoDiagrama = guardado(31, "Ensayo de clínica", null);
    montar("/estudiante");
    const tarjeta = await screen.findByRole("link", { name: "Seguir con Ensayo de clínica" });
    expect(tarjeta).toHaveAttribute("href", "/estudiante/practica/31");
    expect(within(tarjeta).getByText("Práctica libre")).toBeInTheDocument();
    expect(within(tarjeta).queryByText("Básico")).toBeNull();
  });

  it("sin diagramas trabajados, dice que el último aparecerá ahí", async () => {
    ultimoDiagrama = null;
    montar("/estudiante");
    expect(await screen.findByRole("heading", { name: "Aún no trabajas en ningún diagrama" })).toBeInTheDocument();
    expect(screen.getByText(/aparecerá aquí para que lo retomes/)).toBeInTheDocument();
  });

  it("resume los ejercicios pendientes, los diagramas de práctica y el estado del acceso a IA", async () => {
    montar("/estudiante");
    // En Básico de Sección 1 falta solo Hotel: Biblioteca está terminado y Clínica es de Intermedio, bloqueado.
    const pendientes = await screen.findByRole("link", { name: "Ejercicios pendientes: 1" });
    expect(pendientes).toHaveAttribute("href", "/estudiante/grupos/4");
    expect(screen.getByRole("button", { name: "Ejercicios que te faltan en el nivel Básico de Sección 1, el último grupo en que trabajaste." })).toBeInTheDocument();
    expect(await screen.findByRole("link", { name: "Ejercicios en práctica libre: 0" })).toBeInTheDocument();
    const ia = await screen.findByRole("link", { name: /Acceso a IA/ });
    expect(ia).toHaveAttribute("href", "/acceso-ia");
    expect(ia).toHaveTextContent("Sin configurar");
  });

  it("los pendientes salen del nivel en que está del último grupo en que guardó una solución", async () => {
    const reciente = (id: number, titulo: string, estado: string) => ({ ...ejercicio(id, titulo, "intermedio", estado), actualizadoEn: "2026-10-20 09:00:00", extracto: null });
    grupos = [
      RUTA,
      {
        grupo: { id: 5, nombre: "Sección 2", descripcion: "" },
        niveles: [
          { nivel: "basico", desbloqueado: true, faltan: 0, ejercicios: [ejercicio(4, "Taller", "basico", "terminado")] },
          { nivel: "intermedio", desbloqueado: true, faltan: 2, ejercicios: [reciente(5, "Aeropuerto", "en-curso"), ejercicio(6, "Museo", "intermedio", "sin-empezar")] },
        ],
        completados: 1,
        total: 3,
      },
    ];
    montar("/estudiante");
    const pendientes = await screen.findByRole("link", { name: "Ejercicios pendientes: 2" });
    expect(pendientes).toHaveAttribute("href", "/estudiante/grupos/5");
    expect(screen.getByRole("button", { name: /nivel Intermedio de Sección 2, el último grupo en que trabajaste/ })).toBeInTheDocument();
  });

  it("muestra cada grupo con su nivel y cuántos ejercicios lleva", async () => {
    montar("/estudiante");
    const misGrupos = await screen.findByRole("complementary", { name: "Mis grupos" });
    const grupo = await within(misGrupos).findByRole("link", { name: /Sección 1/ });
    expect(grupo).toHaveAttribute("href", "/estudiante/grupos/4");
    expect(grupo).toHaveTextContent("Nivel 1 de 2");
    expect(grupo).toHaveTextContent("1 de 3 ejercicios");
  });

  it("sin grupos lo dice donde iría la ruta", async () => {
    grupos = [];
    ultimoDiagrama = guardado(31, "Ensayo de clínica", null);
    montar("/estudiante");
    expect(await screen.findByText(/Aún no integras ningún grupo/)).toBeInTheDocument();
  });

  it("sin acceso a IA solo lo indica la etiqueta del resumen, sin aviso", async () => {
    montar("/estudiante");
    expect(await screen.findByRole("link", { name: /Acceso a IA/ })).toHaveTextContent("Sin configurar");
    expect(screen.queryByRole("link", { name: "Configurar el acceso" })).toBeNull();
  });
});
