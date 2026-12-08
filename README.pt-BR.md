[English](README.md) · **Português** · [Español](README.es.md)

<a id="top"></a>

<p align="center">
  <a href="#instalar"><img src="docs/assets/readme/pt-BR/hero.svg" alt="Cortaí: manda os vídeos no chat, recebe o Reel pronto. Uma agulha corre pelas trilhas de vídeo, voz, legenda e música enquanto os cortes entram e a legenda no celular acende palavra por palavra." width="100%" /></a>
</p>

<h1 align="center">Cortaí</h1>

<p align="center"><strong>Manda os vídeos no chat. Recebe o Reel pronto.</strong></p>

<p align="center">Uma skill de edição de vídeo com IA, de código aberto, para <strong>Claude Code</strong>, <strong>Codex</strong> e <strong>Gemini/Antigravity</strong>. Você chama <code>/cortai</code> com as gravações e ela transcreve, escolhe as melhores tomadas, corta respiros e erros, acerta a luz e a cor, põe legenda animada, gráficos e trilha, e escreve a legenda da postagem. Tudo roda no seu computador.</p>

<p align="center">
  <a href="LICENSE"><img src="https://img.shields.io/badge/licen%C3%A7a-MIT-f4b92e?labelColor=141414" alt="Licença MIT" /></a>
  <a href="https://github.com/fabianmartinelli-fm/cortai/releases/latest"><img src="https://img.shields.io/github/v/release/fabianmartinelli-fm/cortai?label=vers%C3%A3o&amp;color=f4b92e&amp;labelColor=141414" alt="Última versão" /></a>
  <img src="https://img.shields.io/badge/Claude%20Code%20%C2%B7%20Codex%20%C2%B7%20Gemini-skill-ececec?labelColor=141414" alt="Skill para Claude Code, Codex e Gemini" />
</p>

<p align="center"><a href="#instalar"><strong>Instalar com um pedido</strong></a> · <a href="#como-funciona">Como funciona</a> · <a href="#o-que-ele-faz">O que ele faz</a> · <a href="#medido-antes-de-entregar">Verificação</a> · <a href="#o-que-voce-precisa">Requisitos</a> · <a href="CHANGELOG.md">Novidades</a></p>

<a id="instalar"></a>

## Instale com um pedido

Abra o Claude Code, o Codex ou o Gemini/Antigravity e cole:

```text
Instale ou atualize a skill Cortaí a partir de https://github.com/fabianmartinelli-fm/cortai. Leia o install.md do repositório e siga o procedimento completo: rode o instalador, confira ffmpeg, node e uv, instale a skill do Remotion e me diga quando reiniciar o agente. Peça autorização antes de baixar modelos grandes ou de qualquer serviço pago.
```

O agente lê o [`install.md`](install.md), confere o que falta na sua máquina, mostra os comandos antes de rodar e pede licença para instalar programas do sistema. Quando terminar, **reinicie o agente**.

<details>
<summary><strong>Prefere o terminal?</strong> Um comando, igual no macOS, no Linux e no Windows</summary>

<br>

Com o `uv` instalado:

```bash
uv run https://github.com/fabianmartinelli-fm/cortai/releases/latest/download/cortai_install.py
```

O instalador baixa a última versão publicada (sem conta no GitHub), instala a skill em todo agente que encontrar (Claude Code, Codex, Gemini/Antigravity), instala a skill do Remotion e as dependências de Python, e no fim confere `ffmpeg`, `node` e `uv`.

| Opção | O que faz |
|---|---|
| `--music` | Já instala a trilha com IA (ACE-Step 1.5). Baixa cerca de 10 GB uma vez. Sem ela, o Cortaí instala na primeira vez que você pedir trilha. |
| `--ref main` | Instala a versão em desenvolvimento em vez da última publicada. |
| `--no-remotion` | Não instala a skill do Remotion (só a Fase 1). |

**Programas que precisam existir antes** (uma vez só):

- **macOS** (com [Homebrew](https://brew.sh)): `brew install uv ffmpeg node git`
- **Windows** (PowerShell): `winget install astral-sh.uv Gyan.FFmpeg OpenJS.NodeJS.LTS Git.Git`
- **Linux** (Debian/Ubuntu): `sudo apt install ffmpeg nodejs npm git` e o `uv` pelo instalador oficial: `curl -LsSf https://astral.sh/uv/install.sh | sh`. O Remotion pede Node 18 ou mais novo; se a sua distribuição traz um mais antigo, instale pelo NodeSource ou pelo nvm.

Feche e reabra o terminal depois de instalar: programa novo só aparece numa janela nova. Depois, **reinicie o agente**.

</details>

<details>
<summary><strong>Vai contribuir?</strong> Instalação a partir de um clone</summary>

<br>

Clone o repositório onde você guarda projetos, rode `uv sync` dentro dele e crie um link para a pasta de skills do agente:

```bash
git clone https://github.com/fabianmartinelli-fm/cortai ~/Developer/cortai
cd ~/Developer/cortai && uv sync
ln -sfn ~/Developer/cortai ~/.claude/skills/cortai     # Codex: ~/.codex/skills/cortai
```

No Windows, use uma junction (não pede administrador): `New-Item -ItemType Junction -Path "$env:USERPROFILE\.claude\skills\cortai" -Target "$env:USERPROFILE\Developer\cortai"`. O instalador detecta um clone git e se recusa a sobrescrevê-lo. Detalhes em [`install.md`](install.md).

</details>

<a id="como-funciona"></a>

## Como funciona

<p align="center"><img src="docs/assets/readme/pt-BR/workflow.svg" alt="Três passos: cole um pedido e o agente instala o Cortaí, mande os vídeos com /cortai, receba o Reel pronto com a legenda da postagem." width="100%" /></p>

Abra o agente **dentro da pasta onde estão os seus vídeos** e use, nesta ordem:

1. **`/cortai setup`**: uma entrevista curta (nicho, @ das redes, público, tom de voz com 2 ou 3 exemplos seus, CTA padrão, idioma, cores, fontes e logo) que grava o seu perfil em `~/.cortai/perfil.md`. É ele que faz o roteiro e a legenda da postagem soarem como você.
2. **`/cortai` + os seus vídeos** na mesma mensagem: arraste os arquivos, cole os caminhos, indique a pasta ou mande um link. Pode ser um take só ou todos os que você gravou, na ordem da história.
3. O Cortaí edita sozinho e entrega o `final.mp4` e o texto da postagem. No fim ele diz o que escolheu, o que mediu e o que não conseguiu conferir.

Quer só testar? Grave um clipe seu de 30 a 60 segundos (fale uma frase, erre de propósito e repita) e mande com `/cortai`.

Quer decidir cada passo? Peça "quero aprovar o corte", "abre o painel" ou use `/cortai manual`. O painel tem linha do tempo, forma de onda, ajuste do corte arrastando a borda e marcações de correção com a tecla `M`.

Tudo o que é gerado vai para a subpasta `edit/`. Seus arquivos originais não são tocados.

**Não quer aparecer?** Mande só o áudio da narração. O Cortaí monta o vídeo com um cenário 3D e objetos que contam a história.

<a id="o-que-ele-faz"></a>

## O que ele faz

<p align="center"><img src="docs/assets/readme/pt-BR/anatomy.svg" alt="Anatomia de uma edição: fase 1 corte e cor, fase 2 legenda animada, gráficos e trilha com IA opcional, fase 3 o texto da postagem para cada rede." width="100%" /></p>

| Fase | O que faz |
|---|---|
| **0. Roteiro** (opcional) | `/cortai roteiro [tema]` pesquisa um tema em alta e escreve o roteiro em texto corrido, pronto para o teleprompter do celular. |
| **1. Corte e cor** | Transcrição local com alinhamento por palavra, melhores tomadas por trecho, cortes no silêncio com J-cut, nivelamento de voz, detecção de perfil de cor (normal ou LOG) e estabilização de luz. Sai o `cut.mp4`. |
| **2. Visual** | Legenda animada, headline de capa, câmera dinâmica (zoom nos cortes e aproximação lenta), efeitos, gráficos, efeitos sonoros e trilha com IA, renderizados com Remotion. |
| **3. Postagem** | Legenda para Instagram, TikTok, YouTube Shorts (com título) e LinkedIn, com hashtags e palavras-chave. |

Funciona em **short-form vertical** (Reels, TikTok, Shorts) e **longform horizontal** (YouTube, com legendas `.srt` e capítulos). O vídeo final sai em 1080×1920 no vertical, com o volume normalizado para as redes.

### Efeitos cinematográficos

A IA escolhe pelo que você fala, com um limite por vídeo para não virar excesso.

| Efeito | Quando entra |
|---|---|
| **Frame break** | Você aparece dentro de uma moldura e sai pela borda. |
| **Orbit** | Logos ou palavras giram em volta da cabeça quando você cita várias ferramentas. |
| **Pull-back reveal** | O plano recua e revela o contexto: um celular, uma parede de telas, um título. |
| **Vertigo** | Você fica parado e o fundo deforma: o momento de virada. |
| **Headline wall** | Uma parede de manchetes reais quando o assunto é notícia. |
| **UI world** | Você dentro do produto: prompt sendo digitado, código rodando, resposta aparecendo. |
| **Cover story** | Capa de revista, com o título atrás da sua cabeça. |
| **Glass type** | A palavra-chave em vidro, distorcendo o vídeo atrás dela. |
| **Doodle boil** | Setas, círculos e sublinhados desenhados à mão, com o traço vivo. |
| **Paper cut** | Você recortado em papel, com adesivos em stop-motion. Bom para listas. |
| **Mask reveal** | O cenário novo abre por trás da sua silhueta. |

Além disso: gráficos 3D (barras, moedas, nós), contadores, curvas, cards de interface, mockup de celular, checklist, comentário fixado, tela dividida, transições (flash, whip, zoom-through e outras) e marcadores na tela.

### Cor

- **Estabilização de luz e balanço de branco**: o celular ajusta exposição e balanço de branco sozinho durante a gravação, e o vídeo muda de tom a cada corte. O Cortaí encontra pontos parados da parede, mede essa oscilação e corrige quadro a quadro antes do corte. Só entra quando o vídeo precisa.
- **Grade por trecho**, com recuperação de altas luzes e vinheta fixa que o zoom não corta.
- **O vídeo final bate com o corte**: o render da Fase 2 sai em BT.709 e é conferido contra o `cut.mp4`.

### Trilha com IA

Composta no seu computador pelo [ACE-Step 1.5](https://github.com/ace-step/ACE-Step-1.5) a partir do tema e do clima do vídeo. Instrumental, mixada por baixo da voz, com licença MIT (pode ser usada comercialmente). É opcional e pede cerca de 10 GB na primeira vez.

### Transcrição

[WhisperX](https://github.com/m-bain/whisperX), local: transcreve com o Whisper e faz **alinhamento forçado** de cada palavra contra o áudio. É isso que deixa a legenda sincronizada e os cortes fora das palavras. Os modelos baixam na primeira transcrição e ficam em cache. Não precisa de chave de API.

### Painel e marca

Painel em grafite neutro (para não tingir a leitura da cor do vídeo), fontes locais (funciona sem internet) e biblioteca de logos de tecnologia e IA baixada do Wikimedia Commons. Você sobe a logo da sua empresa e o editor passa a usá-la sempre que a marca for citada.

<a id="medido-antes-de-entregar"></a>

## Medido antes de entregar

<p align="center"><img src="docs/assets/readme/pt-BR/features.svg" alt="Recursos: J-cut, luz estável, auditoria de fala, limpeza de ruído, transições e marcadores, olhar na câmera. Cada um tem um helper que mede." width="100%" /></p>

O Cortaí não diz que ficou bom: ele mede. Cada etapa tem uma ferramenta que devolve números e um veredito, e a entrega cita esses números e o que ficou em aberto.

| Ferramenta | O que confere |
|---|---|
| `verify_cut.py` | Duração, estalo ou palavra cortada em cada junção, silêncio morto, quadro preto, clipping e o equilíbrio de volume entre os trechos. |
| `audit_speech.py` | O que foi **falado** no corte: acha falso começo escondido dentro de uma palavra esticada e palavras que o corte devia manter e perdeu. |
| `rhythm_check.py` | O ritmo como número: o maior trecho sem nada mudando, a fatia do vídeo em layout, final sem fechamento, imagem congelada. |
| `audio_audit.py` | Loudness, pico real, silêncio no começo e no fim e quedas de áudio, cada um com veredito. |
| `voice_levels.py` | Frases ditas baixo demais em relação à sua própria média, antes de fechar o corte. |
| `denoise_audio.py` | Ruído de fundo medido nas suas pausas e, se precisar, limpo com um perfil tirado delas. |
| `stabilize_light.py` | Oscilação de exposição e de balanço de branco, antes e depois da correção. |
| `eye_contact.py` | Olhar desviado de quem lê teleprompter, corrigido só no desvio lento (as piscadas ficam). |

Também: `sync_sources.py` sincroniza duas câmeras ou um microfone separado pelo áudio, `measure_reference.py` mede o estilo de edição de um vídeo de referência ("faz igual a esse") sem copiar o conteúdo, e `tighten_cut.py` encurta pausas num corte já aprovado levando legenda e gráficos junto.

<a id="o-que-voce-precisa"></a>

## O que você precisa

- **Um agente de IA**: Claude Code, Codex ou Gemini/Antigravity.
- **Sistema**: macOS, Windows ou Linux.
- **Memória**: 16 GB de RAM recomendados. Com menos, a transcrição pode ficar muito lenta ou parar com "MEMÓRIA ESGOTADA".
- **Disco**: cerca de 6 GB livres para as dependências e os modelos de transcrição. A trilha com IA é opcional e pede mais uns 10 GB.
- **Programas**: `uv`, `ffmpeg`, `node` 18+ e `git`. O instalador confere e mostra o comando do seu sistema para o que faltar.

**Limites, sem esconder:**

- **O primeiro uso demora mais.** A primeira transcrição baixa os modelos de fala (alguns GB) e a primeira trilha baixa o gerador de música. Acontece uma vez, e o Cortaí avisa quando está baixando.
- **Remotion.** A Fase 2 usa o [Remotion](https://www.remotion.dev/license), grátis para pessoas físicas e empresas com até 3 funcionários. Empresas maiores precisam da licença de empresa do Remotion.
- **Idioma.** A skill foi escrita em português do Brasil: as mensagens no chat e os arquivos de trabalho saem em português, e o roteiro e o texto da postagem também, a menos que você escolha outro idioma no perfil. A transcrição e a legenda seguem o idioma de quem fala; o destaque automático de palavras na legenda é afinado para o português e usa uma regra mais simples nos outros idiomas.
- **O editor mede o áudio, mas não escuta.** E imagem fotorrealista (um lugar, um produto, uma pessoa) não sai de código: sem um modelo de imagem configurado, o vídeo usa gráficos e os seus próprios arquivos, e a entrega avisa.
- **Chaves opcionais** só para imagens ilustrativas (Pexels, Google). Sem elas, o Cortaí usa o Wikimedia Commons.

## Atualizações

Uma vez por dia, no máximo, ao usar `/cortai`, a skill confere se saiu versão nova no GitHub. Se saiu, mostra **uma linha** com a versão, o que mudou e o comando para atualizar (o mesmo instalador, ou `git pull` num clone). Nada é instalado sozinho. Para silenciar, crie o arquivo vazio `~/.cortai/sem-atualizacao` ou defina `CORTAI_NO_UPDATE=1`. O seu perfil em `~/.cortai/` nunca é tocado.

O histórico de versões fica no [CHANGELOG.md](CHANGELOG.md).

## Dica de gravação

No iPhone, antes de gravar, segure o dedo no seu rosto na tela até aparecer **"AE/AF BLOQUEADO"**. Isso trava exposição e foco e evita boa parte da oscilação de luz. O Cortaí corrige o que sobrar.

## Problemas comuns

**O agente não encontra a skill.** Reinicie o agente. O instalador imprime onde instalou.

**`ModuleNotFoundError`.** Rode `uv sync --directory <pasta que o instalador imprimiu>`.

**A primeira transcrição ou trilha parece travada.** Está baixando modelos. Acontece uma vez só.

**"MEMÓRIA ESGOTADA" na transcrição.** A memória está cheia. Feche apps pesados ou reinicie o computador.

**O roteiro ou a legenda saíram genéricos.** Falta o perfil: rode `/cortai setup`.

**Painel aberto e vazio no macOS.** Falta permissão de acesso à pasta (Ajustes → Privacidade → Arquivos e Pastas). Se a permissão já estiver ligada, reinicie o Mac.

**Vídeo no iCloud trava a leitura.** Arquivo que aparece no Finder mas está só na nuvem trava o ffmpeg sem mensagem. O Cortaí já pede o download antes de transcrever; se ainda assim travar, baixe a pasta no Finder.

## Já tem regras de conteúdo próprias?

O Cortaí lê o seu perfil (`~/.cortai/perfil.md`). Se você já mantém uma skill ou um guia de voz (funil, CTA, hashtags), aponte para ele na seção **Extras** do perfil:

```markdown
## Extras
Use também ~/.claude/skills/minha-skill-de-conteudo/ se existir.
```

As Fases 0 e 3 leem esse caminho depois do perfil, e as regras dele prevalecem. Se o caminho não existir, é ignorado.

## Contribuir

Issues e pull requests são bem-vindos: bug, caso de vídeo que quebrou o corte, tradução, efeito novo. Antes de abrir um PR:

- Leia o [`SKILL.md`](SKILL.md). As **Hard Rules** (nunca cortar dentro de uma palavra, fase 2 só em Remotion, tudo em `edit/`) valem para qualquer mudança.
- Rode a ferramenta de verificação da área que você mexeu (tabela acima) num vídeo real e cole a saída no PR. Mudança sem medição é difícil de revisar.
- `python3 helpers/update_check.py --self-test` confere a lógica de atualização sem rede.
- Os banners deste README saem de `scripts/readme_art.py` (uma tabela de textos por idioma). Mudou um texto? Rode `python3 scripts/readme_art.py`.

## Apoiadores

O código é grátis. Quem compra a versão paga em [fabianmartinelli.com/cortai](https://fabianmartinelli.com/pt/cortai) recebe a instalação pronta, atualização automática e suporte por e-mail, e pode ter o nome aqui, se quiser. Obrigado por manter o projeto vivo.

Ainda não há nomes.

## Licença e créditos

Código sob licença MIT ([LICENSE](LICENSE)). Créditos e licenças de terceiros em [NOTICE.md](NOTICE.md).

O Cortaí é um fork do **Edvid**, da Creator Factory (MIT), que por sua vez parte do [video-use](https://github.com/browser-use/video-use), da Browser Use (MIT). Várias ferramentas de verificação e limpeza vêm de métodos do [editonny](https://github.com/soumatheusgomes/editonny), de Matheus Gomes (MIT), reescritos para o Cortaí. Transcrição com [WhisperX](https://github.com/m-bain/whisperX) (BSD-2-Clause), trilha com [ACE-Step 1.5](https://github.com/ace-step/ACE-Step-1.5) (MIT), render da Fase 2 com [Remotion](https://www.remotion.dev/license) (licença própria, veja acima).

Um produto **FM Solutions**.

<sub>Instalou pelo e-mail de compra? As atualizações continuam automáticas.</sub>

<p align="right"><a href="#top">Voltar ao topo</a></p>
