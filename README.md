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

## Comprou? Cole o comando que chegou no seu e-mail

O e-mail da compra traz **um comando de instalação**. Abra o Terminal (macOS e
Linux) ou o PowerShell (Windows), cole e aperte Enter. Ele baixa o Cortaí, instala
a skill no seu agente (Claude Code, Codex ou Gemini/Antigravity), instala as
dependências e confere o que falta. Não precisa de conta no GitHub.

Quando terminar, **reinicie o agente**, abra uma sessão **dentro da pasta onde
estão os seus vídeos** e use, nesta ordem:

1. `/cortai demo`: roda o corte num clipe de exemplo que vem junto. Você vê o
   resultado sem gravar nada.
2. `/cortai setup`: uma entrevista curta (nicho, @ das redes, público, tom de voz
   com 2 ou 3 exemplos seus, CTA padrão, idioma, cores, fontes e logo) que grava o
   seu perfil em `~/.cortai/perfil.md`. É ele que faz o roteiro e a legenda da
   postagem soarem como você, não como um texto genérico.
3. `/cortai` + os seus vídeos na mesma mensagem.

**Atualizar é automático.** Uma vez por dia, quando você usa `/cortai`, a skill
pergunta ao site qual é a versão atual e, se houver uma mais nova, se atualiza
sozinha e avisa em uma linha. O seu perfil em `~/.cortai/` não é tocado. Para
desligar, crie um arquivo vazio `~/.cortai/sem-atualizacao` (ou defina
`CORTAI_NO_UPDATE=1`): a skill passa só a avisar que existe versão nova. Rodar o
comando do e-mail de novo continua funcionando e instala a versão mais recente na
hora.

### O que você precisa

- **Um agente de IA**: Claude Code (plano Pro ou Max), ChatGPT Codex ou Gemini/Antigravity.
- **Sistema**: macOS, Windows ou Linux.
- **Memória**: 16 GB de RAM recomendados. Com menos, a transcrição pode ficar
  muito lenta ou parar com "MEMÓRIA ESGOTADA".
- **Disco**: cerca de 6 GB livres para as dependências e os modelos de
  transcrição. A trilha com IA local é opcional e pede mais ~10 GB.
- **Remotion**: a Fase 2 usa o [Remotion](https://www.remotion.dev/license), grátis
  para pessoas físicas e empresas com até 3 funcionários. Empresas maiores
  precisam da licença de empresa do Remotion.

O instalador confere `ffmpeg`, `node` e `uv` no fim e mostra o comando exato para
o seu sistema se algum faltar.

### O primeiro uso demora mais

Tudo roda na sua máquina, sem custo por vídeo, mas os modelos baixam na primeira
vez que são usados: a **primeira transcrição** baixa os modelos de fala (alguns
GB) e a **primeira trilha com IA** baixa o gerador de música. Isso acontece uma
vez só, e o Cortaí avisa quando está baixando. Os vídeos seguintes não pagam esse
tempo.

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

**Um comando, vídeo pronto.** `/cortai edite esse vídeo` com o arquivo na mesma
mensagem faz tudo sozinho: corta, trata cor e voz, escolhe estilo, monta
legenda, títulos e gráficos, gera a trilha, mixa e escreve a legenda da
postagem. Sem etapas para aprovar. No fim, o Cortaí diz o que escolheu, o que
mediu e o que não conseguiu conferir.

Quer decidir cada passo? Peça: "quero aprovar o corte", "abre o painel" ou
`/cortai manual`. O fluxo por fases abaixo continua igual.

**Não quer aparecer?** Mande só o áudio da narração. O Cortaí monta o vídeo
inteiro com um cenário 3D e objetos que contam a história.

| | O que faz |
|---|---|
| **Fase 0 — Roteiro** (opcional) | `/cortai roteiro [tema]` pesquisa um tema em alta e escreve o roteiro em texto corrido, pronto para o teleprompter do celular. |
| **Fase 1 — Corte e cor** | Transcrição local com alinhamento por palavra, melhores tomadas por trecho, cortes no silêncio com J-cut, nivelamento de voz, detecção automática de perfil (normal ou LOG) e estabilização de luz. Sai o `cut.mp4` para você aprovar. |
| **Fase 2 — Visual** | Legenda animada, headline de capa, câmera dinâmica (zoom nos cortes e aproximação lenta), efeitos, gráficos, palavras atrás de você, efeitos sonoros e trilha com IA. |
| **Fase 3 — Postagem** | Legenda de Instagram, TikTok, YouTube Shorts (com título) e LinkedIn, hashtags e palavras-chave, para editar e copiar na aba Postagem. |

### Novidades da versão 2.5.1

- Confere o que foi falado no corte (pega falso começo escondido), mede e limpa
  ruído de fundo, mede o estilo de um vídeo de referência, leva gráficos e
  legendas junto quando o corte muda, sincroniza duas câmeras ou microfone
  separado, evita travar com vídeo que está só no iCloud e traz 7 transições
  novas e marcadores na tela. Também corrige gráficos, zoom e voz que caíam um
  quadro atrasados.

### Novidades da versão 2.5.0

- Confere o que foi falado no corte (pega falso começo escondido), mede e limpa
  ruído de fundo, mede o estilo de um vídeo de referência, leva gráficos e
  legendas junto quando o corte muda, sincroniza duas câmeras ou microfone
  separado, evita travar com vídeo que está só no iCloud e traz 7 transições
  novas e marcadores na tela. Também corrige gráficos, zoom e voz que caíam um
  quadro atrasados.

### Novidades da versão 2.4.0

- O que mudou, em uma ou duas frases para o comprador.

### Novidades da versão 2.3.0

- Atualização automática: uma vez por dia, ao usar `/cortai`, o Cortaí confere
  se saiu versão nova e se atualiza sozinho, avisando numa linha o que mudou.
  O seu perfil (`~/.cortai/`) nunca é tocado. Para desligar, crie o arquivo
  vazio `~/.cortai/sem-atualizacao`.
- Painel com a marca nova do Cortaí e destaque amarelo.
- Corte com menos compressão quando a gravação é 2K ou maior
  (`CORTAI_PRESET` e `CORTAI_CRF`).

### Novidades da versão 2.2.0

- Motion loops: 76 animações em loop, sem emenda visível, na cor de destaque do
  vídeo. São 40 fundos (profundidade, linhas, pontos, formas, minimalistas) e 36
  animações de forma (morph, quique, explosão, ritmo, desenho). Entram atrás de
  você, atrás do título de abertura, como corte de tela cheia numa pausa ou
  como destaque pequeno numa palavra.
- Conferência de emenda dos loops (`loop_check.py`): mede o salto no ponto de
  repetição e procura quadro solto.
- Correção de olhar para a câmera (opcional): puxa o olhar de quem lê o
  teleprompter para a lente, acompanhando cada piscada real. Funciona melhor no
  desvio para os lados; o próprio teste reprova o resultado quando o ganho é
  pequeno.
- A transição de silhueta agora aceita um loop como novo fundo.

### Novidades da versão 2.1.1

- Novo gráfico de caixa de entrada: conversas esperando resposta, com a
  etiqueta que vira "queria comprar". A biblioteca passa a ter 11 gráficos.
- Os gráficos de lista, botão e grade seguem a cor de destaque escolhida, não
  mais um laranja fixo.
- Título de capítulo riscado legível também sobre parede clara.
- Ajustes no modo automático achados no teste de ponta a ponta: final do vídeo
  sem respiração sobrando, vídeo sem chamada final, ordem de encerramento,
  legenda do post respeitando a chamada do seu perfil.

### Novidades da versão 2.1.0

- Modo automático: um comando, sem etapas de aprovação.
- Layouts de tela: painel de gráfico com você em um card, alternando com a
  câmera cheia.
- Títulos de capítulo e legenda de seleção (uma palavra destacada por frase).
- Biblioteca de 10 gráficos animados que acompanham o que você fala: conversa,
  lista, comparação, contador, fluxo e outros.
- Vídeo sem rosto a partir de um áudio.
- Gravação automática de tela de um site público, para mostrar a página de
  verdade.
- Movimento e som ajustados por medição, e conferência por número antes da
  entrega.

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

## Instalação interna (pelo GitHub)

Para quem desenvolve o Cortaí ou tem acesso ao repositório. Quem comprou usa o
comando do e-mail, descrito no começo deste arquivo.

O repositório é **privado**: o acesso é liberado para a conta do GitHub.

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

**Instalar de um pacote, sem `gh`.** O mesmo instalador aceita um tarball local
ou uma URL, que é o que o comando do e-mail usa:

```bash
uv run --script cortai_install.py --pacote cortai-2.1.0.tar.gz
```

`scripts/publicar.sh` gera esse tarball (`git archive` do HEAD) e o publica no
bucket `cortai-releases` do Supabase.

### Atualizar

Rode os dois comandos do passo 3 de novo. (A atualização automática diária vale
para quem instalou pelo comando do e-mail; esta instalação interna não tem
licença e não é atualizada sozinha.)

---

## Primeiro uso

1. Abra o agente na pasta onde quer guardar o projeto.
2. Chame `/cortai` e mande os vídeos na mesma mensagem: arraste os arquivos,
   cole os caminhos ou indique a pasta. Pode ser um take só ou todos os que você
   gravou, na ordem da história.
3. O Cortaí edita sozinho e entrega o `final.mp4`. Para acompanhar e aprovar
   cada fase no painel, diga "abre o painel" ou use `/cortai manual`.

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

**O instalador diz que não conseguiu baixar o pacote.** Confira a conexão e rode
o comando do e-mail de novo. (Na instalação interna: `gh auth login` com a conta
que tem acesso, ou `GH_TOKEN`.)

**O agente não encontra a skill.** Reinicie o agente. O instalador imprime onde
instalou.

**`ModuleNotFoundError`.** Rode `uv sync --directory <pasta que o instalador imprimiu>`.

**A primeira transcrição ou trilha parece travada.** Está baixando modelos.
Acontece uma vez só.

**"MEMÓRIA ESGOTADA" na transcrição.** A memória do Mac está cheia. Feche apps
pesados ou reinicie o Mac.

**O roteiro ou a legenda saíram genéricos.** Falta o perfil: rode `/cortai setup`.

**Painel aberto e vazio no macOS.** Falta dar permissão de acesso à pasta
(Ajustes → Privacidade → Arquivos e Pastas). Se a permissão já estiver ligada,
reinicie o Mac.

---

## Licença e créditos

Veja [LICENSE](LICENSE) e os créditos de terceiros em [NOTICE.md](NOTICE.md).
O Remotion, usado na Fase 2, é grátis para pessoas físicas e empresas com até 3
funcionários; empresas maiores precisam da licença de empresa do Remotion.

---

## Já tem regras de conteúdo próprias?

O Cortaí só lê o seu perfil (`~/.cortai/perfil.md`). Se você já mantém uma skill
ou um guia de voz (funil, CTA, hashtags), aponte para ele na seção **Extras** do
perfil:

```markdown
## Extras
Use também ~/.claude/skills/minha-skill-de-conteudo/ se existir.
```

As Fases 0 e 3 leem esse caminho depois do perfil, e as regras dele prevalecem.
Se o caminho não existir, é ignorado. É assim que o autor mantém a skill pessoal
dele (`fabian-content`) funcionando junto, sem nada dela dentro do repositório.
