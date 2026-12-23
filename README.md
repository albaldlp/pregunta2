# Los de siempre

Juego familiar de votaciones para móvil: 12 familiares, 24 preguntas, revelación sincronizada con suspense, botón «Yo también», cartas especiales cada cinco preguntas y podio final con confeti. Hasta 12 jugadores a la vez, cada uno desde su móvil, sin registrarse.

- **Web:** HTML + CSS + JavaScript (Vite). Se publica gratis en GitHub Pages.
- **Datos y tiempo real:** Supabase (plan gratuito, sobra para 12 jugadores).

## Cómo está protegido

- **Las fotos y los nombres NO están en este repositorio.** Viven en una tabla privada de Supabase y solo se entregan a quien ya está dentro de una partida (con el código).
- El navegador **no puede leer ni escribir tablas directamente**. Todo pasa por funciones del servidor (`supabase/schema.sql`) que comprueban un token secreto que cada jugador guarda en su móvil.
- Un voto por jugador y pregunta, impuesto por la base de datos. Solo el administrador puede empezar, abrir rondas especiales, cerrar votaciones, abrir duelos y avanzar.
- Los resultados y quién ha votado a quién no se entregan a los jugadores hasta que termina la cuenta atrás de revelación fijada por el servidor. El ranking global no se puede consultar hasta el final.
- Las preguntas familiares propuestas en la sala son anónimas: el administrador ve el texto para aprobarlo o rechazarlo, pero el servidor nunca le devuelve quién lo escribió.
- Los votos de la carta «Al revés» y los votos extra del duelo no cuentan para la clasificación final.
- La clave `anon` de Supabase es pública por diseño (va en la web). **Nunca uses la clave `service_role` en este proyecto.**
- La web lleva `noindex` y `robots.txt` para que Google no la indexe.

Límite honesto: cualquiera que conozca el código de una partida activa podría entrar y ver las fotos mientras la partida existe. No compartas el código fuera de la familia. Quien esté dentro también podría hacer una captura de pantalla.

## 1. Crear la base de datos (Supabase)

1. Crea una cuenta gratuita en <https://supabase.com> y un proyecto nuevo (elige región UE). Guarda la contraseña de la base de datos.
2. Abre **SQL Editor > New query**, pega todo `supabase/schema.sql` y pulsa **Run**. Es seguro repetirlo y también sirve para actualizar una instalación anterior sin borrar partidas.
3. En otra consulta nueva, pega el contenido de `private/seed.sql` (el archivo que tienes aparte, con los nombres y las fotos) y pulsa **Run**. Si el editor se queda lento, ejecútalo en dos o tres trozos (cada `insert ... ;` es independiente).
4. Ve a **Project Settings > API** y copia la **Project URL** y la clave **anon public**.
5. En **Realtime > Settings** comprueba que está permitido el acceso público a los canales (*Allow public access*). Si no lo estuviera, el juego sigue funcionando igual: se refresca solo cada 4 segundos.

> El plan gratuito pausa los proyectos tras una semana sin actividad. Si pasa, entra al panel y pulsa **Restore**.

## 2. Probarlo en tu ordenador (opcional)

```bash
npm install
cp .env.example .env.local     # y rellena la URL y la clave anon
npm test
npm run dev
```

## 3. Publicar en GitHub Pages

1. Crea un repositorio en GitHub y sube **todo este proyecto**. `private/` ya está en `.gitignore`: comprueba que no se sube.
2. En el repositorio: **Settings > Secrets and variables > Actions > pestaña Variables > New repository variable** y crea dos variables:
   - `VITE_SUPABASE_URL` con la Project URL
   - `VITE_SUPABASE_ANON_KEY` con la clave `anon public`
3. **Settings > Pages > Build and deployment > Source: GitHub Actions**.
4. Haz un cambio en `main` (o ve a **Actions > Publicar en GitHub Pages > Run workflow**). A los 1-2 minutos la web estará en `https://TU-USUARIO.github.io/NOMBRE-DEL-REPO/`.

## 4. Jugar y compartir

1. El administrador abre el enlace y pulsa **Crear partida**; elige su foto.
2. Aparece un código de 6 caracteres. Pulsa **Copiar enlace para invitar** y envíalo al grupo (el código ya va dentro del enlace).
3. Cada persona abre el enlace, entra y elige su foto. Las plazas son únicas: no se pueden repetir.
4. En la sala, cada persona puede proponer opcionalmente una **pregunta de la familia**. El administrador la aprueba o rechaza sin saber quién la escribió.
5. El administrador pulsa **Empezar partida**. Todos ven la misma pregunta y las fotos mezcladas en un orden aleatorio que cambia en cada pregunta; votan (un voto, sin cambios) y ven cuántos han votado.
6. El administrador pulsa **Cerrar votación y revelar** (si faltan votos pide una segunda pulsación). Todos ven la cuenta atrás y el resultado a la vez, con porcentajes sin decimales y quién ha votado a quién.
7. Tras revelar, cualquiera puede pulsar **«Yo también lo he hecho»** para confesarse. El botón se puede retirar y no afecta a la clasificación.
8. En las preguntas 5, 10, 15 y 20 sale una **carta especial**: «Al revés», «Prueba viviente», «Duelo» o «Pregunta de la familia». En «Prueba viviente», alguien cuenta un momento real que demuestre por qué la persona ganadora encaja con la pregunta. El administrador abre la ronda cuando la familia ha leído la carta.
9. Si sale **Duelo**, tras el primer resultado las personas finalistas pueden defender por qué encajan con la pregunta o contar una prueba viviente, y se hace una segunda votación solo entre ellas.
10. Tras la última pregunta aparecen el podio y la clasificación completa.

Casos cubiertos: empates (en cada ronda, en «Al revés», en el duelo y en el final), cero votos, recarga durante la carta, la cuenta atrás, los resultados o el duelo, móvil que se desconecta (se recupera solo), administrador desconectado (los demás ven un aviso y la partida espera), jugadores que entran con la partida ya empezada (si su plaza está libre), y plazas ocupadas por error (el administrador puede echar a alguien desde la sala con la ×).

**Si pierdes el móvil o borras los datos del navegador:** entra de nuevo con el código y elige tu foto. Si tu plaza lleva más de 45 segundos desconectada, este dispositivo la recupera con todos tus votos. Si el administrador pierde su sesión, puede recuperar su plaza igual.

## 5. Cambiar fotos o nombres

Las fotos están en la carpeta privada `private/photos/` y los nombres en `private/family.json` (no se suben a GitHub).

1. Sustituye el archivo `.jpg` (mejor vertical 4:5, unos 360×450 px o más, con la cara centrada).
2. Si cambias un nombre, edítalo en `private/family.json`.
3. Ejecuta `npm run seed` (genera `private/seed.sql`) y pega el resultado en el SQL Editor de Supabase. Se actualiza lo existente.

Para añadir más familiares habría que ampliar el límite de 12 (hoy la pantalla está pensada para 12).

## 6. Cambiar preguntas y textos

- Preguntas: `src/config/questions.js`. Añade, borra o edita líneas; el número total se ajusta solo. Los 12 familiares aparecen en todas automáticamente. Si cambias el número, actualiza también la frase de portada.
- Cartas especiales: `src/config/cards.js`.
- Frase de portada y mensajes del ganador: `src/config/settings.js`.
- Colores y estilos: `src/styles/main.css`.

## Estructura

```
src/config/       preguntas, cartas especiales y textos
src/game/         lógica pura (ranking, empates, porcentajes y duelo)
src/lib/          conexión con Supabase y tiempo real
src/ui/screens/   pantallas (portada, identidad, sala, carta, voto, espera,
                  revelación, resultados y final)
src/styles/       estilos
supabase/         esquema SQL con las reglas y la seguridad
scripts/          generador de la semilla privada
tests/            pruebas de la lógica pura
private/          fotos y nombres (solo en tu ordenador; ignorado por git)
```
