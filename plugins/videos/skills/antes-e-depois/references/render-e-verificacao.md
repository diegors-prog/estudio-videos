# Render e verificação

Check, snapshot, preview, render, medição do MP4 e envio ao celular. Nos comandos, `<pasta da skill>` é a pasta desta
skill e `<projeto>` a pasta do projeto do cliente.

## hf.mjs: a única porta para a HyperFrames

```
node "<pasta da skill>/scripts/hf.mjs" "<projeto>/video" <comando...>
```

- Roda `npx -y hyperframes@<versão>` com a pasta do vídeo como pasta de trabalho. A versão fica escrita só no hf.mjs
  (`VERSAO`, hoje 0.10.15); `HF_VERSAO=0.9.96` no ambiente testa outra sem mexer no arquivo.
- **Precedência**: as skills `hyperframes` e `hyperframes-cli` mandam rodar a CLI pelo lançador delas
  (`plugin-cli.mjs`, que pega a versão mais nova publicada) e não por "wrappers do projeto". Neste plugin, a pessoa pede
  o hf.mjs pelo nome: todo comando que essas skills escrevem como `npx hyperframes <comando>` roda como
  `node "<pasta da skill>/scripts/hf.mjs" "<projeto>/video" <comando>`, nunca pelo `plugin-cli.mjs`, por `npx hyperframes`
  direto nem por `npm run`. A versão do hf.mjs é a testada com o build e o check. A "usage note" que a skill `hyperframes`
  pede para mandar no começo é opcional: pule; se a pessoa perguntar, explique em português e deixe ela decidir.
- Na primeira vez o npx baixa a CLI (precisa de internet e leva alguns minutos), e o Chrome de render (uns 600 MB) vem
  no primeiro uso; `hf.mjs "<projeto>/video" browser ensure` adianta esse download.
- Caminhos nas opções são relativos à pasta do vídeo: `-o renders/final.mp4` grava em `<projeto>/video/renders/`, e
  `-o ../conferencia/snapshots` em `<projeto>/conferencia/snapshots/`.
- FFmpeg e FFprobe vêm do PATH (ou de `HYPERFRAMES_FFMPEG_PATH` e `HYPERFRAMES_FFPROBE_PATH`). Sem eles, check e render
  com áudio falham com `audio_source_unreadable`; a skill `preparar` confere e explica. Quando algo estranho acontecer,
  `hf.mjs "<projeto>/video" doctor` mostra Node, FFmpeg, Chrome, memória e disco.

## check

```
node "<pasta da skill>/scripts/hf.mjs" "<projeto>/video" check
```

Confere, numa sessão do navegador: erros de código, texto fora da área segura de TikTok, Reels e Shorts (em 9 instantes
do vídeo), movimento, contraste, linhas que somem antes de dar tempo de ler, quadro 0 vazio e áudio. Medido num
notebook fraco: uns 45 s no `teste-rapido` (12 s de vídeo), 53 s num projeto de 3 cenas (25 s) e uns 4 min no
projeto-piloto (59 s).

- **Passou** quando termina em "Check passed" e nenhuma seção acusa problema: "0 errors, 0 warnings" nas seções de
  contagem, "0 issues" no Layout e todos os textos aprovados no Contrast (itens de info podem ficar). O relatório fica em
  `video/.hyperframes/artifacts/checks/<id>.json`; `check --json` imprime o mesmo, com `errorCount` e `warningCount`
  por seção. `check --strict` sai com erro também quando há warning.
- Projeto sem mudança devolve o resultado guardado; `--no-cache` força rodar de novo.
- Warnings comuns: texto fora da área segura (mude `etq`, encurte o texto ou diminua até o mínimo), linha que some
  antes de ser lida (dê mais tempo: `final.dur` maior ou texto menor), quadro 0 vazio (falta `gancho`). O build avisa
  esses casos para todos os textos, em qualquer instante; o check só olha 9 instantes, e os snapshots cobrem o resto
  (`references/cenas-e-tempos.md`).
- **Windows**: depois de um check, a CLI deixa por uns 5 minutos um processo do Chrome usando a pasta do vídeo, e
  enquanto isso a pasta não pode ser apagada nem movida. Espere antes de limpar ou mudar o projeto de lugar; para um
  teste novo, use uma pasta nova em vez de apagar e recriar a mesma.

## snapshot: os quadros-chave

Os instantes saem de `video/resolvido.json`, que o build grava: `cenas[].inicio` (onde a cena começa no vídeo),
`cenas[].t` (os tempos dela), `final.inicio` e `final.aviso.t`.

| O que olhar | Instante no vídeo |
|---|---|
| gancho (é a miniatura nos apps) | 0 |
| troca de cena (faixa escura?) | `inicio` da cena + 0,15, da 2ª em diante |
| meio da revelação (emenda escondida) | `inicio + t.revela + 0,75` |
| fim da revelação (nada do revelador na tela) | `inicio + t.revela + 1,6` |
| todas as notas na tela | `inicio + t.saiNotas - 0,2` |
| noite acesa, com "+ ILUMINAÇÃO" | `inicio + t.luz + 0,6` |
| móveis no lugar, com "+ MÓVEIS" | `inicio + t.decor + 1,7` |
| final com o aviso | `final.inicio + final.aviso.t + 1` |

Para calcular a lista e tirar todos de uma vez (o `instantes.mjs` imprime a lista separada por vírgula; com
`--json`, diz o que cada instante mostra):

```
node "<pasta da skill>/scripts/instantes.mjs" "<projeto>"
node "<pasta da skill>/scripts/hf.mjs" "<projeto>/video" snapshot --at <lista> --no-end -o ../conferencia/snapshots
```

- Sai `conferencia/snapshots/frame-NN-at-<t>s.png` e a folha `contact-sheet.jpg` (`contact-sheet-N.jpg` quando são
  várias, 9 quadros por folha). Olhe as folhas primeiro e abra o quadro avulso quando precisar de detalhe. No
  projeto-piloto (59 s, 8 cenas): 34 instantes, 71 s, 4 folhas.
- Cada snapshot apaga as imagens que já estão na pasta do `-o`: aponte sempre para uma subpasta só dele
  (`conferencia/snapshots`, `conferencia/revisao`), nunca para `conferencia/` inteira. Para guardar a rodada anterior,
  tire a nova numa pasta nova (`-o ../conferencia/snapshots-2`).
- Tirar um instante de novo sem apagar os outros: `snapshot --at 12.5 --no-end --keep -o ../conferencia/snapshots`
  (grava `at-12.5s.png`, sem folha).
- Visão geral: `snapshot --review -o ../conferencia/revisao` tira o começo e o meio de cada cena, uma tira de 5 quadros
  em volta de cada troca (`review-seam-NN.jpg`) e os quadros na largura de celular (`review-phone.jpg`). Ele não acerta
  o meio da revelação: use junto com a lista acima, não no lugar dela.
- Sem `-o`, os quadros vão para `video/.hyperframes/artifacts/snapshots/<id>/`.

## preview

```
node "<pasta da skill>/scripts/hf.mjs" "<projeto>/video" preview
```

Abre o Studio da HyperFrames no navegador (porta 3002 por padrão): a pessoa assiste com som, volta e avança e vê cada
cena antes do render. Pare com `preview --stop`. Mudança feita à mão no Studio some no próximo build (ele reescreve o
index.html e as composições): leve cada mudança para o projeto.json.

## render

Qualidades: `--quality draft` (rápido, qualidade menor: para conferir), `looks` (o padrão) e `delivery` (qualidade alta:
o final). `--workers N` é o número de Chromes em paralelo, uns 256 MB cada (padrão `auto`). Sem `-o`, o arquivo sai em
`renders/<nome-da-pasta>_<data>_<hora>.mp4`; dê sempre um nome.

**Em segundo plano, com log, e conferindo pelo arquivo:**

```
node "<pasta da skill>/scripts/hf.mjs" "<projeto>/video" render --quality delivery -o renders/final.mp4 > "<projeto>/conferencia/render.log" 2>&1
```

Rode em segundo plano (no Claude Code, a opção de rodar o comando em background) e olhe a cada 1 ou 2 minutos
`tail -n 5 "<projeto>/conferencia/render.log"`. Não confie no aviso de término: ele pode não chegar, ou chegar com o
arquivo incompleto. O render acabou quando o processo terminou, o fim do log mostra o arquivo de saída e o tamanho, e o
ffprobe lê o MP4 com a duração do `total` do `resolvido.json` (diferença menor que 0,1 s):

```
ffprobe -v error -show_entries format=duration -of csv=p=0 "<projeto>/video/renders/final.mp4"
```

Dois renders ao mesmo tempo não andam: a CLI faz o segundo esperar o primeiro (parece travado, mas está na fila).

**Tempo esperado.** Medido com a CLI 0.10.15 num servidor de 4 núcleos sem placa de vídeo, em `delivery` com
`--workers 3`: o projeto-piloto (59 s, 8 cenas) levou 4 min 43 s e o `teste-rapido` (12 s), 2 min. Pouco mais de 1 min
disso é custo fixo (abrir a CLI e o Chrome), seja qual for o tamanho do vídeo; o resto fica perto de 3,5 s de render
por segundo de vídeo. O desfoque das trocas de cena força o modo de captura mais lento. Num notebook fraco, conte com
15 a 30 minutos ou mais para 60 s (estimativa, não medida). O rascunho é bem mais rápido.

**PC fraco:**
1. Rascunho primeiro (`--quality draft -o renders/rascunho.mp4`), olhe a folha de quadros dele (`medir.mjs`) e só
   então o final.
2. `"render_leve": true` no projeto.json e build: as trocas ficam sem desfoque (só deslizam) e a captura fica bem mais
   rápida.
3. `--workers 2`; se a máquina travar ou faltar memória, `--workers 1`. Com 8 GB de RAM ou menos, a CLI entra sozinha
   no modo de pouca memória (1 worker).
4. Feche os outros programas (o navegador principalmente), deixe o notebook na tomada e ventilado.
5. Para conferir uma correção num trecho só, `--start <s> --end <s>` renderiza aquele pedaço (opção da CLI 0.10.15).

**Nuvem da HeyGen, último recurso.** Só quando o render local não for viável e a pessoa concordar: o projeto inteiro,
com as fotos do cliente, sobe para a HeyGen, e o render pode gastar créditos ou exigir plano pago (o preço não é
publicado). A pessoa faz o login (`! node "<pasta da skill>/scripts/hf.mjs" . auth login`). Depois, pelo hf.mjs na
pasta do vídeo: `cloud render --dry-run` mostra o pacote sem enviar nada (limite de 200 MB) e
`cloud render --quality high -o renders/final-nuvem.mp4` envia, espera e baixa. Meça como qualquer render.

## medir.mjs

```
node "<pasta da skill>/scripts/medir.mjs" "<projeto>/video/renders/final.mp4"
```

Imprime APROVADO ou REPROVADO por critério e o `RESULTADO`; sai com código 0 (tudo aprovado), 2 (algo reprovou) ou 1
(erro). Com o MP4 dentro do projeto, a folha de 12 quadros (o primeiro é o quadro 0) vai para
`conferencia/render-quadros.jpg`. `--json` dá o mesmo em JSON; `--saida` escolhe outro lugar para a folha. Leva uns
20 a 30 s. Os alvos de som ficam em `scripts/lib/som.mjs`, os mesmos que o `master.mjs` usa.

| Critério | Por quê | Se reprovar |
|---|---|---|
| Resolução 1080x1920 | tela cheia na vertical, nos apps | renderize de novo sem `--resolution` |
| 30 quadros por segundo | as animações foram feitas em 30 fps | renderize de novo sem `--fps` |
| Vídeo H.264 | o formato que todo celular e app aceita | renderize em MP4 (o padrão) |
| Áudio AAC | idem; "sem áudio" é vídeo mudo | sem trilha e sem efeitos (falta a `media-use`) ou FFmpeg fora do PATH no render: resolva e renderize de novo |
| Duração igual à do projeto (só com o MP4 dentro de um projeto) | a duração do `total` do `resolvido.json` (± 0,1 s) prova que o MP4 é o render do último build, e não um velho ou de outro projeto | renderize de novo depois do build |
| Nenhum quadro preto | quadro preto parece defeito e, no começo, vira a miniatura | o medir dá o instante: snapshot ali, ache a causa (imagem faltando, cena que termina antes da próxima entrar), corrija e renderize de novo |
| Loudness entre -16 e -14 LUFS | o nível em que os apps normalizam | `master.mjs`, sem novo render: o medir imprime o comando (`references/som.md`) |
| Pico verdadeiro de no máximo -1 dBTP | folga contra estouro quando o app recomprime | o mesmo `master.mjs` (o limitador resolve) |

O medir também avisa quando o MP4 é mais velho que o último build (`video/index.html`). Olhe a folha de quadros antes
de entregar: o quadro 0 com o gancho, as cenas na ordem e o final legível.

## Passar o vídeo para o celular

- Pelo WhatsApp, mande como **Documento** (anexar, Documento), não como vídeo da galeria: como vídeo, o WhatsApp
  recomprime e o texto borra. Outros caminhos: Google Drive, iCloud ou AirDrop, cabo USB.
- No celular, abra, ouça com e sem fone e veja se dá para ler tudo; aí o REVIEW.md pode dizer "som ouvido".
- Para postar, use esse arquivo, não uma cópia que passou pela compressão do WhatsApp.
