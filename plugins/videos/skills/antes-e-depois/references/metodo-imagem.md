# Método das imagens

Leia antes de preparar as fotos. O vídeo põe o depois por cima do antes e passa um revelador entre os dois: qualquer
parede que muda de lugar, qualquer zoom ou giro, aparece na emenda. Por isso o depois é sempre **edição da foto do
cliente**, com a mesma câmera e a mesma geometria, e nunca uma cena nova.

Cada regra abaixo veio de um erro real:
- o cliente pediu pergolado só no trecho plano no fim da entrada, e as primeiras imagens estenderam o pergolado sobre
  a rampa;
- o mesmo pergolado saiu com desenho diferente em duas fotos do mesmo lugar;
- a palmeira de uma casa do litoral sul saiu como rabo-de-raposa, quando o natural ali era butiá ou jerivá.

Nos comandos, `<pasta da skill>` é a pasta desta skill e `<projeto>` a pasta do projeto do cliente.

## O caminho de uma foto

```
fotos-originais/fotoN.jpg        como chegou; nunca é editada nem vai para a IA
preparadas/<foto>.jpg            recorte 2:3, 1024x1536, com borrões: é o antes (no vídeo e na IA)
guias/<foto>.jpg                 a preparada com os retângulos vermelhos (só se a foto tem guias)
geradas/<foto>-depois.png        a edição com a obra pronta
referencias/<area>.png           cópia do depois aprovado da foto mestre da área
geradas/<foto>-noite.png         camada extra: edição do depois aprovado (ou -decor.png)
video/assets/fotos/<foto>-<camada>.jpg    as mesmas imagens em 1080x1920, para o vídeo
```

Na obra pronta, o depois não é gerado: a foto real (`depois_original`) vira `preparadas/<foto>-depois.jpg`, com o
mesmo recorte e borrão do antes (`recorte_depois`, `borrar_depois`), e as seções 3 a 9 não se aplicam a ela.

## 1. Recorte 2:3 antes de editar

O celular manda foto 3:4 e a IA devolve 2:3 (1024x1536). Se a foto vai em 3:4, a IA reenquadra por conta própria e o
depois não alinha com o antes. O `preparar_fotos.mjs` recorta o maior 2:3 do centro e escala para 1024x1536.

- Confira na folha `conferencia/preparadas.jpg` se o recorte guardou o que importa. Se cortou, ponha em `recorte` o
  retângulo 2:3 em px do original (`[x, y, largura, altura]`, altura = largura x 1,5), lido em
  `grade.mjs --foto "<projeto>/fotos-originais/<arquivo>"` (grava `conferencia/grade-original-<nome>.jpg`).
- Foto deitada perde muito dos lados; o `novo_projeto.mjs` avisa. Peça outra foto em pé, se der.
- O vídeo ainda corta os lados: a imagem 2:3 vira 1080x1920 pelo centro, e com a câmera em 1,04 a tela mostra da
  preparada só x de 97 a 927 e y de 30 a 1506. O que vai receber seta precisa estar nessa faixa.

## 2. Borrões

Placa de carro, rosto de quem não autorizou, número da casa, placa de rua com endereço, documento ou tela com dados vão
em `borrar`: `[[x, y, largura, altura]]` em px da preparada, lidos em `grade.mjs --foto "<projeto>/preparadas/<foto>.jpg"`.
O borrão é forte (box blur) e entra na preparada, então vale para a IA e para o vídeo; o original fica intacto.

Confira olhando a preparada (Read): o texto da placa não pode ser lido. Confira também as imagens geradas: a IA às vezes
inventa uma placa nova ou um número legível; se aparecer, gere de novo.

## 3. Guia vermelha: objeto pedido em lugar exato

Use quando o cliente pediu algo com limite: "só no trecho plano", "só até a janela", "armário só nesta parede".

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
lugar e tamanho". O prompt manda deixar cada uma no mesmo lugar, com a mesma forma, cor e tamanho. São elas que seguram a
geometria: no teste de reforma, janela, porta, luzes e bancada saíram no mesmo pixel no antes, no depois e no decorado,
e deu para animar uma imagem por cima da outra.

- Nomeie o que está perto da mudança e o que está nas bordas do quadro (trava o enquadramento).
- "Paredes", "piso" ou "teto" sozinhos não seguram nada: diga qual parede e o que ela tem.
- Planta que fica entra como âncora ou no `muda` ("mantendo os filodendros do primeiro plano").

## 5. `muda` e `remove`

O `pedido` do cliente não vai para o prompt: tudo o que precisa aparecer está no `muda`. Uma frase por objeto, com **o
quê + como é (forma, cor, material, porte) + onde (posição na foto, referida a uma âncora)**, e o limite quando houver.
O exemplo bom e o ruim de cada ramo ficam no arquivo do ramo, na seção do `muda`.

- Planta pela aparência ("palmeira baixa de folhas azul-acinzentadas arqueadas, butiá"), com a espécie certa para a
  `regiao` (veja o arquivo do ramo). Ao conferir, veja se a planta que veio é a pedida.
- Luminária de dia aparece apagada ("espetos de luz baixos, apagados, é dia"); a noite acende.
- `remove` lista o que sai: mangueira, cones, entulho, roupa no varal, fios soltos.
- `regiao` e `estilo` do projeto entram sozinhos no prompt.

## 6. Imagem mestre e as outras vistas

Numa área fotografada de vários ângulos, uma foto é a **mestre** (campo `mestre` da área; padrão: a 1ª). Ela é gerada e
aprovada primeiro, e a aprovada é copiada para `referencias/<area>.png`. Nas outras fotos da área, o prompt.mjs manda essa
imagem como referência ("use exatamente o mesmo projeto") e avisa que, de outro lado, esquerda e direita se invertem. No
`muda` da outra vista, repita o projeto e diga a inversão: "o mesmo projeto da foto mestre, visto do lado oposto: o
canteiro, que lá fica à direita, aqui fica à esquerda".

Escolha como mestre a vista que mostra mais do projeto. Gere primeiro a área em que o objeto pedido aparece mais de
perto: no projeto-piloto, o pergolado foi desenhado na vaga e só depois apareceu, pequeno, nas fotos da entrada.

Objeto que aparece em duas áreas: prefira pôr as fotos do mesmo lugar na mesma área. Se precisarem ficar separadas (cada
uma com seu rótulo no vídeo), gere a área de perto primeiro, acrescente no fim do comando do gerar.mjs a referência dela
(`--refs referencias/<outra-area>.png`) e diga no `muda` "o mesmo pergolado da última imagem enviada".

## 7. Noite e decor: edição do depois aprovado

A camada extra parte do depois aprovado daquela foto, nunca do antes: `prompt.mjs "<projeto>" <foto> --camada noite`
(ou `decor`). Assim as três imagens saem alinhadas no pixel e o vídeo pode trocar uma pela outra.

- **Noite** (paisagismo): só mudam a hora e a luz. O campo opcional `luzes` da foto diz o que acende ("arandelas do
  muro, espetos sob os butiás"); sem ele, acendem só as luminárias que já estão na cena.
- **Decor** (reforma, cômodo vazio): só entram móveis e objetos soltos; paredes, piso, janelas e luz ficam iguais. O
  campo opcional `decoracao` da foto lista os móveis.
- Em foto que não é a mestre, o prompt.mjs manda também a noite (ou a decor) da mestre, se já existir.
- Uma cena com camada extra por vídeo, em geral: ela alonga a cena em cerca de 2,4 s. Gere a extra só depois de
  aprovar o depois.

## 8. Comparar e aprovar

Depois de gerar, olhe sempre a imagem (Read) ao lado da preparada, e no fim as folhas:

- `conferir.mjs "<projeto>" pares`: cada foto com antes, depois e camada extra lado a lado. Âncoras no mesmo lugar do
  antes? A câmera mudou (zoom, giro, corte)? A camada extra mudou alguma coisa além da luz ou dos móveis?
- `conferir.mjs "<projeto>" vistas`: os depois de cada área juntos. Mesmos materiais, cores, modelos e plantas, nas
  mesmas posições em relação aos muros e paredes? O objeto pedido está só dentro da guia em todas as vistas?
- Em todas: nada de texto, letras, pessoas, marca d'água ou contorno vermelho; plantas da região; nada de placa legível.

Na folha de vistas montada com as imagens do projeto-piloto, uma versão da 2ª vista da entrada aparece com o pergolado
avançando sobre a rampa, ao lado da mestre certa: lado a lado, o erro salta aos olhos. Imagem que falha em qualquer
item é gerada de novo antes do vídeo: setas, tempos e render vêm depois e custam caro para refazer.

## 9. Refazer em vez de remendar

Imagem errada se resolve gerando de novo a partir da preparada, com guia, âncoras e `muda` melhores (o retângulo no
lugar certo, "nada sobre a rampa", uma âncora a mais perto do erro). Não cole pedaços de uma imagem na outra: no projeto
real, o remendo virou um script que só servia para aquela imagem e só rodava no Windows.

Imagem quase boa, com um detalhe só (uma cor, um vaso a mais): dá para editar a própria imagem gerada. Escreva um
prompt curto em `prompts/<foto>-depois-ajuste.txt` ("Edite a imagem 1 (não crie uma cena nova): <a mudança>. Todo o resto
exatamente igual: mesmo enquadramento, mesmos objetos, mesma luz. Sem texto nem letras."), gere com o gerar.mjs
(`--prompt prompts/<foto>-depois-ajuste.txt --refs geradas/<foto>-depois.png --saida geradas/<foto>-depois-v2.png`),
olhe a v2 ao lado da preparada e, aprovada, copie por cima de `geradas/<foto>-depois.png` e confira em `pares` se
continua alinhada com o antes. Para um erro grande (objeto no lugar errado, geometria mudada), volte à preparada.

Toda imagem nova, depois do passo 6, pede `preparar_fotos.mjs "<projeto>" --video --foto <foto>` (a cópia do vídeo não
se atualiza sozinha; o build e a grade avisam quando ela ficou velha), conferir os `alvo` das setas
(`grade.mjs --video`) e um snapshot: as setas mudam com a imagem.

## 10. Gerar: modo, tempo, custo e cota

- O modo (Codex na conta do ChatGPT da pessoa, ou manual no navegador) é escolhido uma vez por conversa, pelo passo 0
  da skill `gerar-imagem`. Os dois usam o mesmo `gerar.mjs`, com o prompt, as refs e a saída que o prompt.mjs imprime.
- No modo Codex cada imagem leva de 2 a 4 minutos. Rode cada uma em segundo plano, de 2 a 3 ao mesmo tempo (3 em
  paralelo funcionaram; mais que isso confunde arquivos e esgota a cota mais rápido).
- Custo: de 7 imagens (teste de 3 cômodos) a 16 (projeto-piloto: 8 fotos, a noite e as tentativas do pergolado) por
  projeto. Um lote de umas 20 num dia esgota o ChatGPT Plus. Logado com chave de API, cada imagem é cobrada à parte.
  Antes de cada lote, diga quantas imagens vêm (uma por foto e camada, mais as refeitas) e espere o ok.
- Cota esgotada: o Codex termina sem arquivo. Espere a renovação ou siga no modo manual.
- Ao gerar de novo para a mesma saída, o modo Codex guarda a anterior em `_codex/<nome>.anterior.png`.

## 11. Privacidade

O prompt e as imagens de referência vão para a OpenAI pela conta da pessoa.

- Nome, endereço, telefone e documentos do cliente ficam fora de `muda`, `ancoras` e de tudo que vai para o prompt.
  Em `regiao`, cidade e clima bastam.
- Borrões antes de gerar qualquer imagem (seção 2). Rosto de pessoa real só com autorização dela.
- No modo Codex, o `gerar.mjs` roda o Codex numa pasta temporária de nome neutro, só com as referências daquela
  imagem: o nome da pasta do projeto, as fotos originais sem borrão e o projeto.json não vão para a IA.
- `_codex/`, `prompts/` e `conferencia/` ficam com a pessoa; a pasta `entrega/` leva só o que é do cliente.

## 12. O modelo de prompt que o prompt.mjs gera

`node "<pasta da skill>/scripts/prompt.mjs" "<projeto>" <foto> [--camada depois|noite|decor]` grava
`prompts/<foto>-<camada>.txt` e imprime um JSON com `prompt` (o caminho do .txt), `texto`, `refs` (na ordem de envio) e
`saida` (`geradas/<foto>-<camada>.png`), tudo relativo ao projeto. Ajuste sempre o projeto.json e rode de novo, em vez
de editar o .txt à mão: assim o prompt de cada imagem pode ser refeito igual.

Exemplo real (projeto-piloto, 2ª vista da entrada, com guia e mestre), com os blocos encurtados:

```
Edição de foto: edite a imagem 1 (não crie uma cena nova) e devolva uma imagem em retrato 2:3 (1024x1536).

Imagens enviadas, nesta ordem:
- imagem 1 (preparadas/subida2.jpg): a foto original, base da edição;
- imagem 2 (guias/subida2.jpg): a mesma foto com retângulos vermelhos que marcam onde cada objeto pedido pode ficar;
- imagem 3 (referencias/entrada.png): o projeto já aprovado desta mesma área, visto de outro ponto.

Tarefa: mostre a imagem 1 depois do projeto de paisagismo (área: entrada), como se a mesma foto fosse tirada de novo
com a obra pronta.
Câmera: exatamente o mesmo enquadramento, a mesma posição e altura da câmera, a mesma lente e a mesma perspectiva da
imagem 1. Não aproxime, não afaste, não gire e não corte a cena.
Ficam exatamente no mesmo lugar, com a mesma forma, cor e tamanho: muro cinza com as arandelas; rampa com juntas de
pedrisco; beiral da garagem no canto superior direito; (...) cano branco da torneira encostado no muro.
O que muda: o mesmo projeto da foto mestre da entrada: o pergolado (...) só dentro do retângulo-guia (...); nada sobre
a rampa; (...)
Onde: o objeto pedido (pergolado) fica SOMENTE dentro do retângulo vermelho marcado na imagem 2; fora do retângulo
esse objeto não existe. Os retângulos vermelhos são só uma marcação: a imagem final não pode ter nenhum retângulo,
linha ou contorno vermelho.
Sai da cena: mangueira laranja.
Projeto de referência: a imagem 3 mostra esta mesma área já pronta, vista de outro ponto. Use exatamente o mesmo
projeto (...). Atenção: se esta foto foi tirada do lado oposto, o que na imagem 3 aparece à esquerda aqui fica à
direita, e vice-versa.
Estilo do projeto: casa moderna cinza e preta, madeira escura.
Região e clima: Laguna/SC, litoral sul: vento, maresia, inverno frio. Tudo o que entrar precisa combinar
com esse clima.
Luz: a mesma luz natural, o mesmo céu e a mesma hora do dia da imagem 1, com sombras coerentes com essa luz.
Resultado: foto realista de celular, com a mesma nitidez e as mesmas cores da original. Sem pessoas. Sem texto,
letras, números ou marcas d'água.
```

| Bloco | Vem de | Para quê |
|---|---|---|
| Edição, retrato 2:3 | fixo | a IA edita a foto em vez de criar outra cena; a saída casa com o recorte do antes |
| Imagens enviadas | preparada; guia, se a foto tem `guias`; `referencias/<area>.png`, se a foto não é a mestre e o arquivo existe | cada imagem com papel claro, na ordem em que vai |
| Tarefa | `ramo_nome` (ou `ramo`, sem ele) e `rotulo` da área | "a mesma foto tirada de novo com a obra pronta" |
| Câmera | fixo | segura enquadramento, altura e lente |
| Ficam no mesmo lugar | `ancoras` | segura a geometria |
| O que muda | `muda` | o projeto, objeto por objeto |
| Onde | `guias` (objeto e posição, em palavras, quando há vários) | limita o objeto pedido ao retângulo e proíbe o vermelho no resultado |
| Sai da cena | `remove` | limpeza |
| Projeto de referência | a mestre | o mesmo projeto em todas as vistas, com a inversão de lados |
| Estilo, região e clima | `estilo`, `regiao` | materiais e plantas coerentes com a casa e com o clima |
| Luz, Resultado | fixo | a mesma hora do dia; foto de celular; sem pessoas nem texto (a IA erra letras) |

Na camada noite, a imagem 1 é o depois aprovado e o texto diz que tudo fica no lugar e "só mudam a hora e a luz", com
as `luzes` da foto; na decor, "mobilie e decore o mesmo ambiente", com a `decoracao`, sem mexer em paredes, piso e
janelas. No modo Codex, o `gerar.mjs` acrescenta a lista de arquivos de referência, onde salvar e "responda só com o
caminho"; no modo manual, ele imprime o passo a passo para a pessoa.

O prompt.mjs avisa (e escreve o prompt assim mesmo) quando falta a preparada, a guia de uma foto com `guias`, a
referência da mestre (do depois, da noite ou da decor), as `ancoras` ou a `regiao`. Resolva o aviso antes de gerar:
cada um vira uma imagem refeita.
