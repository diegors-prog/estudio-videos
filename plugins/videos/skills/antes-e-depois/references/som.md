# Som: trilha, efeitos e loudness

O plugin não traz nenhum arquivo de áudio. Os efeitos vêm da skill `media-use` instalada; a trilha, a pessoa escolhe e
baixa. Nos comandos, `<pasta da skill>` é a pasta desta skill e `<projeto>` a pasta do projeto do cliente.

## Trilha: de onde vem

Esta seção é a fonte das regras de licença de trilha do plugin; a skill `video-de-texto` aponta para cá.

### Pixabay Music (o caminho padrão)

- **Licença** (Pixabay Content License): uso grátis, inclusive comercial, sem crédito obrigatório. O que ela proíbe é
  vender ou distribuir o arquivo da música sozinho; dentro do vídeo, pode.
- Algumas faixas estão registradas em sistemas de identificação automática de áudio e podem gerar uma reclamação
  automática (o Content ID do YouTube, por exemplo) mesmo com a licença. Guarde o link da página da música para
  contestar e anote nome, autor e link (em `conferencia/notas-review.md`, que vai para o REVIEW.md).
- **Como baixar**: a pessoa abre pixabay.com/music no navegador, busca pelo clima ("acoustic", "uplifting", "calm
  piano"), prefere faixa instrumental e mais longa que o vídeo, ouve e baixa o MP3 (o site pode pedir uma conta
  grátis). Depois:
  ```
  node "<pasta da skill>/scripts/trilha.mjs" usar "<arquivo baixado>" "<projeto>"
  ```
  Ele copia (ou converte para MP3) em `video/assets/bgm/track.mp3`, preenche `projeto.trilha` (`arquivo`, `volume`,
  `inicio` pulando o silêncio do começo, `fonte`) e mede.

### Catálogo da HeyGen (com o login da própria pessoa)

- Catálogo grátis com milhares de faixas, acessado pela skill `media-use`, mas só com o login da HeyGen da pessoa
  (conta grátis). Ela mesma entra, porque abre o navegador: no Claude Code, digitando
  `! node "<pasta da skill>/scripts/hf.mjs" . auth login`. Você não faz login por ela.
- Buscar, com a consulta em inglês descrevendo o clima, não o gênero:
  ```
  node "<pasta da skill>/scripts/trilha.mjs" buscar "uplifting warm acoustic background, hopeful" --limite 8
  node "<pasta da skill>/scripts/trilha.mjs" baixar "<a mesma consulta>" <id> "<projeto>"
  ```
  O `baixar` grava em `video/assets/bgm/track.mp3` (converte para MP3 de verdade: a HeyGen às vezes manda WAV com nome
  .mp3), preenche `projeto.trilha` com a `fonte` (nome e id) e mede. Cada `baixar` substitui o anterior: para comparar
  2 ou 3 candidatas, baixe, meça, ouça e passe para a próxima.
- **Uso comercial**: segundo o blog da HeyGen, no plano grátis o que sai da conta é para uso pessoal e não comercial
  (nada de anúncio nem trabalho para cliente); os planos pagos têm direito comercial. A fonte não diz se a regra vale
  para as músicas do catálogo. Vídeo para cliente é trabalho comercial: com conta grátis, use a Pixabay Music, ou
  confirme antes que o plano da pessoa permite.
- Sem login, o `trilha.mjs` explica como entrar e sugere a Pixabay.

### Arquivo que a pessoa já tem

Música com licença dela (comprada, produzida para ela): `trilha.mjs usar "<arquivo>" "<projeto>"`. Anote a origem e a
licença nas notas (`conferencia/notas-review.md`).

### Fora de um projeto antes-e-depois

`trilha.mjs baixar "<consulta>" <id> --saida "<arquivo.mp3>"` e `trilha.mjs usar "<arquivo>" --saida "<arquivo.mp3>"`
gravam a trilha (convertida para MP3 de verdade) no arquivo pedido e medem, sem mexer em nenhum projeto.json. É o
caminho da skill `video-de-texto`.

### Nunca redistribuir o arquivo

A música fica em `video/assets/bgm/` do projeto e sai só dentro do vídeo renderizado. Ela não vai para a pasta
`entrega/` (o `entregar.mjs` não copia), não é mandada solta para o cliente e não entra em repositório nem em pacote do
plugin.

## Escolher pelo RMS por segundo

```
node "<pasta da skill>/scripts/trilha.mjs" medir "<projeto>/video/assets/bgm/track.mp3" --duracao <total>
```

`<total>` é o `total` de `video/resolvido.json` (o `usar` e o `baixar` também medem, mas sem saber a duração do vídeo).
O medir mostra o RMS de cada segundo em barras, marca onde começa e acaba o **corpo** da música (o trecho na força
cheia: segundos no máximo 6 dB abaixo do nível típico da faixa), o silêncio do começo e do fim e diz se a faixa cobre
o vídeo começando no início ou no corpo, com a sugestão de `inicio`.

A trilha serve quando:
1. o corpo cobre o vídeo inteiro: de `inicio` até `inicio + total - 1,5 s` (o último 1,5 s é o fade-out) está dentro
   do corpo e dentro do arquivo;
2. não há introdução vazia: `inicio` pula o silêncio e, se a introdução é fraca e o corpo ainda cobre, começa no corpo
   (o medir sugere);
3. ela não acaba nem perde força antes do fim.

"NÃO cobre" nos dois casos: escolha outra, mais longa. Copie a sugestão de `inicio` para `projeto.trilha.inicio`
quando for diferente, e meça de novo sempre que a duração do vídeo mudar (cena a mais ou a menos).

## Volume e fades (o que o build faz)

A trilha entra na faixa 5 com `data-volume` igual a `trilha.volume` (0,75 por padrão), fade-in de 0,4 s, fade-out de
1,5 s e `data-media-start` igual a `inicio`, do primeiro ao último quadro. Os efeitos ficam por cima, a partir da
faixa 6. Para mudar o volume, mude só `trilha.volume` no projeto.json (de 0,05 a 1) e rode o build: o index.html é
reescrito a cada build.

## Efeitos

- Vêm da biblioteca da skill `media-use` (`audio/assets/sfx/`), sob a Pixabay Content License (pelo `CREDITS.md` dela):
  uso comercial, sem crédito obrigatório, e o som pode ir dentro de um trabalho derivado, como o vídeo.
- O build acha a `media-use` instalada e copia para `video/assets/sfx/` só os usados: pop no rótulo, whoosh e
  whoosh-short alternando na revelação, whoosh-cinematic em cada troca de cena, click-soft quando a luz acende,
  whoosh-short quando os móveis sobem e impact-bass-1 na primeira linha do final. Volumes e instantes estão em
  `references/cenas-e-tempos.md`.
- Sem a `media-use`, o vídeo sai sem efeitos e o build avisa: a skill `preparar` explica como instalar.
- Não escreva `<audio>` à mão no index.html: o próximo build apaga.

## Loudness: alvo e correção

Alvo no arquivo renderizado, medido pelo `medir.mjs`: **loudness integrado entre -16 e -14 LUFS** e **pico verdadeiro de
no máximo -1 dBTP** (os números ficam em `scripts/lib/som.mjs`, os mesmos para o medir e o master). Os apps normalizam o
som perto de -14 LUFS: abaixo da faixa, o vídeo soa fraco ao lado dos outros; acima, o app abaixa e pode distorcer. A
folga de 1 dB no pico evita estouro quando o app recomprime o áudio.

Medido nos projetos reais:
- Projeto-piloto (trilha e efeitos): -15,6 LUFS, pico -1,1 dBTP.
- `teste-rapido` (só efeitos, sem trilha), render da CLI 0.10.15: -10,2 LUFS, reprovado; o `master.mjs` levou a
  -15,0 sem novo render. O integrado ignora o silêncio e mede só os trechos com som, então, sem trilha, os efeitos
  sozinhos dão de -10 a -15 LUFS conforme o projeto: conte com o master.
- Teste de paisagismo (trilha e efeitos): -13,9 LUFS, reprovado por 0,1 LU.

**Correção sem renderizar de novo** (o caminho quando só o som reprovou; o medir imprime este comando pronto):
```
node "<pasta da skill>/../video-de-texto/scripts/master.mjs" "<projeto>/video/renders/final.mp4" "<projeto>/video/renders/final-mix.mp4"
```
Ganho fixo e limitador; a imagem é copiada, sem render (cerca de 20 s para um vídeo de 30 s). Ele mira o centro da
faixa (-15 LUFS), mede o resultado, ajusta uma vez se precisar e imprime `ATENÇÃO` se ficou fora de -15 ± 0,3 LUFS ou
com pico acima de -1 dBTP. Meça o arquivo novo com o `medir.mjs` e entregue ele (`entregar.mjs --video`). No teste de
paisagismo: de -13,9 para -14,9 LUFS, pico de -1,1 para -2,1 dBTP, aprovado.

Para o próximo render, ajuste `trilha.volume` como a dica do medir sugere (com o mp4 dentro do projeto, ele calcula o
volume novo). Se mesmo no volume 1 o som fica baixo, a faixa é baixa demais: escolha outra.

**Medido não é ouvido.** Os números não substituem ouvir. Peça para a pessoa ouvir no celular, com e sem fone, e diga no
REVIEW.md se o som foi ouvido ou só medido.
