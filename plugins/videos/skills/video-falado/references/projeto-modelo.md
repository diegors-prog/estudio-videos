# Projeto do vídeo falado

## Pasta

```
<pasta de projetos>/<slug>/            criada pelo novo.mjs (init da HyperFrames + modelo desta skill)
  index.html                           raiz: fundo, cenas, rosto, legenda, trilha, efeitos (o retime reescreve partes)
  timing.json                          os trechos da tela, cada um preso a uma frase          (você escreve)
  captions/frases.json                 o roteiro, frase a frase, com as palavras grandes       (você escreve)
  captions/palavras.json               onde cada frase e palavra cai no vídeo                  (tomadas.mjs montar)
  compositions/<id>.html               uma cena por trecho que não é rosto                     (retime cria do modelo; você edita)
  compositions/legenda.html            legenda e palavras grandes                              (retime; não edite)
  assets/motion.js, assets/theme.css   movimento e paleta (theme.css é onde muda a cor)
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
{ "sequence": [
  { "id": "abertura", "layout": "face", "frase": 1 },
  { "id": "s02-print", "modelo": "janela", "layout": "split", "frase": 2, "rostoAnimado": true },
  { "id": "s03-codigo", "modelo": "codigo", "layout": "split", "frase": 3, "palavra": "linha", "transicao": "push" },
  { "id": "s04-fim", "modelo": "link", "layout": "split", "frase": 9 }
] }
```

- O trecho começa quando a `frase` começa (no corte entre as tomadas) ou, com `palavra`, 0,1 s antes dessa palavra
  (`"vez": 2` para a segunda vez que ela aparece na frase). Vai até o começo do próximo. `"atraso"`: segundos a mais.
- `layout`: `face` (rosto na tela toda, sem cena), `split` (cena em 0-1180, rosto na caixa de 1290-1890), `full`
  (cena na tela toda, sem rosto).
- `modelo`: de qual modelo criar `compositions/<id>.html` se ela não existir. Depois de criada, a cena é sua: o retime
  só reescreve a linha `const D = ...` do bloco de tempos.
- `rostoAnimado`, `transicao` (`push`, `whip`): `references/movimento.md`. `legenda`: y do topo da legenda no trecho.
- `id`: minúsculas, números e hífen; vira o prefixo de tudo na cena.

## Modelos de cena (`<skill>/template/cenas/`)

| Modelo | O que mostra | Batidas que segue (troque as palavras) |
| --- | --- | --- |
| `janela` | print numa janela de app; contorno de foco e soco numa área | a conclusão, a área em foco |
| `codigo` | arquivo de código; marca-texto, linha que se digita, soco | o nome, a linha, o valor |
| `numero` | número grande que conta até o valor, rótulo e explicação | o contexto, o número |
| `lista` | três cartões que entram e acendem um por vez | uma palavra de cada cartão |
| `link` | endereço do repositório, título e arquivos principais | o título, os arquivos |

Para um print: salve em `assets/telas/` e troque o conteúdo de `#<id>-view` da janela por
`<img class="jn-img" src="assets/telas/<arquivo>.png" alt="" />` (largura de 1000 px; ajuste a altura da vista e a
área de foco). Print de tela de celular cabe melhor em cena `full`.

## Anatomia de uma cena

- Prefixo: tudo na cena usa o id (`#s02-print-cam`, `.s02-print-ln`), para não colidir com outra cena.
- Camadas: `.stage` (recorte: `split` 0-1180, `stage full` a tela toda) > `.tr` (transição) > `.cam` (empurrão) >
  `.pun` (soco). O `<svg class="fx">` com o filtro do whip fica fora do palco.
- Bloco de tempos (entre `// tempos:start` e `// tempos:end`, JavaScript puro, sem gsap):
  - `const D = ..., TAIL = ..., ENTRA = ..., SAI = ..., W = {...};` (o retime reescreve: não edite);
  - `at("palavra", vez, reserva)`: segundo, desde o começo da cena, em que a palavra é falada; sem ela, a reserva;
  - `T`: as batidas; `SFX`: `[["pop", T.x], ...]` com `whoosh`, `pop`, `tick`, `typing` ou qualquer nome da
    `media-use` (`efeitos.mjs --lista`).
- Depois do bloco: `M.entra_cena(tl, "<id>", ENTRA)` no começo, `M.sai_cena(tl, "<id>", SAI, D)` no fim, e a timeline
  registrada em `window.__timelines["<id>"]`.

## Rosto

O `montar` põe a gravação entre os marcadores `rosto-midia` do index.html. No layout `split`, `CAIXA` (no script do
index.html) enquadra: `y: 800` mostra na caixa a faixa de ~490 a ~1090 px da gravação (onde costuma ficar o rosto);
diminua o `y` se a cabeça ficar cortada em cima, aumente o `scale` para aproximar.

## Trilha

Opcional. A pessoa escolhe (Pixabay Music ou o catálogo da HeyGen; licenças em
`<skill>/../antes-e-depois/references/som.md`), e ela é gravada com
`node "<skill>/../antes-e-depois/scripts/trilha.mjs" usar "<arquivo>" --saida "<projeto>/assets/audio/trilha.mp3"`.
Entre os marcadores `trilha` do index.html:

```html
<audio id="trilha" class="clip" src="assets/audio/trilha.mp3" data-start="0" data-duration="10" data-volume="0.2" data-track-index="10"></audio>
```

O retime acerta a duração. Por baixo de voz, 0,15 a 0,25; sem fala (abertura muda, fim), pode subir com
`data-automation` (`<skill>/../video-de-texto/references/som.md`).

## Paleta

`assets/theme.css`: `--bg`, `--card`, `--line`, `--ink`, `--mute`, `--gold` (o acento), `--chao-*` e `--luz-*` (o
fundo), `--leg-*` e `--veu` (legenda). Mudou a paleta, rode o retime (a legenda lê as cores na hora).
