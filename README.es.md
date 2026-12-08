[English](README.md) · [Português](README.pt-BR.md) · **Español**

<a id="top"></a>

<p align="center">
  <a href="#instalar"><img src="docs/assets/readme/es/hero.svg" alt="Cortaí: envía los videos al chat, recibe el Reel listo. Un cabezal recorre las pistas de video, voz, subtítulos y música mientras entran los cortes y el subtítulo del teléfono se ilumina palabra por palabra." width="100%" /></a>
</p>

<h1 align="center">Cortaí</h1>

<p align="center"><strong>Envía los videos al chat. Recibe el Reel listo.</strong></p>

<p align="center">Una skill de edición de video con IA, de código abierto, para <strong>Claude Code</strong>, <strong>Codex</strong> y <strong>Gemini/Antigravity</strong>. Llamas a <code>/cortai</code> con tus grabaciones y transcribe, elige las mejores tomas, corta pausas y errores, corrige la luz y el color, agrega subtítulos animados, gráficos y música, y escribe el texto de la publicación. Todo funciona en tu computadora.</p>

<p align="center">
  <a href="LICENSE"><img src="https://img.shields.io/badge/licencia-MIT-f4b92e?labelColor=141414" alt="Licencia MIT" /></a>
  <a href="https://github.com/fabianmartinelli-fm/cortai/releases/latest"><img src="https://img.shields.io/github/v/release/fabianmartinelli-fm/cortai?label=versi%C3%B3n&amp;color=f4b92e&amp;labelColor=141414" alt="Última versión" /></a>
  <img src="https://img.shields.io/badge/Claude%20Code%20%C2%B7%20Codex%20%C2%B7%20Gemini-skill-ececec?labelColor=141414" alt="Skill para Claude Code, Codex y Gemini" />
</p>

<p align="center"><a href="#instalar"><strong>Instalar con un mensaje</strong></a> · <a href="#como-funciona">Cómo funciona</a> · <a href="#que-hace">Qué hace</a> · <a href="#medido-antes-de-entregar">Verificación</a> · <a href="#que-necesitas">Requisitos</a> · <a href="CHANGELOG.md">Novedades</a></p>

<a id="instalar"></a>

## Instala con un mensaje

Abre Claude Code, Codex o Gemini/Antigravity y pega:

```text
Instala o actualiza la skill Cortaí desde https://github.com/fabianmartinelli-fm/cortai. Lee el install.md del repositorio y sigue el procedimiento completo: ejecuta el instalador, revisa ffmpeg, node y uv, instala la skill de Remotion y dime cuándo reiniciar el agente. Pide autorización antes de descargar modelos grandes o de usar cualquier servicio de pago.
```

El agente lee [`install.md`](install.md), revisa lo que falta en tu equipo, muestra cada comando antes de ejecutarlo y pide permiso para instalar programas del sistema. Cuando termine, **reinicia el agente**.

<details>
<summary><strong>¿Prefieres la terminal?</strong> Un comando, igual en macOS, Linux y Windows</summary>

<br>

Con `uv` instalado:

```bash
uv run https://github.com/fabianmartinelli-fm/cortai/releases/latest/download/cortai_install.py
```

El instalador descarga la última versión publicada (sin cuenta de GitHub), instala la skill en cada agente que encuentre (Claude Code, Codex, Gemini/Antigravity), instala la skill de Remotion y las dependencias de Python, y al final revisa `ffmpeg`, `node` y `uv`.

| Opción | Qué hace |
|---|---|
| `--music` | Instala de antemano la música con IA (ACE-Step 1.5). Descarga unos 10 GB una sola vez. Sin ella, Cortaí la instala la primera vez que pidas música. |
| `--ref main` | Instala la rama de desarrollo en lugar de la última versión publicada. |
| `--no-remotion` | No instala la skill de Remotion (solo la Fase 1). |

**Programas necesarios antes** (una sola vez):

- **macOS** (con [Homebrew](https://brew.sh)): `brew install uv ffmpeg node git`
- **Windows** (PowerShell): `winget install astral-sh.uv Gyan.FFmpeg OpenJS.NodeJS.LTS Git.Git`
- **Linux** (Debian/Ubuntu): `sudo apt install ffmpeg nodejs npm git`, y `uv` con su instalador oficial: `curl -LsSf https://astral.sh/uv/install.sh | sh`. Remotion necesita Node 18 o más reciente; si tu distribución trae uno más antiguo, instálalo con NodeSource o nvm.

Cierra y vuelve a abrir la terminal después de instalar: un programa nuevo solo aparece en una ventana nueva. Después, **reinicia el agente**.

</details>

<details>
<summary><strong>¿Vas a contribuir?</strong> Instalación desde un clon</summary>

<br>

Clona el repositorio donde guardas tus proyectos, ejecuta `uv sync` dentro y crea un enlace en la carpeta de skills del agente:

```bash
git clone https://github.com/fabianmartinelli-fm/cortai ~/Developer/cortai
cd ~/Developer/cortai && uv sync
ln -sfn ~/Developer/cortai ~/.claude/skills/cortai     # Codex: ~/.codex/skills/cortai
```

En Windows, usa una junction (no pide administrador): `New-Item -ItemType Junction -Path "$env:USERPROFILE\.claude\skills\cortai" -Target "$env:USERPROFILE\Developer\cortai"`. El instalador detecta un clon de git y se niega a sobrescribirlo. Detalles en [`install.md`](install.md).

</details>

<a id="como-funciona"></a>

## Cómo funciona

<p align="center"><img src="docs/assets/readme/es/workflow.svg" alt="Tres pasos: pega un mensaje y tu agente instala Cortaí, envía tus videos con /cortai, recibe el Reel listo con el texto de la publicación." width="100%" /></p>

Abre el agente **dentro de la carpeta donde están tus videos** y usa, en este orden:

1. **`/cortai setup`**: una entrevista corta (nicho, cuentas en redes, público, tono de voz con 2 o 3 ejemplos tuyos, llamada a la acción, idioma, colores, fuentes y logo) que guarda tu perfil en `~/.cortai/perfil.md`. Es lo que hace que el guion y el texto de la publicación suenen a ti.
2. **`/cortai` + tus videos** en el mismo mensaje: arrastra los archivos, pega las rutas, indica la carpeta o envía un enlace. Una toma o todas las que grabaste, en el orden de la historia.
3. Cortaí edita solo y entrega `final.mp4` y el texto de la publicación. Al final te dice qué eligió, qué midió y qué no pudo comprobar.

¿Solo quieres probar? Graba un clip tuyo de 30 a 60 segundos (di una frase, equivócate a propósito y repítela) y envíalo con `/cortai`.

¿Quieres decidir cada paso? Pide "quiero aprobar el corte", "abre el panel" o usa `/cortai manual`. El panel tiene línea de tiempo, forma de onda, ajuste del corte arrastrando el borde y marcas de corrección con la tecla `M`.

Todo lo que se genera va a la subcarpeta `edit/`. Tus archivos originales no se tocan.

**¿No quieres salir en cámara?** Envía solo el audio de la narración. Cortaí arma el video con un escenario 3D y objetos que cuentan la historia.

<a id="que-hace"></a>

## Qué hace

<p align="center"><img src="docs/assets/readme/es/anatomy.svg" alt="Anatomía de una edición: fase 1 corte y color, fase 2 subtítulos animados, gráficos y música con IA opcional, fase 3 el texto de la publicación para cada red." width="100%" /></p>

| Fase | Qué hace |
|---|---|
| **0. Guion** (opcional) | `/cortai roteiro [tema]` investiga un tema en tendencia y escribe el guion en texto corrido, listo para el teleprompter del teléfono. |
| **1. Corte y color** | Transcripción local con alineación por palabra, mejor toma por pasaje, cortes en el silencio con J-cut, nivelación de voz, detección del perfil de color (normal o LOG) y estabilización de luz. Sale `cut.mp4`. |
| **2. Visual** | Subtítulos animados, titular de portada, cámara dinámica (zoom en los cortes y acercamiento lento), efectos, gráficos, efectos de sonido y música con IA, renderizados con Remotion. |
| **3. Publicación** | Texto para Instagram, TikTok, YouTube Shorts (con título) y LinkedIn, con hashtags y palabras clave. |

Funciona en **formato corto vertical** (Reels, TikTok, Shorts) y **formato largo horizontal** (YouTube, con subtítulos `.srt` y capítulos). El video vertical sale en 1080×1920, con el volumen normalizado para las redes.

### Efectos cinematográficos

La IA los elige según lo que dices, con un límite por video para que no se recargue.

| Efecto | Cuándo entra |
|---|---|
| **Frame break** | Apareces dentro de un marco y sales por el borde. |
| **Orbit** | Logos o palabras giran alrededor de tu cabeza cuando nombras varias herramientas. |
| **Pull-back reveal** | El plano retrocede y revela el contexto: un teléfono, una pared de pantallas, un título. |
| **Vertigo** | Te quedas quieto y el fondo se deforma: el momento de giro. |
| **Headline wall** | Una pared de titulares reales cuando el tema es noticia. |
| **UI world** | Tú dentro del producto: un prompt escribiéndose, código ejecutándose, una respuesta apareciendo. |
| **Cover story** | Portada de revista, con el título detrás de tu cabeza. |
| **Glass type** | La palabra clave en vidrio, deformando el video detrás. |
| **Doodle boil** | Flechas, círculos y subrayados a mano, con el trazo vivo. |
| **Paper cut** | Tú recortado en papel, con stickers en stop-motion. Bueno para listas. |
| **Mask reveal** | La escena nueva se abre detrás de tu silueta. |

Además: gráficos 3D (barras, monedas, nodos), contadores, curvas, tarjetas de interfaz, mockup de teléfono, checklist, comentario fijado, pantalla dividida, transiciones (flash, whip, zoom-through y otras) y marcadores en pantalla.

### Color

- **Estabilización de luz y balance de blancos**: el teléfono ajusta la exposición y el balance de blancos por su cuenta mientras grabas, y la imagen cambia de tono en cada corte. Cortaí encuentra puntos fijos de la pared, mide esa oscilación y la corrige cuadro a cuadro antes del corte. Solo entra cuando el video lo necesita.
- **Etalonaje por tramo**, con recuperación de altas luces y una viñeta fija que el zoom no recorta.
- **El video final coincide con el corte**: el render de la Fase 2 sale en BT.709 y se compara con `cut.mp4`.

### Música con IA

Compuesta en tu computadora por [ACE-Step 1.5](https://github.com/ace-step/ACE-Step-1.5) a partir del tema y el clima del video. Instrumental, mezclada bajo la voz, con licencia MIT (uso comercial permitido). Opcional, unos 10 GB la primera vez.

### Transcripción

[WhisperX](https://github.com/m-bain/whisperX), en local: Whisper transcribe y luego la **alineación forzada** ubica cada palabra contra el audio. Eso mantiene los subtítulos sincronizados y los cortes fuera de las palabras. Los modelos se descargan en la primera transcripción y quedan en caché. Sin clave de API.

### Panel y marca

Panel en grafito neutro (para no teñir cómo juzgas el color del video), fuentes locales (funciona sin internet) y una biblioteca de logos de tecnología e IA descargada de Wikimedia Commons. Sube el logo de tu empresa y el editor lo usa cada vez que se menciona la marca.

<a id="medido-antes-de-entregar"></a>

## Medido antes de entregar

<p align="center"><img src="docs/assets/readme/es/features.svg" alt="Funciones: J-cut, luz estable, auditoría del habla, limpieza de ruido, transiciones y marcadores, mirada a cámara. Cada una tiene un helper que mide." width="100%" /></p>

Cortaí no dice que quedó bien: lo mide. Cada etapa tiene una herramienta que devuelve números y un veredicto, y la entrega cita esos números y lo que quedó pendiente.

| Herramienta | Qué comprueba |
|---|---|
| `verify_cut.py` | Duración, chasquidos o palabras cortadas en cada unión, silencio muerto, cuadros negros, saturación del audio y el equilibrio de volumen entre tramos. |
| `audit_speech.py` | Lo que se **dice** en el corte: encuentra un falso comienzo escondido dentro de una palabra estirada y palabras que el corte debía conservar y perdió. |
| `rhythm_check.py` | El ritmo en números: el tramo más largo sin cambios, la parte del video en layouts, un final sin cierre, imagen congelada. |
| `audio_audit.py` | Loudness, pico real, silencio al inicio y al final y cortes de audio, cada uno con veredicto. |
| `voice_levels.py` | Frases dichas demasiado bajo respecto de tu propia media, antes de cerrar el corte. |
| `denoise_audio.py` | Ruido de fondo medido en tus pausas y, si hace falta, eliminado con un perfil tomado de ellas. |
| `stabilize_light.py` | Oscilación de exposición y de balance de blancos, antes y después de la corrección. |
| `eye_contact.py` | Mirada que se desvía al leer el teleprompter, corregida solo en la deriva lenta (los parpadeos se mantienen). |

También: `sync_sources.py` sincroniza dos cámaras o un micrófono aparte por el audio, `measure_reference.py` mide el estilo de edición de un video de referencia ("hazlo como este") sin copiar su contenido, y `tighten_cut.py` acorta pausas en un corte aprobado y arrastra subtítulos y gráficos con él.

<a id="que-necesitas"></a>

## Qué necesitas

- **Un agente de IA**: Claude Code, Codex o Gemini/Antigravity.
- **Sistema**: macOS, Windows o Linux.
- **Memoria**: 16 GB de RAM recomendados. Con menos, la transcripción puede volverse muy lenta o detenerse con "MEMÓRIA ESGOTADA" (memoria agotada).
- **Disco**: unos 6 GB libres para las dependencias y los modelos de transcripción. La música con IA es opcional y pide unos 10 GB más.
- **Programas**: `uv`, `ffmpeg`, `node` 18+ y `git`. El instalador los revisa y muestra el comando de tu sistema para lo que falte.

**Límites, sin esconderlos:**

- **El primer uso tarda más.** La primera transcripción descarga los modelos de voz (algunos GB) y la primera música descarga el generador. Pasa una sola vez, y Cortaí avisa mientras descarga.
- **Remotion.** La Fase 2 usa [Remotion](https://www.remotion.dev/license), gratis para personas y empresas de hasta 3 empleados. Las empresas más grandes necesitan la licencia de empresa de Remotion.
- **Idioma.** La skill se escribió en portugués de Brasil: sus mensajes en el chat y los archivos de trabajo salen en portugués, y también el guion y el texto de la publicación, salvo que elijas otro idioma en tu perfil. La transcripción y los subtítulos siguen el idioma de quien habla; el resaltado automático de palabras en los subtítulos está ajustado para el portugués y usa una regla más simple en otros idiomas.
- **Mide el audio, pero no lo escucha.** Y las imágenes fotorrealistas (un lugar, un producto, una persona) no salen de código: sin un modelo de imagen configurado, el video usa gráficos y tus propios archivos, y la entrega lo dice.
- **Claves opcionales** solo para imágenes ilustrativas (Pexels, Google). Sin ellas, Cortaí usa Wikimedia Commons.

## Actualizaciones

Como mucho una vez al día, al usar `/cortai`, la skill revisa si hay una versión nueva en GitHub. Si la hay, muestra **una línea** con la versión, qué cambió y el comando para actualizar (el mismo instalador, o `git pull` en un clon). Nada se instala solo. Para silenciarlo, crea el archivo vacío `~/.cortai/sem-atualizacao` o define `CORTAI_NO_UPDATE=1`. Tu perfil en `~/.cortai/` nunca se toca.

El historial de versiones está en [CHANGELOG.md](CHANGELOG.md) (en portugués).

## Consejo de grabación

En el iPhone, antes de grabar, mantén el dedo sobre tu cara en la pantalla hasta que aparezca **"BLOQUEO AE/AF"**. Fija la exposición y el enfoque y evita gran parte de la oscilación de luz. Cortaí corrige lo que quede.

## Problemas comunes

**El agente no encuentra la skill.** Reinicia el agente. El instalador muestra dónde la instaló.

**`ModuleNotFoundError`.** Ejecuta `uv sync --directory <carpeta que mostró el instalador>`.

**La primera transcripción o música parece trabada.** Está descargando modelos. Pasa una sola vez.

**"MEMÓRIA ESGOTADA" en la transcripción.** La memoria está llena. Cierra apps pesadas o reinicia la computadora.

**El guion o el texto salieron genéricos.** Falta el perfil: ejecuta `/cortai setup`.

**El panel se abre vacío en macOS.** Falta permiso de acceso a la carpeta (Ajustes del Sistema → Privacidad y seguridad → Archivos y carpetas). Si ya está activado, reinicia el Mac.

**Un video en iCloud se traba.** Un archivo que aparece en Finder pero está solo en la nube traba ffmpeg sin mensaje. Cortaí pide a macOS que lo descargue antes de transcribir; si aun así se traba, descarga la carpeta en Finder.

## ¿Ya tienes tus propias reglas de contenido?

Cortaí lee tu perfil (`~/.cortai/perfil.md`). Si ya mantienes una skill o una guía de voz (embudo, llamada a la acción, hashtags), apúntala en la sección **Extras** del perfil:

```markdown
## Extras
Use também ~/.claude/skills/mi-skill-de-contenido/ se existir.
```

Las Fases 0 y 3 leen esa ruta después del perfil, y sus reglas prevalecen. Si la ruta no existe, se ignora.

## Contribuir

Issues y pull requests son bienvenidos: errores, material que rompió el corte, traducciones, efectos nuevos. Antes de abrir un PR:

- Lee [`SKILL.md`](SKILL.md). Las **Hard Rules** (nunca cortar dentro de una palabra, la Fase 2 solo con Remotion, todo en `edit/`) valen para cualquier cambio.
- Ejecuta la herramienta de verificación del área que tocaste (tabla de arriba) con un video real y pega la salida en el PR. Un cambio sin medición es difícil de revisar.
- `python3 helpers/update_check.py --self-test` comprueba la lógica de actualización sin red.
- Los banners de este README salen de `scripts/readme_art.py` (una tabla de textos por idioma). ¿Cambiaste un texto? Ejecuta `python3 scripts/readme_art.py`.

## Apoyadores

El código es gratis. Quien compra la versión de pago en [fabianmartinelli.com/cortai](https://fabianmartinelli.com/en/cortai) recibe la instalación lista, actualización automática y soporte por e-mail, y puede tener su nombre aquí si lo desea. Gracias por mantener vivo el proyecto.

Todavía no hay nombres.

## Licencia y créditos

Código bajo licencia MIT ([LICENSE](LICENSE)). Créditos y licencias de terceros en [NOTICE.md](NOTICE.md).

Cortaí es un fork de **Edvid**, de Creator Factory (MIT), que a su vez parte de [video-use](https://github.com/browser-use/video-use), de Browser Use (MIT). Varias herramientas de verificación y limpieza vienen de métodos de [editonny](https://github.com/soumatheusgomes/editonny), de Matheus Gomes (MIT), reescritos para Cortaí. Transcripción con [WhisperX](https://github.com/m-bain/whisperX) (BSD-2-Clause), música con [ACE-Step 1.5](https://github.com/ace-step/ACE-Step-1.5) (MIT), render de la Fase 2 con [Remotion](https://www.remotion.dev/license) (licencia propia, ver arriba).

Un producto **FM Solutions**.

<sub>¿Instalaste desde el correo de compra? Las actualizaciones siguen siendo automáticas.</sub>

<p align="right"><a href="#top">Volver arriba</a></p>
