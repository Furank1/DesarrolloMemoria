import { FileText, House, KeyRound, LogOut, Search, Shapes, Sparkles, UserRound, UsersRound, type LucideIcon } from "lucide-react";
import { Suspense, useState } from "react";
import { m } from "motion/react";
import { NavLink, Outlet, useLocation, useNavigate } from "react-router-dom";
import { useSesion } from "../estado/sesion";
import { ENTRADA, RESORTE, transicion } from "../movimiento";
import { hayTransicionEnCurso } from "../utilidades/transiciones";
import { ProveedorComandos } from "./Comandos";
import { precargar } from "../vistasDiferidas";
import { EsqueletoPagina } from "./Esqueletos";
import { Marca } from "./Marca";
import { PaletaComandos } from "./PaletaComandos";
import { SelectorTema } from "./SelectorTema";

interface Item {
  a: string;
  texto: string;
  Icono: LucideIcon;
  exacto?: boolean;
}

const menuEstudiante: Item[] = [
  { a: "/estudiante", texto: "Inicio", Icono: House, exacto: true },
  { a: "/estudiante/ejercicios", texto: "Ejercicios", Icono: FileText },
  { a: "/estudiante/grupos", texto: "Mis grupos", Icono: UsersRound },
  { a: "/estudiante/practica", texto: "Práctica libre", Icono: Shapes },
];

const menuDocente: Item[] = [
  { a: "/docente", texto: "Inicio", Icono: House, exacto: true },
  { a: "/docente/ejercicios", texto: "Ejercicios", Icono: FileText },
  { a: "/docente/grupos", texto: "Grupos", Icono: UsersRound },
  { a: "/docente/cuentas", texto: "Cuentas de estudiante", Icono: KeyRound },
];

const menuCuenta: Item[] = [
  { a: "/acceso-ia", texto: "Acceso a IA", Icono: Sparkles },
  { a: "/perfil", texto: "Perfil", Icono: UserRound },
];

/**
 * Ítem de navegación. El activo se marca con una "hoja" blanca que se desliza
 * de un ítem a otro al navegar (layoutId compartido).
 */
function Enlace({ item }: { item: Item }) {
  const { Icono } = item;
  return (
    <NavLink
      to={item.a}
      end={item.exacto}
      onMouseEnter={() => precargar(item.a)}
      onFocus={() => precargar(item.a)}
      className={({ isActive }) =>
        `group relative flex items-center gap-2.5 rounded-md px-2.5 py-[7px] text-[13.5px] transition-colors ${
          isActive ? "font-medium text-tinta" : "text-tinta-2 hover:bg-superficie-2/80 hover:text-tinta"
        }`
      }
    >
      {({ isActive }) => (
        <>
          {isActive ? (
            <m.span layoutId="hoja-activa" transition={RESORTE.suave} aria-hidden="true" className="absolute inset-0 rounded-md border border-linea bg-superficie shadow-hoja" />
          ) : null}
          <Icono
            aria-hidden="true"
            strokeWidth={1.75}
            className={`relative h-[17px] w-[17px] shrink-0 transition-colors ${isActive ? "text-acento" : "text-tinta-3 group-hover:text-tinta-2"}`}
          />
          <span className="relative">{item.texto}</span>
        </>
      )}
    </NavLink>
  );
}

function Iniciales({ nombre }: { nombre: string }) {
  const letras = nombre
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0]!.toUpperCase())
    .join("");
  return (
    <span aria-hidden="true" className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-acento-suave font-serif text-[14px] text-acento">
      {letras}
    </span>
  );
}

/** Armazón de la aplicación: barra lateral según el rol y área de contenido. */
export function Shell() {
  const usuario = useSesion((s) => s.usuario)!;
  const salir = useSesion((s) => s.salir);
  const navegar = useNavigate();
  const ubicacion = useLocation();
  const menu = usuario.rol === "docente" ? menuDocente : menuEstudiante;
  const rotulo = usuario.rol === "docente" ? "Docente" : "Estudiante";
  const [paleta, setPaleta] = useState(false);

  async function cerrarSesion() {
    await salir();
    navegar("/login", { replace: true });
  }

  return (
    <ProveedorComandos>
    <div className="grid min-h-full grid-cols-[248px_1fr] bg-fondo">
      <aside className="sticky top-0 flex h-screen flex-col gap-1 border-r border-linea bg-fondo px-3.5 pb-4 pt-6">
        <Marca className="px-2 pb-6" />
        <button
          type="button"
          onClick={() => setPaleta(true)}
          className="group mb-4 flex items-center gap-2.5 rounded-md border border-linea bg-superficie/70 px-2.5 py-[7px] text-left text-[13px] text-tinta-3 shadow-hoja transition-colors hover:border-linea-2 hover:text-tinta-2"
        >
          <Search aria-hidden="true" strokeWidth={1.75} className="h-4 w-4 shrink-0" />
          <span className="flex-1">Buscar o ir a…</span>
          <kbd className="rounded border border-linea bg-superficie-2 px-1 font-mono text-[10.5px] leading-4 text-tinta-3">Ctrl K</kbd>
        </button>
        <nav aria-label="Principal" className="flex flex-col gap-1">
          {menu.map((item) => (
            <Enlace key={item.a} item={item} />
          ))}
        </nav>
        <div className="flex-1" />
        <div className="px-2.5 pb-1.5 pt-4 text-[12px] font-medium text-tinta-3">Cuenta</div>
        <nav aria-label="Cuenta" className="flex flex-col gap-1">
          {menuCuenta.map((item) => (
            <Enlace key={item.a} item={item} />
          ))}
          <button
            type="button"
            onClick={() => void cerrarSesion()}
            className="group flex items-center gap-2.5 rounded-md border border-transparent px-2.5 py-[7px] text-left text-[13.5px] text-tinta-2 transition hover:bg-superficie-2/80 hover:text-tinta"
          >
            <LogOut aria-hidden="true" strokeWidth={1.75} className="h-[17px] w-[17px] shrink-0 text-tinta-3 transition-colors group-hover:text-tinta-2" />
            Cerrar sesión
          </button>
        </nav>
        <div className="mt-3 flex items-center gap-2.5 border-t border-linea px-1.5 pt-4">
          <Iniciales nombre={usuario.nombre} />
          <div className="min-w-0 leading-tight">
            {/* Se ve en dos líneas; los lectores de pantalla lo leen como una sola. */}
            <span className="sr-only">
              {usuario.nombre} · {rotulo}
            </span>
            <p aria-hidden="true" className="truncate text-[13px] font-medium text-tinta">
              {usuario.nombre}
            </p>
            <p aria-hidden="true" className="text-[12px] text-tinta-3">
              {rotulo}
            </p>
          </div>
        </div>
        <SelectorTema className="mx-1.5 mt-3" />
      </aside>
      <main className="min-w-0 bg-superficie/60">
        {/* Cada vista entra con un fundido breve; si llega por una transición de vista, esa ya la anima. */}
        <m.div
          key={ubicacion.pathname}
          initial={hayTransicionEnCurso() ? false : ENTRADA.initial}
          animate={ENTRADA.animate}
          transition={transicion("normal")}
          className="min-h-full"
        >
          {/* Las vistas diferidas muestran un esqueleto mientras llegan. */}
          <Suspense fallback={<EsqueletoPagina texto="Cargando la vista…" />}>
            <Outlet />
          </Suspense>
        </m.div>
      </main>
      <PaletaComandos abierta={paleta} onCambio={setPaleta} />
    </div>
    </ProveedorComandos>
  );
}

/** Cabecera de página con título y acciones a la derecha. */
export function Pagina({ titulo, bajada, acciones, children, ancho = "normal" }: { titulo: string; bajada?: React.ReactNode; acciones?: React.ReactNode; children?: React.ReactNode; ancho?: "normal" | "completo" }) {
  return (
    <div className={`px-12 pb-16 pt-11 ${ancho === "normal" ? "max-w-[1180px]" : ""}`}>
      <header className="mb-8 flex items-end justify-between gap-6">
        <div className="min-w-0">
          <h1 className="font-serif text-[34px] font-normal leading-[1.1] tracking-[-0.02em] text-tinta">{titulo}</h1>
          {bajada ? <p className="mt-2 max-w-[640px] text-[15px] leading-relaxed text-tinta-2">{bajada}</p> : null}
        </div>
        {acciones ? <div className="flex shrink-0 items-center gap-2.5">{acciones}</div> : null}
      </header>
      {children}
    </div>
  );
}
