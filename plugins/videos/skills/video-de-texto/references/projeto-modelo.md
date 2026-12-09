# Projeto modelo: como um vídeo animado fica organizado

Retrato de um filme já revisado (vertical, 58,8 s, 6 cenas, trilha e 33 efeitos, três rodadas de revisão). O conteúdo
dele não importa aqui: o que serve é a forma dos arquivos, os tempos e os padrões de código que passaram na revisão.
Cada filme novo tem forma própria; use isto para ver como uma cena resolve um problema, não como molde.

## Pasta do projeto

```
<pasta de projetos>/<slug>/          criada pelo init (scripts/pasta.mjs --projeto mostra o comando)
  texto.md                           o texto da pessoa, como chegou (fonte única dos fatos)
  STORYLINES.md                      as três storylines e qual foi escolhida
  SPEC.md                            o filme em números
  REVIEW.md                          versões, linha do tempo, decisões, som, créditos, pendências
  index.html                         composição raiz: só as cenas, a trilha e os efeitos
  compositions/<cena>.html           uma cena por arquivo
  assets/img/                        ilustrações (skill gerar-imagem)
  assets/audio/                      trilha
  assets/sfx/                        efeitos usados + CREDITS.md (scripts/efeitos.mjs copia)
  efeitos.json                       lista de efeitos (entrada do efeitos.mjs)
  renders/                           <slug>_vN-som.mp4 (render) e <slug>_vN.mp4 (mix final); nunca apague versões
  entrega/                           o MP4 final para a pessoa postar
```

O `init` também cria `CLAUDE.md`, `AGENTS.md`, `package.json` e `meta.json`: deixe os arquivos como estão, mas os
comandos que eles citam (`npx hyperframes ...`, `npm run render`) não valem aqui: rode tudo pelo hf.mjs (SKILL.md,
seção Ferramentas).

## Forma do filme de referência

Seis cenas, cada uma com um trabalho. Os números são do filme pronto; servem de ordem de grandeza.

| Cena | Início | Duração | Trabalho |
| --- | --- | --- | --- |
| gancho | 0 | 7,0 | o mundo, de perto, recuando; o número ou a hora do texto já no quadro 0; o problema chega |
| contraste | 6,7 | 17,0 | tela dividida: sem e com; uma metade cresce e vira a tela inteira |
| virada | 23,2 | 6,5 | a frase da tese sozinha, palavra por palavra; a trilha some |
| demonstração | 29,4 | 17,4 | três exemplos da tese acontecendo, cada um chegando ao seu destino |
| resumo | 46,5 | 6,1 | volta ao mundo; o que mais acontece, carimbado numa linha do tempo |
| pergunta | 52,3 | 6,5 | a pergunta do texto; o fim volta ao primeiro quadro (loop) |

- Sobreposição entre cenas de 0,3 a 0,5 s (a próxima começa antes de a anterior acabar).
- Trechos de leitura longos (virada, pergunta) seguram 2,5 s ou mais depois da última palavra.

## SPEC.md (campos)

```
GOAL:    o que a pessoa que assiste entende e sente no fim, em uma frase.
OUTPUT:  HyperFrames, 1080 x 1920, 30 fps, com trilha e efeitos.
TIME:    ~55 s x 30 = ~1650 quadros.
SOURCE:  o texto da pessoa (data); frases usadas literalmente; o que fica de fora e por quê.
LOOK:    o mundo (ilustração, de onde vem); noite/dia; paleta em hex (papel, tinta, cinza, um acento só, verde de
         confirmação); fontes e pesos; sombra de cartão em números.
OBJECTS: os objetos que contam a história (o lugar, o cartão, o registro, o diagrama, a linha do tempo).
MOTION:  cada tipo de movimento com duração e ease (texto: blur 8->0 + opacidade 0,2 s power4.out; cartões: escala
         0,92->1 + opacidade 0,3 s power3.out; viagem: 0,7 s power2.inOut...). No máximo 3 tipos por cena.
SHOTS:   uma linha por cena: intervalo em segundos, quadro de entrada, quadro-chave, quadro de saída.
BANNED:  os padrões proibidos pela hyperframes + as lições de references/licoes.md + o que a pessoa vetou.
QA:      os tempos dos snapshots que provam cada beat (t=0 é a miniatura).
```

## STORYLINES.md

Uma frase de cabeçalho com a ideia que o espectador leva. Depois três filmes diferentes em forma, a recomendada
primeiro, cada um com: **forma** (antes/depois, metáfora, diagrama vivo, objeto que conta a história, tipografia
pura), **o que se vê e sente**, **primeiros 2 s**, **beats**, **look**, **som**. Fechar com as suposições comuns
(duração, formato, sem narração, imagens geradas pela conta da pessoa).

## index.html (raiz)

Só hosts de cena, a trilha e os efeitos. Faixas de cena alternam 1 e 2 (cenas vizinhas se sobrepõem); a ordem de
pintura vem do `z-index`, que cresce a cada cena.

```html
<div id="root" data-composition-id="main" data-start="0" data-duration="58.8" data-width="1080" data-height="1920">
  <div id="bg" data-layout-ignore></div>
  <div id="gancho" data-composition-id="gancho" data-composition-src="compositions/gancho.html"
       data-start="0" data-duration="7" data-track-index="1" data-track-kind="graphics"
       data-width="1080" data-height="1920" style="z-index: 1"></div>
  <div id="contraste" data-composition-id="contraste" data-composition-src="compositions/contraste.html"
       data-start="6.7" data-duration="17" data-track-index="2" data-track-kind="graphics"
       data-width="1080" data-height="1920" style="z-index: 2"></div>
  <!-- ... uma por cena ... -->
  <audio id="music" class="clip" src="assets/audio/trilha.mp3" data-start="0" data-duration="58.8"
         data-media-start="0" data-volume="1" data-track-index="10" data-automation='{...}'></audio>
  <!-- efeitos:inicio -->
  <!-- efeitos:fim -->
</div>
<script>
  window.__timelines = window.__timelines || {};
  window.__timelines["main"] = gsap.timeline({ paused: true });
</script>
```

## Cena (compositions/<cena>.html)

```html
<template>
  <style>
    #root { position: absolute; inset: 0; overflow: hidden; font-family: "Inter", sans-serif; }
    #c-titulo { position: absolute; left: 92px; top: 560px; font-size: 78px; font-weight: 800; opacity: 0; }
  </style>
  <div id="root" data-composition-id="virada" data-width="1080" data-height="1920">
    <h2 id="c-titulo">...</h2>
  </div>
  <script>
    (function () {
      const tl = gsap.timeline({ paused: true });
      tl.fromTo("#c-titulo", { opacity: 0, filter: "blur(8px)" },
        { opacity: 1, filter: "blur(0px)", duration: 0.2, ease: "power4.out", immediateRender: false }, 0.5);
      // apaga o próprio conteúdo antes de a próxima cena dissolver por cima
      tl.fromTo("#c-titulo", { opacity: 1 }, { opacity: 0, duration: 0.2, ease: "power2.in", immediateRender: false }, 6.3);
      window.__timelines["virada"] = tl;
    })();
  </script>
</template>
```

Prefixe os ids de cada cena (`h-`, `v-`, `p-`...) para não colidir entre cenas.

## Padrões de código que passaram na revisão

- **Palavra por palavra:** cada palavra num `<span>` com `opacity: 0`; um laço cria um `fromTo` por palavra
  (blur 6->0 + opacidade, 0,14 s, `power4.out`), intervalo de 0,07 s (frase comum) a 0,1 s (frase da tese).
- **Acender a frase:** as palavras começam a 30% de opacidade na cor do texto e ganham a cor final uma a uma (0,09 s
  entre elas); a palavra de destaque ganha o acento.
- **Carimbo:** `scale 1.25 -> 1` + opacidade, 0,18 s, `power4.out`.
- **Cartão que cresce:** `clip-path: inset(0 0 Xpx 0 round 32px)` diminuindo X a cada linha; sombra no pai com
  `filter: drop-shadow(...)`.
- **Abertura que recua:** imagem do mundo com `transform-origin: 50% 100%`, `scale 1.3 -> 1` durante a cena inteira
  (`power1.inOut`), terminando no enquadramento da cena seguinte.
- **Noite:** camada `background: #4a5a9a; mix-blend-mode: multiply` por cima da ilustração; a luz acende ou apaga
  em 0,15 a 0,2 s, junto com um clique.
- **Relógio da ilustração:** elipse da cor do mostrador cobrindo os ponteiros desenhados; ponteiros num SVG com o
  mesmo `viewBox` da imagem (`0 0 1024 1536`), filho da camada da imagem; hora trocada com
  `tl.set(el, { attr: { transform: "rotate(a cx cy)" } }, t)`.
- **Quadro 0 da miniatura:** o elemento do gancho já visível no 0 (`fromTo` de 1 para 1 em 0,01 s no tempo 0).

## REVIEW.md

- Cabeçalho: formato, duração, storyline escolhida, onde ficam as regras (SPEC).
- Tabela de versões (`vN`, arquivo, o que mudou; marque a entregue).
- Linha do tempo da versão entregue (cena, início, duração, o que acontece).
- O que mudou em cada rodada, com o motivo; e os avisos aceitos, cada um com o motivo.
- Som: trilha (nome, autor, licença, de onde veio), automação de volume, efeitos, medidas do MP4 final
  (LUFS, LRA, pico, silêncio da tese, quadros pretos, número de quadros).
- Crédito da trilha num bloco de código, pronto para colar no post.
- Pendências da pessoa (até 3): marca e chamada final, variante para outra rede, confirmações do texto.
