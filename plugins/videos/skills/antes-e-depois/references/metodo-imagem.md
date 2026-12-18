# Método das imagens

Leia antes de preparar as fotos. O vídeo põe o depois por cima do antes e passa um revelador entre os dois: qualquer
parede que muda de lugar, qualquer zoom ou giro, aparece na emenda. Por isso o depois é sempre **edição da foto do
cliente**, com a mesma câmera e a mesma geometria, e nunca uma cena nova. Fora da área da obra, ele volta a ser a
própria foto (seção 8).

Cada regra abaixo veio de um erro real:
- o cliente pediu pergolado só no trecho plano no fim da entrada, e as primeiras imagens estenderam o pergolado sobre
  a rampa;
- o mesmo pergolado saiu com desenho diferente em duas fotos do mesmo lugar;
- a palmeira de uma casa do litoral sul saiu como rabo-de-raposa, quando o natural ali era butiá ou jerivá;
- o depois saiu com cara de desenho: o gerador redesenhou o céu, os muros e o gramado que não mudavam, e cada edição
  feita em cima de outra imagem gerada piorou a textura.

Nos comandos, `<pasta da skill>` é a pasta desta skill e `<projeto>` a pasta do projeto do cliente.

## O caminho de uma foto

```
fotos-originais/fotoN.jpg        como chegou; nunca é editada nem vai para a IA
preparadas/<foto>.jpg            recorte 2:3, 1024x1536, com borrões: é o antes (no vídeo e na IA)
guias/<foto>.jpg                 a preparada com os retângulos vermelhos (só se a foto tem guias)
geradas/<foto>-depois.png        a edição da IA (a proposta); o compor.mjs só lê, nunca grava nela
geradas/<foto>-depois-composto.png    a foto real fora da área da obra e a IA só dentro dela: o depois em uso
referencias/<area>.png           cópia do depois em uso (o composto) da foto mestre da área
geradas/<foto>-noite.png         camada extra: edição do depois em uso (ou -decor.png, que também tem composto)
video/assets/fotos/<foto>-<camada>.jpg    as mesmas imagens em 1080x1920, para o vídeo
```

A IA grava sempre em `geradas/<foto>-<camada>.png`. O `compor.mjs` grava o composto ao lado (seção 8) e, daí em diante,
vale a **imagem em uso**: o composto, quando ele existe e não é mais velho que a imagem da IA; senão, a própria imagem
da IA. É ela que vai para o vídeo, as folhas, a entrega, `referencias/<area>.png` e a base da noite e da decor.

Na obra pronta, o depois não é gerado: a foto real (`depois_original`) vira `preparadas/<foto>-depois.jpg`, com o
mesmo recorte e borrão do antes (`recorte_depois`, `borrar_depois`), e as seções 3 a 10 não se aplicam a ela.

## 1. Recorte 2:3 antes de editar

O celular manda foto 3:4 e a IA devolve 2:3 (1024x1536). Se a foto vai em 3:4, a IA reenquadra por conta própria e o
depois não alinha com o antes. O `preparar_fotos.mjs` recorta o maior 2:3 do centro e escala para 1024x1536.

- Confira na folha `conferencia/preparadas.jpg` se o recorte guardou o que importa. Se cortou, ponha em `recorte` o
  retângulo 2:3 em px do original (`[x, y, largura, altura]`, altura = largura x 1,5), lido em
  `grade.mjs --foto "<projeto>/fotos-originais/<arquivo>"` (grava `conferencia/grade-original-<nome>.jpg`).
- Foto deitada perde muito dos lados; o `novo_projeto.mjs` avisa. Peça outra foto em pé, se der.
- Foto que passou por app de mensagem chega reduzida e comprimida, a IA inventa a textura que falta e o depois sai com
  cara de desenho. O `novo_projeto.mjs` e o `preparar_fotos.mjs` avisam quando o lado maior tem menos de 2000 px ou o
  JPEG tem menos de 0,15 byte por pixel (o original de celular tem 3000 px ou mais). Peça o original: no Google Fotos,
  Baixar; no WhatsApp, mandar como Documento.
- O vídeo ainda corta os lados: a imagem 2:3 vira 1080x1920 pelo centro, e com a câmera em 1,04 a tela mostra da
  preparada só x de 97 a 927 e y de 30 a 1506. O que vai receber seta precisa estar nessa faixa.

## 2. Borrões

Placa de carro, rosto de quem não autorizou, número da casa, placa de rua com endereço, documento ou tela com dados vão
em `borrar`: `[[x, y, largura, altura]]` em px da preparada, lidos em `grade.mjs --foto "<projeto>/preparadas/<foto>.jpg"`.
O borrão é forte (box blur) e entra na preparada, então vale para a IA e para o vídeo; o original fica intacto.

Confira olhando a preparada (Read): o texto da placa não pode ser lido. Confira também as imagens geradas: a IA às vezes
inventa uma placa nova ou um número legível; se aparecer, gere de novo.

## 3. Guia vermelha: objeto pedido em lugar exato

Use quando o cliente pediu algo com limite: "só no trecho plano", "só até a janela", "armário só nesta parede". Use também
quando dois ou mais objetos novos ficam perto um do outro na foto (deck e pergolado), mesmo sem limite pedido: uma guia
para cada um. Sem isso a IA junta os dois: no teste de 10/12, o deck pedido "no canto onde os muros se encontram" saiu
colado no último pilar do pergolado, porque naquela vista o canto é onde o pergolado termina, e parecia estar ao lado
dele, não no gramado na frente da cerquinha.

1. Em cada foto onde o objeto aparece, `"guias": [{ "rect": [x, y, largura, altura], "objeto": "pergolado" }]`, em px
   da preparada (pela grade). O retângulo cobre o volume do objeto como ele aparece na foto (dos pés ao alto), não só
   a projeção no chão. `objeto` é o nome curto, que entra no prompt.
2. `node "<pasta da skill>/scripts/guia.mjs" "<projeto>"` desenha retângulos vermelhos de 8 px numa cópia da preparada
   (`guias/<foto>.jpg`) e monta `conferencia/guias.jpg` com o nome do objeto em cima de cada um.
3. Mostre `conferencia/guias.jpg` à pessoa e espere o ok explícito. Sem ok, nada é gerado.

A guia vai para a IA como imagem 2, e o prompt diz que o objeto existe SOMENTE dentro do retângulo e que a imagem final
não pode ter retângulo, linha ou contorno vermelho. No `muda`, diga também onde o objeto **não** existe ("nada sobre a
rampa"). Em terreno com desnível, diga onde a câmera está e onde fica o trecho certo ("a câmera está no pé da rampa,
olhando para cima; só no fim, junto ao portão, há um trecho plano"): o prompt que acertou o caso da rampa descrevia a
cena assim, junto com a guia e a imagem da vaga como referência. Mesmo com guia, pode levar duas ou três tentativas.

## 4. Âncoras

`ancoras` lista de 3 a 6 elementos fixos, com cor e posição: "muro cinza com as arandelas", "portão preto de correr ao
fundo", "beiral da garagem no canto superior direito", "cano branco da torneira encostado no muro", "janela no mesmo
lugar e tamanho". O prompt manda deixar cada uma no mesmo lugar, com a mesma forma e o mesmo tamanho, junto com o céu e
os vizinhos (quando nenhuma âncora já fala deles) e tudo o que não está no `muda`, idênticos também na aparência
(textura, manchas, grão, nitidez, contraste, exposição e balanço de branco). São elas que seguram a geometria: no teste de reforma, janela, porta, luzes e bancada
saíram no mesmo pixel no antes, no depois e no decorado, e deu para animar uma imagem por cima da outra.

- Nomeie o que está perto da mudança e o que está nas bordas do quadro (trava o enquadramento).
- "Paredes", "piso" ou "teto" sozinhos não seguram nada: diga qual parede e o que ela tem.
- O que muda de acabamento entra pelo lugar ("vão da janela", "lugar da pia"): a âncora segura a posição, e o `muda`
  diz o acabamento novo.
- Planta que fica entra como âncora ou no `muda` ("mantendo os filodendros do primeiro plano").
- O que está na sombra na foto vai em `na_sombra` (lista opcional): "o muro da divisa à direita, inteiro", "a parede
  da casa na borda esquerda". O prompt manda que continue na sombra, tão escuro quanto na foto, mesmo perto do que é
  novo. Sem isso a IA tende a pôr sol ali: no projeto-piloto, o muro na sombra do quintal saiu ao sol, e isso fica
  dentro da área da obra, onde a composição não corrige.

## 5. `muda` e `remove`

O `pedido` do cliente não vai para o prompt: tudo o que precisa aparecer está no `muda`. Uma frase por objeto, com **o
quê + como é (forma, cor, material, porte) + onde (posição na foto, referida a uma âncora)**, e o limite quando houver.
No onde, diga também a profundidade, na frente ou atrás de quê ("no gramado, uns 3 m à frente da cerquinha, encostado
no muro da direita"), principalmente quando dois objetos novos ficam perto um do outro na foto.
O exemplo bom e o ruim de cada ramo ficam no arquivo do ramo, na seção do `muda`.

- Planta pela aparência ("palmeira baixa de folhas azul-acinzentadas arqueadas, butiá"), com a espécie certa para a
  `regiao` (veja o arquivo do ramo). Ao conferir, veja se a planta que veio é a pedida.
- Como fica no dia da entrega, não no catálogo: "grama recém-assentada em placas, com emendas leves", "mudas espaçadas,
  poucas flores abertas, casca de pinus cobrindo a terra". "Florido", "uniforme", "perfeito" e "aconchegante" puxam a
  imagem para render; o prompt.mjs avisa quando acha palavra de catálogo no `muda`, no `estilo`, nas `luzes` ou na
  `decoracao`.
- Muro e fachada ficam como estão (entram em `ancoras`); repinte só se o cliente pediu. Repintar as maiores superfícies
  da foto faz a IA refazê-las lisas, e a composição não tem o que devolver da foto ali.
- Luminária e fogo de dia aparecem apagados ("espetos de luz baixos, apagados, é dia"); a noite acende o que estiver
  em `luzes` (fogo de chão aceso à noite também vai lá). O prompt já manda nada acender no depois: no teste de 10/12,
  com "fogo de chão" no `muda` e sem "apagado", o Codex acendeu o fogo em pleno dia.
- `remove` lista o que sai: mangueira, cones, entulho, roupa no varal, fios soltos.
- `regiao` entra sozinha no prompt como "Região e clima", e `estilo` como "Materiais e cores": materiais e paleta,
  nunca estilo de imagem.

## 6. Imagem mestre e as outras vistas

Numa área fotografada de vários ângulos, uma foto é a **mestre** (campo `mestre` da área; padrão: a 1ª). Ela é gerada,
composta e aprovada primeiro, e a imagem em uso aprovada (o composto, `geradas/<foto>-depois-composto.png`) é copiada
para `referencias/<area>.png`; o prompt.mjs avisa quando essa cópia não é a atual (mais velha que a imagem em uso da
mestre ou de outro tamanho, como quando o `usar: false` volta para a imagem da IA). Nas
outras fotos da área, o prompt.mjs manda essa imagem como referência só do desenho (o que é e onde fica; textura, luz e
cores vêm da foto) e avisa que, de outro lado, esquerda e direita se invertem. No `muda` da outra vista, repita o
desenho e diga a inversão: "o mesmo jardim da foto mestre, visto do lado oposto: o canteiro, que lá fica à direita, aqui
fica à esquerda".

Escolha como mestre a vista que mostra mais do projeto. Gere primeiro a área em que o objeto pedido aparece mais de
perto: no projeto-piloto, o pergolado foi desenhado na vaga e só depois apareceu, pequeno, nas fotos da entrada.

Objeto que aparece em duas áreas: prefira pôr as fotos do mesmo lugar na mesma área. Se precisarem ficar separadas (cada
uma com seu rótulo no vídeo), gere a área de perto primeiro, acrescente no fim do comando do gerar.mjs a referência dela
(`--refs referencias/<outra-area>.png`) e diga no `muda` "o mesmo pergolado da última imagem enviada". O prompt já diz
que a imagem a mais é referência de outra área, só para o desenho.

## 7. Noite e decor: edição do depois em uso

A camada extra parte do depois em uso daquela foto (o composto, seção 8), nunca do antes nem de outra camada gerada:
`prompt.mjs "<projeto>" <foto> --camada noite` (ou `decor`). Assim as três imagens saem alinhadas no pixel e o vídeo
pode trocar uma pela outra.

- **Noite** (paisagismo): só mudam a hora e a luz, como numa foto noturna de celular no automático (céu escuro com
  pouco detalhe, ruído nas sombras, luz quente só nas luminárias). O campo opcional `luzes` da foto diz o que acende
  ("arandelas do muro, espetos sob os butiás"); sem ele, acendem só as luminárias que já estão na cena. O prompt também
  diz que somem as sombras do sol (listras no piso, recortes de luz nas paredes) e que o primeiro plano longe das
  luminárias fica escuro, quase preto: sem essas frases, a noite do projeto-piloto saiu com listras de sombra de sol no
  piso e o piso todo aceso. A noite não se compõe: a luz muda na foto inteira.
- **Decor** (reforma, cômodo vazio): só entram móveis e objetos soltos, de uso real; paredes, piso, janelas e luz ficam
  iguais. O campo opcional `decoracao` da foto lista os móveis. Depois de gerar, componha a decor
  (`compor.mjs "<projeto>" <foto> --camada decor`): só os móveis ficam da IA.
- Em foto que não é a mestre, o prompt.mjs manda também a noite (ou a decor) da mestre, se já existir, só como
  referência das luzes (ou dos móveis).
- Uma cena com camada extra por vídeo, em geral: ela alonga a cena em cerca de 2,4 s. Gere a extra só depois de
  aprovar o depois composto: o prompt.mjs avisa quando a base da noite ou da decor é a imagem da IA inteira.
- Depois mudou (gerado ou composto de novo) depois da noite ou da decor: a camada extra ficou para trás e é gerada de
  novo a partir do depois atual; compor a decor de novo não basta, porque ela devolveria o depois antigo dentro da área
  da IA. O build, o `preparar_fotos.mjs`, o `entregar.mjs` e o `grade.mjs --video` avisam, pela data (na obra pronta,
  a foto real não entra nessa conta).

## 8. Composição: a foto real fora da área da obra

O gerador de imagem redesenha a foto inteira, não só o que o `muda` pede. No projeto-piloto, céu, muros, gramado e piso
que deviam ficar voltaram com textura, cor e luz novas: céu com estrias de pincel, grama em pinceladas, muro da sombra
iluminado. O gerador do Codex não aceita máscara, e nenhuma frase do prompt trava pixel. Por isso, depois de cada depois
e de cada decor gerados, o `compor.mjs` deixa a imagem da IA só onde ela mudou de verdade e põe de volta, pixel por
pixel, a foto real em todo o resto. A pessoa aprova o composto, não a imagem da IA.

```
node "<pasta da skill>/scripts/compor.mjs" "<projeto>" <foto>
node "<pasta da skill>/scripts/compor.mjs" "<projeto>" <foto> --camada decor
```

O depois é composto sobre a preparada; a decor, sobre o depois em uso. A noite não se compõe: a luz muda na foto
inteira e não sobra área igual à foto (o script recusa com erro). O depois da obra pronta também não: ele já é a foto
real. Uma imagem por vez: uns 30 s e até 400 MB de memória, sem gastar cota.

O script alinha a imagem da IA à base (escala, giro e deslocamento pequenos e, quando sobra mais de 1,5 px, um campo de
deslocamento local, em até 3 passadas) e confere o alinhamento numa grade de 8 x 12 blocos: um bloco bate quando a foto
e a IA mostram a mesma coisa ali. O campo local é conferido também entre os blocos; se ali baterem menos de 5, ele é
descartado (sem conferência, poderia dobrar o que fica entre as âncoras) e fica o alinhamento global, com aviso. Base
mais nova que a imagem da IA também dá aviso: a IA saiu da versão antiga, e o que mudou na base (um borrão novo, um
ajuste no depois sob a decor) entra na área da IA como era. Depois o script marca o que mudou, pela cor (`limiar`) ou
pelas bordas na escala dos objetos (`estrutura`, que pega objeto novo da mesma cor do fundo), leva a cor da IA à da foto
em volta e só devolve grão quando a foto tem mais ruído que a IA. Dentro da área marcada fica a IA; fora dela, a foto
exata. Grava (a imagem da IA não muda):

- `geradas/<foto>-<camada>-composto.png`: o composto, que passa a ser a imagem em uso;
- `conferencia/composicao-<foto>-<camada>.jpg`: antes | IA alinhada | composto | área da IA em vermelho (com o corte
  na borda das zonas em amarelo, quando há);
- `conferencia/composicao-<foto>-<camada>-borda.jpg`: recorte 1:1 da pior emenda (antes | IA | composto | contorno);
- `conferencia/composicao.json`: as medidas, a imagem da IA e a base usadas (data e tamanho).

No fim, imprime um JSON com `status`, `blocos`, `sobra_p90`, `area_ia`, `identica` (a fração igual à foto),
`cortes_na_borda`, `avisos` e o `proximo` passo. Olhe sempre a folha e o recorte da borda (Read) e mostre a folha à pessoa. Na foto mestre, o que vai
para `referencias/<area>.png` é o composto aprovado (seção 6).

| Medida | O que acontece |
|---|---|
| menos de 10 dos 96 blocos batem, ou sobra de alinhamento (p90) acima de 3 px | recusa: não grava o composto e sai com código 2 |
| sobra de 1,5 a 3 px (com o campo local, conferida também entre os blocos) | compõe e avisa: olhe as arestas retas na borda da área da IA (beiral, muro, poste) |
| área da IA acima de 50% | aviso: a IA refez algo fora do pedido (céu, gramado, vizinho)? |
| pior emenda com ΔE acima de 6 | aviso: olhe o recorte da borda |
| mudança da IA que atravessa a borda de um `limitar` ou `excluir` em 24 px seguidos ou mais, com diferença média (ΔE) de 8 ou mais | aviso com a zona, o lado, as coordenadas e o ΔE de cada trecho (o maior primeiro), e o trecho em amarelo na folha: olhe se ali cortou objeto novo |

Recusa quer dizer que as âncoras não seguraram: a IA refez a cena em vez de editar a foto (no projeto-piloto, uma
imagem de 3ª geração deu 3 de 96 blocos). Gere de novo a partir da preparada, com âncoras e `muda` melhores; até lá, o
vídeo e a entrega usam a imagem da IA como está (ou o composto que já estava em uso, quando ele é desta mesma imagem; se
for de outra, os scripts avisam). Para salvar só uma parte (o céu, o piso da frente), marque `limitar` ou `excluir` e
rode com `--mesmo-assim` (status `forcado`), olhando a folha inteira; sem `limitar` nem `excluir`, o `--mesmo-assim` dá
erro.

Os ajustes ficam por foto em `composicao`, no projeto.json, e valem para o depois e para a decor da foto (para compor a
decor com outros valores, passe-os na linha de comando). Todos são opcionais; os retângulos são
`[[x, y, largura, altura]]` em px da preparada, lidos em `grade.mjs --foto "<projeto>/preparadas/<foto>.jpg"`, como as
guias.

Marque ou ajuste `limitar` e `excluir` depois de ver a imagem da IA (a folha da primeira composição mostra onde ela
mudou), nunca só antes de gerar: a IA põe as coisas onde quer, e a borda da zona corta em linha reta o que passar
dela. No projeto-piloto, as zonas marcadas antes de gerar cortaram objeto novo nas 3 fotos do teste (palmeira junto
ao muro, meia cadeira, sombra das ripas), e só uma delas tinha dado aviso. Agora o compor.mjs avisa quando a mudança
da IA atravessa a borda de uma zona e marca o trecho em amarelo na folha. O ΔE de cada trecho diz o quanto o que foi
cortado difere da foto: nos testes, objeto novo cortado (palmeira, cadeira, deck, placa do caminho) deu quase sempre
acima de 20; grama, cerca, árvore ou parede que a IA só repintou, de 8 a 18, e aí o composto fica como está. Na faixa
do meio, olhe: a sombra das ripas cortada deu 17.

| Campo | Padrão | Para quê |
|---|---|---|
| `limitar` | nenhum | só ali a IA pode mudar (a borda suave passa uns 12 a 16 px para fora) |
| `excluir` | nenhum | sempre a foto, exata: céu, gramado ou vizinho que a IA refez |
| `incluir` | nenhum | sempre a IA: objeto novo cortado, remoção fina que voltou |
| `estrutura` | 8 | limiar da diferença de bordas: acima dele, conta como mudança (de 0 a 100; menor pega mais; 0 desliga) |
| `limiar` | 10 | limiar da diferença de cor (ΔE): acima dele, conta como mudança (de 1 a 100; menor pega mais) |
| `dilatar`, `suavizar` | 8, 4 | px a mais em volta da área da IA (até 64) e largura da borda suave (até 32) |
| `local` | "auto" | campo de deslocamento local: "auto", true ou false |
| `cor` | "local" | ajuste de cor da IA à foto: "local", "anel" ou "nenhuma" |
| `grao` | "auto" | grão na área da IA: "auto" (só o que falta para chegar ao da foto) ou de 0 a 20 |
| `usar` | true | false: o vídeo, as folhas e a entrega ficam com a imagem da IA |

A linha de comando aceita os mesmos ajustes, menos o `usar`, só para aquela rodada (`--excluir 0,0,1024,300`,
`--local sim`...); o que fica vai para o projeto.json. Pelo que a folha mostra:

| Na folha | Ajuste |
|---|---|
| objeto novo cortado em linha reta na borda de uma zona (trecho amarelo) | aumente o `limitar` (ou diminua o `excluir`) até envolver o objeto inteiro |
| objeto novo cortado no meio da área (meia planta, espeto sem cabeça) | `incluir` no objeto, ou `estrutura` menor que 8 |
| mancha de IA no céu ou na grama | `excluir` ou `limitar` |
| remoção pedida que voltou (cano, fio) | `incluir` |
| textura metade foto, metade IA (seixo e terra) | `incluir` a área toda |
| sombra cortada ou luz incoerente | `incluir` a sombra, aceitar ou gerar de novo |
| aresta dobrada | gere de novo |

Imagem da IA nova pede o compor.mjs de novo. Composto mais velho que a imagem da IA deixa de valer (volta a imagem da
IA), e o build, o `preparar_fotos.mjs`, o `entregar.mjs` e o `grade.mjs --video` avisam, com o comando. Uma versão
antiga da imagem da IA copiada por cima pode manter a data antiga (no Windows, a cópia mantém), e aí o composto da
outra imagem continua em uso: os mesmos scripts avisam, pelo tamanho do arquivo, também depois que o compor.mjs recusa
a imagem atual. Eles avisam ainda quando a imagem atual foi recusada, quando a preparada mudou depois do composto (um
borrão novo: fora da área da obra, o composto ainda mostra a preparada antiga) e quando a noite ou a decor ficaram para
trás porque o depois em uso mudou (seção 7).

A cópia do vídeo só é acusada quando a imagem em uso fica mais nova que ela. Ao trocar o `usar` ou apagar um composto,
a imagem em uso passa a ser um arquivo mais velho e nada avisa: rode o `preparar_fotos.mjs --video` de novo.

A composição não tira a cara de render do que a IA desenhou: planta, seixo e madeira continuam como vieram, só com a
cor mais contida. Isso depende do prompt (seção 13).

## 9. Comparar e aprovar

Depois de gerar e compor, olhe sempre a folha da composição (seção 8), a imagem em uso (Read) ao lado da preparada e,
no fim, as folhas. Pares, vistas e realismo mostram a imagem em uso de cada camada, com "(composto)" no rótulo quando
é o composto:

- `conferir.mjs "<projeto>" pares`: cada foto com antes, depois e camada extra lado a lado. Âncoras no mesmo lugar do
  antes? A câmera mudou (zoom, giro, corte)? A camada extra mudou alguma coisa além da luz ou dos móveis?
- `conferir.mjs "<projeto>" vistas`: os depois de cada área juntos. Mesmos materiais, cores, modelos e plantas, nas
  mesmas posições em relação aos muros e paredes? O objeto pedido está só dentro da guia em todas as vistas?
- `conferir.mjs "<projeto>" realismo`: recortes 1:1 e ampliados 2x de três regiões de cada camada gerada, ao lado do
  antes: 320x320 no alto, no meio e embaixo, no centro da largura, ou as regiões de `conferencia_recortes` da foto
  (`[[x, y, l, a]]` em px da preparada, lado de 32 a 512). Grava `conferencia/realismo.jpg` (com mais de 6 linhas, uma
  folha por foto, `realismo-<foto>.jpg`). A pergunta é uma só: **parece foto do mesmo celular?** Reprove céu com
  estrias de pincel, rejunte desenhado como traço de caneta, beiral serrilhado, grama com cara de tapete, planta com
  borda de recorte e muro que estava na sombra e clareou. Defeito numa área que devia ser a foto se resolve na
  composição (`excluir` ou `limitar`); no que é novo, gerando de novo com o `muda` corrigido.
- Em todas: nada de texto, letras, pessoas, marca d'água ou contorno vermelho; plantas da região; nada de placa legível.
- No modo Codex, leia também `_codex/<foto>-<camada>.prompt-usado.txt` (seção 13): se faltou a 1ª linha (foto real de
  celular), o "Fica idêntico" ou o "Evite", a imagem tende a sair com cara de render.
- Objetos novos que parecem encostados ou emendados sem estar (o deck colado no fim do pergolado, seção 3): gere de
  novo com uma guia para cada um e a profundidade no `muda`.

Na folha de vistas montada com as imagens do projeto-piloto, uma versão da 2ª vista da entrada aparece com o pergolado
avançando sobre a rampa, ao lado da mestre certa: lado a lado, o erro salta aos olhos. Imagem que falha em qualquer
item é gerada de novo antes do vídeo: setas, tempos e render vêm depois e custam caro para refazer.

## 10. Refazer em vez de remendar

Imagem errada se resolve gerando de novo a partir da preparada, com guia, âncoras e `muda` melhores (o retângulo no
lugar certo, "nada sobre a rampa", uma âncora a mais perto do erro). Não cole pedaços de uma imagem na outra: no projeto
real, o remendo virou um script que só servia para aquela imagem e só rodava no Windows. A composição (seção 8) não é
remendo: ela só devolve a própria foto do cliente, é genérica (qualquer foto, qualquer ramo, Windows e macOS), fica
parametrizada no projeto.json e nunca cola pedaço de outra imagem de IA.

Sem edição em cadeia: corrigir também é gerar de novo a partir da preparada, com o `muda` corrigido, mesmo quando falta
um detalhe só (uma cor, um vaso a mais). Editar a imagem gerada redesenha a foto inteira outra vez, e a textura piora a
cada passada. No projeto-piloto, as imagens com mais cara de pintura eram de 3ª e 4ª passada: num gramado, o detalhe
fino caiu de 11,3 para 5,3 em três passadas, e a saturação da noite subiu de 24,6 para 31,9 entre a v1 e a v3.

Só como último recurso, para um detalhe pequeno que duas gerações a partir da preparada não acertaram, edite a própria
imagem gerada, uma passada só. Escreva um prompt curto em `prompts/<foto>-depois-ajuste.txt` ("Edite a imagem 1 (não
crie uma cena nova): <a mudança>. Todo o resto exatamente igual: mesmo enquadramento, mesmos objetos, mesma luz. Sem
texto nem letras."), gere com o gerar.mjs (`--prompt prompts/<foto>-depois-ajuste.txt --refs geradas/<foto>-depois.png
--saida geradas/<foto>-depois-v2.png`), olhe a v2 ao lado da preparada e, aprovada, copie por cima de
`geradas/<foto>-depois.png`, rode o compor.mjs de novo e confira em `pares` se continua alinhada com o antes.

Toda imagem nova pede o compor.mjs (depois e decor) e, depois do passo 6, `preparar_fotos.mjs "<projeto>" --video
--foto <foto>` (a cópia do vídeo não se atualiza sozinha; o build e a grade avisam quando ela ou o composto ficou
velho), conferir os `alvo` das setas (`grade.mjs --video`) e um snapshot: as setas mudam com a imagem.

## 11. Gerar: modo, tempo, custo e cota

- O modo (Codex na conta do ChatGPT da pessoa, ou manual no navegador) é escolhido uma vez por conversa, pelo passo 0
  da skill `gerar-imagem`. Os dois usam o mesmo `gerar.mjs`, com o prompt, as refs e a saída que o prompt.mjs imprime.
- No modo Codex cada imagem leva de 2 a 4 minutos. Rode cada uma em segundo plano, de 2 a 3 ao mesmo tempo (3 em
  paralelo funcionaram; mais que isso confunde arquivos e esgota a cota mais rápido).
- Custo: de 7 imagens (teste de 3 cômodos) a 16 (projeto-piloto: 8 fotos, a noite e as tentativas do pergolado) por
  projeto. Um lote de umas 20 num dia esgota o ChatGPT Plus. Logado com chave de API, cada imagem é cobrada à parte.
  Antes de cada lote, diga quantas imagens vêm (uma por foto e camada, mais as refeitas) e espere o ok.
- Cota esgotada: o Codex termina sem arquivo. Espere a renovação ou siga no modo manual.
- Ao gerar de novo para a mesma saída, o modo Codex guarda a anterior em `_codex/<nome>.anterior.png`. A cada geração,
  o gerar.mjs grava em `_codex/<nome>.prompt-usado.txt` o texto que o Codex diz ter passado ao gerador (seção 13).
- A composição (seção 8) não gasta cota: uns 30 s e até 400 MB de memória por imagem, no computador da pessoa. Rode
  uma por vez, mesmo quando as gerações rodam em paralelo.

## 12. Privacidade

O prompt e as imagens de referência vão para a OpenAI pela conta da pessoa. A composição e as folhas rodam no
computador dela: nada sai dele.

- Nome, endereço, telefone e documentos do cliente ficam fora de `muda`, `ancoras` e de tudo que vai para o prompt.
  Em `regiao`, cidade e clima bastam.
- Borrões antes de gerar qualquer imagem (seção 2). Rosto de pessoa real só com autorização dela.
- No modo Codex, o `gerar.mjs` roda o Codex numa pasta temporária de nome neutro, só com as referências daquela
  imagem: o nome da pasta do projeto, as fotos originais sem borrão e o projeto.json não vão para a IA.
- `_codex/`, `prompts/` e `conferencia/` ficam com a pessoa; a pasta `entrega/` leva só o que é do cliente.

## 13. O modelo de prompt que o prompt.mjs gera

`node "<pasta da skill>/scripts/prompt.mjs" "<projeto>" <foto> [--camada depois|noite|decor]` grava
`prompts/<foto>-<camada>.txt` e imprime um JSON com `prompt` (o caminho do .txt), `texto`, `refs` (na ordem de envio) e
`saida` (`geradas/<foto>-<camada>.png`, onde a IA grava), tudo relativo ao projeto. Ajuste sempre o projeto.json e rode
de novo, em vez de editar o .txt à mão: assim o prompt de cada imagem pode ser refeito igual.

O texto pede uma foto real de celular, não um projeto. A 1ª linha diz o meio, e a tarefa é "a mesma foto tirada de novo
pelo mesmo celular, do mesmo lugar, no dia da entrega do serviço". Tudo o que não está em "Mude só" fica idêntico também
na aparência (textura, grão, nitidez, contraste, exposição, balanço de branco), e a lista "Evite" fecha o texto. As
palavras "projeto", "obra pronta" e "estilo" ficam de fora, porque puxam para render de arquitetura.

Os rótulos seguem o esquema da skill de imagem do Codex (Use case, Asset type, Input images, Primary request,
Style/medium, Constraints, Avoid), escritos em português com o nome do esquema entre parênteses. O Codex reescreve todo
pedido nesse esquema; quando já o recebe pronto, só normaliza, em vez de escolher sozinho o tipo de imagem e o
acabamento. O conteúdo fica em português, porque vem do projeto.json. O Codex pode traduzir para o inglês ao chamar a
ferramenta, e o `_codex/<foto>-<camada>.prompt-usado.txt` mostra o que foi.

Exemplo (projeto-piloto, 2ª vista da entrada, com guia e mestre), com os blocos encurtados:

```
Edição de uma foto real de celular, sem retoque: a imagem 1 é o alvo da edição (não crie uma cena nova) e o resultado
sai em retrato 2:3 (1024x1536). Não é render 3D, CGI, ilustração, pintura nem foto de revista.

Tipo de edição (Use case): precise-object-edit (mudar só o que está em "Mude só" e "Remova só" e manter todo o resto
da foto real).

Uso da imagem (Asset type): foto de registro do dono, tirada com o celular no dia da entrega do serviço; não é foto de
divulgação, de catálogo nem de revista.

Imagens (Input images), nesta ordem:
- imagem 1 (preparadas/subida2.jpg): alvo da edição, a foto real tirada com celular;
- imagem 2 (guias/subida2.jpg): a mesma foto com retângulos vermelhos, só para marcar onde cada objeto pedido pode
  ficar;
- imagem 3 (referencias/entrada.png): esta mesma área com o serviço feito e aprovado, vista de outro ponto, só como
  referência do desenho.
Se vier mais alguma imagem depois destas, ela é referência de outra área: serve só para o desenho (o que é e onde
fica), nunca para a aparência.

Pedido (Primary request): a mesma foto tirada de novo pelo mesmo celular, do mesmo lugar, no dia da entrega do serviço
de paisagismo (área: entrada).

Tipo de imagem (Style/medium): foto de celular comum, sem filtro e sem edição, com o mesmo grão, a mesma nitidez, o
mesmo contraste e as mesmas cores da imagem 1 (nem mais nítida, nem mais suave).

Câmera: exatamente o mesmo enquadramento, a mesma posição e altura da câmera, a mesma lente e a mesma perspectiva da
imagem 1. Não aproxime, não afaste, não gire e não corte a cena.

Mude só: o mesmo jardim da foto mestre da entrada: o pergolado (...) só dentro do retângulo-guia (...); nada sobre a
rampa; (...)

Onde: o objeto pedido (pergolado) fica SOMENTE dentro do retângulo vermelho marcado na imagem 2; fora do retângulo esse
objeto não existe. Os retângulos vermelhos são só uma marcação: a imagem final não pode ter nenhum retângulo, linha ou
contorno vermelho.

Remova só: mangueira laranja.

Materiais e cores: casa moderna cinza e preta, madeira escura.

Região e clima: Laguna/SC, litoral sul: vento, maresia, inverno frio. Tudo o que entrar precisa combinar com esse clima.

Referência (imagem 3): mostra esta mesma área com o serviço feito, vista de outro ponto. Use-a só para o desenho: as
mesmas plantas, materiais e modelos, nas mesmas posições em relação aos muros, às paredes e ao piso. Não copie a
aparência dela: textura, nitidez, luz e cores vêm da imagem 1. Se esta foto foi tirada do lado oposto, o que na imagem
3 aparece à esquerda aqui fica à direita, e vice-versa.

Fica idêntico à imagem 1, no mesmo lugar e com a mesma forma e o mesmo tamanho: muro cinza com as arandelas; rampa com
juntas de pedrisco; beiral da garagem no canto superior direito; (...); árvore e casas vizinhas; (...); o céu e as
nuvens; as plantas, os pisos e os objetos que não estão em "Mude só" nem em "Remova só". Nessas áreas fica idêntica
também a aparência: textura, manchas, sujeira, grão, nitidez, contraste, exposição e balanço de branco. Não redesenhe,
não limpe e não realce essas áreas. Se um item desta lista também aparece em "Mude só", ele continua no mesmo lugar e
muda só no que foi pedido.

Luz: a mesma luz, a mesma hora e a mesma exposição da imagem 1. As sombras ficam tão escuras quanto as da original, sem
clarear as áreas escuras. O que é novo recebe essa mesma luz, com sombra de contato na mesma direção e com a mesma
dureza das sombras que já existem. Nada acende: fogo, lareira, braseiro, velas e luminárias novos ficam apagados, e as
luminárias da imagem 1 ficam como estão.

Aparência do que é novo (só do que está em "Mude só"; esta lista não acrescenta nada): como fica de verdade no dia da
entrega, com imperfeição de vida real: mudas de tamanhos um pouco diferentes, com terra ou casca aparente entre elas e
pontas secas aqui e ali; grama, se houver, em placas com emendas e variação de tom; deck, pergolado e móveis de
madeira, se houver, com veio aparente e pequenas diferenças de tom entre as tábuas. Porte de entrega, nada de jardim de
catálogo.

Restrições (Constraints): sem pessoas; sem texto, letras, números ou marcas d'água.

Evite (Avoid): aparência de render, CGI, 3D, ilustração, pintura ou desenho; HDR; saturação ou nitidez exageradas;
brilho de plástico; luz de cinema; aspecto de banco de imagem ou de revista; céu, nuvens ou hora do dia diferentes dos
da imagem 1; sol ou claridade nova no que está na sombra na imagem 1; fogo, chama ou brasa acesos; luminária acesa que
está apagada na imagem 1; grama uniforme como carpete; plantas repetidas, todas iguais; madeira lisa e brilhante.
```

Com `na_sombra` preenchido, a Luz ganha uma frase entre as duas: "Estão na sombra na imagem 1 e continuam na sombra,
tão escuros quanto lá, mesmo perto do que é novo: o muro da divisa à direita, inteiro; (...)".

| Bloco | Vem de | Para quê |
|---|---|---|
| 1ª linha | fixo | diz o meio antes de tudo (foto real de celular, sem retoque, não render) e que a imagem 1 é o alvo; a saída em 2:3 casa com o recorte do antes |
| Tipo de edição, Uso da imagem | fixo por camada (`precise-object-edit` no depois e na decor, `lighting-weather` na noite) | o Codex classifica o pedido como edição de foto e não escolhe sozinho um tipo de imagem (render, conceito) nem o acabamento |
| Imagens | preparada (na noite e na decor, o depois em uso); guia, se a foto tem `guias`; `referencias/<area>.png`, se a foto não é a mestre e o arquivo existe | cada imagem com papel claro, na ordem em que vai: a 1 é o alvo, a guia é só posição, a referência é só desenho |
| Pedido | `ramo_nome` (ou `ramo`) e `rotulo` da área | "a mesma foto tirada de novo (...) no dia da entrega do serviço": registro do dono, não foto de divulgação |
| Tipo de imagem | fixo | foto de celular sem filtro, com o grão, a nitidez, o contraste e as cores da imagem 1 |
| Câmera | fixo | segura enquadramento, altura e lente |
| Mude só | `muda` | o serviço, objeto por objeto |
| Onde | `guias` (objeto e posição, em palavras, quando há vários) | limita o objeto pedido ao retângulo e proíbe o vermelho no resultado |
| Remova só | `remove` | limpeza |
| Materiais e cores | `estilo` | materiais e paleta; o rótulo antigo, "Estilo do projeto", virava estilo de imagem |
| Região e clima | `regiao` | plantas e materiais que combinam com o clima |
| Referência | a mestre | o mesmo desenho em todas as vistas, com a inversão de lados, sem copiar a aparência de uma imagem de IA |
| Fica idêntico | `ancoras` e fixo (céu e vizinhos, quando nenhuma âncora já fala deles; o que não está em "Mude só") | segura a geometria e a aparência da foto real; sem isso, o gerador redesenha céu e paredes com textura inventada |
| Luz | fixo e `na_sombra` | mesma hora e exposição, sombras tão escuras quanto as da original, o que está na sombra continua na sombra, sombra de contato no que é novo, nada acende (fogo e luminárias novos apagados) |
| Aparência do que é novo | fixo por ramo (paisagismo e reforma; os outros ramos têm um texto geral) | imperfeição de vida real e porte de entrega, nada de catálogo; vale só para o que está em "Mude só" (grama e parede pintada, só se houver), para a lista não pôr na foto o que ninguém pediu |
| Restrições, Evite | fixo, com um trecho por camada e por ramo | sem pessoas nem texto (a IA erra letras); a lista do que denuncia imagem de IA |

Na camada noite, a imagem 1 é o depois em uso daquela foto (o composto, quando há; nunca outra noite), e o tipo de
edição é `lighting-weather`. O texto pede a mesma foto à noite, já escuro (não a hora azul logo depois do pôr do sol,
que puxa para o céu de cartão-postal), como foto noturna de celular no modo automático:
- céu azul-acinzentado escuro com pouco detalhe;
- ruído nas sombras;
- pontos de luz um pouco estourados, com halo;
- luz quente (2700 a 3000 K) só nas luminárias: as do campo `luzes` ou, sem ele, as que já estão na cena;
- a luz cai rápido: o primeiro plano longe das luminárias fica escuro, quase preto;
- sem sol: somem as sombras e manchas de sol da imagem 1 (listras no piso, recortes de luz nas paredes);
- todo o resto idêntico, sem realçar as cores.

Na decor, a imagem 1 também é o depois em uso. Entram só móveis e objetos soltos (campo `decoracao`), de uso real, com
a mesma luz e sombra de contato; paredes, piso, janelas e acabamentos ficam idênticos. Em foto que não é a mestre, as
duas camadas mandam também a noite (ou a decor) da mestre, só como referência das luzes (ou dos móveis).

No modo Codex, o `gerar.mjs` põe o texto entre as linhas `INÍCIO DO PEDIDO` e `FIM DO PEDIDO`, com a linha de formato,
e pede ao Codex:
- a imagem 1 como alvo da edição;
- todas as imagens em `referenced_image_paths`, na ordem;
- uma chamada só;
- o pedido fiel e completo: pode traduzir para o inglês, sem resumir nem acrescentar adjetivos de estilo.

A resposta pedida traz o caminho salvo na 1ª linha e, depois de `PROMPT USADO:`, o texto que foi à ferramenta. O
script grava esse texto em `_codex/<foto>-<camada>.prompt-usado.txt` e avisa quando ele falta ou parece resumido
(menos de 60% do tamanho do pedido). A revisão que o servidor da OpenAI ainda pode fazer depois disso não aparece em
lugar nenhum. No modo manual o texto é o mesmo, sem as partes do Codex, e o script imprime o passo a passo para a
pessoa.

O prompt.mjs avisa, e escreve o prompt assim mesmo, quando:
- falta a preparada, a guia de uma foto com `guias`, a referência da mestre (do depois, da noite ou da decor), as
  `ancoras` ou a `regiao`;
- `referencias/<area>.png` não é a cópia atual da imagem em uso da mestre (mais velha ou de outro tamanho);
- a base da noite ou da decor é a imagem da IA inteira (falta a composição ou o composto ficou velho);
- o `muda`, o `estilo`, as `luzes` ou a `decoracao` têm palavra de catálogo ("florido", "uniforme", "perfeito",
  "aconchegante"...).

Resolva o aviso antes de gerar: cada um vira uma imagem refeita.
