# CLAUDE.md

Plataforma web para modelar diagramas entidad-relación en notación de Chen, con retroalimentación generada por modelos de lenguaje. Es el desarrollo de una memoria de titulación (Universidad de Talca): el código, sus decisiones y sus límites se citan en el documento, así que la trazabilidad importa tanto como que funcione. El README tiene la puesta en marcha, las variables de entorno y el estado de cada iteración; léelo antes de cambiar algo grande.

## Comandos

Todos se ejecutan **en la raíz** (workspaces de npm). Dentro de `client/` o `server/` solo se levanta esa mitad.

```bash
npm run dev          # servidor (3000) y cliente (5173)
npm test             # Vitest de servidor y cliente
npm run typecheck    # shared, server y client
npm run lint         # ESLint en los tres paquetes
npm run test:visual  # regresión visual con Playwright (levanta su propia instancia)
```

- Una prueba suelta: `npm test -w server -- grupos` o `npm test -w client -- diagramador/estado`.
- `node scripts/dev-verificacion.mjs`: instancia aparte (cliente 5175, API 3002) con base en memoria y docente de prueba; `node scripts/sembrar-verificacion.mjs` le carga datos de ejemplo. Úsala para revisar vistas sin tocar `server/data/` ni `server/.env`.
- `node scripts/dev-verificacion.mjs --volumen`: la misma instancia, pero sobre `server/data/volumen.db`, que la primera vez se llena con un semestre de datos (`server/src/db/volumen.ts`: 72 estudiantes, cuatro grupos, rutas, soluciones y retroalimentaciones). Para ver la plataforma con volumen real; se regenera borrando ese archivo.
- Antes de dar algo por terminado: `npm run typecheck`, `npm run lint` y `npm test`. Si cambió la interfaz, también `npm run test:visual`.

## Estructura

- `shared/`: esquemas Zod y tipos que usan ambos lados. Aquí viven las reglas del dominio: notación y conexiones (`diagrama.ts`), validación de notación (`validacion.ts`), requisitos de publicación (`ejercicios.ts`) y la descripción en texto del diagrama para el modelo (`serializacion.ts`). Una regla que deben respetar cliente y servidor va aquí, no duplicada.
- `server/src/<módulo>/`: `rutas.ts` (Express: valida con el esquema de `@der/shared`, llama al servicio y responde) y `servicio.ts` (lógica y SQL con better-sqlite3, síncrono). `crearApp()` en `app.ts` arma la app sin levantarla; las pruebas la usan directo.
- `client/src/`: `vistas/` por rol (`estudiante`, `docente`, `comunes`, `acceso`), `diagramador/` (React Flow + store de Zustand en `estado.ts`), `ia/`, `retroalimentacion/`, `componentes/` compartidos.

## Convenciones

- **Todo en español**: identificadores, archivos, rutas de la API, mensajes, comentarios, pruebas y commits. Las únicas excepciones son las API de las bibliotecas.
- Los comentarios explican el porqué o la regla de negocio, no lo que el código ya dice. Las funciones de servicio y las rutas llevan un JSDoc que nombra su historia de usuario (`/** HU-14. Quitar un integrante. */`).
- Las pruebas se agrupan por historia: `describe("HU-14 grupos", ...)`.
- Commits: el título empieza con la parte de la aplicación que se tocó, no con la iteración: `Diagramador: <qué cambió> (HU-xx)`, `Retroalimentación: ...`, `Despliegue: ...`. Si el commit toca varias partes, empieza con la iteración y luego nombra las partes: `Iteración N (Diagramador, Retroalimentación): <qué cambió> (HU-xx)`. La HU va al final cuando el cambio pertenece a una historia. El cuerpo explica el comportamiento y los motivos. Un commit por unidad coherente de trabajo.
- Al cerrar una iteración se actualiza la sección "Estado del desarrollo" del README, en el mismo estilo: qué hace, dónde vive, qué queda pendiente y las limitaciones conocidas.

### Servidor

- Errores: se lanza `ErrorHttp(estado, mensaje, campos?, codigo?)` desde el servicio; `manejadorErrores` lo traduce a `{ error, campos?, codigo? }`. Los `ZodError` se convierten solos en un 400 con los campos. Cuando el cliente necesita distinguir el motivo, se usa `codigo` (por ejemplo, `notacion-pendiente`).
- Los handlers asíncronos se envuelven con `asincrono()` (Express 4 no captura promesas rechazadas).
- Migraciones: archivos `server/src/db/migraciones/NNN_nombre.sql` que se aplican en orden en cada arranque. Nunca se edita una migración ya aplicada: se agrega la siguiente.
- Las pruebas del servidor usan supertest contra `crearApp()` con SQLite en memoria (`server/vitest.config.ts`); las que tocan la base la cierran con `cerrarDb()` en `afterEach` para partir limpias.

### Cliente

- Las peticiones pasan por `api()` en `client/src/api/cliente.ts`, que adjunta el token y normaliza los errores en `ErrorDeApi`.
- Colores solo con los tokens de `estilos.css` (`bg-superficie`, `text-tinta-2`, `border-linea`, ...), nunca con hex sueltos: el modo oscuro redefine las variables bajo `[data-tema="oscuro"]`. `test/contraste.test.ts` comprueba el contraste de los pares.
- Animaciones con las constantes de `movimiento.ts` (duraciones, curva y resortes), no con valores nuevos.
- Avisos con `Avisos.tsx` y confirmaciones con `Dialogo.tsx`. Las vistas pesadas se cargan de forma diferida y se registran en `vistasDiferidas.ts`.
- Un cambio visual intencional se acepta con `npm run test:visual -- --update-snapshots`, y solo después de mirar las capturas nuevas.

## Invariantes que no se pueden romper

- **El diagrama de referencia de un ejercicio nunca llega al navegador del estudiante.** Solo se usa en el servidor para armar el prompt.
- **Cualquier cambio en el prompt** (`server/src/retroalimentacion/prompt.ts`: instrucciones, esquema o formato de entrada) sube `VERSION_PROMPT` (`AAAA-MM-DD.n`). Cada retroalimentación guarda esa versión: es la trazabilidad del experimento.
- **El navegador nunca habla con los proveedores de IA.** Las URL viven solo en `server/src/ia/adaptadores/urls.ts`, la CSP solo permite `connect-src 'self'` y no admite scripts en línea (por eso el script del tema está en `public/tema-inicial.js`).
- **Las claves de IA** se guardan cifradas (AES-256-GCM, `server/src/ia/cifrado.ts`), atadas a su dueño y a su proveedor, y nunca se devuelven: solo sus últimos cuatro caracteres. Los mensajes de error de los proveedores no se reenvían al cliente; se traducen a códigos propios.
- Sin `IA_CLAVE_MAESTRA` la IA queda deshabilitada y el resto debe seguir funcionando.
- Hay una sola cuenta de docente, creada desde el entorno. El registro público crea siempre estudiantes, y el rol no se cambia desde la aplicación.
- No se pide retroalimentación mientras el diagrama tenga observaciones de notación: el servidor la rechaza con `notacion-pendiente` sin consultar al proveedor.

## Cuidado con

- `server/.env` y `server/data/` no se suben. Las contraseñas de las cuentas de ejemplo están en el repositorio: nunca se registra una clave de IA real en ellas.
- Vite usa `strictPort`: si 5173 (o 5174/5175 en las otras instancias) está ocupado, falla en vez de cambiar de puerto. Normalmente significa que quedó corriendo una instancia anterior.
