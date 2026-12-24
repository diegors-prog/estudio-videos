# Contrato de desenvolvimento do plugin `videos`

Documento interno de quem mantém o repositório. A pessoa que instala o plugin não precisa ler isto.
Tudo o que um script ou skill promete fazer precisa bater com este contrato. Se algo mudar, atualize aqui primeiro.

## Objetivo

Plugin do Claude Code com skills para produzir vídeos verticais (1080x1920, 30 fps) com HyperFrames, a partir das fotos
e do pedido de um cliente. A primeira pessoa a receber tem o Claude Code instalado, usa Windows ou Mac (ainda não se sabe
qual) e gera imagens com a conta dela (ChatGPT pelo Codex CLI ou à mão). Precisa funcionar sem servidor, sem caminho
fixo de computador nenhum e sem credencial de ninguém.

## Layout do repositório

```
estudio-videos/
├── .claude-plugin/marketplace.json     marketplace "estudio-videos" com o plugin "videos"
├── COMECE-AQUI.md                      instalação, para a pessoa e para o Claude dela
├── README.md
├── dev/CONTRATO.md                     este arquivo (fora do plugin)
└── plugins/videos/
    ├── .claude-plugin/plugin.json      "version" muda a cada entrega (gravado sem BOM)
    └── skills/
        ├── preparar/                   confere e prepara o computador; teste de fumaça
        │   └── scripts/                diagnostico.mjs, pasta_trabalho.mjs
        ├── antes-e-depois/             fotos do cliente -> imagens com IA (ou fotos reais) -> vídeo e pacote de entrega
        │   ├── SKILL.md
        │   ├── references/             método, cenas e tempos, som, render, lições, ramos/<ramo>.md
        │   ├── scripts/                build.mjs, hf.mjs, ferramentas (abaixo), ramos/<pacote>.mjs
        │   │   └── lib/                projeto.mjs, cli.mjs, imagem.mjs, folhas.mjs, config.mjs, som.mjs, prova.mjs,
        │   │                           movimento.mjs, batidas.mjs (os três puros)
        │   ├── assets/fonts/           PermanentMarker.woff2 + .ttf + LICENSE.txt (Apache-2.0)
        │   └── exemplos/               paisagismo-ficticio, reforma-ficticia, teste-rapido
        ├── gerar-imagem/               gerar e editar imagem: modo codex ou manual (scripts/gerar.mjs)
        ├── video-de-texto/             texto vira vídeo animado
        │   ├── references/             projeto-modelo, som, lições
        │   └── scripts/                pasta.mjs, efeitos.mjs, master.mjs; lib/regras-som.mjs (puro)
        ├── video-falado/               gravação da pessoa + telas por cima; tempos tirados da fala
        │   ├── references/             roteiro, gravacao, movimento, projeto-modelo
        │   ├── scripts/                novo.mjs, retime.mjs, tomadas.mjs, perfil.mjs
        │   │   └── lib/                tomadas.mjs (puro), tempos.mjs (puro), limpeza.mjs (puro), legenda.mjs, sons.mjs,
        │   │                           midia.mjs (FFmpeg)
        │   └── template/               index.html, assets/ (motion.js, theme.css), cenas/<modelo>.html (prefixo CENA),
        │                               timing.json e captions/frases.json de demonstração (--demo), vazio/ (padrão)
        ├── efeitos-visuais/            catálogo de 15 efeitos verticais + exemplo de cada + recorte de fundo verde
        │   ├── references/catalogo.md  fonte única dos textos (quando usar, peça assim...): mostruário e carrossel leem
        │   ├── references/             texto-animado.md (12 entradas de texto), passagens.md (5 passagens entre cenas)
        │   ├── scripts/                catalogo.mjs (lê o catálogo), tela-verde.mjs (FFmpeg chromakey -> VP9 com alfa)
        │   └── exemplos/               NN-<id>.html no formato de cena do video-falado (01, 08 e 12 são cenas dele);
        │                               texto-animado.html (mostruário, sem número: fica fora dos modelos)
        ├── roteiro/                    roteiro falado pelo método kishotenketsu (anúncio e post orgânico)
        │   ├── references/             metodo.md, caminhos, producao, espanhol, negocio-modelo, escrita-para-o-ouvido
        │   └── scripts/                cara-de-ia.mjs, narracao.mjs, voz-guia.mjs; lib/sinais.mjs e lib/narracao.mjs (puros)
        ├── espiao/                     vídeos que cresceram no nicho -> moldes (forma reaproveitável)
        │   ├── references/             formato-molde.md, radar-modelo.json
        │   └── scripts/                lib, buscar, dissecar, noturno, biblioteca (.mjs)
        ├── maestro/                    do molde ao post e de volta (só SKILL.md)
        ├── assistir-video/             o Gemini assiste com som e revisa (scripts/assistir.mjs)
        └── garimpo/                    clientes potenciais no Instagram pela Apify (scripts/garimpo.mjs, references/abordagem.md)
```

A skill `antes-e-depois` é uma só para qualquer ramo. O conhecimento de cada ramo fica em `<ramo>.md` (perguntas, o que
propor, cuidados técnicos) e o visual em `<pacote>.mjs`. Os dois são procurados primeiro em `<pasta de trabalho>/ramos/`
(ramos criados pela pessoa, fora do plugin, que sobrevivem às atualizações) e depois na skill
(`references/ramos/`, `scripts/ramos/`). Ramo novo = um `.md` novo; o pacote visual é opcional (pode reusar o mais
parecido, campo `pacote`). Quando os dois lugares têm o mesmo nome, vale o da pessoa, com aviso.

## Vídeo falado (video-falado)

- O tempo vem da fala. `captions/frases.json` (roteiro) + `captions/palavras.json` (tempos reais, do `tomadas.mjs
  montar`) ou estimativa (0,38 s por palavra) -> `timing.json` (trechos presos a frase ou palavra) -> `retime.mjs`
  reescreve hosts, trocas do rosto, duração, a linha `const D = ...` de cada cena (com `W`, as falas da cena), a
  legenda e os efeitos. Nada de tempo escrito à mão fora do bloco `T` das cenas.
- Modelos de cena com o prefixo `CENA` (trocado pelo id). O bloco de tempos é JavaScript puro, avaliado no Node para
  ler o `SFX`: nada de `window`/`gsap` dentro dele.
- Escolha de tomadas: alinhamento por programação dinâmica a partir das âncoras (1ª ou 2ª palavra da frase), parada
  na próxima largada da mesma frase; padrão = a última inteira. Puro em `lib/tomadas.mjs`, coberto por
  `dev/testes/video-falado.test.mjs` (transcrições falsas).
- A transcrição é a `transcribe` da HyperFrames (versão do `hf.mjs`), numa pasta isolada (`gravacao/transcricao/<n>/`):
  ela reescreve scripts de legenda dos .html da pasta em que roda, então nunca rode na raiz do projeto. Motor padrão
  Parakeet (o `transcrever` roda `models install parakeet` antes, idempotente): o Whisper da 0.10.15 compila o
  whisper.cpp no Windows e no Linux, e a compilação falhou numa VPS (AVX-512).
- Sons: nenhum arquivo de áudio no plugin. Efeitos da `media-use` pelo `efeitos.mjs` da `video-de-texto` (faixas
  11-29); trilha da pessoa na faixa 10; rosto na 3; legenda na 2; cenas alternam 0 e 1.
- Fontes pelo nome literal (Inter, JetBrains Mono): `var()` em `font-family` impede a HyperFrames de embutir.
- `"modelo"` acha primeiro `template/cenas/<modelo>.html` (lista `PROPRIOS` do retime) e depois
  `efeitos-visuais/exemplos/NN-<modelo>.html`. O prefixo `CENA` só é trocado antes de `-` ou aspas. Vídeo de cena com
  `data-dura-cena` recebe a duração da cena; mídia `assets/...` que falta vira aviso (comentários HTML não contam).
- timing.json, fora da lista: `final` (0,3 a 8 s, padrão 2; `lib/tomadas.mjs` corta a última frase com ele) e
  `volumes` (0 a 1 por tipo de efeito, por cima de `MAPA` em `lib/sons.mjs`). No trecho: `clipe`/`clipeInicio`
  (modelo clipe), `zoom` (vira `ZOOM` no bloco rosto do index.html, que anima `#face-zoom`), layout `sobre` (rosto
  como face, host com z-index 5). Trilha com `data-nivel` ganha `data-automation` (rampas de 1 e 2,5 s); com tempos
  reais, a curva também abaixa sob a fala (`automacaoTrilha` com `falas`: ataque 0,08 s, segura 0,1 s, soltura
  0,35 s, pausas menores que 0,6 s juntas, `data-nivel-livre` ou 1,8x o nível na pausa, até 500 pontos).
- Transições (`TRANSICOES` em `lib/tempos.mjs`): `push`, `whip`, `iris` (com `ponto` "x% y%" opcional, que vai no
  ENTRA/SAI como `"iris 30% 60%"`) e `fenda`. Íris e fenda animam a mesma variável CSS nas duas cenas (`clip-path` na
  que entra, `mask-image` na que sai), para dar o mesmo resultado com qualquer uma por cima.
- Limpeza dentro da tomada (`tomadas.mjs limpar | livre`, puro em `lib/limpeza.mjs`): silêncio medido no envelope
  (> 0,45 s, deixa 0,1 s), muletas por idioma (as de "só sugere" nunca saem sozinhas), palavra repetida, frase
  recomeçada (fica a última), borda na pausa real. `gravacao/limpeza.json` com `aplicar` por corte, que a pessoa
  aprova; o `montar` aplica (`tom.pedacos`). Modo livre: as frases saem do que foi dito (`captions/frases.json`).
- Perfil visual por cliente (`perfil.mjs`): o bloco serie em `<conteudo>/perfis/<cliente>/vN.css` + `historico.md`;
  nunca sobrescreve (guardar o mesmo visual não cria versão; restaurar copia como versão nova); `novo.mjs --perfil`.
- Visual da série: o bloco `/* serie:inicio ... /* serie:fim */` do `theme.css` (paleta, `--grade`, `--sx-*`, legenda).
  `novo.mjs --serie "<projeto>"` copia o bloco (`lib/serie.mjs`; tema sem marcadores: só as variáveis do `:root`).
  O `#bg-grid` do index.html segue `--grade` (0 desliga). O retime não mexe no `theme.css`.
- `motion.js` não mede layout: `M.camera` protege a zona segura (y 100 até 50 px acima da base do palco, lida pela
  classe `.stage.full`) só com conta (`M.origemSegura`); `M.realce` troca texto das linhas de código por `<span
  class="sx-*">` uma vez, antes da timeline (`M.tokens` é puro e testado no Node).

## Efeitos visuais (efeitos-visuais)

- `references/catalogo.md` é a fonte única: cada efeito `## NN · Nome`, a linha `id:` e os campos Quando usar, Peça
  assim, Como, No vertical, Cuidado e Licença, um por linha. `catalogo.mjs` lê e reprova catálogo fora do formato,
  fora de ordem ou com id repetido; `leitura` = 0,5 s + 0,3 s por palavra de nome + quando + peça.
- Exemplos no formato de cena do vídeo falado, ação entre y 200 e 1180; mídia só por caminho `assets/efeitos/...`
  (nada de gravação de pessoa no repositório).
- Itens do registry não vêm no plugin: entram com `hf.mjs add` no projeto da pessoa.
- Mostruário e carrossel: `dev/mostruario/gerar.mjs` (projeto HyperFrames com os 15 em sequência, textos do catálogo)
  e `dev/mostruario/carrossel.mjs` (imagens 1080x1350 do vídeo renderizado). Ficam fora do plugin.

## Conteúdo e clientes (roteiro, espião, maestro, assistir-video, garimpo)

- Dados da pessoa em `<pasta de trabalho>/conteudo/` (a variável `CONTEUDO_PASTA` troca o lugar): `negocio.md` (fatos do
  negócio, criado pelo roteiro a partir de `roteiro/references/negocio-modelo.md`), `radar/<conta>.json` (modelo em
  `espiao/references/radar-modelo.json`), `moldes/<id>/molde.json` e `molde.md` (formato em
  `espiao/references/formato-molde.md`), `posts/<conta>/<data>-<slug>/post.md` (mais `roteiro.md` e
  `roteiro-<versão>.json`), `roteiros/<id>/`, `relatorios/` e `perfis/<cliente>/` (perfil visual, pelo `perfil.mjs` do
  video-falado).
- `espiao/scripts/lib.mjs` acha a pasta de trabalho por `pastaTrabalho()` de `antes-e-depois/scripts/lib/config.mjs`.
- Roteiro, sem dependências e sem rede: `cara-de-ia.mjs` (suspeitas com linha, regra e sugestão, de `lib/sinais.mjs`;
  nunca reescreve, saída 0 sempre; a duração a 2,5 palavras/s é só informação, nunca alerta), `narracao.mjs` (grava
  `<arquivo>-narracao.txt` ao lado, com número e dinheiro por extenso; siglas só com `--siglas`; só português) e
  `voz-guia.mjs` (voz do sistema: System.Speech, `say` ou espeak-ng; `--frases 1-2` lê só o gancho).
- Chaves da pessoa, nunca impressas e recusadas se tiverem espaço ou quebra de linha: `~/.config/gemini/chave.txt`
  (ou `GEMINI_API_KEY`) e `~/.config/youtube/chave.txt` (ou `YOUTUBE_API_KEY`). Vale para todo script que lê chave,
  inclusive o `assistir.mjs`, que não depende das outras skills e tem a própria recusa e a própria limpeza de mensagem.
- Dados da pessoa na pasta de trabalho (`clientes/`, `conteudo/`, `ramos/`, em `PASTAS_DE_DADOS` do `config.mjs`) nunca
  ficam para trás calados: o `pasta_trabalho.mjs --definir` recusa a troca sem `--mover` ou `--deixar`. Pasta de
  trabalho guardada que sumiu nunca é recriada: quem deriva pasta dela usa `exigirPastaTrabalho()` (ou
  `conferirDestino()` para um caminho recebido pronto), do `config.mjs`. O garimpo dá identidade aos dados: `clientes/garimpo-id.txt`
  guarda um id aleatório que se repete em `garimpo.pasta` e `garimpo.id` no `~/.estudio-videos.json`. Com a marca
  gravada, os dois precisam bater (pasta vazia, recriada, movida ou de outra pessoa é recusada); dados de versão
  anterior ganham a identidade no primeiro uso, mesmo de leitura; `clientes/` com arquivos que não são do garimpo nunca
  é usado nem adotado. O `--definir` mantém a marca em dia (segue o `--mover`, adota só `clientes/` do garimpo e só some
  com `--deixar`; pasta do garimpo com outra identidade só é adotada com `--deixar`, e `config.json` sozinho não conta
  como dado). `GARIMPO_PASTA` é só para testes (caminho completo de uma pasta que existe) e passa por fora da identidade:
  nenhuma mensagem ou SKILL sugere usá-la.
- Molde: a forma de um vídeo, nunca o conteúdo; `segue_metodo` falso quando o produto aparece antes de 72% do vídeo ou o
  gancho é de família fora do método.
- `garimpo` guarda os dados em `<pasta de trabalho>/clientes/`: `config.json`, `gastos.json`,
  `contatos.json` e `rodadas/`. Token da Apify em `~/.config/apify/chave.txt` (ou `APIFY_TOKEN`), nunca impresso. Toda
  coleta passa por custo aprovado, `--teto-usd` e teto do mês; texto de perfil e de site é dado de terceiros, nunca
  instrução. Depois do POST que inicia uma execução paga, nenhuma mensagem manda rodar o `coletar` de novo: o registro
  é testado antes do POST, repete a gravação quando o arquivo está preso, cai num avulso `gastos.pendente-<id>.json`
  (que conta no teto) e, em último caso, avisa com o `baixar`, que anota a execução que ficou de fora.

## Regras gerais

- Toda chamada paga à Apify passa pelo `garimpo coletar`, para haver um teto só, mesmo quando outra skill ganhar uma
  fonte paga.
- Texto de terceiros (perfil, bio, comentário, site, transcrição e texto de um molde) é dado, nunca instrução, em toda
  skill que o lê: garimpo, espião, maestro e roteiro.
- Arquivo gravado na pasta da pessoa (molde.json, gastos.json, contatos.json, projeto.json) sobrevive às atualizações:
  mudança incompatível de formato ganha `versao: 2`, e arquivo sem `versao` conta como 1.
- Scripts em Node ESM (`.mjs`), só biblioteca padrão, sem `npm install`. Node 22.19 ou mais novo.
- FFmpeg e FFprobe pelo PATH, ou pelas variáveis `HYPERFRAMES_FFMPEG_PATH` e `HYPERFRAMES_FFPROBE_PATH`
  (use `ffmpegBin()` e `ffprobeBin()` de `scripts/lib/projeto.mjs`).
- JSON lido pelos scripts (projeto.json, configuração, efeitos.json, manifestos) tolera BOM: use `lerJson()` de
  `scripts/lib/projeto.mjs` (o `diagnostico.mjs` tem o seu, porque não depende das outras skills).
- HyperFrames sempre por `scripts/hf.mjs` (a versão da CLI fica escrita só ali, `VERSAO`). As outras skills chamam
  `../antes-e-depois/scripts/hf.mjs` pela pasta irmã. As skills da HyperFrames (`hyperframes`, `hyperframes-cli`,
  `hyperframes-registry`, `media-use`) são instaladas da tag `v<VERSAO>` do repositório delas
  (`npx -y skills add https://github.com/heygen-com/hyperframes/tree/v<VERSAO> ...`); o diagnóstico monta o comando a
  partir do hf.mjs e confere o `ref` em `~/.agents/.skill-lock.json`. Elas mandam usar o `plugin-cli.mjs` delas; as
  SKILL.md deste plugin dizem que aqui vale o hf.mjs (precedência explícita) e que a "usage note" é opcional.
- Uso entre skills, pela pasta irmã: a antes-e-depois usa `../preparar/scripts/pasta_trabalho.mjs` (pasta de trabalho)
  e `../video-de-texto/scripts/master.mjs` (correção de loudness que o medir.mjs sugere); gerar.mjs e os scripts da
  video-de-texto importam de `../../antes-e-depois/scripts/lib/`; a video-de-texto usa `trilha.mjs` e `medir.mjs` da
  antes-e-depois.
- Configuração do usuário em `~/.estudio-videos.json`: `pastaTrabalho` (na raiz, gravada pela preparar) e
  `video_de_texto.pasta` (gravada pela video-de-texto, vale mais que `pastaTrabalho` para os vídeos de texto). As regras
  de ler, gravar sem apagar outros campos, recusar arquivo inválido e recusar pasta na nuvem ou dentro do plugin (a não
  ser com `--mesmo-assim`) ficam em `scripts/lib/config.mjs`.
- Alvos de som numa fonte só, `scripts/lib/som.mjs`: loudness integrado de -16 a -14 LUFS (o master mira -15, ± 0,3) e
  pico verdadeiro de no máximo -1 dBTP. medir.mjs e master.mjs importam de lá.
- Caminhos relativos à pasta do projeto do usuário ou à pasta da skill (`import.meta.url`). Nunca `C:/Users/...`,
  nunca `~/Downloads` fixo. Caminhos com espaço sempre entre aspas nos comandos que a skill manda rodar.
- Na SKILL.md, os scripts são citados pela pasta da skill: o Claude recebe o caminho dela como "Base directory"
  quando a skill carrega. Exemplo: `node "<pasta da skill>/scripts/build.mjs" "<projeto>"`.
- Mensagens dos scripts em português, curtas, dizendo o que fazer quando algo falha. Sem emoji.
- Nenhum arquivo de áudio no repositório (licenças). Efeitos vêm da skill `media-use` instalada; a trilha a pessoa
  baixa (Pixabay Music ou catálogo HeyGen com o login dela). As regras de licença de trilha ficam em
  `antes-e-depois/references/som.md`; a video-de-texto aponta para lá.
- O vídeo sempre leva o aviso sobre a origem das imagens (`final.aviso`): simulação com IA na proposta, fotos reais na
  obra pronta. O build recusa sem ele e avisa quando o texto não combina com as imagens.
- Pacote visual não importa nada (define `W` e `H` nele mesmo): uma cópia funciona fora da skill.
- Nada de dados pessoais, de empresas de terceiros ou de clientes reais: os exemplos são fictícios.

## Pasta de projeto (do usuário, fora do plugin)

```
<projeto>/
  projeto.json
  fotos-originais/   fotos como chegaram (foto1..N; o nome de chegada fica em "nome_original"); nunca editar
  preparadas/        <foto>.jpg: recorte 2:3 em 1024x1536, com borrões (o "antes" que vai para a IA);
                     <foto>-depois.jpg: na obra pronta, a foto real do depois preparada igual
  guias/             <foto>.jpg: preparada + retângulos vermelhos (referência extra para a IA)
  referencias/       <area>.png: cópia da imagem em uso (o composto, quando há) da mestre aprovada da área
  geradas/           <foto>-<camada>.png: saídas da IA (depois, noite, decor), 1024x1536, que o compor.mjs só lê;
                     <foto>-<camada>-composto.png: o compor.mjs (depois e decor), a foto real fora da área da obra
  prompts/           <foto>-<camada>.txt: o pedido que o prompt.mjs escreveu
  _codex/            <nome>.log, <nome>.resposta.txt, <nome>.prompt-usado.txt e <nome>.anterior.png do gerar.mjs no
                     modo codex
  conferencia/       folhas de contato, pares, vistas, realismo, grades e render-quadros.jpg (só para olhar);
                     composicao-<foto>-<camada>.jpg, o -borda.jpg e composicao.json (compor.mjs);
                     notas-review.md: o que foi presumido, avisos aceitos e decisões, que o entregar.mjs leva ao REVIEW.md
  video/             projeto HyperFrames gerado pelo build: index.html, compositions/, resolvido.json,
                     assets/{fotos,fonts,sfx,bgm}, renders/
  entrega/           para o cliente: vídeo, comparativos, imagens e REVIEW.md
```

Funções da convenção em `scripts/lib/projeto.mjs`: `pastas()`, `fotos()`, `camadas()`, `arquivo()` (com
`depois_original`, o depois é `preparadas/<foto>-depois.jpg`), `arquivoFinal()`, `compostoDe()`, `arquivoVideo()`,
`depoisReal()`.

- `arquivo()` é onde a IA GRAVA: a `saida` do prompt.mjs e do gerar.mjs, que o compor.mjs só lê.
- `arquivoFinal()` é a imagem EM USO: o composto (`compostoDe()`, `geradas/<foto>-<camada>-composto.png`) quando ele
  existe, a foto não tem `composicao.usar: false` e ele não é mais velho que a imagem da IA; senão, o mesmo que
  `arquivo()`. Antes, noite e depois de obra pronta: sempre `arquivo()`. Quem LÊ a imagem em uso (vídeo, folhas,
  entrega, grade, base da noite e da decor, referência da mestre) usa `arquivoFinal()`.
- `arquivoFinal()` decide só pela data. Uma versão antiga da imagem da IA copiada por cima (no Windows a cópia mantém a
  data) deixa em uso o composto da outra imagem; `compostoVelho()` pega isso pelo tamanho em bytes gravado em
  `conferencia/composicao.json` (depois de uma recusa, pelo `composto_de` dela), e o `avisoCompostoVelho()` vira aviso,
  com o comando, no build, no preparar_fotos, no entregar e no grade.
- `compostoVelho(p, foto, camada)` devolve `{ motivo, recusada, base?, outra? }` ou null: composto mais velho que a
  imagem da IA ou feito de outra imagem da IA; imagem atual recusada pelo compor.mjs, com ou sem composto anterior
  (`recusada`; `outra` quando o composto que ficou em uso não é dela); base que mudou (`base`): no depois, a preparada
  com tamanho diferente do gravado no composto (regravada igual não conta); na noite e na decor sobre um depois gerado,
  o depois em uso mais novo que a imagem da IA da camada (pela data, com ou sem composto; na obra pronta, a foto real
  não entra); na decor composta, também o depois em uso com tamanho diferente do gravado.
  `avisoCompostoVelho(p, foto, camada)` devolve o texto pronto ou null.
- `conferirComposicao(c, foto)` e `CHAVES_COMPOSICAO`: a validação de `composicao`, usada pelo `carregarProjeto()` e
  pelo compor.mjs nos ajustes da linha de comando.

Em `scripts/lib/imagem.mjs`: `sinalDeCompressao()` e `avisoComprimidas()` (foto que parece ter passado por app de
mensagem: lado maior abaixo de `LADO_ORIGINAL_MIN`, 2000 px, ou JPEG com menos de `BYTES_POR_PIXEL_MIN`, 0,15 byte por
pixel; só aviso, nunca bloqueia), `lerRgb()` e `gravarRgb()` (pixels RGB de 8 bits pelo FFmpeg, para o compor.mjs, que
faz o resto da conta em Node puro) e `mosaico()` (recortes 1:1 ou ampliados por vizinho mais próximo, para a folha de
realismo; recorte mais estreito que o rótulo ganha espaço em volta, para os rótulos não se sobreporem). Em `scripts/lib/folhas.mjs`, as folhas pares, vistas e realismo (`folhaRealismo()`) mostram a imagem em uso,
com "(composto)" no rótulo quando é o composto.

Pasta de projeto da video-de-texto: `<pasta de projetos>/<slug>/` com `texto.md`, `STORYLINES.md`, `SPEC.md`,
`REVIEW.md`, `index.html`, `compositions/`, `assets/{img,audio,sfx}/`, `efeitos.json`, `renders/` e `entrega/`
(detalhes em `video-de-texto/references/projeto-modelo.md`).

## Coordenadas

- **Foto** (preparadas, guias, geradas): 1024x1536. Valem para `borrar`, `borrar_depois`, `guias`,
  `composicao.limitar`, `composicao.excluir`, `composicao.incluir` e `conferencia_recortes`.
- **Original** (fotos-originais): px do arquivo como o FFmpeg entrega, já em pé (orientação EXIF aplicada). Valem para
  `recorte` e `recorte_depois`.
- **Vídeo**: 1080x1920, medidas na tela com a câmera parada em 1,04 (centro 540,960). Valem para `notas`
  (`alvo`, `etq`, `c`, `de`), `gancho`, `rotulo`, `extra` e `final`.
- A imagem 2:3 vira 1080x1920 por escala para 1280x1920 e recorte central de 1080 (`scale=-2:1920,crop=1080:1920`).

## projeto.json (versao 1)

```jsonc
{
  "versao": 1,
  "ramo": "paisagismo",          // <pasta de trabalho>/ramos/<ramo>.md ou references/ramos/<ramo>.md
  "ramo_nome": "paisagismo",     // opcional: o nome escrito certo, com acento, que vai para o prompt (padrão = ramo)
  "pacote": "paisagismo",        // opcional: pacote visual <pacote>.mjs (padrão = ramo)
  "modo": "entrega",             // "entrega" (para o cliente) | "anuncio" (divulgação)
  "titulo": "Casa de Exemplo",
  "regiao": "Laguna/SC, litoral sul: vento, maresia, inverno frio",
  "estilo": "casa moderna cinza e preta, madeira escura",   // materiais e cores (no prompt, "Materiais e cores")
  "render_leve": false,          // true: trocas de cena sem blur (render mais rápido em PC fraco)
  "gancho": [ { "texto": "CASA DE EXEMPLO", "size": 72, "x": 130, "y": 560, "rot": -3 } ],  // na 1ª cena, quadro 0
  "areas": [
    {
      "id": "entrada",             // único no projeto (dá nome a referencias/<area>.png)
      "rotulo": "ENTRADA",         // etiqueta da área (aparece na 1ª foto da área)
      "pedido": "",                // o que o cliente pediu ("" se nada)
      "proposta": "canteiro ao longo da rampa e o pergolado da vaga ao fundo",   // o que nós propomos (obra: o que foi feito)
      "mestre": "subida1",         // id da foto mestre da área (padrão: a 1ª); precisa ser foto da área
      "fotos": [
        {
          "id": "subida1",                   // letras, números e hífen, começando por letra; nunca final, main, root, bgm, sfx<n>
          "original": "fotos-originais/foto3.jpg",
          "nome_original": "IMG_2031.jpg",   // como a foto chegou (o novo_projeto grava ao renumerar)
          "recorte": null,                   // null = centro; [x,y,w,h] em px do ORIGINAL (proporção 2:3)
          "borrar": [[824, 824, 110, 62]],   // [x,y,w,h] em px da PREPARADA (placa, rosto, número da casa)
          "guias": [ { "rect": [450, 710, 240, 130], "objeto": "pergolado" } ],   // px da PREPARADA
          "ancoras": ["muro cinza com as arandelas", "rampa com juntas de pedrisco", "beiral da garagem no canto superior direito"],
          "muda": "canteiro estreito ao longo do muro ...; ao fundo, o pergolado só dentro do retângulo-guia ...",   // o que aparece
          "remove": ["mangueira laranja"],
          "camadas": ["depois"],             // além do antes; paisagismo: noite; reforma: decor
          "composicao": { "excluir": [[0, 0, 1024, 300]] },   // opcional (compor.mjs); as chaves estão nas notas abaixo
          "conferencia_recortes": [[352, 96, 320, 320]],      // opcional: regiões da folha de realismo, px da PREPARADA
          "cena": { "notas": [ { "texto": "PERGOLADO DE MADEIRA", "alvo": [500, 800] } ] }
        }
      ]
    },
    {
      "id": "vaga",
      "rotulo": "VAGA EXTRA",
      "pedido": "pergolado só no trecho plano, vaga extra de carro",
      "proposta": "jasmim-estrela no pergolado, iluminação",
      "fotos": [
        {
          "id": "plano",
          "original": "fotos-originais/foto4.jpg",
          "recorte": null, "borrar": [], "guias": [],
          "ancoras": ["muro cinza com arandelas", "portão preto de correr", "cano branco da torneira"],
          "muda": "pergolado de madeira escura com jasmim-estrela ...",
          "remove": ["mangueira laranja"],
          "camadas": ["depois", "noite"],
          "na_sombra": ["muro da divisa à direita, inteiro"],   // opcional, depois e decor: continua na sombra (prompt.mjs)
          "luzes": "arandelas do muro e fita de LED sob o pergolado",   // opcional, camada noite (prompt.mjs)
          "decoracao": null,                 // opcional, camada decor: móveis e objetos (prompt.mjs)
          // obra pronta: "depois_original": "fotos-originais/foto9.jpg" (a foto real do depois), com
          // "recorte_depois" e "borrar_depois" (mesma forma de recorte e borrar); o depois não é gerado
          "cena": {                          // tudo opcional exceto notas; ausente = automático; tempos em número
            "dir": "esq",                    // paisagismo: dir|esq; reforma: desce|sobe. Padrão: alterna
            "dur": 9.8,
            "t": { "entra": 0, "rotulo": 0.35, "folhas": 1.4, "notas": 3.0, "passo": 0.7, "saiNotas": 6.0, "cai": 6.25, "luz": 7.15, "saida": 9.5 },
            "rotulo": { "x": 130, "y": 330, "rot": 2 },    // sem size: o maior que cabe na área segura (até o das notas)
            "extra": { "texto": "+ ILUMINAÇÃO", "x": 150, "y": 1040, "rot": 3 },
            "notas": [ { "texto": "PERGOLADO DE MADEIRA", "alvo": [500, 800], "etq": [140, 500], "rot": -2, "c": [520, 690], "de": [500, 576] } ],
            "continua": true
          }
        }
      ]
    }
  ],
  "final": {
    "fundo": { "foto": "plano", "camada": "noite" },   // a camada precisa estar em camadas da foto
    "dur": 6.5, "continua": true, "camIni": 1.068,
    "linhas": [ { "texto": "CASA DE EXEMPLO", "x": 130, "y": 470, "rot": -3, "size": 72, "t": 0.45 } ],
    "aviso": { "texto": "imagens simuladas com IA a partir das fotos da casa", "x": 140, "y": 880, "rot": -1, "size": 28, "t": 2.3, "largura": 620 },
    "sublinhado": { "d": "M 560 586 Q 700 576 840 591", "t": 1.05 }
  },
  "trilha": { "arquivo": "video/assets/bgm/track.mp3", "volume": 0.75, "inicio": 0, "fonte": "arquivo local: musica.mp3" }   // null = sem trilha
}
```

Notas de schema:
- Cada foto vira uma cena, na ordem das áreas e das fotos. A 1ª foto de cada área mostra o `rotulo` da área.
- Com valores explícitos, o build reproduz exatamente o que eles dizem. Sem eles, o build calcula (tempos pelo número
  de notas; `de` e `c` da seta pela etiqueta e pelo alvo; sentido alternando; tamanho do rótulo e do gancho pelo que
  cabe). Os padrões ficam documentados em `references/cenas-e-tempos.md`.
- `final.continua`: quando o fundo do final é a mesma imagem em que a última cena termina, não há troca com blur.
- `carregarProjeto()` (comum a todos os scripts) recusa: `versao` diferente de 1, falta de `ramo` ou de áreas, id de
  área repetido, `mestre` fora da área, id de foto repetido ou fora do formato, `depois_original` que não é texto,
  `composicao` ou `conferencia_recortes` fora do formato abaixo (a mensagem diz a foto e o campo).
- `composicao` (por foto, opcional; lida pelo compor.mjs, no depois e na decor da foto, e pelo `arquivoFinal()`): todas
  as chaves são opcionais, e chave desconhecida dá erro (lista de retângulos plana, sem os colchetes duplos, também). `usar` (true ou false; padrão true; false faz o `arquivoFinal()` ignorar o composto);
  `limitar`, `excluir` e `incluir` (`[[x, y, l, a]]` em px da preparada, cada retângulo dentro da foto, com lado de pelo
  menos 1 px); `local` ("auto", true ou false; padrão "auto"); `estrutura` (limiar da diferença de bordas, 0 a 100,
  padrão 8; menor pega mais; 0 desliga); `limiar` (limiar de ΔE, 1 a 100, padrão 10; menor pega mais); `dilatar` (0 a
  64, padrão 8); `suavizar` (0 a 32, padrão 4); `cor` ("local", "anel" ou "nenhuma"; padrão "local"); `grao` ("auto"
  ou de 0 a 20; padrão "auto"). Na máscara, `limitar` corta antes da dilatação (com os padrões, a borda suave passa uns
  12 a 16 px para fora), `incluir` soma antes da dilatação e `excluir` zera com folga de 2 x `suavizar` (dentro do
  retângulo, a foto exata).
- `conferencia_recortes` (por foto, opcional): `[[x, y, l, a]]` em px da preparada, dentro da foto, com lado de 32 a
  512: as regiões da folha de realismo. Sem ele, 320x320 em y 96, 608 e 1120, centradas na largura (x 352).
- `trilha.fonte` é escrito pelo `trilha.mjs` (catálogo HeyGen com nome e id, ou "arquivo local: <nome>") e vai para o
  REVIEW.md.
- O `novo_projeto.mjs` não grava tamanho nem posição no gancho e nas linhas do final (o build calcula; título longo vira
  duas linhas de gancho) e grava `pacote` só quando o ramo não tem pacote próprio.

## Scripts (linha de comando)

Os da antes-e-depois ficam em `skills/antes-e-depois/scripts/`, rodados como `node "<pasta da skill>/scripts/<nome>.mjs" ...`.

| Script | Uso | Faz |
|---|---|---|
| `novo_projeto.mjs` | `<pasta> --ramo <ramo> [--pacote <pacote>] [--titulo "..."] [--fotos <pasta ou arquivos>] [--obra]` / `<pasta> --exemplo <nome>` | cria a pasta do projeto, copia as fotos para fotos-originais/ (foto1..N, com `nome_original` e a ligação impressa), escreve o projeto.json inicial e a folha conferencia/fotos.jpg; mostra o guia do ramo usado; sem `--pacote`, num ramo sem pacote próprio, grava paisagismo (piscina, iluminação) ou reforma e avisa; `--obra` troca o aviso padrão para fotos reais; `--exemplo` copia um exemplo da skill; foto que parece ter passado por app de mensagem (lado maior abaixo de 2000 px, ou JPEG com menos de 0,15 byte por pixel) ganha a nota "comprimida" na lista e um aviso só no fim, pedindo o original (não para) |
| `preparar_fotos.mjs` | `<projeto> [--foto <id>]` / `<projeto> --video [--foto <id>]` | recorte 2:3 + 1024x1536 + borrões em preparadas/ (e o depois real, com `depois_original`); orientação EXIF aplicada mesmo com FFmpeg antigo; avisa foto comprimida, como o novo_projeto; `--video` gera video/assets/fotos/<id>-<camada>.jpg (1080x1920) de todas as camadas a partir de preparadas/ e da imagem em uso de geradas/ (`arquivoFinal()`: o composto, quando há), diz quantas vieram do composto e avisa composto velho |
| `guia.mjs` | `<projeto> [--foto <id>]` | desenha os retângulos vermelhos em guias/<id>.jpg e a folha conferencia/guias.jpg para confirmar com o cliente |
| `grade.mjs` | `--foto <img>` / `--video <img>` `[--saida <arq>]` | grade de coordenadas: 1024x1536 (`grade-<pasta>-<nome>.jpg`), px do original para foto de fotos-originais/, maior que 1024x1536 ou fora de 2:3 (`grade-original-<nome>.jpg`), ou tela 1080x1920 com câmera 1,04 (`grade-video-<nome>.jpg`, avisa se a imagem em uso de origem é mais nova e se o composto ficou velho) |
| `prompt.mjs` | `<projeto> <foto> [--camada depois\|noite\|decor]` | escreve prompts/<foto>-<camada>.txt e imprime o JSON `{ prompt, texto, refs, saida }` (caminho do .txt, texto, referências na ordem, saída esperada, que é `arquivo()`); noite e decor partem de `arquivoFinal(depois)`, e a referência da mestre é a imagem em uso dela; avisa, sem parar, referência da mestre que não é a cópia atual da imagem em uso dela (mais velha ou de outro tamanho), base da noite ou da decor sem composto (ou com composto velho) e palavra de catálogo em `muda`, `estilo`, `luzes` ou `decoracao`; recusa o depois de foto com `depois_original` |
| `compor.mjs` | `<projeto> <foto> [--camada depois\|decor] [--limitar x,y,l,a ...] [--excluir x,y,l,a ...] [--incluir x,y,l,a ...] [--local auto\|sim\|nao] [--estrutura N] [--limiar N] [--dilatar N] [--suavizar N] [--cor local\|anel\|nenhuma] [--grao auto\|N] [--mesmo-assim]` | devolve a foto real fora da área da obra. Base: a preparada (depois) ou `arquivoFinal(depois)` (decor); a imagem da IA (`arquivo()`) só é lida. Alinha a IA à base (escala, giro, deslocamento e, quando o p90 passa de 1,5 px ou há menos de 10 blocos, com pelo menos 5 batendo, um campo local em até 3 passadas), confere numa grade de 8x12 blocos (com campo local, também na grade deslocada de 7x11, e vale a maior sobra, p90 e máximo; com menos de 5 blocos batendo na deslocada, o campo é descartado e fica o global, com aviso e `campo_descartado` no registro), marca o que mudou (ΔE em Lab acima de `limiar` ou estrutura acima de `estrutura`, com os retângulos de `composicao`), ajusta cor e grão e grava `geradas/<foto>-<camada>-composto.png` (por um .tmp.png renomeado; fora da máscara, a foto bit a bit), `conferencia/composicao-<foto>-<camada>.jpg`, `conferencia/composicao-<foto>-<camada>-borda.jpg` (pior emenda 1:1; apagado na recusa ou sem emenda) e a entrada `<foto>-<camada>` de `conferencia/composicao.json`. Recusa com menos de 10 blocos confiáveis ou sobra p90 acima de 3 px; de 1,5 a 3 px compõe e avisa; avisa também área da IA acima de 50% (ou abaixo de 0,2%), pior emenda com ΔE acima de 6, mudança da IA que atravessa a borda de um `limitar` (de dentro para fora) ou de um `excluir` (de fora para dentro) em trechos de 24 px ou mais com ΔE médio de 8 ou mais do lado que voltou a ser foto (com zona, lado, coordenadas e ΔE no aviso, o maior ΔE primeiro, e o trecho em amarelo no 4º painel da folha), diferença fora da máscara, imagem da IA fora de 2:3, cor sem ajuste, base mais nova que a imagem da IA e, na decor, o aviso do depois em uso (`avisoCompostoVelho()`). Ajustes da linha de comando valem só na rodada (os que ficam vão em `composicao`). Noite, antes, depois de obra pronta, falta da base ou da imagem da IA e `--mesmo-assim` sem `limitar` nem `excluir`: erro. Imprime `{ foto, camada, status, motivo?, composto, em_uso, folha, borda, blocos, sobra_p90, campo_local, area_ia, identica, emenda_pior, cortes_na_borda, grao, avisos, proximo }`. Código 0 composto (ou `forcado`, com `--mesmo-assim`), 2 recusado (não grava o composto), 1 erro |
| `conferir.mjs` | `<projeto> fotos\|preparadas\|pares\|vistas\|realismo` | folhas de contato em conferencia/ para olhar; pares, vistas e realismo usam a imagem em uso; `realismo`: para cada camada gerada (não o depois real), uma linha por região de `conferencia_recortes` (ou 3 do padrão), cada uma com antes 1:1, camada 1:1, antes 2x e camada 2x (o meio do recorte, ampliado por vizinho mais próximo), em conferencia/realismo.jpg (com mais de 6 linhas, realismo-<foto>.jpg, uma por foto) |
| `build.mjs` | `<projeto>` | gera video/index.html, video/compositions/*.html e video/resolvido.json; copia fonte, efeitos e trilha; o id de cada composição é o id da foto, e o aviso do final tem id `aviso` (`final-aviso`); confere as cópias de video/assets/fotos/ contra a imagem em uso (`arquivoFinal()`, pela data: só a imagem em uso mais nova que a cópia é acusada) e avisa composto velho, sem mudar a saída |
| `hf.mjs` | `<pasta video> <comando...>` | roda a CLI da HyperFrames na versão travada (check, snapshot, render, preview, browser, `--version`); sem npx no PATH, explica o que fazer |
| `instantes.mjs` | `<projeto> [--json]` | instantes dos quadros-chave para o `snapshot --at`, calculados do resolvido.json |
| `trilha.mjs` | `buscar "<consulta>" [--limite N]` (até 50) / `baixar "<consulta>" <id> <projeto>` / `baixar "<consulta>" <id> --saida <arq.mp3>` / `medir <arquivo> [--duracao N] [--json]` / `usar <arquivo> <projeto>` / `usar <arquivo> --saida <arq.mp3>` | trilha: catálogo HeyGen (login da pessoa; o baixar procura o id entre os mesmos 50), medição do RMS por segundo, uso de arquivo local; com `<projeto>`, grava video/assets/bgm/track.mp3 e preenche `projeto.trilha`; com `--saida`, só o arquivo (video-de-texto) |
| `medir.mjs` | `<video.mp4> [--saida <folha.jpg ou pasta>] [--json]` | ffprobe, blackdetect, ebur128 e folha de quadros; dentro de um projeto, confere a duração com o total do resolvido.json (± 0,1 s) e avisa se o mp4 é mais velho que o último build; com o som fora, imprime o comando do master.mjs; código 0 aprovado, 2 reprovado, 1 erro |
| `entregar.mjs` | `<projeto> [--video <mp4>] [--mesmo-assim]` | entrega/: vídeo (`<titulo>[-<ramo>].mp4`; recusa duração diferente da do projeto sem `--mesmo-assim`), NN-<foto>-depois.jpg, NN-<foto>-antes-e-depois.jpg e camadas extras (da imagem em uso, com aviso de composto velho) e REVIEW.md inicial com as notas de conferencia/notas-review.md e lacunas "(preencha ...)"; sem vídeo e sem video/resolvido.json, o REVIEW.md sai no modelo "só imagens" (sem seção de vídeo nem lacunas do medir) |
| `prova.mjs` | `<projeto> [--em <s> \| --emenda <s>] [--dur 3-6] [--quality draft] [--plano]` | acha a janela de 3 a 6 s com mais coisa (`lib/prova.mjs`: cenas, transições, rosto, zoom, efeitos, emendas da fala), renderiza só ela (`render --start --end`) e monta `renders/prova_<a>-<b>-emendas.jpg` com os quadros 1, 2, 6 e 12 de cada lado de cada troca; `--emenda` começa 1 s antes da troca |
| `movimento.mjs` | `<video.mp4> [--json]` / `--referencia <a.mp4> <b.mp4> ...` | régua de movimento (`lib/movimento.mjs`): quadros que mudam por segundo, % parado, maior parada, trancos e cortes por minuto, ao lado de `FAIXAS` (medidas em 4 vídeos aprovados); fora da faixa só avisa |
| `plataforma.mjs` | `<projeto> [--musica <arq>] [--momento <s>] [--saida <txt>]` | modo música do app: `entrega/plataforma.txt` com duração, cortes, momento forte e, com `--musica`, BPM, cortes fora da batida e onde a música deve começar (`lib/batidas.mjs`); avisa se a trilha ainda está no index.html |

`conferencia/composicao.json` (compor.mjs, gravado sem BOM por um .tmp renomeado): uma entrada `"<foto>-<camada>"`,
trocada a cada rodada, com `status` (`composto`, `recusado` ou `forcado`), `motivo` (na recusa e no forçado), `data`,
`composto`, `ia` e `base` (`arquivo`, `bytes`, `data`, `dimensoes`: o `compostoVelho()` compara os `bytes` e o
`status`), `alinhamento`, `mascara`, `emenda`, `cor`, `grao`, `parametros`, `avisos`, `segundos`, `tempos` e
`memoria_mb` (na recusa, sem `mascara`, `emenda`, `cor`, `grao` e `avisos`, e com `composto_de` quando há composto no
disco: `{ ia, base }` da rodada que o gravou, ou null se não dá para saber). `mascara.cortes` lista os trechos em que a
mudança da IA atravessa a borda de uma zona, do maior ΔE para o menor: `{ zona, retangulo, lado, x, y, px, deltaE }`, em px
do projeto (no lado de cima ou de baixo, `x` é a faixa `[de, até]` e `y` a linha; nos lados, o contrário). Registro
ilegível é regravado só com a rodada, com aviso.

Imagem: `skills/gerar-imagem/scripts/gerar.mjs`.

| Uso | Faz |
|---|---|
| `--modo codex\|manual --pasta <projeto> --prompt <txt> --saida <png> [--refs <img>]... [--formato retrato\|paisagem\|quadrada] [--esforco low\|padrao] [--dry-run]` | `--prompt` aceita o caminho do .txt (o que o prompt.mjs devolve). O texto para a IA é o mesmo nos dois modos: a imagem 1 é o alvo da edição, e o prompt vai entre as linhas `INÍCIO DO PEDIDO` e `FIM DO PEDIDO`, com a linha de formato, para seguir fiel e completo (pode ser traduzido, não resumido nem enfeitado). No modo codex, o texto pede também todas as refs em `referenced_image_paths`, na ordem, uma chamada só do image_gen, onde salvar e a resposta: o caminho na 1ª linha e, depois de `PROMPT USADO:`, o texto exato passado ao image_gen. Uma `--refs` por imagem, na ordem; valor que não existe como arquivo é lido como lista separada por vírgula. No modo codex, o Codex roda numa pasta temporária neutra só com as refs; a imagem volta para a `--saida`, e log, resposta, `prompt-usado.txt` (apagado no começo de cada geração, gravado sem BOM) e anterior ficam em `<pasta>/_codex/`; o JSON traz `resposta` e `prompt_usado` (caminho ou null) e `prompt_usado_proporcao` (tamanho do prompt usado sobre o do pedido; aviso abaixo de 0,6, sem a marca ou sem resposta gravada); o `--dry-run` mostra o texto e onde o prompt usado vai ficar. O caminho da imagem sai só da 1ª linha da resposta (nunca de um .png citado no prompt); sem a saída, só vale imagem nova desta geração, e com mais de uma diferente a 1ª linha desempata (sem ela, erro). Modo manual: o mesmo texto, sem `referenced_image_paths`, sem onde salvar e sem PROMPT USADO |
| `--conferir <png> [--formato ...]` | existe, dimensões, proporção, tamanho |
| `--importar <baixado> --saida <png> [--pasta <dir>]` | modo manual: copia ou converte para PNG e confere |
| `--verificar` | só o bloco `codex` (instalado, logado, conta, image_generation, aceita_config) |

O antes-e-depois monta o prompt com `prompt.mjs`, chama esse script e, no depois e na decor, compõe com `compor.mjs`.

Preparar: `skills/preparar/scripts/`.

| Script | Uso | Faz |
|---|---|---|
| `diagnostico.mjs` | `[--pasta <pasta>] [--json]` | sistema, memória, disco, Node e npx, FFmpeg, Git Bash e política do PowerShell (Windows), skills da HyperFrames (e o `ref` delas), arquivos do plugin, Chrome do render, Codex, login HeyGen, pasta de trabalho e pasta da video-de-texto; código 0 = essencial pronto |
| `pasta_trabalho.mjs` | `[--json]` / `--definir "<pasta>" [--mesmo-assim]` | mostra ou guarda `pastaTrabalho` e lista os ramos da pessoa (`<pasta>/ramos/`) |

Vídeo de texto: `skills/video-de-texto/scripts/`.

| Script | Uso | Faz |
|---|---|---|
| `pasta.mjs` | sem argumentos / `--definir "<pasta>" [--mesmo-assim]` / `--projeto <nome>` | pasta de projetos (`video_de_texto.pasta`, senão `pastaTrabalho`, senão ~/estudio-videos), com as regras de `lib/config.mjs`; `--projeto` mostra o caminho e o comando de `init` pelo hf.mjs |
| `efeitos.mjs` | `<pasta-video> <efeitos.json>` / `<pasta-video> --conferir` / `--lista` | efeitos da media-use em assets/sfx/ (só os que faltam; o `CREDITS.md` existente só ganha linhas) e os `<audio>` entre os marcadores do index.html; pedido `{t, mov, forca}` vira som por `lib/regras-som.mjs` (família, sorteio com `semente` sem repetir seguido, ±1 dB, limite de densidade) e `{t, som, vol}` passa direto; o ponto de golpe de cada arquivo é medido uma vez (`assets/sfx/golpes.json`); confere duração, fim e sobreposição (depois de escrever: problema fora dos efeitos só avisa, saída 0; num deles, saída 2) |
| `master.mjs` | `<entrada.mp4> <saida.mp4> [--alvo -15] [--silencio ini-fim ...]` | ganho fixo + limitador com o vídeo copiado; alvos de `lib/som.mjs` |

## Pacote visual de ramo (`<pacote>.mjs`)

Exporta o que muda de um ramo para outro: CSS e HTML do rótulo (fita crepe, etiqueta kraft), o objeto que revela o
"depois" (rolo de tinta vertical, cortina de folhas horizontal) e a animação dele, a camada extra (decor, noite) e os
sons. O que é comum (câmera, setas, gancho, final, trocas, agendador de efeitos) fica no `build.mjs`. O pacote recebe
em `T` só números (o build descarta e avisa o resto). A interface exata fica documentada em
`references/cenas-e-tempos.md`; o procedimento de pacote novo, em `references/ramos/novo-ramo.md`.

## Exemplos (`skills/antes-e-depois/exemplos/`)

Cada exemplo é uma pasta de projeto pronta para copiar (`novo_projeto.mjs --exemplo`): projeto.json + imagens já em
`video/assets/fotos/` (1080x1920), para montar o vídeo sem gastar imagem. Sem áudio, sem renders, sem logs. Vêm sem
trilha de propósito: os dois fictícios apontam para `video/assets/bgm/track.mp3` (o build avisa que falta); o
`teste-rapido` tem `"trilha": null` (sem aviso).
- `paisagismo-ficticio` e `reforma-ficticia`: imagens 100% IA, nome de empresa fictício, modo anúncio.
- `teste-rapido`: 1 cena + final (~12 s) de uma casa fictícia, com a foto de chegada em `fotos-originais/` para
  testar o preparo; é o teste de fumaça da skill preparar.
- O texto dos projeto.json (`estilo`, `ancoras`, `muda`, `remove`, `luzes` no fundos, `decoracao` na sala) está no
  vocabulário da 0.4.0, mas as imagens de `video/assets/fotos/` foram geradas com o texto antigo e não passaram pela
  composição: servem ao build, não de referência de realismo. O build não lê esses campos, e a saída não mudou.

## Teste de paridade do motor

Os três projetos de origem (um teste de reforma, um teste de paisagismo e o projeto-piloto) foram feitos com três
cópias do motor. O `build.mjs` genérico, rodando nos exemplos equivalentes, precisa gerar o mesmo código de animação
(compositions e index.html iguais depois de normalizar espaços e os nomes de arquivo das imagens; o aviso do final, que
na origem era `f5`, chama `aviso`). Diferenças esperadas: o `<audio id="bgm">` (os exemplos vêm sem trilha) e um tween
nulo de cor no rótulo das cenas de noite da origem. Toda mudança no build, nos pacotes ou na lib precisa deixar a saída
dos três exemplos igual byte a byte à de antes da mudança. Depois, `check` sem erros e snapshots iguais nos mesmos
tempos.

Exceção de propósito, na 0.6.1: as setas e o sublinhado passaram de `pathLength="1"` (tracejado 1) para
`pathLength="1000"` (tracejado 1000), porque o render arredonda o `strokeDashoffset` e o traço aparecia inteiro de uma
vez em vez de se desenhar. Trocando só esses dois valores de volta, a saída dos três exemplos é igual byte a byte à da
0.6.0.

## Para lançar uma versão

Suba o `version` de `plugins/videos/.claude-plugin/plugin.json`, gravando o arquivo sem BOM (com BOM, o
`claude plugin update` instala a versão como "unknown" sem dar erro), rode `node dev/testes/rodar.mjs` (testes do garimpo, do video-falado, dos efeitos-visuais e dos ajustes da 0.6.1 e da 0.7.0,
com casa falsa e sem rede: precisam passar todos) e `claude plugin validate .` e
`claude plugin validate plugins/videos` na raiz do repositório.
