# Projeto do vídeo falado

## Pasta

```
<pasta de projetos>/<slug>/            criada pelo novo.mjs (init da HyperFrames + modelo desta skill; --em "<pasta>"
                                       cria em outra pasta; --demo traz o roteiro de demonstração)
  index.html                           raiz: fundo, cenas, rosto, legenda, trilha, efeitos (o retime reescreve partes)
  timing.json                          os trechos da tela, cada um preso a uma frase          (você escreve)
  captions/frases.json                 o roteiro, frase a frase, com as palavras grandes       (você escreve)
  captions/palavras.json               onde cada frase e palavra cai no vídeo                  (tomadas.mjs montar)
  compositions/<id>.html               uma cena por trecho que não é rosto                     (retime cria do modelo; você edita)
  compositions/legenda.html            legenda e palavras grandes                              (retime; não edite)
  assets/motion.js, assets/theme.css   movimento e paleta (theme.css é onde muda a cor e o visual da série)
  assets/efeitos/                      mídia dos efeitos que usam a gravação (recorte, fundo verde)
  assets/telas/                        prints usados nas cenas
  assets/rosto/rosto.mp4               a gravação montada                                      (tomadas.mjs montar)
  assets/sfx/                          efeitos usados + CREDITS.md                             (retime, via efeitos.mjs)
  assets/audio/trilha.mp3              trilha, se houver
  efeitos.json                         lista de efeitos                                        (retime; não edite)
  gravacao/                            as gravações (ou ficam onde a pessoa guardou)
  gravacao/gravacoes.json, transcricao/<n>/transcript.json        (tomadas.mjs transcrever)
  gravacao/cortes.json                 tomadas de cada frase e a escolhida (tomadas.mjs escolher; pode editar)
  gravacao/roteiro.json, tomadas-<n>.json   para a skill assistir-video escolher pela pronúncia
  renders/, entrega/, REVIEW.md
```

O `init` também cria `CLAUDE.md`, `AGENTS.md`, `package.json` e `meta.json`: deixe, mas os comandos que eles citam
(`npx hyperframes ...`, `npm run render`) rodam pelo hf.mjs.

## captions/frases.json

```json
{ "frases": [
  { "texto": "Este vídeo saiu de uma gravação e de um roteiro.",
    "destaque": { "area": "rosto", "linhas": [
      { "texto": "uma gravação", "fala": "uma gravação" },
      { "texto": "+ um roteiro", "fala": "de um roteiro.", "pilula": true } ] } },
  { "texto": "Você grava cada frase quantas vezes quiser, e ele fica com a última tomada inteira." }
] }
```

- `texto`: exatamente o que vai ser falado e o que a legenda mostra.
- `destaque.area`: `rosto` (sobre o rosto, sem véu), `topo` (sobre a cena de cima, com véu), `tela` (tela inteira).
  `fala` são palavras da própria frase, em ordem; `texto` é o que aparece (em maiúsculas); `pilula` põe a linha num
  bloco da cor de destaque.

## timing.json

```json
{ "final": 2,
  "volumes": { "pop": 0.3 },
  "sequence": [
  { "id": "abertura", "layout": "face", "frase": 1, "zoom": { "palavra": "graça", "escala": 1.3 } },
  { "id": "s02-print", "modelo": "janela", "layout": "split", "frase": 2, "rostoAnimado": true },
  { "id": "s03-codigo", "modelo": "codigo", "layout": "split", "frase": 3, "palavra": "linha", "transicao": "push" },
  { "id": "s04-tela", "modelo": "clipe", "layout": "split", "frase": 4, "clipe": "assets/telas/tela.mp4", "clipeInicio": 2 },
  { "id": "s05-gratis", "modelo": "texto-adesivo", "layout": "sobre", "frase": 5 },
  { "id": "s06-fim", "modelo": "link", "layout": "split", "frase": 9 }
] }
```

- O trecho começa quando a `frase` começa (no corte entre as tomadas) ou, com `palavra`, 0,1 s antes dessa palavra
  (`"vez": 2` para a segunda vez que ela aparece na frase). Vai até o começo do próximo. `"atraso"`: segundos a mais.
- `layout`: `face` (rosto na tela toda, sem cena), `split` (cena em 0-1180, rosto na caixa de 1290-1890), `full`
  (cena na tela toda, sem rosto), `sobre` (rosto na tela toda e a cena por cima dele: adesivos, textos, setas; a cena
  deixa o fundo transparente).
- `modelo`: de qual modelo criar `compositions/<id>.html` se ela não existir: um da tabela abaixo ou o id de um efeito
  da skill `efeitos-visuais` (`vertigem`, `orbita`, `recuo-que-revela`...; lista em
  `node "<skill>/../efeitos-visuais/scripts/catalogo.mjs"`). Depois de criada, a cena é sua: o retime só reescreve a
  linha `const D = ...` do bloco de tempos e, nos vídeos marcados com `data-dura-cena`, a duração. Se a cena pedir
  mídia que não está no projeto (`assets/efeitos/...`), o retime avisa.
- `clipe` e `clipeInicio` (modelo `clipe`): a gravação de tela que toca dentro da janela e o segundo dela em que a cena
  começa. O retime acerta a duração e avisa se a gravação acabar antes da cena.
- `zoom` (layouts `face`, `split` e `sobre`): o zoom digital no rosto. `palavra` (e `vez`) diz onde entra, `escala`
  (1,05 a 2; padrão 1,3) quanto aproxima, `ate` a palavra em que volta (sem ela, 1,6 s depois ou no fim do trecho).
  Uma lista faz vários zooms no mesmo trecho.
- `atraso`: segundos somados ao começo do trecho (o anterior fica esse tanto a mais na tela).
- `rostoAnimado`, `transicao` (`push`, `whip`, `iris` com `ponto` opcional, `fenda`): `references/movimento.md`. `legenda`: y do topo da legenda no trecho.
- `id`: minúsculas, números e hífen; vira o prefixo de tudo na cena.
- Fora da lista: `final`, os segundos que o vídeo segura depois da última palavra (padrão 2; de 0,3 a 8; o
  `tomadas.mjs escolher` também lê) e `volumes`, o volume de cada efeito sonoro (`{"pop": 0.3, "whoosh": 0.5}`, de 0
  a 1; 0 tira o efeito; o que não estiver na lista fica com o padrão: whoosh 0,45, pop 0,4, tick 0,35).

## Modelos de cena (`<skill>/template/cenas/`)

| Modelo | O que mostra | Batidas que segue (troque as palavras) |
| --- | --- | --- |
| `janela` | print numa janela de app; contorno de foco e soco numa área | a conclusão, a área em foco |
| `codigo` | arquivo de código; marca-texto, linha que se digita, soco | o nome, a linha, o valor |
| `numero` | número grande que conta até o valor, rótulo e explicação | o contexto, o número |
| `lista` | três cartões que entram e acendem um por vez | uma palavra de cada cartão |
| `link` | endereço do repositório, título e arquivos principais | o título, os arquivos |
| `codigo-tela` | código e, embaixo, o resultado dele na tela | a palavra em que o resultado aparece |
| `clipe` | gravação de tela dentro de uma janela, com foco numa área | a área em foco |
| `parede-de-manchetes` | manchetes que se empilham e a mais forte vai para o centro | uma por manchete, o destaque |
| `mundo-de-interface` | a câmera voa entre janelas e botões em 3D até um cartão final | o cartão final |
| `texto-adesivo` | palavras coladas como adesivo, tortas, com contorno branco (layout `sobre`) | a palavra de cada adesivo |

Os outros efeitos do catálogo (`efeitos-visuais`) entram pelo id no `modelo`. Os que usam a gravação (tela verde,
quebra de moldura, camadas, antes e depois) pedem a mídia em `assets/efeitos/`: o recorte sai do
`remove-background` da HyperFrames ou do `tela-verde.mjs` (veja a skill `efeitos-visuais`). Manchetes são sempre
recriadas em texto, com a fonte e a data de verdade; nunca print de site de notícia.

Para um print: salve em `assets/telas/` e troque o conteúdo de `#<id>-view` da janela por
`<img class="jn-img" src="assets/telas/<arquivo>.png" alt="" />` (largura de 1000 px; ajuste a altura da vista e a
área de foco). Print de tela de celular cabe melhor em cena `full`.

## Anatomia de uma cena

- Prefixo: tudo na cena usa o id (`#s02-print-cam`, `.s02-print-ln`), para não colidir com outra cena. No modelo, o
  prefixo é `CENA`, trocado pelo id onde vem seguido de hífen ou aspas; "CENA" no texto da tela fica como está.
- Raiz: estilize o `<div id="root">` da cena por `#root` (ou no `style`), nunca por classe: com classe, o `check`
  reprova (`subcomposition_root_styled_by_class`) e o retime avisa.
- Camadas: `.stage` (recorte: `split` 0-1180, `stage full` a tela toda) > `.tr` (transição) > `.cam` (empurrão) >
  `.pun` (soco). O `<svg class="fx">` com o filtro do whip fica fora do palco.
- Bloco de tempos (entre `// tempos:start` e `// tempos:end`, JavaScript puro, sem gsap):
  - `const D = ..., TAIL = ..., ENTRA = ..., SAI = ..., W = {...};` (o retime reescreve: não edite);
  - `at("palavra", vez, reserva)`: segundo, desde o começo da cena, em que a palavra é falada; sem ela, a reserva.
    A busca ignora acento, maiúscula e pontuação: "É", "é" e "e" são a mesma palavra, e `at("e", 2)` pode cair no
    "É" do começo da frase. Conte as vezes assim, ou prenda a batida a uma palavra que só aparece uma vez;
  - `T`: as batidas; `SFX`: `[["pop", T.x], ...]` com `whoosh`, `pop`, `tick`, `typing` ou qualquer nome da
    `media-use` (`efeitos.mjs --lista`). Os sete nomes de sempre (`whoosh`, `pop`, `tick`, `click`, `typing`,
    `notification`, `sparkle`) passam pelas regras de som da `video-de-texto` (movimento, força, sorteio sem repetir,
    limite de densidade; `references/som.md` dela); outro nome toca o arquivo dele, sem sorteio.
- Depois do bloco: `M.entra_cena(tl, "<id>", ENTRA)` no começo, `M.sai_cena(tl, "<id>", SAI, D)` no fim, e a timeline
  registrada em `window.__timelines["<id>"]`.

## Rosto

O `montar` põe a gravação entre os marcadores `rosto-midia` do index.html. No layout `split`, `CAIXA` (no script do
index.html) enquadra: `y: 800` mostra na caixa a faixa de ~490 a ~1090 px da gravação (onde costuma ficar o rosto);
diminua o `y` se a cabeça ficar cortada em cima, aumente o `scale` para aproximar.

Antes da gravação, o lugar do rosto é um boneco cinza com a etiqueta ROSTO acima da cabeça. Nessa fase o `check`
pode dar `first_frame_empty` (o quadro 0 mostra só o fundo) e `text_occluded` atrás do boneco: somem quando a gravação
entra. O zoom do campo `zoom` age no `#face-zoom`; index.html antigo, sem esse elemento, não aproxima (o retime avisa).

## Trilha

Opcional. A pessoa escolhe (Pixabay Music ou o catálogo da HeyGen; licenças em
`<skill>/../antes-e-depois/references/som.md`), e ela é gravada com
`node "<skill>/../antes-e-depois/scripts/trilha.mjs" usar "<arquivo>" --saida "<projeto>/assets/audio/trilha.mp3"`.
Entre os marcadores `trilha` do index.html:

```html
<audio id="trilha" class="clip" src="assets/audio/trilha.mp3" data-start="0" data-duration="10" data-nivel="0.2" data-track-index="10"></audio>
```

O retime acerta a duração e, com `data-nivel`, escreve `data-volume="1"` e uma `data-automation` que sobe de 0 no
primeiro segundo e desce a 0 nos últimos 2,5 s (o vídeo não termina com a música cortada). Por baixo de voz,
`data-nivel` de 0,15 a 0,25. Sem `data-nivel`, o retime só acerta a duração e o volume fica com você
(`<skill>/../video-de-texto/references/som.md`). Música mais curta que o vídeo: o retime avisa.

Com a gravação montada (tempos reais), a música abaixa sozinha sob a voz: fica em `data-nivel` enquanto alguém fala e
sobe a `data-nivel-livre` antes da primeira palavra, depois da última e em cada pausa de 0,6 s ou mais. Abaixa em
0,08 s, logo antes da palavra, e volta 0,1 s depois da última sílaba, subindo em 0,35 s; respiro curto não mexe na
música. Sem `data-nivel-livre`, ela sobe a 1,8 vez o nível (0,2 vira 0,36). Para a música não mexer, ponha
`data-nivel-livre` igual a `data-nivel`. Com tempos estimados (antes de gravar) não há ducking.

## Paleta

`assets/theme.css`, no bloco da série (entre `/* serie:inicio` e `/* serie:fim */`): `--bg`, `--card`, `--line`,
`--ink`, `--mute`, `--gold` (o acento), `--chao-*` e `--luz-*` (o fundo), `--grade` e `--grade-cor` (a grade do
fundo), `--sx-*` (as cores do código) e `--leg-*` e `--veu` (legenda). Mudou a paleta, rode o retime (a legenda lê as
cores na hora).

## Visual de uma série

Para vários vídeos com a mesma cara, o que é da série fica no bloco `serie` do `assets/theme.css` (paleta, chão,
luzes, grade, cores do código e da legenda). Projeto novo da mesma série:
`node "<skill>/scripts/novo.mjs" "<nome>" --serie "<projeto da série>"` copia o bloco; o resto do theme.css fica o da
versão atual da skill. De um projeto feito antes da 0.6.1 (sem o bloco), ele copia as cores do `:root`.
O mesmo bloco, guardado com versões por cliente, é o perfil visual (`perfil.mjs`): `--perfil "<cliente>"` no lugar do
`--serie` usa a versão atual, e `perfil.mjs aplicar "<cliente>" "<projeto>" --versao v2` leva uma versão a um projeto
que já existe.

- Grade de fundo (planta de engenharia bem fraca, que desce devagar): `--grade: 1` no bloco; `--grade-cor` em r, g, b.
  O `#bg-grid` já está no index.html (desligado com 0).
- Outro fundo próprio (textura, logo no canto) vai dentro de `#bg` no index.html: fica fora dos marcadores que o
  retime reescreve e sobrevive a ele. O retime nunca mexe no `theme.css` nem no `#bg`; o `--serie` não copia o `#bg`.

## Zonas seguras

O layout foi feito para LinkedIn e YouTube Shorts. Os avisos `outside_safe_zone` do TikTok e do Reels (legenda e
bordas) são esperados; para TikTok, afaste o conteúdo 60 px das bordas e suba a legenda com `"legenda"` no trecho.
