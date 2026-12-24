# Lições de revisão do vídeo animado

Cada item virou regra porque um revisor pegou o erro num vídeo pronto (três rodadas de revisão de um filme de 58 s).
Os exemplos usam um texto fictício, "Saber quando não regar" (a planta morre de tanto cuidado; o difícil é segurar o
regador), só para mostrar a regra.

## Antes de gastar
- **A proposta cabe numa frase:** antes de gerar imagem, vídeo ou voz com crédito pago, escreva o que a cena mostra, o
  que muda nela e por quê, numa frase só ("o regador inclina, para no ar e volta: a regra é segurar"). Se não cabe,
  ainda não é uma cena.
- **Teste barato primeiro:** a mesma ideia num rascunho de HTML com formas simples, um `snapshot` ou uma imagem só,
  em baixa. Mostre à pessoa; o crédito só é gasto depois do ok, e numa cena de cada vez.

## Emendas e entradas
- **Quadro 0 limpo:** no primeiro quadro de cada cena só aparece o que está sob o chão opaco dela. Fundo, títulos,
  trilhos e textos começam com `opacity: 0` no CSS e entram por tween. Senão a cena nova imprime por cima da anterior.
- **Sobreposição ≥ entrada:** a cena anterior dura até a entrada da próxima terminar (fade de 0,45 s → sobreposição de
  0,5 s). Se a anterior some antes, sobra um "pulo" de 20% de opacidade.
- `fromTo` com `immediateRender: false` não desenha o estado inicial antes do seu tempo: o elemento aparece **cheio** até
  lá. Para um trilho que cresce, `tl.set(el, {scaleY: 0}, 0)` no começo.
- Cenas seguidas entrando igual (mesmo fade creme + título no canto com blur) é tique. Varie: carimbo (`scale 1.25→1`,
  0,18 s, `power4.out`), a luz que apaga, a tela que abre.
- A cena que sai apaga o próprio conteúdo ~0,25 s antes de a próxima dissolver por cima; senão as duas aparecem juntas
  (diagrama fantasma sobre a varanda).
- Parado por mais de 3 s (frase de leitura longa): um push-in lento no fundo (`scale 1→1.04`, `ease: none`) mantém o
  quadro vivo sem mexer no texto.

## Mundo
- Um lugar ilustrado que abre e fecha o filme (no exemplo, a varanda com os vasos). Diagramas e frases podem sair dele,
  mas o fim volta para ele e fecha em loop com o primeiro quadro.
- **Noite = tinta multiplicada**, não véu cinza: `background: #4a5a9a; mix-blend-mode: multiply`. Funciona com fade de
  opacidade para "amanhecer".
- Ilustração com relógio: os ponteiros contam a hora certa. Cubra o mostrador com uma elipse da cor da face e desenhe
  os ponteiros num SVG `viewBox` igual ao da imagem, filho da camada da imagem (escala junto); troque a hora com
  `tl.set(linha, {attr: {transform: "rotate(a cx cy)"}}, t)`. Ângulos: minuto = M×6°, hora = (H mod 12)×30° + M×0,5°.
- Abertura de perto que recua (`scale 1.3→1`, origem `50% 100%`) termina no enquadramento da cena seguinte: a dissolução
  fica limpa.
- Luz = interruptor: troca de 0,15 s junto com o clique. Fade lento de 0,6 s deixa texto cinza sobre cinza no meio do
  caminho; troque a cor do texto com `tl.set` no estalo.
- Cartão que nasce vazio parece inacabado: ele cresce a cada linha com `clip-path: inset(0 0 Xpx 0 round 32px)` e a
  sombra vai num pai com `filter: drop-shadow(...)` (acompanha o recorte).
- Cartão encolhido a 20% vira uma faixa branca piscando: deixe o cartão sumir dentro do nó central do diagrama e mande
  um ponto de 28 px pela seta (x com smoothstep do progresso `power2.out` acompanha a curva; y quase linear).
- Parte animada de um ícone fora do `viewBox` é cortada (a alça de um regador que gira, a haste de um cadeado que
  abre): ícone fixo + pulso na chegada.

## Leitura
- **Uma imagem por ideia:** cada cena carrega uma ideia. Frase com duas ideias ganha duas imagens, uma depois da
  outra; duas coisas novas ao mesmo tempo, o olho escolhe uma e a fala da outra se perde.
- **Nenhum rótulo flutuando:** todo texto pequeno fica dentro, encostado ou ligado por um traço ao objeto que ele
  nomeia. Rótulo solto no ar vira enfeite e ninguém sabe a quem ele pertence.
- Texto parado enquanto é lido; movimento de câmera ou de layout acontece antes de a frase entrar.
- Ordem de leitura explícita: o exemplo (o vaso, o bilhete, a frase) sozinho ~1,2 s, depois a regra, depois a ação.
- **Uma cor de destaque por vez:** só a rota atual fica no acento; a anterior vira rastro (35%) com selo verde.
- Piso de 28 px para texto de leitura; selos e rótulos pequenos crescem para 40 px.
- Faixa de baixo (~1575+ px) é coberta pela interface no Reels/TikTok e no tela cheia do LinkedIn: o desfecho fica acima.

## Credibilidade
- A tela só afirma o que mostrou: "mediu a umidade da terra" sem medidor nem dedo na terra na história é inventado.
- Palavras do texto na regra, inteiras ("terra úmida no dedo", não "úmida"); destino que contradiz a regra é P0.
- Cada exemplo pertence a uma regra só: se a regra 1 diz "folha amarela vai para a poda", o exemplo da regra 3
  (planta que pede sol) é um vaso na sombra, não uma folha amarela.
- Exemplo que repete a dor do gancho ("a folha amarelou de novo") seguido de "não rega" parece descaso: escolha outro
  exemplo da mesma regra ("o vaso ainda está pesado de água").
- Gancho com vários blocos de texto: some as leituras (0,5 s + 0,3 s por palavra, cada bloco) e dê o tempo total, ou
  corte um bloco.
- Pronome solto vira o substantivo ("a muda já está no vaso novo", não "ela já está lá").
- O conceito central é **ação**, não etiqueta: "não regar" = o regador inclina, para no ar, volta, e só então a
  etiqueta. Mostre a coisa acontecendo três vezes antes de nomear.
