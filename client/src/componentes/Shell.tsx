import { ChevronsUpDown, ClipboardList, House, IdCard, LogOut, PencilRuler, Sparkles, UserRound, UsersRound, type LucideIcon } from "lucide-react";
import { DropdownMenu } from "radix-ui";
import { Suspense } from "react";
import { m } from "motion/react";
import { Link, Outlet, useLocation, useMatch, useNavigate } from "react-router-dom";
import { useSesion } from "../estado/sesion";
import { ENTRADA, RESORTE, transicion } from "../movimiento";
import { inicioDe } from "../utilidades/rutas";
import { hayTransicionEnCurso } from "../utilidades/transiciones";
import { precargar } from "../vistasDiferidas";
import { EsqueletoPagina } from "./Esqueletos";
import { Marca } from "./Marca";
import { Pista } from "./Pista";
import { SelectorTema } from "./SelectorTema";

interface Item {
  a: string;
  texto: string;
  Icono: LucideIcon;
  exacto?: boolean;
  /** Otras direcciones (por prefijo) en que el ítem también se marca como activo. */
  tambien?: string[];
}

const menuEstudiante: Item[] = [
  { a: "/estudiante", texto: "Inicio", Icono: House, exacto: true },
  // Los ejercicios se abren desde la ruta de un grupo (HU-16).
  { a: "/estudiante/grupos", texto: "Mis grupos", Icono: UsersRound, tambien: ["/estudiante/ejercicios/"] },
  { a: "/estudiante/practica", texto: "Práctica libre", Icono: PencilRuler },
];

const menuDocente: Item[] = [
  { a: "/docente", texto: "Inicio", Icono: House, exacto: true },
  { a: "/docente/ejercicios", texto: "Ejercicios", Icono: ClipboardList },
  { a: "/docente/grupos", texto: "Grupos", Icono: UsersRound },
  { a: "/docente/cuentas", texto: "Cuentas de estudiante", Icono: IdCard },
];

/** Vistas con diagramador: el lienzo ocupa todo el alto que queda, sin desplazar la página. */
const VISTAS_EDITOR = [/^\/estudiante\/ejercicios\/[^/]+$/, /^\/estudiante\/practica\/[^/]+$/, /^\/docente\/ejercicios\/[^/]+$/, /^\/docente\/grupos\/[^/]+\/soluciones\//];

/**
 * Ítem de navegación del margen. El activo se marca con una pasada de
 * destacador que se desliza de un ítem a otro al navegar (layoutId
 * compartido). Con el margen angosto queda el ícono, y el nombre pasa a la pista.
 */
function Enlace({ item, angosto }: { item: Item; angosto: boolean }) {
  const { pathname } = useLocation();
  const coincide = useMatch({ path: item.a, end: item.exacto ?? false }) !== null;
  const activo = coincide || (item.tambien?.some((prefijo) => pathname.startsWith(prefijo)) ?? false);
  // Angosto, el destacador cubre el ícono; ancho, pasa bajo la palabra, como sobre un apunte.
  const marca = activo ? (
    <m.span
      layoutId="destacador-activo"
      transition={RESORTE.suave}
      aria-hidden="true"
      className={`absolute bg-destacador ${angosto ? "inset-[5px] rounded-[5px]" : "-inset-x-1.5 bottom-[1px] h-[0.62em] rounded-[2px] [transform:skewX(-10deg)]"}`}
    />
  ) : null;
  // La clase va como texto, no como función: la pista (asChild) la combina con la suya.
  const enlace = (
    <Link
      to={item.a}
      aria-current={activo ? "page" : undefined}
      aria-label={angosto ? item.texto : undefined}
      onMouseEnter={() => precargar(item.a)}
      onFocus={() => precargar(item.a)}
      className={`relative flex h-10 shrink-0 items-center gap-3 rounded-md text-[14px] transition-colors ${angosto ? "w-10 justify-center" : "px-2.5"} ${
        activo ? "font-semibold text-tinta" : "text-tinta-2 hover:bg-superficie-2 hover:text-tinta"
      }`}
    >
      {angosto ? marca : null}
      <item.Icono aria-hidden="true" className="relative h-[18px] w-[18px] shrink-0" strokeWidth={activo ? 2 : 1.75} />
      {angosto ? null : (
        <span className="relative whitespace-nowrap">
          {marca}
          <span className="relative">{item.texto}</span>
        </span>
      )}
    </Link>
  );
  return angosto ? (
    <Pista texto={item.texto} lado="right">
      {enlace}
    </Pista>
  ) : (
    enlace
  );
}

function Iniciales({ nombre, className = "" }: { nombre: string; className?: string }) {
  const letras = nombre
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0]!.toUpperCase())
    .join("");
  return (
    <span aria-hidden="true" className={`flex shrink-0 items-center justify-center rounded-full bg-pizarra font-semibold text-marfil ${className}`}>
      {letras}
    </span>
  );
}

const claseItemMenu =
  "flex h-9 cursor-pointer select-none items-center gap-2.5 rounded-md px-2.5 text-[13.5px] text-tinta-2 outline-none transition-colors data-[highlighted]:bg-superficie-2 data-[highlighted]:text-tinta";

/** Menú de la cuenta, al pie del margen: quién está conectado, acceso a IA, perfil, tema y salir. */
function MenuCuenta({ angosto }: { angosto: boolean }) {
  const usuario = useSesion((s) => s.usuario)!;
  const salir = useSesion((s) => s.salir);
  const navegar = useNavigate();
  const rotulo = usuario.rol === "docente" ? "Docente" : "Estudiante";

  async function cerrarSesion() {
    await salir();
    navegar("/login", { replace: true });
  }

  return (
    <DropdownMenu.Root>
      <DropdownMenu.Trigger asChild>
        <button
          type="button"
          aria-label={`Menú de la cuenta: ${usuario.nombre} · ${rotulo}`}
          className={`flex items-center gap-2.5 rounded-md text-left text-tinta-3 transition-colors hover:bg-superficie-2 hover:text-tinta data-[state=open]:bg-superficie-2 ${
            angosto ? "h-10 w-10 justify-center" : "h-10 w-10 justify-center md:h-12 md:w-full md:justify-start md:px-1.5"
          }`}
        >
          <Iniciales nombre={usuario.nombre} className="h-8 w-8 text-[12px]" />
          {angosto ? null : (
            <>
              <span aria-hidden="true" className="min-w-0 flex-1 leading-tight max-md:hidden">
                <span className="block truncate text-[13.5px] font-medium text-tinta">{usuario.nombre}</span>
                <span className="block text-[12px] text-tinta-3">{rotulo}</span>
              </span>
              <ChevronsUpDown aria-hidden="true" className="h-4 w-4 shrink-0 max-md:hidden" strokeWidth={1.75} />
            </>
          )}
        </button>
      </DropdownMenu.Trigger>
      <DropdownMenu.Portal>
        <DropdownMenu.Content side="right" align="end" sideOffset={10} collisionPadding={12} className="flotante z-40 w-[264px] rounded-xl border border-linea bg-superficie p-1.5 shadow-suave">
          <div className="px-2.5 pb-2 pt-1.5 leading-tight">
            <p className="truncate text-[13.5px] font-semibold text-tinta">{usuario.nombre}</p>
            <p className="mt-0.5 text-[12px] text-tinta-3">{rotulo}</p>
          </div>
          <DropdownMenu.Separator className="mx-1 my-1 h-px bg-linea" />
          <DropdownMenu.Item asChild className={claseItemMenu}>
            <Link to="/acceso-ia" onMouseEnter={() => precargar("/acceso-ia")}>
              <Sparkles aria-hidden="true" className="h-4 w-4 text-tinta-3" strokeWidth={1.75} />
              Acceso a IA
            </Link>
          </DropdownMenu.Item>
          <DropdownMenu.Item asChild className={claseItemMenu}>
            <Link to="/perfil" onMouseEnter={() => precargar("/perfil")}>
              <UserRound aria-hidden="true" className="h-4 w-4 text-tinta-3" strokeWidth={1.75} />
              Perfil
            </Link>
          </DropdownMenu.Item>
          <DropdownMenu.Separator className="mx-1 my-1 h-px bg-linea" />
          <div className="px-1.5 py-1.5">
            <SelectorTema conTexto />
          </div>
          <DropdownMenu.Separator className="mx-1 my-1 h-px bg-linea" />
          <DropdownMenu.Item className={claseItemMenu} onSelect={() => void cerrarSesion()}>
            <LogOut aria-hidden="true" className="h-4 w-4 text-tinta-3" strokeWidth={1.75} />
            Cerrar sesión
          </DropdownMenu.Item>
        </DropdownMenu.Content>
      </DropdownMenu.Portal>
    </DropdownMenu.Root>
  );
}

/**
 * Margen del cuaderno: la marca, la navegación del rol y la cuenta, separados
 * del contenido por una línea doble. En el diagramador se angosta a íconos
 * para dejarle el ancho al lienzo; en pantallas chicas pasa a ser una barra
 * superior.
 */
function Margen({ angosto }: { angosto: boolean }) {
  const usuario = useSesion((s) => s.usuario)!;
  const menu = usuario.rol === "docente" ? menuDocente : menuEstudiante;
  return (
    <header
      className={`z-30 flex shrink-0 items-center gap-4 border-b-[3px] border-double border-margen bg-fondo px-4 py-2 md:sticky md:top-0 md:h-screen md:flex-col md:items-stretch md:gap-0 md:border-b-0 md:border-r-[3px] md:py-5 ${
        angosto ? "md:w-[68px] md:px-3.5" : "md:w-[232px] md:px-4"
      }`}
    >
      <Link to={inicioDe(usuario.rol)} aria-label="Plataforma DER, ir al inicio" className={`rounded-md md:mb-8 ${angosto ? "md:mx-auto" : "md:px-1.5"}`}>
        <Marca compacta={angosto} nombreEnEscritorio />
      </Link>
      <nav aria-label="Principal" className="flex min-w-0 flex-1 gap-0.5 overflow-x-auto md:flex-col md:overflow-visible">
        {menu.map((item) => (
          <Enlace key={item.a} item={item} angosto={angosto} />
        ))}
      </nav>
      <div className={angosto ? "md:mx-auto" : ""}>
        <MenuCuenta angosto={angosto} />
      </div>
    </header>
  );
}

/** Armazón de la aplicación: el margen con la navegación del rol y, a su derecha, el contenido. */
export function Shell() {
  const ubicacion = useLocation();
  const enEditor = VISTAS_EDITOR.some((r) => r.test(ubicacion.pathname));

  return (
    <div className={`flex flex-col bg-fondo md:flex-row ${enEditor ? "h-screen" : "min-h-full"}`}>
      <Margen angosto={enEditor} />
      <main className={`min-w-0 flex-1 ${enEditor ? "min-h-0" : ""}`}>
        {/* Cada vista entra con un fundido breve; si llega por una transición de vista, esa ya la anima. */}
        <m.div
          key={ubicacion.pathname}
          initial={hayTransicionEnCurso() ? false : ENTRADA.initial}
          animate={ENTRADA.animate}
          transition={transicion("normal")}
          className={enEditor ? "h-full" : "min-h-full"}
        >
          {/* Las vistas diferidas muestran un esqueleto mientras llegan. */}
          <Suspense fallback={<EsqueletoPagina texto="Cargando la vista…" />}>
            <Outlet />
          </Suspense>
        </m.div>
      </main>
    </div>
  );
}

/**
 * Cabecera de página con título y acciones a la derecha. El contenido se
 * alinea al margen, como se escribe en un cuaderno, y no se centra.
 */
export function Pagina({ titulo, bajada, acciones, children, ancho = "normal" }: { titulo: string; bajada?: React.ReactNode; acciones?: React.ReactNode; children?: React.ReactNode; ancho?: "normal" | "completo" }) {
  return (
    <div className={`px-5 pb-16 pt-8 sm:px-10 md:pt-12 lg:px-14 ${ancho === "normal" ? "max-w-[1180px]" : ""}`}>
      <header className="mb-10 flex flex-wrap items-end justify-between gap-x-8 gap-y-4">
        <div className="min-w-0">
          <h1 className="titular text-[34px] leading-[1.05] text-tinta sm:text-[40px]">{titulo}</h1>
          {bajada ? <p className="mt-3 max-w-[62ch] text-[15px] leading-relaxed text-tinta-2">{bajada}</p> : null}
        </div>
        {acciones ? <div className="flex shrink-0 items-center gap-2.5">{acciones}</div> : null}
      </header>
      {children}
    </div>
  );
}
