# Movimento

Gramática tirada de vídeos curtos de educação técnica que seguram a atenção (rosto embaixo, tela em cima, corte na
batida da fala) e testada num vídeo de 2 min. Os modelos de cena já seguem; uma cena nova segue também. As funções
estão em `assets/motion.js` do projeto (`window.MOV`).

## Corte e transição

- **Corte seco** na batida da fala é o padrão: a tela troca no quadro em que a palavra começa (o retime põe o trecho
  0,1 s antes da palavra).
- **Transições animadas: no máximo 3 ou 4 no vídeo**, entre duas cenas do mesmo layout:
  - `push`: a cena sai para cima e a próxima sobe junto, 0,45 s, `expo.inOut`;
  - `whip`: sai para a esquerda e a próxima entra pela direita, 0,4 s, `expo.inOut`, com desfoque só na horizontal
    (`feGaussianBlur` "40 0") que chega ao máximo **no meio** do movimento, onde a velocidade é maior;
  - `iris`: a próxima abre num círculo a partir de um ponto, 0,5 s, `power2.inOut`. O ponto (`"ponto": "30% 60%"` no
    trecho, x e y dentro da cena; sem ele, 50% 45%) é o último lugar que o olho viu na cena que sai;
  - `fenda`: a próxima abre de uma faixa no meio até a tela toda, 0,4 s, `power3.inOut`; serve para mudar de assunto.
  O retime acerta tudo pelo `"transicao"` do timing.json: a cena anterior ganha o tempo da saída (TAIL) e as duas
  fazem o mesmo movimento na mesma curva (`M.sai_cena`, `M.entra_cena`). Passagem feita à mão (ponto de contato,
  câmera contínua) e a conferência da emenda: `references/passagens.md` da skill `efeitos-visuais`.
- **Troca do rosto animada** (`rostoAnimado`): o rosto encolhe da tela cheia para a caixa de baixo (clip-path, 0,45 s,
  `expo.inOut`). Use nas viradas: a primeira tela depois da abertura e a volta ao rosto no fim. As outras trocas de
  layout são corte seco.

## Dentro da cena

- **Câmera:** empurrão lento e contínuo de 1,00 para 1,05-1,12 durante a cena, linear, sem volta (`M.camera`). Um
  corte dentro da cena zera a câmera no mesmo quadro (`M.zera`). Zona segura do empurrão: do y 100 até 50 px acima da
  borda de baixo do palco (y 1130 no `split`, 1870 no `full`); o `M.camera` desce a origem o quanto for preciso para
  o que está nela não sair do palco e, se nem assim couber, diminui a escala (no `split`, o máximo é ~1,14). O que
  fica abaixo de 1130 pode ser cortado no fim do empurrão: deixe ali só respiro.
- **Soco:** a câmera vai até a linha que importa e volta, 0,6 s `power2.inOut`, escala **até ~1,22** (`M.soco`); acima
  disso a borda da janela sai do quadro.
- **Entradas:** cartões, chips e títulos com mola (`back.out(1.5-1.7)`, de 0,75-0,85 de escala, `M.mola`); janelas
  grandes sobem 80-90 px com `power3.out` em 0,55 s (`M.janela`); listas em cascata de 0,07-0,15 s (`M.linhas`).
- **Ênfase:** marca-texto da esquerda para a direita em 0,35 s (`M.marca`), sublinhado que corre (`M.sublinha`),
  contorno de foco num print (`M.foco`), linha de código que se digita (`M.digita`), número que conta até o valor
  (`M.conta`, formato brasileiro).
- **Código colorido:** `M.realce("#<id>-code")` antes de montar a timeline pinta o texto das linhas pela linguagem
  (extensão do arquivo na barra: .py, .js, .ts, .json, .sh, .yaml; outra, `data-lang` na `.cw`). Escreva o texto puro
  nas linhas; as cores ficam no bloco da série do theme.css (`--sx-*`).
- **Fundo vivo:** as três manchas de luz do index.html derivam devagar o vídeo inteiro (paralaxe contra as janelas).

## Texto

- **Legenda:** 1 a 3 palavras por grupo, na faixa livre entre a cena e o rosto (y 1195); a palavra falada fica na cor
  de destaque e 8% maior. Em cena `full`, embaixo (y 1700) ou onde o trecho pedir (`"legenda"` no timing.json).
- **Palavras grandes:** cada linha pula quando é falada e fica pelo menos 1,1 s; a legenda some enquanto isso.
- **Leitura:** um texto da tela precisa de ~0,5 s + 0,3 s por palavra parado. O `check` avisa (`line_unread`) quando
  não dá; prenda a entrada a uma palavra mais cedo da frase.
- **Entradas de texto:** as 12 medidas em quadros (carimbo, mola, sobe da fenda, digitação, contador, risco, troca de
  palavra...) estão na skill `efeitos-visuais`, em `references/texto-animado.md`, com o mostruário em
  `exemplos/texto-animado.html`.

## O que já deu errado

- Linha de código maior que a janela teve o fim (um identificador) cortado na borda. 34 px de mono cabem ~32
  caracteres: quebre à mão, com a continuação sem número de linha.
- Desfoque do whip no fim do movimento parece erro de foco; no meio parece velocidade.
- Efeitos sonoros gravados baixos demais (-18 a -22 dBFS de pico) sumiram no vídeo. Por baixo de voz, os volumes do
  retime ficam entre 0,25 e 0,45 e o master nivela o resto.
- Tela que muda no começo da frase, e não na palavra que a pede, parece adiantada: prenda a batida com `at()`.
- `font-family: var(--x)` esconde a fonte da HyperFrames, que só embute as fontes que reconhece pelo nome: escreva
  "Inter" e "JetBrains Mono" (ou outra da lista dela) com todas as letras.
- Tag escrita dentro de comentário HTML (um `<audio ...>` de exemplo) confunde os scripts que procuram as tags: não
  escreva tags em comentários do index.html.
- Soco mirado no centro (x 540) de uma janela com texto alinhado à esquerda cortou o começo das linhas ("rase 2"
  em vez de "frase 2"): somados, soco e câmera passam de 1,2. Mire à esquerda do centro (x ≈ 420) e confira um
  quadro no meio do soco; a borda da janela sair do quadro é normal, o texto não.
- Cartão que entra na última palavra da frase fica menos de 1 s na tela e não dá para ler. No modelo `lista`, os
  cartões entram até 2 s antes de a cena sair e acendem na palavra. Numa cena sua, quando a batida é a última palavra
  antes do corte: prenda a batida a uma palavra mais cedo, ou dê `"atraso"` (0,5 a 1 s) ao trecho seguinte, que
  começa depois e deixa esta cena mais tempo na tela.
- `at("e", 3)` pegou o "É" do começo da frase: a busca ignora acento e maiúscula. Conte as vezes assim.
- Em Inter 900 o espaço entre palavras é estreito e a legenda parecia uma palavra só ("1 AGENTE" virou "1AGENTE"
  numa palavra grande): a pílula da legenda e as palavras grandes levam `word-spacing: 0.12em`.
- Empurrão de 1,12 com a origem no meio levou para fora do palco o que estava abaixo de y ~1130 (o `check` não pega:
  ele não olha o quadro empurrado). O `M.camera` agora protege a zona segura; numa cena sua com `tl.to(..., { scale })`
  à mão, use o `M.camera` ou deixe a parte de baixo vazia.
- Marca-texto com 6 px de folga de cada lado cobriu a letra vizinha (o `]` depois do trecho): a folga é 2 px.
- Traço SVG com `pathLength="1"` e tracejado 1 aparecia inteiro de uma vez, na metade do tempo, em vez de se
  desenhar (o render arredonda o `strokeDashoffset`). Use `pathLength="1000"` e tracejado de 1000.
- Os avisos de área segura do TikTok e do Reels na faixa da legenda e nas bordas são esperados neste layout (feito
  para LinkedIn e Shorts). Para TikTok, afaste o conteúdo 60 px das bordas.
