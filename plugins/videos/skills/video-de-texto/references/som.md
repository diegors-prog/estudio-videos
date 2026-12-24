# Som do vídeo animado

Nenhum som vem dentro do plugin. Os efeitos vêm da skill `media-use` instalada; a trilha a pessoa escolhe e baixa.
Nos comandos abaixo, `<skill>` é a pasta desta skill e `<projeto>` a pasta do projeto HyperFrames (a do index.html).
Caminhos com espaço sempre entre aspas.

## Trilha

As licenças das duas fontes (o que a Pixabay permite, a reclamação automática de direitos autorais em algumas faixas,
o uso comercial com a conta grátis da HeyGen) estão em `<skill>/../antes-e-depois/references/som.md`, seção "Trilha:
de onde vem". Leia antes de escolher: vídeo do negócio da pessoa é uso comercial, e com a conta grátis da HeyGen o
caminho seguro é a Pixabay.

- **Pixabay Music** (pixabay.com/music): a pessoa escolhe e baixa no navegador dela; guarde o link da página da faixa.
  Grave no projeto (copia, ou converte para MP3 de verdade, e mede):
  ```
  node "<skill>/../antes-e-depois/scripts/trilha.mjs" usar "<arquivo baixado>" --saida "<projeto>/assets/audio/trilha.mp3"
  ```
- **Catálogo da HeyGen** (login da pessoa na CLI da HyperFrames), pela ferramenta da skill irmã:
  ```
  node "<skill>/../antes-e-depois/scripts/trilha.mjs" buscar "calm warm piano, hopeful, gentle pulse"
  node "<skill>/../antes-e-depois/scripts/trilha.mjs" baixar "<a mesma consulta>" <id> --saida "<projeto>/assets/audio/trilha.mp3"
  ```
  A consulta vai em inglês e descreve o clima, não o gênero. Sem login, a ferramenta explica como entrar (abre o
  navegador) ou manda usar a Pixabay. A música baixada é de uso de quem baixou: não redistribua o arquivo.

O `usar` e o `baixar` já medem; para saber se a trilha cobre o vídeo, meça com a duração (RMS por segundo, onde começa
o corpo, se cobre):
```
node "<skill>/../antes-e-depois/scripts/trilha.mjs" medir "<projeto>/assets/audio/trilha.mp3" --duracao <total>
```
A "sugestão de início" que ele imprime vira o `data-media-start` da trilha (pula silêncio ou introdução fraca).
Anote no `REVIEW.md` o nome da música, o autor, a origem e a licença.

Na raiz do `index.html`:
```html
<audio id="music" class="clip" src="assets/audio/trilha.mp3" data-start="0" data-duration="<total>"
  data-media-start="<início>" data-volume="1" data-track-index="10"
  data-automation='{"version":1,"lanes":[{"target":"volume","points":[{"t":0,"v":0},{"t":1.5,"v":0.38},…,{"t":<total>,"v":0}]}]}'></audio>
```
A automação conta a história: base ~0,38; sobe (~0,6) no desfecho visual; **some na frase da tese** e segura 2–3 s de
silêncio; volta baixa (~0,42) nas cenas de leitura; desce a 0 no último quadro.

## Música em alta (modo plataforma)

Música que está em alta no Instagram ou no TikTok só pode entrar pelo próprio app, no post feito nele. Então o vídeo
sai **sem a trilha** (tire a tag da trilha do `index.html` antes do render; voz e efeitos ficam) e a pessoa põe a
música no app. Para ela acertar o tempo:
```
node "<skill>/../antes-e-depois/scripts/plataforma.mjs" "<projeto>" [--musica "<trecho da música>"] [--momento <segundo>]
```
Ele grava `<projeto>/entrega/plataforma.txt`: o momento forte do vídeo (a troca mais forte depois de 1 s, ou o
`--momento`), as trocas de tela e o volume sugerido no app. Com `--musica` (um trecho que a pessoa tenha, como a
gravação da tela do app tocando), mede o pulso (BPM), diz quais trocas caem fora da batida e em que segundo da música
começar para a virada (refrão, drop) cair no momento forte. Entregue o arquivo junto com o vídeo.

**Busca não é licença.** Achar uma música no Google, no YouTube, numa lista de "músicas em alta" ou em
um site de download não dá direito de usar. Música em alta vale só dentro do app que a oferece, no post feito por ele; conta
comercial e anúncio pago ficam com a biblioteca comercial da plataforma (no TikTok, a Commercial Music Library; na
Meta, a Sound Collection). Arquivo no vídeo é só o que tem licença anotada (Pixabay, catálogo da HeyGen com a conta
da pessoa, arquivo dela).

## Efeitos

- Biblioteca: `audio/assets/sfx/` da skill `media-use` (Pixabay, sem crédito obrigatório), com `manifest.json`
  (duração e uso de cada um). Veja a lista: `node "<skill>/scripts/efeitos.mjs" --lista`.
- Um efeito por ação visível: chegada de um cartão ou mensagem (pop), passagem de tempo (whoosh-short), algo indo
  embora (whoosh), interruptor quando a luz acende/apaga (key-press), item concluído (click-soft), cadeado (key-press).
  Volumes 0,2–0,45.
- Na biblioteca, `click.mp3` = `click-soft.mp3` e `whoosh.mp3` = `whoosh-short.mp3` (mesmo arquivo). Para um clique
  forte (interruptor, cadeado) use `key-press.mp3`.
- Sob a frase da tese em ação (cada vez que o conceito central acontece na tela), a trilha desce para ~0,14 por ~1 s:
  a pausa fica audível.

Escreva a lista em `<projeto>/efeitos.json`, com o segundo da **ação** na tela (não o do clipe). O jeito padrão é
dizer o movimento e a força, e a regra escolhe o som:
```json
{ "efeitos": [
  { "t": 0.82, "mov": "alerta", "forca": 2, "nota": "o aviso chega" },
  { "t": 14.52, "mov": "entra", "forca": 1, "nota": "linha 1 do registro" },
  { "t": 18.3, "som": "key-press", "vol": 0.42, "nota": "a luz acende" }
] }
```
- `mov`: `entra` (algo aparece), `sai`, `desliza` (atravessa a tela, a câmera anda), `troca` (de cena), `clique`,
  `digita`, `revela` (a resposta, o resultado), `alerta`, `erro`, `prepara` (antecipação: o pico cai no `t`).
  `forca`: 1 sutil, 2 normal (padrão), 3 forte. A tabela movimento x força -> família está em
  `scripts/lib/regras-som.mjs` (`REGRA` e `FAMILIAS`).
- Dentro da família, um sorteio com semente escolhe o arquivo, sem repetir o anterior da mesma família, e varia o
  volume em até 1 dB. A semente padrão é o nome da pasta do projeto (o mesmo vídeo sempre sai igual);
  `"semente": 7` no topo do arquivo muda o sorteio.
- Limite de densidade: dois efeitos a menos de 0,2 s (fica o mais forte), mais de 3 em 2 s, ou dois pesados (impacto,
  subida, glitch, whoosh longo) a menos de 3 s: o que sobra é calado, e o script diz qual e por quê.
- `som` (com `vol`) escolhe o arquivo à mão: passa direto, sem sorteio e sem limite. Use quando o som é o próprio
  objeto da cena (a luz que acende, o cadeado).
e rode:
```
node "<skill>/scripts/efeitos.mjs" "<projeto>" "<projeto>/efeitos.json"
```
O script copia os arquivos usados que ainda não estão em `assets/sfx/` (um arquivo que já está lá, como uma cópia com
ganho, fica como está), cria o `CREDITS.md` na primeira vez e, nas outras, só acrescenta uma linha por arquivo novo
(o que você escreveu nele fica). Ele adianta cada clipe pelo golpe do arquivo (o segundo em que o som bate, medido
uma vez por arquivo e guardado em `assets/sfx/golpes.json`; `"golpe"` no item sobrescreve). A medição vale mais
que a descrição do manifesto: o `riser.mp3` da media-use, que o manifesto diz crescer por 10 s, bate perto de 3 s
e some depois. Põe `data-duration`
em todos, distribui as faixas (11, 12, 13...) sem sobreposição e escreve os `<audio>` entre os marcadores
`<!-- efeitos:inicio -->` e `<!-- efeitos:fim -->` do `index.html` (crie os dois dentro da composição raiz, depois da
trilha). No fim ele confere tudo. Para conferir de novo depois de mexer à mão:
```
node "<skill>/scripts/efeitos.mjs" "<projeto>" --conferir
```
Ele reprova clipe sem `data-duration` (iria até o fim do vídeo), clipe que passa do fim, arquivo que não existe e dois
clipes sobrepostos na mesma faixa. Logo depois de escrever os efeitos, o problema num áudio que não é deles (a trilha
que ainda não está na pasta, por exemplo) só vira aviso: os efeitos ficam escritos e a saída é 0; problema num dos
efeitos sai com 2 (escritos, mas precisam de ajuste).

## Mix final: ganho fixo + limitador (vídeo copiado)

O `loudnorm` cai para o modo dinâmico quando ganho + pico passaria do alvo (premaster de -20 LUFS com pico de -4 dBTP
já cai) e achata a automação da trilha (LRA 8,7 → 5,3 no filme de referência). Por isso o mix usa ganho fixo
calculado do premaster + limitador:
```
node "<skill>/scripts/master.mjs" "<projeto>/renders/<slug>_vN-som.mp4" "<projeto>/renders/<slug>_vN.mp4" --silencio <ini>-<fim>
```
- Os alvos são os do `medir.mjs` (ficam em `antes-e-depois/scripts/lib/som.mjs`): loudness entre -16 e -14 LUFS e pico
  verdadeiro de no máximo -1 dBTP. O master mira o centro, -15 LUFS (`--alvo` muda).
- Mede o premaster (`ebur128`), aplica `volume=<alvo - I>dB` + `alimiter=limit=0.79:attack=2:release=60`, mede de novo
  e ajusta uma vez se sair de ±0,3 LU. O vídeo é copiado, sem novo render.
- `--silencio` (repetível) confere que o trecho da frase da tese ficou abaixo de -60 dB no arquivo final.
- Reprova (código 2) loudness fora de alvo ± 0,3 ou fora da faixa do medir, pico acima de -1 dBTP, LRA que caiu mais
  de 1,5 LU (automação achatada), áudio e vídeo de durações diferentes e silêncio que não ficou em silêncio.
- FFmpeg do PATH, ou pelas variáveis `HYPERFRAMES_FFMPEG_PATH` e `HYPERFRAMES_FFPROBE_PATH`.

Medido no filme de referência (com o alvo antigo, -14): premaster -20,2 LUFS, LRA 8,5, pico -4,2 → final -14,1 LUFS,
LRA 8,2, pico -1,9 dBTP, silêncio da tese -91 dB.
