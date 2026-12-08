# Novidades do Cortaí

A versão mais recente fica no topo. Cada item é o aviso que aparece ao atualizar.

### Novidades da versão 2.5.3

- Primeiro teste mais claro: o fim da instalação e o README agora indicam mandar
  um vídeo seu de 30 a 60 segundos com /cortai (o /cortai demo saiu, porque não
  vinha com o clipe de exemplo). Também chegou um guia para quem quer contribuir
  com o projeto.

### Novidades da versão 2.5.2

- Código aberto: qualquer pessoa instala com um comando, sem conta. Quem
  instalou sem licença recebe um aviso por dia quando sai versão nova, com o
  comando para atualizar. README novo em português, inglês e espanhol.

### Novidades da versão 2.5.1

- Confere o que foi falado no corte (pega falso começo escondido), mede e limpa
  ruído de fundo, mede o estilo de um vídeo de referência, leva gráficos e
  legendas junto quando o corte muda, sincroniza duas câmeras ou microfone
  separado, evita travar com vídeo que está só no iCloud e traz 7 transições
  novas e marcadores na tela. Também corrige gráficos, zoom e voz que caíam um
  quadro atrasados.

### Novidades da versão 2.5.0

- Não publicada (falha no script de publicação); o conteúdo saiu na 2.5.1.

### Novidades da versão 2.4.0

- Publicação de versão com um comando (bastidores; não chegou aos usuários).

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
