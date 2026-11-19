# Plataforma DER

Plataforma web para el modelado de diagramas entidad-relación en notación de Chen, con retroalimentación generada por modelos de lenguaje. Memoria de titulación, Universidad de Talca.

## Estructura

```
shared/   Tipos y esquemas de validación (Zod) compartidos entre cliente y servidor
server/   API con Express, SQLite (better-sqlite3), JWT y bcrypt
client/   Aplicación React con Vite, React Router, Zustand, React Flow y Tailwind
```

## Requisitos

Node.js 20 o superior y npm 10.

## Puesta en marcha

```bash
npm install
cp server/.env.example server/.env   # y ajustar los valores
npm run dev
```

Los tres comandos se ejecutan **en la raíz del proyecto**, no dentro de `client/` ni de `server/`. Ahí `npm run dev` levanta solo esa mitad: si se ejecuta dentro de `client/` arranca Vite sin la API, y cualquier petición falla con un error de conexión.

El servidor queda en `http://localhost:3000` y el cliente en `http://localhost:5173`. En el primer arranque el servidor crea la base de datos en `server/data/plataforma.db`, aplica las migraciones y crea la cuenta única de docente con los datos del archivo `.env`.

## Comandos

| Comando | Qué hace |
|---|---|
| `npm run dev` | Levanta servidor y cliente a la vez |
| `npm test` | Ejecuta las pruebas de servidor y cliente con Vitest |
| `npm run typecheck` | Comprueba tipos en los tres paquetes |
| `npm run lint` | Revisión estática con ESLint (variables sin uso, dependencias de hooks) |
| `npm run db:migrar` | Aplica las migraciones pendientes sin levantar el servidor |

## Despliegue

Desplegada, la plataforma es un solo servicio: el servidor entrega la API y el cliente compilado en el mismo puerto.

```bash
npm run build -w client   # compila el cliente en client/dist
npm start                 # servidor en modo producción
```

`railway.json` y `railpack.json` dejan estos dos pasos configurados para Railway, con Node 22 y la comprobación de salud en `/api/salud`. En modo producción no hay valores por defecto para los datos sensibles, así que el servicio necesita estas variables:

| Variable | Valor |
|---|---|
| `JWT_SECRETO` | Cadena larga y aleatoria |
| `DOCENTE_NOMBRE`, `DOCENTE_CORREO`, `DOCENTE_CONTRASENA` | La cuenta única de docente. Solo se usan si la base no tiene docente: con una base trasladada, el docente sigue siendo el que ya tenía, con su contraseña |
| `IA_CLAVE_MAESTRA` | 32 bytes en base64. Cifra las claves de IA de los usuarios; sin ella el acceso a IA queda deshabilitado (el resto funciona). Si cambia, cada usuario debe volver a registrar su clave |
| `IA_TIEMPO_ESPERA_MS` | Opcional. Espera máxima de una respuesta del proveedor de IA (90000 por defecto) |
| `IA_UNIVERSIDAD_*` | Opcionales. Modelo por defecto en el equipo de la universidad; ver la sección siguiente |
| `DB_RUTA` | Ruta del archivo SQLite dentro de un volumen persistente: `/data/plataforma.db` |
| `DATOS_EJEMPLO` | Opcional. Con `1`, el primer arranque carga estudiantes, ejercicios y un grupo de ejemplo. No usar con una base trasladada |
| `EJEMPLO_CONTRASENA` | Opcional. Contraseña de los estudiantes de ejemplo |

El puerto lo define el alojamiento con `PORT`. Sin un volumen, la base de datos se pierde en cada despliegue. Las claves (`JWT_SECRETO`, `IA_CLAVE_MAESTRA`) se generan así y se guardan solo en las variables del servicio:

```bash
node -e "console.log(require('crypto').randomBytes(32).toString('base64'))"
```

Nunca se debe registrar una clave de IA real en las cuentas de ejemplo de un despliegue: sus contraseñas están en este repositorio.

### Railway, paso a paso

1. En Railway, crear un proyecto con **Deploy from GitHub repo** y elegir este repositorio (rama `main`). Railway lee `railway.json`: compila el cliente y arranca con `npm start`. Railway despliega lo que está en GitHub, así que lo que no se haya subido con `git push` no llega. También se puede subir la carpeta local con `railway up`, que respeta `.gitignore` y `.railwayignore`.
2. En el servicio, **Variables**: definir las de la tabla, con `DB_RUTA=/data/plataforma.db`.
3. En el servicio, **Add Volume**, montado en `/data`.
4. En **Settings → Networking**, **Generate Domain** para obtener la dirección pública.

#### Modelo de la universidad

Quien no conecta una cuenta propia en Acceso a IA usa el modelo por defecto, que corre en el equipo con GPU de la universidad (Ollama o `llama-server`, con la API en el formato de OpenAI). El modelo escucha solo en el `127.0.0.1` del equipo, así que el servidor abre él mismo una conexión SSH y reenvía por ahí las solicitudes a un puerto local (`server/src/ia/universidad/tunel.ts`). Si el servidor está en la red de la universidad, la conexión va directo al equipo (172.17.18.13); desde fuera, el equipo no es accesible y se agrega un servidor de salto con `IA_UNIVERSIDAD_SALTO` (doble salto: salto → equipo). Si la conexión se cae, reintenta solo; mientras tanto, las solicitudes fallan con `universidad-no-disponible` y el resto de la plataforma sigue igual.

| Variable | Valor |
|---|---|
| `IA_UNIVERSIDAD_MODELO` | El modelo que se pide al servidor del equipo, por ejemplo `gemma4:31b`. Sin ella no hay modelo por defecto |
| `IA_UNIVERSIDAD_DESTINO` | `usuario@host[:puerto]` del equipo, por ejemplo `alumno03@172.17.18.13`. Con ella el servidor abre el túnel |
| `IA_UNIVERSIDAD_SALTO` | Opcional. `usuario@host[:puerto]` del servidor de salto, solo si el servidor de la plataforma está fuera de la red de la universidad. Con salto, `IA_UNIVERSIDAD_DESTINO` es el equipo tal como lo ve el salto |
| `IA_UNIVERSIDAD_CLAVE_SSH` | Clave privada SSH dedicada, en base64 (la misma para el salto y el equipo) |
| `IA_UNIVERSIDAD_HUELLAS` | Huella ED25519 del equipo (`SHA256:...`). Con salto, las dos separadas por una coma: la del salto y la del equipo |
| `IA_UNIVERSIDAD_PUERTO_REMOTO` | Puerto del modelo en el `127.0.0.1` del equipo (11503 por defecto) |
| `IA_UNIVERSIDAD_SIMULTANEAS` | Solicitudes que se atienden a la vez (2 por defecto); debe coincidir con `OLLAMA_NUM_PARALLEL` |
| `IA_UNIVERSIDAD_EN_ESPERA`, `IA_UNIVERSIDAD_ESPERA_MS` | Cuántas pueden esperar turno (40) y cuánto (120000 ms); pasado eso, `universidad-ocupada` |
| `IA_UNIVERSIDAD_IMAGENES` | `1` si el modelo lee imágenes (para importar diagramas) |
| `IA_UNIVERSIDAD_RAZONAMIENTO` | `0` para que el modelo responda sin razonar antes (envía `reasoning_effort: "none"`, que Ollama traduce a `think: false`). Sin ella, el modelo razona como venga configurado |
| `IA_UNIVERSIDAD_URL` | Solo en desarrollo, en lugar del túnel: la dirección de un túnel propio. Desde la red de la universidad: `ssh -N -L 11508:127.0.0.1:11508 alumno03@172.17.18.13` y `http://127.0.0.1:11508/v1` |

Puesta en marcha:

1. Generar una clave solo para esto, sin frase: `ssh-keygen -t ed25519 -N "" -C plataforma-railway -f ~/.ssh/id_ed25519_plataforma`.
2. Autorizarla con restricciones, para que solo sirva para el reenvío del modelo y no abra una terminal. Si se usa salto, en `~/.ssh/authorized_keys` del salto: `restrict,port-forwarding,command="/bin/false",permitopen="<ip del equipo>:22" ssh-ed25519 AAAA... plataforma-railway`. En el del equipo, siempre: `restrict,port-forwarding,command="/bin/false",permitopen="127.0.0.1:11503" ssh-ed25519 AAAA... plataforma-railway`.
3. Obtener las huellas ED25519 del equipo (y del salto, si se usa) (`ssh-keygen -l -F <host>` muestra las que ya están en `known_hosts`) y la clave en base64 (en PowerShell: `[Convert]::ToBase64String([IO.File]::ReadAllBytes("$HOME\.ssh\id_ed25519_plataforma"))`).
4. En el equipo, dejar el servidor del modelo corriendo de forma permanente, escuchando en `127.0.0.1:11503`, con `OLLAMA_NUM_PARALLEL` igual a `IA_UNIVERSIDAD_SIMULTANEAS` y `OLLAMA_KEEP_ALIVE=-1` para que el modelo no se descargue de la GPU.
5. Definir las variables en el servicio. El registro del servicio dice cuándo el túnel queda conectado y por qué se cae.

Configuración del despliegue (noviembre de 2026). El equipo es el de la GPU del laboratorio (RTX 5090, 32 GB), donde cada cuenta tiene un Ollama propio administrado por el laboratorio: un servicio de usuario de systemd (`ollama-personal`) que escucha en `127.0.0.1:11508` y lee `~/.config/ollama/env`. Se usa ese en lugar de uno propio en 11503, así que `IA_UNIVERSIDAD_PUERTO_REMOTO=11508` y el `permitopen` del equipo apunta a ese puerto. En el archivo `env`: `OLLAMA_NUM_PARALLEL=4`, `OLLAMA_KEEP_ALIVE=-1`, `OLLAMA_CONTEXT_LENGTH=16384` y `OLLAMA_FLASH_ATTENTION=1`. La cuenta no tiene *linger*, así que el servicio solo corre mientras haya una sesión abierta: la conexión del túnel cuenta como sesión y lo levanta (comprobado), pero si el túnel se cae, Ollama se detiene y la primera solicitud después de reconectar espera unos 17 s a que el modelo vuelva a la GPU.

El modelo es Gemma 4 26B (`gemma4:26b`, MoE con unos 4B parámetros activos, Q4_K_M, lee imágenes), sin razonamiento (`IA_UNIVERSIDAD_RAZONAMIENTO=0`). Se eligió con una prueba de carga sobre los casos del benchmark, con el mismo prompt y esquema que la plataforma: razonando, cuatro solicitudes a la vez tardaban una mediana de 93 s y hasta 137 s, por encima del tiempo de espera de 90 s; sin razonar, 8,6 s con cuatro a la vez y 20 s con ocho (cuatro en cola), todas con formato válido. En una revisión a mano de los seis casos con errores sembrados (una repetición), sin razonamiento detectó 13 de 18 errores y razonando 12 de 18 (una respuesta con JSON inválido), así que no se observó una pérdida clara. Usa unos 23 GB de VRAM con cuatro espacios de 16384 tokens.

### Trasladar la base de este equipo

Sirve para partir el despliegue con las cuentas, ejercicios, grupos y soluciones que ya existen en `server/data/plataforma.db`. Se hace una sola vez, al comenzar: lo que se haga después en el despliegue se perdería si se vuelve a trasladar.

1. Generar la clave maestra del despliegue (el comando de arriba) y exportar la base con ella. La copia vuelve a cifrar las claves de IA con esa clave, porque en este equipo están cifradas con la de desarrollo, que es pública:

   ```bash
   IA_CLAVE_MAESTRA_DESTINO=<clave del despliegue> npm run db:exportar -w server
   ```

   Deja `server/data/despliegue/plataforma.db.entrante`, un solo archivo con todo lo de la base aunque el servidor local esté corriendo, y avisa de las cuentas cuya contraseña está en el repositorio: hay que cambiarlas antes de publicar. Con `--sin-claves`, en vez de cifrarlas de nuevo, quita las claves de IA y cada usuario vuelve a registrar la suya.
2. Poner esa misma clave en la variable `IA_CLAVE_MAESTRA` del servicio.
3. Subir el archivo al volumen con el SSH de Railway (requiere la [CLI de Railway](https://docs.railway.com/cli) y registrar una clave SSH la primera vez que se usa `railway ssh`). El usuario es el dominio del servicio:

   ```bash
   scp server/data/despliegue/plataforma.db.entrante <dominio>@ssh.railway.com:/data/plataforma.db.entrante
   ```

4. Reiniciar el servicio (**Restart** en Railway, o `railway redeploy`). Al arrancar, antes de abrir la base, el servidor adopta `plataforma.db.entrante` si es una base válida de la plataforma (`server/src/db/entrante.ts`): la pone en lugar de la actual, que queda como `plataforma.db.anterior-<fecha>`. Una copia dañada, por ejemplo por una subida cortada, se renombra como `.rechazada` y el servidor sigue con la base que tenía. El registro del servicio dice cuál de las dos cosas pasó.

Limitaciones conocidas del despliegue: el correo de recuperación de contraseña todavía no se envía (el enlace queda en el registro del servicio, ver HU-03), y SQLite en un volumen no tiene respaldos automáticos: conviene bajar una copia de vez en cuando con `scp` en sentido inverso.

## Roles

Dos roles: estudiante y docente. Existe una sola cuenta de docente, creada en la puesta en marcha; nunca se crea desde la aplicación. El registro público crea siempre cuentas de estudiante.

## Estado del desarrollo

Iteración 1 (7 al 11 de septiembre de 2026): registro (HU-01), sesión (HU-02) y shell de la aplicación por rol. El resto de las vistas existe como marcador de posición, siguiendo el flujo de navegación definido en la memoria.

Iteración 2 (14 al 25 de septiembre de 2026), cerrada:

- Recuperación de contraseña (HU-03). El enlace es de un solo uso y vence a los `RECUPERACION_MINUTOS` (60 por defecto). Por ahora el correo no se envía: el mensaje con el enlace se imprime en la consola del servidor. El envío real se incorpora en el despliegue, reemplazando `server/src/correo.ts`.
- Perfil (HU-04): editar nombre, correo y contraseña. Cambiar el correo o la contraseña exige la contraseña actual; el rol no se puede cambiar.
- Cuentas de estudiante (HU-05): listado con búsqueda y filtro por estado, grupos de cada cuenta, desactivar, reactivar y eliminar. La eliminación borra en cascada diagramas, retroalimentaciones y pertenencias, y deja una constancia en la tabla `cuenta_eliminada` (migración `002`).
- Diagramador en notación de Chen (HU-06), en `client/src/diagramador/`: entidades fuertes y débiles; relaciones simples e identificadoras de cualquier grado, incluidas las recursivas con roles; atributos simples, clave, clave parcial, multivaluados, derivados y compuestos; participación (línea doble) y cardinalidad (1, N, M) en notación clásica. Las reglas de conexión y el esquema del documento están en `shared/src/diagrama.ts`.

Iteración 3 (28 de septiembre al 9 de octubre de 2026):

- Guardado del diagrama (HU-09). El documento se guarda como JSON en `diagrama.contenido_json` (y la referencia de un ejercicio en `ejercicio.referencia_json`). El guardado es automático, 1,5 s después del último cambio, con un indicador en la barra del diagramador, Ctrl+S para forzarlo y aviso al cerrar la pestaña con cambios pendientes (`client/src/diagramador/useGuardado.ts`). El servidor rechaza documentos incoherentes: ids repetidos o conexiones que no unen elementos válidos (`problemasDeCoherencia` en `shared/src/diagrama.ts`). Cada diagrama es visible solo para su dueño.
- Práctica libre (HU-10): listado propio, crear con un enunciado opcional, abrir junto al enunciado editable y eliminar. No ofrece retroalimentación.
- Edición (HU-07): deshacer y rehacer (Ctrl+Z, Ctrl+Y), hasta 100 pasos, agrupando cada acción (escribir un nombre, mover, eliminar un nodo con sus conexiones) en un solo paso. Eliminar pide confirmación solo si afecta a varios elementos o a una entidad o relación con conexiones; lo demás se recupera con deshacer.
- Validación de notación (HU-08), en `shared/src/validacion.ts`: entidades sin clave, relaciones con menos de dos participaciones, atributos sueltos, elementos sin nombre y nombres repetidos (sin distinguir mayúsculas, tildes ni espacios). Se marca cada elemento y se listan en la barra inferior, sin impedir guardar (sí impiden pedir retroalimentación).
- Ejercicios (HU-11, HU-12): listado con búsqueda y filtros, editor con minimundo, dificultad y diagrama de referencia, publicar y despublicar. Publicar exige minimundo, dificultad y una referencia con al menos una entidad (`requisitosPublicacion` en `shared/src/ejercicios.ts`), y un ejercicio publicado no puede quedar incompleto. Eliminar advierte los grupos y soluciones asociados. La importación desde una imagen (HU-23) aparece deshabilitada.
- Grupos (HU-14): crear, editar y eliminar grupos; agregar estudiantes activos y quitarlos. Quitar a un estudiante o eliminar el grupo conserva sus soluciones y retroalimentaciones. La ruta de ejercicios por nivel llega con HU-15.

Iteración 4 (9 al 23 de octubre de 2026), acceso a IA y retroalimentación. Por indicación del profesor guía se adelantó a la progresión por grupos (HU-15 a HU-17), que pasa a la iteración 5:

- Acceso a IA (HU-18), para ambos roles en `/acceso-ia`. Cada usuario conecta su propia cuenta de OpenRouter, Google Gemini, OpenAI o Anthropic en tres pasos: proveedor, clave y modelo (catálogo del proveedor, con búsqueda y filtros). La clave se comprueba con el proveedor, se guarda cifrada con AES-256-GCM (`server/src/ia/cifrado.ts`), atada a su dueño y a su proveedor, y nunca se vuelve a mostrar: solo sus últimos cuatro caracteres. Una clave con el prefijo de otro proveedor se rechaza antes de enviarla. Las direcciones de los proveedores viven solo en el servidor (`server/src/ia/adaptadores/urls.ts`), que usa sus SDK oficiales y traduce sus errores a códigos propios sin reenviar el mensaje del proveedor. Sin `IA_CLAVE_MAESTRA`, el acceso a IA queda deshabilitado y el resto de la plataforma sigue funcionando.
- Resolver un ejercicio, versión mínima (HU-13). El estudiante ve los ejercicios publicados por dificultad, con su avance, y resuelve cada uno con el minimundo junto al diagramador; puede marcarlo como terminado. La regla de acceso está en `puedeResolver` (`server/src/resolucion/acceso.ts`), lista para sumar la ruta del grupo. La referencia nunca llega al navegador.
- Retroalimentación (HU-19 a HU-22). Se pide desde la pestaña Retroalimentación, la barra del diagramador, Ctrl+Enter o la paleta, solo cuando el diagrama no tiene observaciones de notación: mientras haya alguna, el panel las lista para corregirlas y el servidor rechaza la solicitud (`notacion-pendiente`), para no gastar una consulta al modelo en faltas que la plataforma ya detecta. El servidor describe el diagrama en texto (`shared/src/serializacion.ts`): la solución con identificadores cortos y la referencia sin ellos. El prompt (`server/src/retroalimentacion/prompt.ts`, con versión) pide pistas sin revelar la referencia, sin puntaje y reconociendo equivalencias semánticas. La respuesta se valida, se recorta y se descartan las frases que nombran elementos que solo están en la referencia (una defensa razonable, no una garantía). Cada observación marca en el lienzo los elementos que menciona. Hay una solicitud a la vez por estudiante, un límite por cuenta, cancelación si el navegador se desconecta, historial privado y registro de intentos fallidos sin contenido.
- Seguridad: cabeceras con helmet y una política de contenido (CSP) que solo permite scripts propios y conexiones al mismo servidor; el navegador nunca habla con los proveedores.

Limitaciones conocidas: el prompt viaja a la cuenta del proveedor del estudiante, que con algunos proveedores podría ver la referencia en sus registros, y los niveles gratuitos pueden usar esos datos; cada estudiante puede elegir un modelo distinto (fijar uno para el experimento queda para la iteración 5).

Iteración 5 (26 de octubre al 6 de noviembre de 2026), en curso. Progresión por grupos:

- Ruta del grupo (HU-15), en la vista del grupo del docente. El docente asigna ejercicios publicados, los reordena dentro de su nivel y los quita. El nivel de cada ejercicio es su dificultad: si cambia, el ejercicio pasa al final de su nuevo nivel en todas las rutas. Un nivel no puede quedar vacío entre otros dos con ejercicios (`huecoEnRuta` en `shared/src/grupos.ts`); el servidor lo exige al asignar, quitar y cambiar la dificultad, y la vista deshabilita esas acciones. Quitar un ejercicio con soluciones pide confirmación y las conserva. Un ejercicio que está en una ruta no se puede despublicar. Vive en `server/src/grupos/ruta.ts` y `client/src/vistas/docente/grupo/RutaGrupo.tsx`.
- Agregar en lote (HU-14 y HU-15). Integrantes y ejercicios se agregan desde un panel que muestra a todos los candidatos con casillas, sin tener que buscarlos uno por uno (`client/src/componentes/SeleccionMultiple.tsx`): los estudiantes sin grupo aparecen primero, cada uno con su correo; los ejercicios, por nivel. Un filtro sin distinguir tildes acota la lista y "elegir los que coinciden" marca solo esos. Lo elegido viaja en una sola petición (`usuarioIds`, `ejercicioIds`) y entra todo o nada, en una transacción. La regla del hueco se revisa sobre la ruta que resulta del lote completo (`huecoAlAgregar`), así que un Básico y un Intermedio se pueden asignar juntos aunque el Intermedio solo no sea válido; el panel avisa antes de enviar.
- Progresión del estudiante (HU-16), en "Mis grupos", que reemplaza al listado provisorio de ejercicios publicados. Cada grupo muestra su avance y su ruta por nivel, con los ejercicios completados, disponibles y bloqueados, y cuántos faltan para el nivel siguiente. El nivel de menor dificultad está siempre desbloqueado y cada uno de los siguientes se desbloquea al completar el anterior (`server/src/progresion/calculo.ts`). El desbloqueo se registra al ocurrir (tabla `nivel_desbloqueado`, migración `005`), así que no se pierde si el estudiante desmarca un ejercicio o el docente agrega otro a un nivel completo. `puedeResolver` (`server/src/resolucion/acceso.ts`) exige que el ejercicio esté en la ruta de un grupo del estudiante y en un nivel desbloqueado; si no, responde como inexistente, así que el minimundo de un ejercicio bloqueado no llega al navegador. La regla vale también para guardar la solución y pedir retroalimentación.
- Avance del grupo (HU-17), bajo la ruta. Por integrante, el nivel alcanzado, los completados y el estado de cada ejercicio; por ejercicio, cuántos lo completaron; se ordena por nombre o por avance. Un ejercicio empezado abre la solución del integrante con el diagramador en solo lectura (`soloLectura` en `client/src/diagramador/Diagramador.tsx`) y sin su historial de retroalimentaciones. Vive en `server/src/grupos/avance.ts` y `client/src/vistas/docente/SolucionIntegrante.tsx`.
- Inicio del docente (mejora sin historia de usuario), en `/docente`, que reemplaza a los tres accesos sueltos. Tiene dos bloques:
  - **Grupos:** por grupo, sus integrantes y ejercicios, cuántos trabajaron esta semana, cuántos integrantes hay en cada nivel alcanzado (con la misma regla de la HU-16) y el avance promedio. La fila lleva al avance del grupo, o a armar su ruta si tiene integrantes y no tiene ejercicios.
  - **Esta semana:** estudiantes con actividad, ejercicios completados y retroalimentaciones pedidas, cada cifra comparada con la semana anterior.

  En el rediseño se quitaron los bloques "Requiere atención" y "Dónde se traban", y la cifra de niveles desbloqueados, para dejar el inicio en lo esencial. Lo que señalaban sigue a la vista en otra parte: un grupo sin ruta lo dice su fila, los estudiantes sin grupo el filtro "Sin grupo" de Cuentas, los borradores el filtro de Ejercicios, y el avance de cada grupo marca la última actividad de quien lleva más de `DIAS_SIN_ACTIVIDAD` (7) días sin tocar la ruta y cuántos completaron cada ejercicio.

  De las retroalimentaciones solo se muestra el total, porque el historial de cada estudiante es privado. Los datos salen de las tablas existentes, sin migración. Vive en `server/src/panel/servicio.ts` (`GET /api/panel`) y `client/src/vistas/docente/Inicio.tsx`.

- Modelo de la universidad (pedido del profesor guía, sobre HU-18 y HU-19). Quien no conecta una cuenta propia usa un modelo por defecto que corre en el equipo con GPU de la universidad; con una clave propia se usa siempre la propia, y una clave ilegible no cae al modelo por defecto, para que el usuario sepa que dejó de servir. La regla está en `credencial` (`server/src/ia/servicio.ts`) y, del lado del cliente, en `accesoEnUso` (`shared/src/ia.ts`). El servidor llega al equipo con un doble salto SSH que abre él mismo con la biblioteca `ssh2`, comprueba la huella de cada equipo y se reconecta solo (`server/src/ia/universidad/`). Como el equipo es uno solo, las solicitudes se atienden por turnos (`cola.ts`): un número fijo a la vez y las demás en orden de llegada, con tope de espera. Cada retroalimentación queda con proveedor `universidad` y el modelo exacto, y los fallos tienen motivos propios (`universidad-no-disponible`, `universidad-ocupada`) que sugieren conectar una cuenta. Sin `IA_CLAVE_MAESTRA` el modelo por defecto también queda deshabilitado, como el resto de la IA.
- Importación de imágenes (HU-23, HU-24), desde el botón de imagen del editor de ejercicios. El docente sube, arrastra o pega una imagen PNG, JPG o WEBP de hasta 4 MB; el servidor comprueba el formato real y el tamaño (`problemaDeImagen` en `shared/src/importacion.ts`) y la envía con su propio acceso a IA. El prompt de la importación tiene su propia versión (`VERSION_PROMPT_IMPORTACION` en `server/src/importacion/prompt.ts`) y pide un JSON con entidades, relaciones, participantes y atributos. `server/src/importacion/convertir.ts` lo valida elemento por elemento: renombra los repetidos, omite (y cuenta) lo que no se puede incorporar, como una relación con una entidad que no existe, y dibuja el resultado con `construirDiagrama`. Si la imagen no es un DER, responde `imagen-no-reconocible` sin generar nada. El borrador vuelve al editor sin tocar el ejercicio: se edita en el diagramador con un aviso de que puede tener errores, no se guarda ni se puede publicar hasta que el docente pulsa «Usar como referencia», y «Descartar» vuelve a la referencia guardada. Al guardar el acceso a IA se recuerda si el modelo admite imágenes según el catálogo del proveedor (`usuario.ia_modelo_imagenes`, migración `006`), así que un modelo sin visión se advierte antes de intentar. Cada conversión, resulte o no, deja una fila en la tabla `importacion` con el modelo, la versión del prompt, el motivo del fallo y los tokens, nunca con la imagen ni el diagrama. La ruta es `POST /api/importacion/:ejercicioId`, solo para el docente, con su propio lector de JSON de mayor tamaño.

Limitaciones conocidas de la importación:
- El diagrama no conserva la disposición de la imagen: las entidades se reparten en una grilla y los atributos alrededor de su dueño. «Ordenar el diagrama» lo reacomoda.
- Cada atributo lleva una sola marca (clave, clave parcial, multivaluado o derivado), y los subatributos de un compuesto son simples.
- Si el proveedor no informa si el modelo admite imágenes (OpenAI, por ejemplo), solo se sabe al intentarlo: un rechazo del modelo se informa como `modelo-sin-imagenes`.
- La calidad depende del modelo y de la imagen; no se midió con un conjunto de imágenes.

Limitaciones conocidas del modelo de la universidad: depende de que el equipo esté encendido y con el modelo corriendo, y de que el servidor de salto acepte la conexión; si no, los estudiantes sin clave propia no reciben retroalimentación. El modelo y la cantidad de solicitudes simultáneas se eligieron sin una prueba de carga con 20 estudiantes, que queda pendiente. Que el túnel esté conectado no garantiza que el modelo responda: eso solo se sabe al pedir.

Limitaciones conocidas del inicio del docente: la actividad se mide por el último cambio en una solución de la ruta (abrir el ejercicio por primera vez, editarlo o marcarlo como terminado). Mirar la ruta o volver a abrir un ejercicio sin editarlo no cuenta.

Limitaciones conocidas de la progresión: la marca de terminado es una por estudiante y ejercicio, así que un ejercicio completado cuenta en todos los grupos que lo tengan, mientras que el desbloqueo es por grupo. Un estudiante que sale de un grupo conserva sus soluciones, pero ya no puede abrir los ejercicios que solo estaban en esa ruta. Pendiente en esta iteración: envío de correo real, modelo fijo para el experimento y despliegue de evaluación.
