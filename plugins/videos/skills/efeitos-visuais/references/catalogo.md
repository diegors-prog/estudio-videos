# Catálogo dos efeitos visuais

Quinze efeitos de vídeo vertical, cada um com quando usar, como pedir e de onde ele sai. Este arquivo é a fonte
única: o mostruário (vídeo e carrossel) e a skill leem daqui. Para mudar um texto, mude aqui.

Formato de cada efeito (o `catalogo.mjs` lê; mantenha cada campo numa linha só):

- título `## NN · Nome` e a linha `id:` (o nome do arquivo de exemplo, `exemplos/NN-<id>.html`);
- **Quando usar:** uma frase curta, sem ponto final;
- **Peça assim:** entre aspas, do jeito que a pessoa falaria com o Claude;
- **Como:** o caminho pronto (modelo de cena desta coleção, item do registry da HyperFrames ou script);
- **No vertical:** o que muda num vídeo 1080x1920;
- **Cuidado:** o erro que já aconteceu ou o limite do efeito;
- **Licença:** de onde vem cada parte.

Itens do registry entram no projeto na hora (`node "<skill>/../antes-e-depois/scripts/hf.mjs" "<projeto>" add <item>`),
não vêm neste plugin. São código-fonte comum depois de instalados: troque o conteúdo de exemplo, as cores e o
tamanho. A maioria foi desenhada em 1920x1080; o exemplo desta coleção (`exemplos/`) mostra o mesmo movimento já
em 1080x1920, com a ação entre y 200 e 1180 (a área da cena no vídeo falado).

## 01 · Parede de manchetes

id: parede-de-manchetes

- **Quando usar:** abrir mostrando que o assunto está em toda parte
- **Peça assim:** "abre com manchetes sobre IA se empilhando e para na mais forte"
- **Como:** modelo de cena `parede-de-manchetes` (no vídeo falado, `"modelo": "parede-de-manchetes"` no timing.json; em outro projeto, copie `<skill>/../video-falado/template/cenas/parede-de-manchetes.html` para `compositions/<id>.html` e troque `CENA` pelo id). As manchetes ficam na lista `MANCHETES` da cena.
- **No vertical:** 6 a 8 cartões cabem sem virar ruído; a última fica sozinha no centro, grande, por 1,5 s ou mais.
- **Cuidado:** manchete é recriada em texto, nunca print de site de notícia; cada uma leva a fonte e a data de verdade (veículo e dia em que saiu). Sem fonte, não entra.
- **Licença:** código desta coleção (CC BY-NC 4.0 com a permissão do autor para vídeos comerciais).

## 02 · Zoom que atravessa

id: zoom-que-atravessa

- **Quando usar:** trocar de cena sem corte seco
- **Peça assim:** "faz um zoom que atravessa da tela do celular para a próxima cena"
- **Como:** item `zoom-through-transition` do registry (componente) ou o exemplo `exemplos/02-zoom-que-atravessa.html`: a câmera mergulha num ponto da cena (a tela do celular, uma letra, uma janela) e o que estava dentro dele vira a cena seguinte.
- **No vertical:** o ponto de entrada fica perto do centro (x 540, y 600 a 800); o mergulho leva 0,8 a 1 s.
- **Cuidado:** use uma vez ou duas no vídeo; em toda troca cansa. O som (whoosh) cai no meio do mergulho, não no começo.
- **Licença:** registry da HyperFrames, Apache-2.0; exemplo desta coleção.

## 03 · Vertigem

id: vertigem

- **Quando usar:** marcar a virada, o momento em que tudo muda
- **Peça assim:** "faz a vertigem: o fundo afasta e o rosto fica do mesmo tamanho"
- **Como:** item `camera-dolly-zoom` do registry (bloco) ou o exemplo `exemplos/03-vertigem.html`, com a pessoa recortada (`remove-background`, ver Tela verde) na frente e o fundo crescendo atrás.
- **No vertical:** o bloco do registry é 1920x1080: monte com data-width 1080 e data-height 1920 e reposicione; o rosto fica entre y 300 e 900.
- **Cuidado:** uma vez por vídeo, no máximo; mais que 2 s enjoa.
- **Licença:** registry da HyperFrames, Apache-2.0; recorte pelo modelo u2net_human_seg (Apache-2.0), que roda no computador.

## 04 · Tela verde

id: tela-verde

- **Quando usar:** pôr você na frente de qualquer fundo
- **Peça assim:** "tira o fundo da minha gravação e me põe na frente do print"
- **Como:** gravou no fundo verde (ou azul): `node "<skill>/scripts/tela-verde.mjs" gravacao.mp4 -o eu.webm` (FFmpeg, rápido, borda limpa). Sem fundo verde: `node "<skill>/../antes-e-depois/scripts/hf.mjs" "<projeto>" remove-background gravacao.mp4 -o eu.webm` (IA no computador, mais lento). Os dois dão um .webm com transparência para pôr num `<video>` por cima do fundo novo.
- **No vertical:** grave em pé, com luz no fundo por igual e um palmo de distância dele (menos sombra verde no corpo).
- **Cuidado:** cabelo e roupa verde somem junto; confira a borda com `--previa` antes de montar o vídeo.
- **Licença:** FFmpeg (LGPL/GPL, instalado pela pessoa); remove-background da HyperFrames, Apache-2.0, modelo u2net_human_seg, Apache-2.0.

## 05 · Mockup de celular

id: mockup-de-celular

- **Quando usar:** mostrar um app ou site como ele aparece no celular
- **Peça assim:** "coloca o print dentro de um celular que gira devagar"
- **Como:** item `device-frame-stage` do registry (um aparelho) ou `multi-device-splay` (vários lado a lado), ou o exemplo `exemplos/05-mockup-de-celular.html` (celular desenhado em CSS, sem imagem de marca).
- **No vertical:** o celular ocupa uns 55 % da altura; inclinado até 25 graus ainda se lê a tela.
- **Cuidado:** print com nome, telefone ou mensagem de cliente não entra; use conta de teste.
- **Licença:** registry da HyperFrames, Apache-2.0; exemplo desta coleção.

## 06 · Zoom digital

id: zoom-digital

- **Quando usar:** dar ênfase numa palavra sem trocar de cena
- **Peça assim:** "aproxima no meu rosto quando eu falar de graça"
- **Como:** no vídeo falado, `"zoom": { "palavra": "graça", "escala": 1.3 }` no trecho do timing.json (o retime acha a palavra na fala). Em outro projeto, o exemplo `exemplos/06-zoom-digital.html`: o vídeo cresce 25 a 40 % em 0,25 s e volta devagar.
- **No vertical:** o centro do zoom é o rosto (perto de y 35 % do quadro), não o meio da tela.
- **Cuidado:** a gravação precisa ter resolução de sobra: 1080 de largura aguenta 1,3 a 1,4 vezes sem borrar.
- **Licença:** código desta coleção.

## 07 · Recorte de papel

id: recorte-de-papel

- **Quando usar:** deixar um assunto sério mais leve e artesanal
- **Peça assim:** "revela a próxima cena rasgando a tela como papel"
- **Como:** item `torn-paper-rip` do registry (rasgo que revela a cena seguinte) ou `paper-collage-reveal` (colagem de recortes), ou o exemplo `exemplos/07-recorte-de-papel.html`.
- **No vertical:** o rasgo corre na diagonal ou na vertical; na horizontal ele corta o rosto.
- **Cuidado:** combina com fundo claro e textura; em tela escura de código parece fora de lugar.
- **Licença:** registry da HyperFrames, Apache-2.0; exemplo desta coleção.

## 08 · Mundo de interface

id: mundo-de-interface

- **Quando usar:** mostrar que tudo acontece dentro de um sistema
- **Peça assim:** "faz a câmera voar entre janelas e botões flutuando em 3D"
- **Como:** modelo de cena `mundo-de-interface` (no vídeo falado, `"modelo": "mundo-de-interface"`; em outro projeto, copie `<skill>/../video-falado/template/cenas/mundo-de-interface.html`). Os cartões ficam na lista `CARTOES` da cena. Item parecido no registry: `ui-3d-reveal` (1920x1080, mais pesado).
- **No vertical:** 8 a 10 cartões em 3 profundidades; a câmera anda para a frente, não para o lado.
- **Cuidado:** texto dos cartões curto (2 a 4 palavras): eles passam rápido.
- **Licença:** código desta coleção.

## 09 · Órbita

id: orbita

- **Quando usar:** mostrar várias partes girando em volta de uma ideia
- **Peça assim:** "põe as etapas girando em órbita em volta do nome do produto"
- **Como:** o exemplo `exemplos/09-orbita.html` (anel em CSS 3D, nomes sempre de frente) ou os itens `orbit-card` e `carousel-orbit-5` do registry (Three.js, para cartões com imagem).
- **No vertical:** anel deitado (inclinação de 60 a 70 graus) e estreito, até 6 itens.
- **Cuidado:** uma volta inteira em menos de 4 s fica rápida demais para ler.
- **Licença:** registry da HyperFrames, Apache-2.0 (o `orbit-card` traz a fonte Archivo, SIL OFL, e o Three.js, MIT); exemplo desta coleção.

## 10 · Quebra de moldura

id: quebra-de-moldura

- **Quando usar:** dar destaque à pessoa, saindo da própria imagem
- **Peça assim:** "me recorta e faz eu sair por cima da moldura da foto"
- **Como:** o exemplo `exemplos/10-quebra-de-moldura.html`: a gravação dentro de uma moldura e, por cima, o recorte da mesma gravação (`remove-background`, ver Tela verde) solto acima da borda de cima. Os dois vídeos começam juntos (data-start e data-media-start iguais), senão o rosto dobra.
- **No vertical:** a moldura começa na altura do queixo para a cabeça sair por cima.
- **Cuidado:** cabelo crespo e fundo parecido com a roupa deixam borda; grave contra parede lisa.
- **Licença:** remove-background da HyperFrames (Apache-2.0, modelo u2net_human_seg, Apache-2.0); exemplo desta coleção.

## 11 · Rabisco tremido

id: rabisco-tremido

- **Quando usar:** apontar uma parte da tela como se fosse à mão
- **Peça assim:** "circula o número com um rabisco tremido e põe uma seta"
- **Como:** item `hw-boil` do registry (a família `hw-*` tem círculo, seta, sublinhado e letra de mão) ou o exemplo `exemplos/11-rabisco-tremido.html`: o traço se desenha e treme trocando entre três versões a cada 0,1 s.
- **No vertical:** traço grosso (8 a 12 px); fino some no celular.
- **Cuidado:** tremer a 30 quadros por segundo parece defeito; de 8 a 12 trocas por segundo parece desenho. Em código ou texto com as linhas juntas, o círculo cruza as linhas vizinhas: use `FORMA = "sublinhado"` no exemplo (traço embaixo da linha, com a seta).
- **Licença:** registry da HyperFrames, Apache-2.0 (a `hw-boil` traz a fonte Caveat, SIL OFL); exemplo desta coleção, com a fonte Permanent Marker (Apache-2.0, já no plugin, na skill antes-e-depois).

## 12 · Texto adesivo

id: texto-adesivo

- **Quando usar:** dar um toque de rede social a uma palavra-chave
- **Peça assim:** "cola a palavra grátis como adesivo, meio torta, com contorno branco"
- **Como:** modelo de cena `texto-adesivo` (no vídeo falado, `"modelo": "texto-adesivo"` com layout `sobre`, por cima do rosto; em outro projeto, copie `<skill>/../video-falado/template/cenas/texto-adesivo.html`). Os adesivos ficam na lista `ADESIVOS` da cena, cada um preso a uma palavra da fala.
- **No vertical:** até 2 adesivos por vez, longe da boca e dos olhos.
- **Cuidado:** adesivo em cima da legenda: mude a altura de um dos dois.
- **Licença:** código desta coleção.

## 13 · Antes e depois

id: antes-e-depois

- **Quando usar:** comparar dois estados da mesma coisa
- **Peça assim:** "mostra antes e depois com uma cortina que passa de um lado para o outro"
- **Como:** item `before-after-wipe` do registry (componente) ou o exemplo `exemplos/13-antes-e-depois.html`. Para obra, reforma ou jardim com fotos do cliente, a skill `antes-e-depois` faz o vídeo inteiro.
- **No vertical:** a cortina corre na horizontal; as duas imagens com o mesmo enquadramento, senão a comparação engana.
- **Cuidado:** imagem feita com IA no lugar do depois leva o aviso de simulação.
- **Licença:** registry da HyperFrames, Apache-2.0; exemplo desta coleção.

## 14 · Recuo que revela

id: recuo-que-revela

- **Quando usar:** começar num detalhe e só depois mostrar o todo
- **Peça assim:** "começa perto do número e afasta até mostrar o painel inteiro"
- **Como:** item `pull-back-reveal` do registry (componente) ou o exemplo `exemplos/14-recuo-que-revela.html`: a câmera começa 3 a 4 vezes mais perto e recua em 1,5 a 2 s.
- **No vertical:** o detalhe do começo fica no centro do quadro, onde a câmera termina o recuo.
- **Cuidado:** o detalhe precisa se ler sozinho, já no primeiro quadro.
- **Licença:** registry da HyperFrames, Apache-2.0; exemplo desta coleção.

## 15 · Camadas em profundidade

id: camadas-em-profundidade

- **Quando usar:** dar volume a uma cena parada, com efeito 3D
- **Peça assim:** "separa o fundo, o título e eu em camadas com paralaxe"
- **Como:** itens `camera-rig-depth-stack` e `caption-parallax-layers` do registry, ou o exemplo `exemplos/15-camadas-em-profundidade.html`: 3 ou 4 camadas que andam em velocidades diferentes quando a câmera se mexe; a pessoa recortada (`remove-background`) vira uma delas.
- **No vertical:** o movimento da câmera é pequeno (40 a 80 px); o efeito vem da diferença entre as camadas.
- **Cuidado:** título atrás da pessoa precisa sobrar dos dois lados dela, senão não se lê.
- **Licença:** registry da HyperFrames, Apache-2.0; recorte u2net_human_seg, Apache-2.0; exemplo desta coleção.
