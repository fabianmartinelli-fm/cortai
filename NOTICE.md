# Créditos e licenças de terceiros

O **Cortaí** (skill `/cortai`) é distribuído sob licença MIT (ver `LICENSE`). Ele se apoia no
trabalho abaixo, e cada projeto mantém a própria licença.

| Projeto | Papel no Cortaí | Licença |
|---|---|---|
| [video-use](https://github.com/browser-use/video-use) — Browser Use | Origem do método de edição por conversa em que o Edvid se baseia. | MIT |
| Edvid — Creator Factory (o repositório original, `fillrochaa/edvid`, não está mais publicado) | Base da skill: método de edição, helpers, preview, templates Remotion. O Cortaí é um fork adaptado. | MIT |
| [ACE-Step 1.5](https://github.com/ace-step/ACE-Step-1.5) | Trilha sonora com IA, gerada localmente. É instalado à parte, em `~/.cache/cortai/`, e não vem dentro deste repositório. | MIT (código e pesos) |
| [WhisperX](https://github.com/m-bain/whisperX) | Transcrição com alinhamento por palavra | BSD-2-Clause |
| [Remotion](https://www.remotion.dev) | Render da Fase 2 (legendas, gráficos, tela dividida) | [Remotion License](https://www.remotion.dev/license) — grátis para pessoas físicas, organizações sem fins lucrativos e empresas com até 3 funcionários. Empresas maiores precisam de uma Company License. |
| [FFmpeg](https://ffmpeg.org) | Corte, cor, mixagem | LGPL/GPL (usado como programa externo) |
| [yt-dlp](https://github.com/yt-dlp/yt-dlp) | Baixar vídeo a partir de link | Unlicense |
| [MediaPipe](https://github.com/google-ai-edge/mediapipe) — Face Landmarker | Correção de olhar para a câmera (`eye_contact.py`, extra `eyes`). O modelo `face_landmarker.task` é baixado à parte, em `~/.cache/cortai/models/`. | Apache-2.0 (código e modelo) |

## Sobre ser gratuito

Todo o fluxo do Cortaí roda na sua máquina, sem conta e sem chave de API:
transcrição, corte, cor, legendas, gráficos, trilha com IA e legenda da
postagem. Só duas coisas pedem atenção:

- **Remotion.** Se você usa o Cortaí numa empresa com mais de 3 funcionários,
  a Fase 2 exige a licença de empresa do Remotion.
- **Chaves opcionais** para imagens ilustrativas (Pexels, Google). Sem elas, o
  Cortaí usa o Wikimedia Commons, que é livre.

A música gerada pelo ACE-Step pode ser usada comercialmente (licença MIT). A
responsabilidade pelo conteúdo que você publica continua sendo sua.

## Logos de marcas

A biblioteca de marcas (`library/`) é baixada **na sua máquina** pelo instalador,
a partir do [Wikimedia Commons](https://commons.wikimedia.org). O repositório
guarda só a lista (`library/seed_brands.json`), nunca os arquivos. Cada logo é
marca registrada do respectivo dono. Use apenas para identificar a empresa de
que o vídeo fala, sem alterar a marca e sem sugerir parceria ou endosso. A
licença e a página de origem de cada arquivo ficam em `library/logos/index.json`.

## editonny

Várias ferramentas desta versão vêm de ideias e métodos do
[editonny](https://github.com/soumatheusgomes/editonny), de Matheus Gomes,
licença MIT, todas reescritas para o Cortaí: redução de ruído com perfil das pausas
(`helpers/denoise_audio.py`), auditoria de fala (`helpers/audit_speech.py`), medição
de vídeo de referência (`helpers/measure_reference.py`), encurtar pausas no corte
pronto (`helpers/tighten_cut.py`), sincronização de câmeras e microfone
(`helpers/sync_sources.py`), guarda de arquivo só no iCloud
(`helpers/icloud_guard.py`) e a lista de estilos de transição e marcadores do
template (`assets/shortform/src/Pointers.tsx` e `CustomGraphics.tsx`).
