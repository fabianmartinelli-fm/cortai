# Perfil do usuário — `~/.cortai/perfil.md`

O Cortaí não traz voz, nicho, @ nem CTA embutidos. Tudo o que é pessoal (o
roteiro da Fase 0, a legenda da Fase 3, as cores e a logo da Fase 2) vem deste
arquivo, que cada usuário cria uma vez com `/cortai setup`. Ele mora FORA da
skill, em `~/.cortai/`, então atualizar o Cortaí nunca o apaga.

## Como as fases usam o perfil

| Fase | Lê | Sem perfil |
|---|---|---|
| 0 — Roteiro | nicho, público, tom de voz + exemplos, CTA padrão, idioma, @ | Oferece `/cortai setup`. Se o usuário recusar: roteiro em português neutro, sem @, nicho, voz ou CTA inventados, CTA genérico ("comenta o que achou e salva pra depois"). |
| 2 — Visual | cores, fontes, caminho do logo | Paleta e fontes do estilo escolhido na aba Estilo. Nenhuma logo. |
| 3 — Postagem | redes e @, tom de voz + exemplos, CTA padrão, idioma, hashtags-base | Mesmo critério da Fase 0: neutro, sem @ nem hashtags de marca. |

Regras de leitura:

1. Leia `~/.cortai/perfil.md` no início da Fase 0 ou da Fase 3, uma vez por sessão.
2. A seção **Extras** pode apontar para outros arquivos ou skills do usuário
   ("use também `~/algum/caminho/`"). Se o caminho existir, leia e deixe essas
   regras prevalecerem sobre o resto do perfil; se não existir, ignore sem avisar.
3. Nunca copie o conteúdo do perfil para dentro da skill nem para o repositório.
4. Campo vazio ou `—` significa "não definido": use o padrão neutro, não pergunte de novo.

## Entrevista do `/cortai setup`

Faça poucas perguntas, em duas ou três mensagens no máximo, e escreva o arquivo
no fim. Não peça nada que o usuário possa deixar em branco para depois.

1. **Nicho e público** — sobre o que você fala e para quem (uma frase cada).
2. **Redes e @** — onde você posta (Instagram, TikTok, YouTube, LinkedIn) e o @ de cada uma.
3. **Tom de voz** — como você fala (formal, direto, bem-humorado…) **e 2 ou 3
   exemplos reais**: frases suas, legendas que você já postou. Os exemplos pesam
   mais que o adjetivo; insista neles, mas aceite sem.
4. **CTA padrão** — o que você quer que a pessoa faça no fim (seguir, salvar,
   comentar uma palavra, ir ao link da bio).
5. **Idioma** do conteúdo (padrão: português do Brasil).
6. **Marca** (opcional) — cores (hex), fontes, e o **caminho do arquivo de logo**
   (PNG com fundo transparente; confirme que o arquivo existe antes de gravar).

Depois: `mkdir -p ~/.cortai`, grave `~/.cortai/perfil.md` no formato abaixo,
mostre o resultado em chat e diga que dá para editar o arquivo à mão ou rodar
`/cortai setup` de novo. Se o perfil já existe, mostre o atual e pergunte o que
mudar em vez de recomeçar.

## Formato do arquivo

```markdown
# Perfil Cortaí

## Nicho e público
- Nicho: <…>
- Público: <…>

## Redes
- Instagram: @<…>
- TikTok: @<…>
- YouTube: <…>
- LinkedIn: <…>

## Tom de voz
<2–4 linhas descrevendo o jeito de falar>

Exemplos:
- "<frase real 1>"
- "<frase real 2>"
- "<frase real 3>"

## CTA padrão
<o que pedir no fim dos vídeos e legendas>

## Idioma
<pt-BR | en | it | …>

## Hashtags-base
<#tag1 #tag2 … — opcional>

## Marca
- Cores: <#hex principal, #hex secundária>
- Fontes: <títulos / texto>
- Logo: <caminho absoluto do arquivo>

## Extras
<opcional: "use também <caminho>" para regras extras de roteiro/legenda>
```
