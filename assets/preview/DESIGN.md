# Cortaí: sistema de design do painel

O painel é onde o criador confere o corte, a cor e a legenda do próprio vídeo.
Tudo aqui parte de uma regra: **a interface não pode mudar como o vídeo é visto.**
Tokens em `app.css` (`:root`). Mudou um valor? Mude aqui também.

## Marca

**Cortaí** vem de "corta aí": o pedido que o criador faz no chat. Tom confiante,
rápido, de criador brasileiro. Nada de "solução", "potencialize", "transforme".
O app fala como um editor parceiro: "Manda os takes no chat que a gente corta."

- Nome com acento no wordmark (`cortaí`, minúsculo). ASCII só no comando: `/cortai`.
- Produto próprio. FM Solutions aparece só como crédito discreto (overlay de ajuda).
  O crédito do Edvid (Creator Factory, MIT) fica intacto no mesmo lugar.

### Marca (símbolo)

Um quadro vertical (o Reel) atravessado por um corte diagonal, sobre a placa
amarela. É a ação do produto (cortar o vídeo) dentro do formato que ele entrega.
É a mesma marca da página de vendas (`components/cortai/logo.tsx` do site): painel
e página têm que mostrar o mesmo símbolo, senão quem comprou não reconhece o produto.

- Construção em grade 256×256: placa `rect 256×256 rx 50`; quadro
  `rect x73 y35 110×187 rx 19`; corte `M60 74 196 164`, traço 14, recortado
  pelo quadro (o corte nunca sai dele).
- Cores: placa e corte em `--accent`, quadro em `--accent-ink`.
- Fontes: inline em `index.html` (header e estado vazio; placa em `currentColor`,
  quadro em `var(--accent-ink)`) e `cortai-mark.svg` (favicon, cores fixas).
  Mudou um, mude o outro.
- Wordmark: Bricolage Grotesque 800, −0,035em, o `í` na cor de destaque.
- Não: contorno, gradiente, sombra, girar, colocar a marca sobre o vídeo,
  trocar a cor da marca pelo destaque da legenda do usuário.
- Tamanho mínimo 16px (favicon). No header: 22px + wordmark 19px.

## Cor

Cinzas **neutros puros** (R = G = B). Editor profissional usa grafite neutro
porque qualquer matiz no entorno desloca o balanço de branco que o olho faz.
O painel antigo (navy + gradiente azul→roxo + vidro) fazia exatamente isso.

| Token | Valor | Papel |
|---|---|---|
| `--bg` | #0b0b0b | fundo do app |
| `--surface` | #141414 | cards (header, Mídia, Formato, Estilo, timeline) |
| `--surface-2` | #1c1c1c | controles em repouso: botões, chips, cards de opção |
| `--surface-3` | #242424 | hover de controle, `kbd` |
| `--surface-4` | #2e2e2e | segmento ativo (abas, toggles) |
| `--sunken` | #0e0e0e | poços: inputs, lanes, trilho de controle segmentado |
| `--overlay` | rgba(8,8,8,.86) | chips sobre o vídeo (toggle do player, play da miniatura) |
| `--line` / `--line-strong` | branco 7% / 14% | bordas |
| `--text` | #ececec | texto (15,6:1 sobre surface) |
| `--text-2` | #9b9b9b | secundário, rótulos (6,6:1) |
| `--text-3` | #858585 | placeholder, meta (5,0:1; mínimo 4,6:1 sobre surface-2) |

### Destaque: "corte"

`--accent #f4b92e` (amarelo de letreiro, 42°), o mesmo da página de vendas. Um só. Três trabalhos, e mais nenhum:

1. **Ação primária** (`.btn.primary`): Processar vídeos, Salvar e refazer, Copiar legenda.
2. **Agulha / playhead** e alças de corte do clipe.
3. **Seleção**: aro do card de opção escolhido, checkbox marcado, aba ativa.

Texto **sobre** o destaque é sempre `--accent-ink #17120a` (10,5:1). Branco sobre
o destaque dá 1,8:1 e reprova. `--accent-soft` só para estado de arrastar arquivo.
Status (rodando, pausado, pronto) **não** usa o destaque: usa `--text`, `--warn`, `--ok`.

`--hl-accent` é outra coisa: a cor que o usuário escolhe para headline/legenda,
sobrescrita pelo JS. Nunca use um no lugar do outro.

### Trilhas da timeline

Identidades, não decoração. Espalhadas no círculo de matiz e longe do destaque.
Cada uma tem `--trk-*` (hex) e `--trk-*-rgb` (para tintas com alpha).

| Trilha | Token | Matiz |
|---|---|---|
| Marcações IN/OUT (botão, lane, chips, editor de nota) | `--trk-notes` #ff6b84 | 349° |
| Áudio, A1, A2 | `--trk-audio` #a8c22b | 72° (fixo: a waveform é desenhada em canvas no app.js) |
| Trilha sonora | `--trk-music` #4cc38a | 151° |
| Legendas | `--trk-captions` #26c1c1 | 180° |
| Cena | `--trk-scene` #6cb4ff | 212° |
| Imagens / vídeos de apoio (e o papel "Usar no vídeo") | `--trk-image` #9d8cf7 | 249° |
| Texto / headline | `--trk-text` #e58fd6 | 311° |
| Vídeo | neutro | — |

Chip de trilha: tinta 9% + aro 30% + ícone na cor. Clip/chip na lane: tinta 16%,
aro 50%, texto = identidade misturada com branco. As classes `teal/orange/olive/blue`
são contrato do app.js (nomes históricos); texto e trilha sonora se distinguem
por estarem em `#insertTracks`.

## Tipografia

Tudo self-hosted em `fonts/` (SIL OFL 1.1, licenças ao lado). Funciona offline.

- `--font-display` **Bricolage Grotesque**: wordmark, nome do projeto, títulos de card,
  headline do estado vazio. Peso 700/800, tracking negativo.
- `--font-ui` **Geist**: todo o resto. 400/500/600.
- `--font-mono` **Geist Mono**: timecode, contadores, duração, custo, hashtags, `kbd`,
  número da fase. Sempre `tabular-nums` em número que muda.

Escala: `--fs-2xs` 10 · `xs` 11 · `sm` 12 · `md` 13 (base) · `lg` 15 · `xl` 17 · `2xl` 22.
Rótulo de seção em sentence case, 12px/600, sem caixa-alta espaçada.
Poppins, Playfair, Lora e Libre Baskerville **não** são da marca: renderizam as
prévias dos estilos de legenda e continuam vindo do Google Fonts.

## Espaço, raio, elevação

- Espaço (grade de 4): `--sp-1` 2 · `2` 4 · `3` 6 · `4` 8 · `5` 12 · `6` 16 · `7` 24 · `8` 32.
- Raio, mais fechado por dentro: `--r-xs` 4 (kbd, tag) · `--r-sm` 6 (clip, chip, segmento)
  · `--r-md` 8 (botão, input, card de opção, lane) · `--r-lg` 12 (cards) · `--r-pill` só
  para pílulas de status e o toggle do player.
- Elevação: luz única de cima. `--shadow-card` = filete interno no topo (cards).
  `--shadow-pop` = filete + contorno escuro + uma sombra (toast, popover, modais).
  Sem `backdrop-filter`: blur sobre o vídeo amolece o que o usuário está julgando.
- A classe `.glass` continua existindo (contrato), mas é um card sólido.

## Movimento

| Token | Valor | Quando |
|---|---|---|
| `--dur-1` | 90ms | cor de hover, foco |
| `--dur-2` | 140ms | press, toggle, caret do A1/A2 |
| `--dur-3` | 200ms | popover, toast, lanes que aparecem, sublinhado da aba |
| `--dur-4` | 280ms | overlays grandes |
| `--ease-out` | cubic-bezier(.22,1,.36,1) | entradas e hover |
| `--ease-move` | cubic-bezier(.65,0,.35,1) | algo que já está na tela muda de lugar |
| `--ease-exit` | cubic-bezier(.4,0,1,1) | só saídas |

- Popovers entram com `pop-in` (opacity + `scale` .97→1). `scale` é propriedade própria
  e compõe com o `translate()` que posiciona o elemento.
- Liste as propriedades. `transition: all` é proibido. `ease-in` em entrada é proibido.
- Press: `translateY(1px) scale(.985)` em botão, `scale(.94)` em ferramenta.
- `prefers-reduced-motion`: loops e reveals desligam (já tratado no CSS).

## Componentes

- **Botão.** `.btn` neutro (surface-2 + line-strong). `.primary` = destaque com tinta
  escura, um por área de trabalho. `.ghost` = texto secundário, ganha fundo no hover.
  Rótulo numa linha. Desabilitado = 40% de opacidade.
- **Abas de fase.** Linha com sublinhado de 2px no destaque; número da fase em mono.
- **Controle segmentado** (Mídia, Estilo⇄Mídia, Headline/Legenda, redes da Postagem,
  papel do arquivo): trilho `--sunken`, segmento ativo `--surface-4`. Sem destaque.
- **Card de opção / formato.** Repouso surface-2; hover surface-3; escolhido = aro duplo
  no destaque, fundo continua neutro (a prévia dentro não pode ser tingida).
- **Chips** (flash, tema do card, presets): retângulo `--r-sm`, escolhido = aro destaque.
  Hashtags em mono; desligada = riscada em `--text-3`.
- **Inputs.** `--sunken` + `--line-strong`, foco = aro `--accent-line` (no editor de
  marcação, aro âmbar). Placeholder `--text-3`.
- **Timeline.** Painel sólido `--surface` (o gutter usa a mesma cor como máscara).
  Lanes `--sunken`, clips `--r-sm`, selecionado = anel 2px destaque, removido = cinza.
- **Foco.** Todo controle: anel duplo `--focus` (2px fundo + 2px destaque). Abas usam outline.
- **Estado vazio (Fase 1).** Alinhado à esquerda, marca + título em display + dois
  parágrafos: o que fazer (mandar os vídeos no chat com `/cortai`) e o que a Mídia
  mostra (revisar, reordenar, adicionar take). Sem ilustração.

## Faça / não faça

| Faça | Não faça |
|---|---|
| Cinza neutro em todo o chrome | Navy, azul, roxo ou qualquer cinza tingido |
| Um destaque, só em ação/agulha/seleção | Destaque em status, ícone decorativo, fundo de seção |
| Cor de trilha só na timeline e no que vira trilha | Teal de legenda como "sucesso", âmbar de marcação como alerta |
| Sombra só em popover/modal | A mesma sombra genérica em todo card |
| Número em Geist Mono tabular | Timecode em fonte proporcional |
| Rótulo em sentence case | Eyebrow em caixa alta espaçada em cada grupo |
| Ícones SVG da casa | Emoji como ícone |
| Transições com propriedades listadas e tokens | `transition: all`, `ease-in` em entrada, gradiente roxo, glass com blur |
