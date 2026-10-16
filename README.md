# Cortaí — Editor de Vídeos com IA

**Skill `/cortai` · um produto FM Solutions**

**Você manda os vídeos no chat, o Cortaí entrega o Reel pronto.** Chame `/cortai`
junto com as gravações e ele transcreve, escolhe as melhores tomadas, corta os
respiros e os erros, estabiliza e corrige a cor, põe legenda animada, efeitos
cinematográficos, gráficos e trilha sonora, e no fim escreve a legenda da
postagem para cada rede.

Funciona em **short-form vertical** (Reels, TikTok, Shorts) e **longform
horizontal** (YouTube), com **Claude Code**, **Codex** e **Gemini/Antigravity**.
Tudo roda na sua máquina, sem custo por vídeo.

> O Cortaí nasceu como fork do **[Edvid](https://github.com/fillrochaa/edvid)**, da
> **Creator Factory** (licença MIT). O método e a base da skill vêm do Edvid, e o
> crédito é deles. Detalhes em [NOTICE.md](NOTICE.md).

---

## Por que usar

- **Começa no chat, sem configurar nada.** `/cortai` + os vídeos na mesma
  mensagem (arquivos, uma pasta ou um link) já dispara o corte. A única pergunta
  que ele faz é se você aprova o corte.
- **Corte que respira.** J-cut entre as tomadas (a voz chega antes do rosto) e
  um respiro depois da última palavra de cada frase, medido no áudio: nada de
  palavra engolida no fim do trecho.
- **Cor que não muda a cada corte.** Gravou no iPhone com luz de janela? A
  câmera ajusta exposição e balanço de branco sozinha durante a gravação, e o
  vídeo muda de tom a cada corte. O Cortaí mede isso no próprio arquivo e
  estabiliza a luz frame a frame antes de aplicar o grade.
- **Edição de agência, não de template.** Uma biblioteca de efeitos que a IA
  escolhe sozinha pelo que você fala, com regras de quando cada um entra (e
  quando não entra).
- **Você vê antes de decidir.** Painel de edição com linha do tempo, forma de
  onda, ajuste de corte arrastando a borda e marcações de correção com a tecla
  `M`. O estilo da Fase 2 você escolhe vendo, não numa lista de nomes.
- **Termina pronto para postar.** Vídeo final em 1080×1920, normalizado para as
  redes, com a legenda da postagem escrita por rede.

---

## Recursos

### Fluxo

| | O que faz |
|---|---|
| **Fase 0 — Roteiro** (opcional) | `/cortai roteiro [tema]` pesquisa um tema em alta e escreve o roteiro em texto corrido, pronto para o teleprompter do celular. |
| **Fase 1 — Corte e cor** | Transcrição local com alinhamento por palavra, melhores tomadas por trecho, cortes no silêncio com J-cut, nivelamento de voz, detecção automática de perfil (normal ou LOG) e estabilização de luz. Sai o `cut.mp4` para você aprovar. |
| **Fase 2 — Visual** | Legenda animada, headline de capa, câmera dinâmica (zoom nos cortes e aproximação lenta), efeitos, gráficos, palavras atrás de você, efeitos sonoros e trilha com IA. |
| **Fase 3 — Postagem** | Legenda de Instagram, TikTok, YouTube Shorts (com título) e LinkedIn, hashtags e palavras-chave, para editar e copiar na aba Postagem. |

### Efeitos cinematográficos

A IA escolhe pelo que você fala, respeitando um limite por vídeo para não virar
excesso.

| Efeito | Quando entra |
|---|---|
| **Frame break** | Você aparece dentro de uma moldura e sai pela borda: "saindo da tela". |
| **Orbit** | Logos ou palavras giram em volta da cabeça, por trás e pela frente, quando você cita várias ferramentas. |
| **Pull-back reveal** | O plano recua e revela o contexto: um celular, uma parede de telas, um título. |
| **Vertigo** | Você fica parado e o fundo deforma: o momento de virada. |
| **Headline wall** | Uma parede de manchetes reais quando o assunto é notícia. |
| **UI world** | Você dentro do produto: prompt sendo digitado, código rodando, resposta da IA aparecendo. |
| **Cover story** | Capa de revista, com o título atrás da sua cabeça. |
| **Glass type** | A palavra-chave em vidro, distorcendo o vídeo atrás dela. |
| **Doodle boil** | Setas, círculos e sublinhados desenhados à mão, com o traço vivo. |
| **Paper cut** | Você recortado em papel, com adesivos em stop-motion. Bom para listas. |
| **Mask reveal** | Transição em que o cenário novo abre por trás da sua silhueta. |

Além disso: gráficos 3D (barras, moedas, nós), contadores, curvas, cards de
interface, mockup de celular, checklist, comentário fixado, tela dividida e
flash/whip/zoom-through nas transições.

### Cor

- **Estabilização de luz e balanço de branco** (`stabilize_light.py`): encontra
  pontos estáticos da parede, mede a oscilação da câmera e corrige frame a frame
  antes do corte. Só entra quando o vídeo precisa.
- **Grade por trecho**, com recuperação de altas luzes, e vinheta fixa que o
  zoom não corta.
- **O vídeo final bate com o corte que você aprovou**: o render da Fase 2 sai em
  BT.709 e é conferido contra o corte.

### Painel e marca

Painel próprio do Cortaí, em grafite neutro para não tingir a leitura da cor
do vídeo, fontes locais (funciona sem internet) e biblioteca de marcas com ~46
logos de tecnologia e IA. Você sobe a logo da **sua** empresa e o editor passa a
usá-la sempre que a marca for citada, sem alterar o arquivo.

### Trilha com IA

Composta no seu computador pelo [ACE-Step 1.5](https://github.com/ace-step/ACE-Step-1.5)
a partir do tema e do clima do vídeo. Instrumental, mixada por baixo da voz e
liberada para uso comercial (MIT).

---

## Instalação

O repositório é **privado**: o acesso é liberado para a sua conta do GitHub
depois da compra.

### 1. Os programas (uma vez)

- **`uv`**: gerenciador de Python. Também instala o Python certo.
- **`ffmpeg`**: corte, cor e render.
- **`node`** (18+): Remotion, usado para legendas e gráficos.
- **`git`**: instala a trilha com IA.
- **`gh`**: GitHub CLI, para baixar o Cortaí com a sua conta.

**macOS** (Terminal, com [Homebrew](https://brew.sh)):

```bash
brew install uv ffmpeg node git gh
```

**Windows** (PowerShell):

```powershell
winget install astral-sh.uv Gyan.FFmpeg OpenJS.NodeJS.LTS Git.Git GitHub.cli
```

**Linux**: `sudo apt install ffmpeg nodejs npm git gh` e o `uv` pelo instalador
oficial: `curl -LsSf https://astral.sh/uv/install.sh | sh`.

**Feche e reabra o terminal** depois de instalar. Programas novos só aparecem
numa janela nova.

### 2. Entre na sua conta do GitHub (uma vez)

```bash
gh auth login
```

Use a conta que recebeu o acesso ao Cortaí.

### 3. Instale o Cortaí

```bash
gh release download -R fabianmartinelli-fm/cortai -p cortai_install.py --clobber
uv run cortai_install.py
```

É o mesmo comando no Mac, no Windows e no Linux. O instalador descobre qual
agente você usa, instala a skill e a skill do Remotion, instala as dependências
e confere `ffmpeg`, `node` e `uv` no fim.

**Quer a trilha com IA já instalada?** Rode `uv run cortai_install.py --music`.
Isso baixa o ACE-Step 1.5 e os modelos, cerca de 10 GB uma vez só. Sem essa
opção, o Cortaí instala na primeira vez que você pedir trilha.

**Prefere o pacote?** Cada versão também sai como `cortai.zip` na página de
Releases do repositório: descompacte em `~/.claude/skills/cortai` e rode
`uv sync` dentro da pasta.

### Atualizar

Rode os dois comandos do passo 3 de novo.

---

## Primeiro uso

1. Abra o agente na pasta onde quer guardar o projeto.
2. Chame `/cortai` e mande os vídeos na mesma mensagem: arraste os arquivos,
   cole os caminhos ou indique a pasta. Pode ser um take só ou todos os que você
   gravou, na ordem da história.
3. O painel abre sozinho. Em poucos minutos o corte aparece para você aprovar.

Tudo o que é gerado vai para a subpasta `edit/`. Seus arquivos originais não são
tocados.

### Dica de gravação

No iPhone, antes de gravar, segure o dedo no seu rosto na tela até aparecer
**"AE/AF BLOQUEADO"**. Isso trava exposição e foco e evita boa parte da
oscilação de luz. O Cortaí corrige o que sobrar.

---

## Sobre a transcrição

O Cortaí usa o [WhisperX](https://github.com/m-bain/whisperX): transcreve com o
Whisper e faz **alinhamento forçado** de cada palavra contra o áudio. É isso que
deixa a legenda animada sincronizada. Os modelos baixam na primeira transcrição
(alguns GB) e ficam em cache.

---

## Problemas comuns

**O instalador diz que não conseguiu baixar o repositório.** Rode
`gh auth login` com a conta que tem acesso e tente de novo. Também funciona
definir `GH_TOKEN` com um token da sua conta.

**O agente não encontra a skill.** Reinicie o agente. O instalador imprime onde
instalou.

**`ModuleNotFoundError`.** Rode `uv sync --directory <pasta que o instalador imprimiu>`.

**A primeira transcrição ou trilha parece travada.** Está baixando modelos.
Acontece uma vez só.

**"MEMÓRIA ESGOTADA" na transcrição.** A memória do Mac está cheia. Feche apps
pesados ou reinicie o Mac.

**Painel aberto e vazio no macOS.** Falta dar permissão de acesso à pasta
(Ajustes → Privacidade → Arquivos e Pastas). Se a permissão já estiver ligada,
reinicie o Mac.

---

## Licença e créditos

Veja [LICENSE](LICENSE) e os créditos de terceiros em [NOTICE.md](NOTICE.md).
O Remotion, usado na Fase 2, é grátis para pessoas físicas e empresas com até 3
funcionários; empresas maiores precisam da licença de empresa do Remotion.
