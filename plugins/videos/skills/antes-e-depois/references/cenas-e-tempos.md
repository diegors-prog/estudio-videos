# Cenas e tempos: o que o build.mjs entende

Leia antes de preencher ou mexer na parte `cena` das fotos e no `final` do projeto.json.

```
node "<pasta da skill>/scripts/build.mjs" "<projeto>"
node "<pasta da skill>/scripts/hf.mjs" "<projeto>/video" check
```

O build lê `projeto.json`, carrega o pacote visual `<pacote ou ramo>.mjs` (primeiro de `<pasta de trabalho>/ramos/`,
depois de `scripts/ramos/` da skill) e escreve `video/index.html`, `video/compositions/<foto>.html` (uma por foto, na
ordem das áreas e das fotos) e `video/compositions/final.html`.
Também copia a fonte, os efeitos da skill media-use e a trilha, e grava `video/resolvido.json` com todos os valores
usados, inclusive os calculados (cada nota lista em `calculado` o que saiu automático). Para congelar um valor
automático, copie de lá para o projeto.json (em `t`, a chave do revelador sai como `revela`, que vale em qualquer pacote).

Regra geral: **valor explícito é reproduzido exatamente; valor ausente é calculado** pelas regras abaixo.

O build recusa (erro, nada é escrito) quando: falta `final.aviso.texto`; falta imagem em `video/assets/fotos/`
(ele lista quais e o comando que gera cada uma); uma nota não tem `texto` ou `alvo`; `dir` não existe no pacote;
`final.fundo` aponta para uma camada que a foto não tem em `camadas`; não há pacote visual com o nome de `pacote` (ou
do `ramo`, quando `pacote` falta): ele lista os que existem. Antes disso, a leitura do projeto.json (comum a todos os
scripts) recusa id de área repetido, `mestre` que não é foto da área e id de foto que não serve para o vídeo (use
letras, números e hífen, começando por letra; nunca `final`, `main`, `root`, `bgm` ou `sfx1`, que o vídeo já usa).
Avisa e segue quando: texto sai da área segura (com a dica de como corrigir); etiqueta fica em cima do alvo da própria
seta; aviso menor que 28 px; final curto demais para ler a última linha; não há gancho (o quadro 0 é a miniatura nos
apps); cena sem `notas`; valor de `cena.t` ou `dur` que não é número (usa o calculado); `dur` ou `t.saida` que cortam
as notas, a noite ou os móveis; o aviso do final não combina com a origem das imagens (IA ou fotos reais); uma imagem de
`geradas/` ou `preparadas/` é mais nova que a cópia em `video/assets/fotos/`; `trilha.arquivo` aponta para um arquivo
que não existe; falta a skill `media-use` (efeitos). Com `"trilha": null` não há aviso: a linha `ok:` diz "sem trilha".

## Coordenadas

Tudo o que aparece na tela (notas, gancho, rótulo, extra, final) é medido na tela 1080x1920 **com a câmera parada em 1,04**
(é a escala durante as anotações), centro em 540,960. Para ler as coordenadas, use
`node "<pasta da skill>/scripts/grade.mjs" --video "<projeto>/video/assets/fotos/<foto>-depois.jpg"`.

- Da imagem do vídeo (1080x1920) para a tela: `x_tela = 540 + (x − 540) × 1,04`, `y_tela = 960 + (y − 960) × 1,04`.
- Da imagem 2:3 (preparadas/ e geradas/, 1024x1536) para a tela: `x_tela = 1,3·x − 125,6`, `y_tela = 1,3·y − 38,4`.
- Com a câmera em 1,04 a tela mostra da imagem 2:3 só x de 97 a 927 e y de 30 a 1506: alvo fora disso não aparece.

Sempre que uma imagem for gerada de novo, rode `preparar_fotos.mjs --video` e confira os alvos das setas na grade da
imagem nova: eles mudam com a imagem.

## A cena de cada foto (`foto.cena`)

Tudo é opcional, menos `notas`. Sem `cena`, a foto vira uma cena sem setas (com aviso).

| Campo | O que é | Padrão |
|---|---|---|
| `dir` | sentido do revelador: `dir`/`esq` (paisagismo), `desce`/`sobe` (reforma) | o primeiro do pacote na 1ª cena; depois, o contrário da cena anterior |
| `dur` | duração da cena, em s | `saida + 0,3` |
| `t` | tempos, em s desde o início da cena (tabela abaixo) | calculados |
| `rotulo` | `{x, y, rot, size, texto}` da etiqueta da área; `null` tira | só na 1ª foto da área, com o texto de `area.rotulo` |
| `extra` | `{texto, x, y, rot, size}` da etiqueta da camada extra; `null` ou texto `""` tira | só quando a foto tem a camada extra do pacote |
| `notas` | lista de `{texto, alvo, etq, rot, c, de}` | (obrigatório) |
| `continua` | `true`: a cena não sai com whip; só o rótulo e o extra descolam | `true` na última cena quando o final continua nela |

Nota: `texto` (maiúsculas, curto), `alvo: [x, y]` (ponta da seta, no objeto), `etq: [x, y]` (canto superior esquerdo
da etiqueta), `rot` (graus), `de: [x, y]` (onde a seta nasce), `c: [x, y]` (controle da curva). Etiqueta de nota tem
sempre 52 px.

### Tempos (`cena.t`)

Todos em número de segundos (`6.25`, não `"6.25"`); só `entra` aceita `null`.

| Chave | O que acontece | Padrão |
|---|---|---|
| `entra` | entra com whip de baixo (0,3 s, blur 16 px); `null` tira | toda cena menos a 1ª |
| `rotulo` | o rótulo bate (pop) | 1,95 na 1ª cena com gancho; 0,35 nas outras |
| `revela` (ou `folhas`, `rolo`) | o revelador atravessa a tela (1,5 s) | 2,15 na 1ª cena com gancho; 1,4 com rótulo; 0,8 sem rótulo |
| `notas` | a 1ª seta começa a ser desenhada | `revela + 1,6` |
| `passo` | intervalo entre as notas | 0,7 |
| `saiNotas` | as notas somem; a câmera volta a andar | `notas + 0,6 + (n − 1)·passo + espera` |
| `cai`, `luz` | noite (paisagismo): escurece; acende a luz | `saiNotas + 0,25`; `cai + 0,9` |
| `decor` | móveis sobem (reforma) | `saiNotas + 0,25` |
| `saida` | sai com whip para cima | ver abaixo |

`espera` (tempo de leitura depois que a última nota bate): 1,0 com 3 ou mais notas, 1,1 com 2, 1,3 com 1; 0,15 a menos
na 1ª cena com gancho; nunca menos que o tempo de leitura da última nota (regra do check: 0,4 s até 2 palavras,
`0,75 × (0,5 + 0,3 × palavras)` acima disso) menos 0,28. Sem notas, `saiNotas = notas + 0,6`.

`saida`: `saiNotas + 2,1` na 1ª cena com gancho, `+ 1,0` com rótulo, `+ 0,4` sem rótulo (2ª vista da mesma área).
Com noite: `luz + 2,35`. Com decor: `decor + 2,35`. Se `dur` vier e `saida` não, `saida = dur − 0,3`.

O que essas regras dão (n = número de notas):

| Cena | dur | rótulo / revela / notas / saiNotas / saida |
|---|---|---|
| 1ª com gancho, 3 notas | 9,0 | 1,95 / 2,15 / 3,75 / 6,6 / 8,7 |
| com rótulo, 3 notas | 7,3 | 0,35 / 1,4 / 3,0 / 6,0 / 7,0 |
| com rótulo, 2 notas | 6,7 | 0,35 / 1,4 / 3,0 / 5,4 / 6,4 |
| 2ª vista sem rótulo, 1 nota | 5,0 | — / 0,8 / 2,4 / 4,3 / 4,7 |
| com rótulo e noite, 3 notas | 9,8 | 0,35 / 1,4 / 3,0 / 6,0 / cai 6,25, luz 7,15 / 9,5 |
| 1ª com gancho e decor, 3 notas | 9,5 | 1,95 / 2,15 / 3,75 / 6,6 / decor 6,85 / 9,2 |

Fixos (não configuráveis): cada cena entra 0,3 s antes do fim da anterior; o gancho fica na tela desde o quadro 0 e sai
em 1,7 s (+0,06 s por linha); câmera de 1 a 1,04 até `revela`, parada até `saiNotas`, de 1,04 a 1,07 até o fim;
cada nota desenha a linha em 0,35 s a partir de `notas + i·passo`, a ponta 0,33 s depois e a etiqueta bate 0,42 s depois;
as notas somem em `saiNotas + i·0,05`.

### Padrões de posição

- Rótulo: x 130 (paisagismo) ou 120 (reforma), y 330, rot −3, 2, −2, 2 na ordem dos rótulos; 92 px (paisagismo) ou
  96 px (reforma). Sem `size`, o rótulo que não cabe na área segura nesse tamanho diminui até caber, no mínimo o
  tamanho das notas (52 px); no tamanho padrão cabem uns 10 caracteres.
- Extra: "+ ILUMINAÇÃO" em 150,1040, rot 3, 68 px (paisagismo); "+ MÓVEIS" em 380,470, rot 3, 76 px (reforma).
- Nota sem `etq`: perto do alvo, 120 px acima dele quando cabe na área segura, senão o mais perto possível
  (abaixo ou na borda); x centrado no alvo, entre 140 e o limite da direita (já contando o giro); sem encostar no
  rótulo, nos alvos nem nas outras notas, sem cobrir a seta de outra nota e sem a própria seta passar por baixo de
  outra etiqueta. As notas são colocadas na ordem da lista. `rot`: 2, −2, 2… Confira no snapshot e, se precisar,
  fixe `etq`.
- Seta sem `de`: nasce na borda da etiqueta voltada para o alvo (de baixo, de cima ou do lado), 4 px para dentro,
  acompanhando o giro da etiqueta. Sem `c`: `de + (0,65·dx, 0,35·dy)`, a seta sai mais de lado e chega mais de frente.
- Gancho (`projeto.gancho`, só na 1ª cena): x 130, y 560 e as próximas logo abaixo (altura + 10), rot −3, 2…,
  tamanho até 92 px (o maior que cabe numa linha).

## O final (`projeto.final`)

| Campo | O que é | Padrão |
|---|---|---|
| `fundo` | `{foto, camada}` da imagem de fundo | a última imagem da última cena (a camada extra, se houver; senão `depois`) |
| `continua` | sem whip de entrada; a última cena também não sai com whip | `true` quando o fundo é a última imagem da última cena |
| `camIni`, `camFim` | escala da câmera no começo e no fim | `camIni` = escala da última cena no corte (≈ 1,068 numa cena de 9,8 s) com continua, senão 1,02; `camFim = camIni + 0,035` (paisagismo) ou `+ 0,05` (reforma) |
| `linhas` | `{texto, x, y, rot, size, t, largura}` | `[título em maiúsculas]`; x 130 na 1ª e 140 nas outras; y a partir de 470, empilhadas (altura + 40); rot −3, 2, −1, 2…; 72, 48 e 40 px (as duas primeiras diminuem para caber numa linha); t 0,45, 0,65, 1,5, 2,3, 3,1…; linha de tamanho automático que não cabe ganha `largura` 640 e quebra |
| `aviso` | **obrigatório** (`texto`); mesmos campos das linhas | x 140, logo abaixo da última linha, rot −1, 28 px, largura 620, t = o próximo da sequência e pelo menos 0,8 s depois da última linha |
| `sublinhado` | `{d, t}`: traço laranja (path SVG); `null` tira | sob a última palavra da 1ª linha, em 1,05 s |
| `dur` | duração do final | o maior entre 6,5, `último t + 4,2` e `último t + leitura + 0,15` |

O efeito de impacto cai na 1ª linha (ou no aviso, se não houver linhas). A última linha a entrar (em geral o aviso)
precisa ficar na tela pelo menos 2 s e o tempo de leitura dela (10 palavras pedem 2,63 s); com `dur` explícito menor
que isso, o build avisa o valor mínimo.

## Área segura e tamanhos mínimos

Área comum a Reels, Shorts e TikTok: y de 288 a 1248; x de 120 a 888; **x só até 780 quando o texto desce abaixo de
y = 840** (faixa dos botões do TikTok). O build mede como o `check` da HyperFrames (só o texto, sem o papel, já girado)
e avisa cada rótulo, gancho, extra, nota, linha e aviso que passa. O `check` só confere 9 instantes do vídeo, então o
aviso do build pega casos que ele deixa passar.

Mínimos: notas 52 px (fixo), aviso e qualquer texto do final 28 px, gancho legível no quadro 0, um foco laranja por vez.

## Modos e render leve

- `modo: "entrega"` (para o cliente): gancho e final com o nome do cliente, sem chamada nem marca. Aviso como
  "imagens simuladas com IA a partir das fotos da casa" (proposta) ou "fotos reais do antes e do depois" (obra pronta).
- `modo: "anuncio"` (divulgação): gancho em pergunta ("ISSO AQUI VIRA JARDIM?"), chamada ("MANDA A FOTO / DO SEU
  QUINTAL / pelo WhatsApp…"), marca e aviso ("simulação com IA · nome fictício" quando o nome é inventado).

O build trata os dois do mesmo jeito: quem muda os textos é o projeto.json (veja os exemplos). O aviso é obrigatório
nos dois.

`render_leve: true` tira o blur dos whips (as trocas viram só deslizamento). O blur força captura por screenshot e
deixa o render bem mais lento; use em computador fraco.

## Sons

Pop (0,56) no rótulo; whoosh-short e whoosh alternando por cena na revelação (0,2 s depois do início no paisagismo,
0,15 s na reforma); clique (click-soft, 0,96) quando a luz acende; whoosh-short (0,48) quando os móveis sobem;
whoosh-cinematic (0,56, cortado em 1,2 s com fade de 0,4 s) em cada whip; impacto (impact-bass-1, 0,72) na 1ª linha
do final. Trilha na faixa 5 (volume 0,75, fade-in 0,4 s, fade-out 1,5 s); efeitos a partir da faixa 6, sem dois
na mesma faixa ao mesmo tempo. Sem a skill media-use, o vídeo sai sem efeitos (com aviso); com `trilha.arquivo`
apontando para um arquivo que não existe, sai sem trilha (com aviso); com `"trilha": null`, sai sem trilha, sem aviso.

## Pacote visual (`<pacote>.mjs`)

O pacote é o que muda de um ramo para outro. O build procura `<pasta de trabalho>/ramos/<pacote>.mjs` (pacotes criados
pela pessoa, fora do plugin) e depois `scripts/ramos/<pacote>.mjs` (paisagismo e reforma); quando há os dois, vale o da
pessoa, com aviso. Um pacote não importa nada: os de `scripts/ramos/` definem `W = 1080` e `H = 1920` neles mesmos, e
por isso uma cópia funciona em qualquer pasta. Exporta:

| Export | O que é |
|---|---|
| `nome` | nome do pacote |
| `sentidos` | os dois valores de `dir`; o primeiro é o padrão |
| `chaveRevela` | apelido do tempo do revelador em `cena.t` (`folhas`, `rolo`) |
| `laranja` | cor das setas e do sublinhado |
| `caixa` | `{linhaEm, padTopoEm, padBaseEm, padEsqEm, padDirEm, origem}`: medidas da etiqueta em em e o transform-origin (fração), para o build estimar caixas |
| `tamanhos` | `{rotulo, extra, nota}` em px |
| `rotulo` | `{x, y}` padrão do rótulo |
| `bate` | `{giro, dur}`: a etiqueta entra girada `giro` graus a menos, com escala 1,12, em `dur` s |
| `final` | `{camDelta}`: quanto a câmera anda no final |
| `sons` | `{revela}`: atraso do whoosh depois do início da revelação |
| `cssEtiqueta`, `cssFim` | CSS da etiqueta e CSS do revelador e do extra (o build junta com o CSS comum) |
| `etiqueta({id, texto, x, y, size, largura})` | HTML de uma etiqueta: um wrapper absoluto com `id`, `left/top` e `opacity:0` |
| `revelador` | `{dur, mascara(P, dir), html(P, dir, k), js(P, dir, t)}`: regra CSS da máscara de `#P-depois` (variável `--r`), HTML do objeto que passa por cima (k = posição da cena, para sementes) e linhas de GSAP que o animam a partir de `t` |
| `extra` (opcional) | `{camada, id, texto, x, y, rot, tempos(T, e), html(P, img), js({P, T, etiqueta, bate}), sons(T, b)}`: a camada que liga o extra, o id e o padrão da etiqueta, os tempos que faltam (devolve o `saida` padrão), o HTML dentro da câmera, as linhas de GSAP e os efeitos (`b` = início da cena no vídeo) |

As linhas de GSAP usam `tl` (a timeline da cena) e `S("sufixo")`, que vira `#<foto>-sufixo`. Todo id dentro da cena
começa com `<foto>-`. Os valores de `T` que o pacote recebe em `tempos` e `js` já são números (o build descarta o
resto, com aviso).

Como criar um pacote novo para um ramo novo (onde gravar, o que muda, o que não pode quebrar e como testar):
`references/ramos/novo-ramo.md`, seção 4.
