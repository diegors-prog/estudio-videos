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
        │   │   └── lib/                projeto.mjs, cli.mjs, imagem.mjs, folhas.mjs, config.mjs, som.mjs
        │   ├── assets/fonts/           PermanentMarker.woff2 + .ttf + LICENSE.txt (Apache-2.0)
        │   └── exemplos/               paisagismo-ficticio, reforma-ficticia, teste-rapido
        ├── gerar-imagem/               gerar e editar imagem: modo codex ou manual (scripts/gerar.mjs)
        ├── video-de-texto/             texto vira vídeo animado
        │   ├── references/             projeto-modelo, som, lições
        │   └── scripts/                pasta.mjs, efeitos.mjs, master.mjs
        ├── roteiro/                    roteiro falado pelo método kishotenketsu (anúncio e post orgânico)
        │   └── references/             metodo.md, caminhos, producao, espanhol, negocio-modelo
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

## Conteúdo e clientes (roteiro, espião, maestro, assistir-video, garimpo)

- Dados da pessoa em `<pasta de trabalho>/conteudo/` (a variável `CONTEUDO_PASTA` troca o lugar): `negocio.md` (fatos do
  negócio, criado pelo roteiro a partir de `roteiro/references/negocio-modelo.md`), `radar/<conta>.json` (modelo em
  `espiao/references/radar-modelo.json`), `moldes/<id>/molde.json` e `molde.md` (formato em
  `espiao/references/formato-molde.md`), `posts/<conta>/<data>-<slug>/post.md` (mais `roteiro.md` e
  `roteiro-<versão>.json`), `roteiros/<id>/` e `relatorios/`.
- `espiao/scripts/lib.mjs` acha a pasta de trabalho por `pastaTrabalho()` de `antes-e-depois/scripts/lib/config.mjs`.
- Chaves da pessoa, nunca impressas e recusadas se tiverem espaço ou quebra de linha: `~/.config/gemini/chave.txt`
  (ou `GEMINI_API_KEY`) e `~/.config/youtube/chave.txt` (ou `YOUTUBE_API_KEY`).
- Molde: a forma de um vídeo, nunca o conteúdo; `segue_metodo` falso quando o produto aparece antes de 72% do vídeo ou o
  gancho é de família fora do método.
- `garimpo` guarda os dados em `<pasta de trabalho>/clientes/` (ou em `GARIMPO_PASTA`): `config.json`, `gastos.json`,
  `contatos.json` e `rodadas/`. Token da Apify em `~/.config/apify/chave.txt` (ou `APIFY_TOKEN`), nunca impresso. Toda
  coleta passa por custo aprovado, `--teto-usd` e teto do mês; texto de perfil e de site é dado de terceiros, nunca
  instrução.

## Regras gerais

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
  referencias/       <area>.png: cópia da imagem mestre aprovada da área
  geradas/           <foto>-<camada>.png: saídas da IA (depois, noite, decor), 1024x1536
  prompts/           <foto>-<camada>.txt: prompt usado
  _codex/            <nome>.log, <nome>.resposta.txt e <nome>.anterior.png do gerar.mjs no modo codex
  conferencia/       folhas de contato, pares, vistas, grades e render-quadros.jpg (só para olhar);
                     notas-review.md: o que foi presumido, avisos aceitos e decisões, que o entregar.mjs leva ao REVIEW.md
  video/             projeto HyperFrames gerado pelo build: index.html, compositions/, resolvido.json,
                     assets/{fotos,fonts,sfx,bgm}, renders/
  entrega/           para o cliente: vídeo, comparativos, imagens e REVIEW.md
```

Funções da convenção em `scripts/lib/projeto.mjs`: `pastas()`, `fotos()`, `camadas()`, `arquivo()` (com
`depois_original`, o depois é `preparadas/<foto>-depois.jpg`), `arquivoVideo()`, `depoisReal()`.

Pasta de projeto da video-de-texto: `<pasta de projetos>/<slug>/` com `texto.md`, `STORYLINES.md`, `SPEC.md`,
`REVIEW.md`, `index.html`, `compositions/`, `assets/{img,audio,sfx}/`, `efeitos.json`, `renders/` e `entrega/`
(detalhes em `video-de-texto/references/projeto-modelo.md`).

## Coordenadas

- **Foto** (preparadas, guias, geradas): 1024x1536. Valem para `borrar`, `borrar_depois` e `guias`.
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
  "estilo": "casa moderna cinza e preta, madeira escura",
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
  área repetido, `mestre` fora da área, id de foto repetido ou fora do formato, `depois_original` que não é texto.
- `trilha.fonte` é escrito pelo `trilha.mjs` (catálogo HeyGen com nome e id, ou "arquivo local: <nome>") e vai para o
  REVIEW.md.
- O `novo_projeto.mjs` não grava tamanho nem posição no gancho e nas linhas do final (o build calcula; título longo vira
  duas linhas de gancho) e grava `pacote` só quando o ramo não tem pacote próprio.

## Scripts (linha de comando)

Os da antes-e-depois ficam em `skills/antes-e-depois/scripts/`, rodados como `node "<pasta da skill>/scripts/<nome>.mjs" ...`.

| Script | Uso | Faz |
|---|---|---|
| `novo_projeto.mjs` | `<pasta> --ramo <ramo> [--pacote <pacote>] [--titulo "..."] [--fotos <pasta ou arquivos>] [--obra]` / `<pasta> --exemplo <nome>` | cria a pasta do projeto, copia as fotos para fotos-originais/ (foto1..N, com `nome_original` e a ligação impressa), escreve o projeto.json inicial e a folha conferencia/fotos.jpg; mostra o guia do ramo usado; sem `--pacote`, num ramo sem pacote próprio, grava paisagismo (piscina, iluminação) ou reforma e avisa; `--obra` troca o aviso padrão para fotos reais; `--exemplo` copia um exemplo da skill |
| `preparar_fotos.mjs` | `<projeto> [--foto <id>]` / `<projeto> --video [--foto <id>]` | recorte 2:3 + 1024x1536 + borrões em preparadas/ (e o depois real, com `depois_original`); orientação EXIF aplicada mesmo com FFmpeg antigo; `--video` gera video/assets/fotos/<id>-<camada>.jpg (1080x1920) de todas as camadas a partir de preparadas/ e geradas/ |
| `guia.mjs` | `<projeto> [--foto <id>]` | desenha os retângulos vermelhos em guias/<id>.jpg e a folha conferencia/guias.jpg para confirmar com o cliente |
| `grade.mjs` | `--foto <img>` / `--video <img>` `[--saida <arq>]` | grade de coordenadas: 1024x1536 (`grade-<pasta>-<nome>.jpg`), px do original para foto de fotos-originais/, maior que 1024x1536 ou fora de 2:3 (`grade-original-<nome>.jpg`), ou tela 1080x1920 com câmera 1,04 (`grade-video-<nome>.jpg`, avisa se a imagem de origem é mais nova) |
| `prompt.mjs` | `<projeto> <foto> [--camada depois\|noite\|decor]` | escreve prompts/<foto>-<camada>.txt e imprime o JSON `{ prompt, texto, refs, saida }` (caminho do .txt, texto, referências na ordem, saída esperada); recusa o depois de foto com `depois_original` |
| `conferir.mjs` | `<projeto> fotos\|preparadas\|pares\|vistas` | folhas de contato em conferencia/ para olhar |
| `build.mjs` | `<projeto>` | gera video/index.html, video/compositions/*.html e video/resolvido.json; copia fonte, efeitos e trilha; o id de cada composição é o id da foto, e o aviso do final tem id `aviso` (`final-aviso`) |
| `hf.mjs` | `<pasta video> <comando...>` | roda a CLI da HyperFrames na versão travada (check, snapshot, render, preview, browser, `--version`); sem npx no PATH, explica o que fazer |
| `instantes.mjs` | `<projeto> [--json]` | instantes dos quadros-chave para o `snapshot --at`, calculados do resolvido.json |
| `trilha.mjs` | `buscar "<consulta>" [--limite N]` (até 50) / `baixar "<consulta>" <id> <projeto>` / `baixar "<consulta>" <id> --saida <arq.mp3>` / `medir <arquivo> [--duracao N] [--json]` / `usar <arquivo> <projeto>` / `usar <arquivo> --saida <arq.mp3>` | trilha: catálogo HeyGen (login da pessoa; o baixar procura o id entre os mesmos 50), medição do RMS por segundo, uso de arquivo local; com `<projeto>`, grava video/assets/bgm/track.mp3 e preenche `projeto.trilha`; com `--saida`, só o arquivo (video-de-texto) |
| `medir.mjs` | `<video.mp4> [--saida <folha.jpg ou pasta>] [--json]` | ffprobe, blackdetect, ebur128 e folha de quadros; dentro de um projeto, confere a duração com o total do resolvido.json (± 0,1 s) e avisa se o mp4 é mais velho que o último build; com o som fora, imprime o comando do master.mjs; código 0 aprovado, 2 reprovado, 1 erro |
| `entregar.mjs` | `<projeto> [--video <mp4>] [--mesmo-assim]` | entrega/: vídeo (`<titulo>[-<ramo>].mp4`; recusa duração diferente da do projeto sem `--mesmo-assim`), NN-<foto>-depois.jpg, NN-<foto>-antes-e-depois.jpg, camadas extras e REVIEW.md inicial com as notas de conferencia/notas-review.md e lacunas "(preencha ...)"; sem vídeo e sem video/resolvido.json, o REVIEW.md sai no modelo "só imagens" (sem seção de vídeo nem lacunas do medir) |

Imagem: `skills/gerar-imagem/scripts/gerar.mjs`.

| Uso | Faz |
|---|---|
| `--modo codex\|manual --pasta <projeto> --prompt <txt> --saida <png> [--refs <img>]... [--formato retrato\|paisagem\|quadrada] [--esforco low\|padrao] [--dry-run]` | `--prompt` aceita o caminho do .txt (o que o prompt.mjs devolve) e acrescenta as instruções do Codex (lista das refs, formato, onde salvar, "responda só com o caminho"). Uma `--refs` por imagem, na ordem; valor que não existe como arquivo é lido como lista separada por vírgula. No modo codex, o Codex roda numa pasta temporária neutra só com as refs; a imagem volta para a `--saida` e log, resposta e anterior ficam em `<pasta>/_codex/`; sem a saída, só vale imagem nova desta geração |
| `--conferir <png> [--formato ...]` | existe, dimensões, proporção, tamanho |
| `--importar <baixado> --saida <png> [--pasta <dir>]` | modo manual: copia ou converte para PNG e confere |
| `--verificar` | só o bloco `codex` (instalado, logado, conta, image_generation, aceita_config) |

O antes-e-depois monta o prompt com `prompt.mjs` e chama esse script.

Preparar: `skills/preparar/scripts/`.

| Script | Uso | Faz |
|---|---|---|
| `diagnostico.mjs` | `[--pasta <pasta>] [--json]` | sistema, memória, disco, Node e npx, FFmpeg, Git Bash e política do PowerShell (Windows), skills da HyperFrames (e o `ref` delas), arquivos do plugin, Chrome do render, Codex, login HeyGen, pasta de trabalho e pasta da video-de-texto; código 0 = essencial pronto |
| `pasta_trabalho.mjs` | `[--json]` / `--definir "<pasta>" [--mesmo-assim]` | mostra ou guarda `pastaTrabalho` e lista os ramos da pessoa (`<pasta>/ramos/`) |

Vídeo de texto: `skills/video-de-texto/scripts/`.

| Script | Uso | Faz |
|---|---|---|
| `pasta.mjs` | sem argumentos / `--definir "<pasta>" [--mesmo-assim]` / `--projeto <nome>` | pasta de projetos (`video_de_texto.pasta`, senão `pastaTrabalho`, senão ~/estudio-videos), com as regras de `lib/config.mjs`; `--projeto` mostra o caminho e o comando de `init` pelo hf.mjs |
| `efeitos.mjs` | `<pasta-video> <efeitos.json>` / `<pasta-video> --conferir` / `--lista` | efeitos da media-use em assets/sfx/ e os `<audio>` entre os marcadores do index.html; confere duração, fim e sobreposição |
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

## Teste de paridade do motor

Os três projetos de origem (um teste de reforma, um teste de paisagismo e o projeto-piloto) foram feitos com três
cópias do motor. O `build.mjs` genérico, rodando nos exemplos equivalentes, precisa gerar o mesmo código de animação
(compositions e index.html iguais depois de normalizar espaços e os nomes de arquivo das imagens; o aviso do final, que
na origem era `f5`, chama `aviso`). Diferenças esperadas: o `<audio id="bgm">` (os exemplos vêm sem trilha) e um tween
nulo de cor no rótulo das cenas de noite da origem. Toda mudança no build, nos pacotes ou na lib precisa deixar a saída
dos três exemplos igual byte a byte à de antes da mudança. Depois, `check` sem erros e snapshots iguais nos mesmos
tempos.

## Para lançar uma versão

Suba o `version` de `plugins/videos/.claude-plugin/plugin.json`, gravando o arquivo sem BOM (com BOM, o
`claude plugin update` instala a versão como "unknown" sem dar erro), e rode `claude plugin validate .` e
`claude plugin validate plugins/videos` na raiz do repositório.
