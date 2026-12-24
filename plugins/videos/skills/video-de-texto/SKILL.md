---
name: video-de-texto
description: Transforma um texto da pessoa (post, artigo, roteiro ou ideia) num vídeo animado vertical de até 60 s, com trilha e efeitos, feito com HyperFrames. Use quando ela mandar um texto e pedir um vídeo dele ("do jeito que achar melhor"), antes da skill hyperframes, que esta skill usa por baixo. Fotos de cliente com antes e depois é com a skill antes-e-depois.
---

# Vídeo animado a partir de um texto

Um texto vira um **filme novo**: imagem, movimento e som contam a tese do texto. O filme é criativo e próprio de cada
texto, nunca um molde repetido. Antes de montar, leia a skill `hyperframes` instalada: a SKILL.md (contrato) e
`references/story.md`, `references/spec.md`, `references/review.md` e `references/types/vertical.md`. Onde ela e esta
skill divergirem sobre como rodar a CLI, vale esta (seção Ferramentas).

Nesta skill, `<skill>` é a pasta desta skill (o "Base directory" que aparece quando ela carrega) e `<projeto>` é a
pasta do projeto HyperFrames do vídeo. Caminhos com espaço sempre entre aspas.

## Ferramentas

- **HyperFrames** sempre pela skill irmã, que trava a versão da CLI:
  `node "<skill>/../antes-e-depois/scripts/hf.mjs" "<projeto>" <comando>`
  (ex.: `check --json`, `snapshot --review`, `preview`, `render ...`). Na primeira vez o npx baixa a CLI (pode levar
  alguns minutos). As skills `hyperframes` e `hyperframes-cli` mandam rodar a CLI pelo lançador delas
  (`plugin-cli.mjs`) e não por "wrappers": neste plugin a pessoa pede o hf.mjs pelo nome. Todo `npx hyperframes
  <comando>` que elas escrevem roda pelo hf.mjs, nunca pelo `plugin-cli.mjs`, por `npx hyperframes` direto nem por
  `npm run` (nem os do `CLAUDE.md` e do `AGENTS.md` que o init cria no projeto). A "usage note" que a skill
  `hyperframes` pede para mandar no começo é opcional: pule; se a pessoa perguntar, explique em português e deixe ela
  decidir. Da skill `media-use`, use os efeitos (pelo `efeitos.mjs`) e o catálogo de música (pelo `trilha.mjs`);
  imagem, só pela skill `gerar-imagem`.
- **Pasta de projetos:** `node "<skill>/scripts/pasta.mjs"` (veja o passo 0).
- **Efeitos e mix:** `scripts/efeitos.mjs` e `scripts/master.mjs` (`references/som.md`).
- **Trilha:** `node "<skill>/../antes-e-depois/scripts/trilha.mjs"` (`references/som.md`).
- **Imagem:** a skill irmã `gerar-imagem` (siga a SKILL.md dela).
- **Conferência do MP4:** `node "<skill>/../antes-e-depois/scripts/medir.mjs" "<arquivo.mp4>"`; prova do trecho difícil
  e régua de movimento: `prova.mjs` e `movimento.mjs`, na mesma pasta (passo 7).

Precisa de Node.js 22.19 ou mais novo, FFmpeg (PATH, ou `HYPERFRAMES_FFMPEG_PATH`/`HYPERFRAMES_FFPROBE_PATH`) e das
skills `hyperframes` e `media-use` instaladas. Se algo faltar, a skill `preparar` confere e explica como instalar.

## Referências desta skill

- `references/projeto-modelo.md`: pastas do projeto, forma de um filme já revisado, campos do SPEC, esqueleto do
  index.html e de uma cena, padrões de código e o que vai no REVIEW.md.
- `references/licoes.md`: o que os revisores já pegaram. Entra na linha BANNED do SPEC.
- `references/som.md`: trilha, efeitos e mix final.

## Passos

0. **Pasta de projetos.** Rode `node "<skill>/scripts/pasta.mjs"`. Se a origem for "padrão (nada guardado ainda)",
   pergunte uma vez onde guardar os projetos, sugerindo a pasta que ele mostrou (fora do OneDrive ou iCloud), e
   guarde com `node "<skill>/scripts/pasta.mjs" --definir "<pasta>"`. Se já houver pasta guardada (por esta skill ou
   pela skill `preparar`), use e só diga onde o projeto vai ficar.
   *Concluído quando* a pasta de projetos está definida.

1. **Fatos e tese.** O texto é a fonte única. Anote: a tese em uma frase, a frase de virada, números e horários, os
   exemplos, e o que precisa de confirmação da pessoa (caso real, marca de terceiro, dado de cliente).
   *Concluído quando* cada fato que vai para a tela aponta para uma linha do texto ou está marcado "confirmar".

2. **Três storylines** (`references/story.md` da hyperframes): três filmes diferentes em forma (antes/depois,
   metáfora, diagrama vivo, objeto que conta a história, tipografia pura), em palavras, com os 2 primeiros segundos de
   cada um e a recomendada primeiro. Se a pessoa disse "escolhe você", escolha a que ela reconheceria do próprio dia a
   dia e siga.
   *Concluído quando* uma storyline foi escolhida.

3. **Projeto e SPEC.** Crie o projeto: `node "<skill>/scripts/pasta.mjs" --projeto "<nome curto>"` mostra o caminho e
   o comando de `init` (pela hf.mjs, 1080x1920); rode o comando. Salve na raiz do projeto o texto como chegou
   (`texto.md`), as storylines (`STORYLINES.md`) e o `SPEC.md` (`references/spec.md` da hyperframes e os campos em
   `references/projeto-modelo.md`): paleta, tipos, tempos e enquadramentos em números; um **mundo** que abre e fecha
   o filme; a linha BANNED com os padrões da hyperframes e as lições de `references/licoes.md`.
   *Concluído quando* cada cena tem quadro de entrada, quadro-chave e quadro de saída descritos.

4. **Montagem.** Uma cena por arquivo em `compositions/`, a raiz só com as cenas e o som
   (`references/projeto-modelo.md`). Ilustração de ambiente sai da skill `gerar-imagem` (formato 2:3, 1024x1536, topo
   liso para texto), salva em `assets/img/`. Cada texto na tela passa na regra de leitura (0,5 s + 0,3 s por palavra)
   e fica parado enquanto é lido.
   *Concluído quando* `check --json` sai sem erros e cada aviso está corrigido ou justificado.

5. **Som** (`references/som.md`): trilha da Pixabay Music ou do catálogo da HeyGen, gravada e medida com o
   `trilha.mjs` (`--saida "<projeto>/assets/audio/trilha.mp3"`), com automação de volume que respira com a história
   (silêncio na frase da tese); efeitos da `media-use` nas ações visíveis, escritos pelo `efeitos.mjs`.
   *Concluído quando* `efeitos.mjs "<projeto>" --conferir` sai sem problemas (nenhum `<audio>` passa do fim, nenhum
   sem duração, nenhum par sobreposto na mesma faixa).

6. **Revisão.** `snapshot --review` (folhas com cada cena, cada emenda e a vista de celular) e `snapshot --at` nos
   tempos da linha QA do SPEC. Três revisores independentes (subagentes, se houver; senão três passadas separadas),
   cada um com uma lente: texto e credibilidade, história e mundo, movimento e leitura. Notas
   `t · onde · problema → mudança` em P0/P1/P2. Aplique, tire snapshots de novo e olhe.
   *Concluído quando* não resta P0 e cada P1 está aplicado ou justificado no `REVIEW.md`.

7. **Render e entrega.**
   - **Prova do trecho difícil**, antes de qualquer render inteiro:
     `node "<skill>/../antes-e-depois/scripts/prova.mjs" "<projeto>"` acha os 4 s onde mais coisa acontece (troca de
     cena, transição, troca do rosto, emenda, efeito, cena pesada), renderiza só eles e monta a folha das emendas
     (quadros 1, 2, 6 e 12 de cada lado de cada troca). `--plano` só mostra a janela; `--em <segundo>` escolhe outra;
     `--emenda <segundo>` prova uma troca escolhida (começa 1 s antes dela).
     Olhe a folha: o -1 e o +1 de cada linha não podem ter quadro vazio, elemento pela metade ou texto que pula. Achou
     problema: corrija e prove de novo.
   - **Render em PC fraco é lento** (um filme de 60 s pode levar muitos minutos e esquentar a máquina). Primeiro um
     rascunho para conferir: `render --quality draft -o renders/<slug>_vN-rascunho.mp4`. Se a máquina travar ou faltar
     memória, acrescente `--workers 1`. Abra a prévia (`preview`) e diga que a pessoa pode ajustar por lá.
   - Depois o final: `render --quality delivery -o renders/<slug>_vN-som.mp4`, em segundo plano, com a saída num log
     (`renders/render.log`). Grave cada versão com um `vN` novo e mantenha as anteriores.
   - **A verificação é pelo arquivo, não pelo aviso de término**: o render pode dizer que acabou e o MP4 sair
     incompleto (ou dizer que falhou e o arquivo estar bom). Confira que o MP4 existe, não está vazio e que o
     `ffprobe` dá a duração do `data-duration` da raiz, 1080x1920 e 30 fps.
   - Mix final: `node "<skill>/scripts/master.mjs" "<projeto>/renders/<slug>_vN-som.mp4" "<projeto>/renders/<slug>_vN.mp4" --silencio <ini>-<fim>`
     (trecho da frase da tese). Ele mira o centro da faixa que o `medir.mjs` aprova; o que o master aprova, o medir
     aprova.
   - Confira o MP4 final com `medir.mjs` (quadros pretos, loudness, folha de quadros) e olhe os quadros dele, não só os
     snapshots.
   - Régua de movimento: `node "<skill>/../antes-e-depois/scripts/movimento.mjs" "<arquivo.mp4>"` (quadros que mudam
     por segundo, tempo parado, maior parada, trancos e cortes por minuto, ao lado da faixa dos vídeos aprovados).
     Fora da faixa não reprova: é o trecho para olhar de novo.
   - Copie o final para `<projeto>/entrega/<slug>.mp4` e abra essa pasta para a pessoa (Windows: `explorer`, Mac:
     `open`). Se ela pedir outro lugar, copie para lá.
   - Mensagem final: caminho, números medidos, o que mudou, a origem e a licença da trilha num bloco de código
     (pronto para o post, se a licença pedir crédito), até 3 pendências.
   *Concluído quando* a mensagem traz números medidos no arquivo final (duração, LUFS, pico, quadros pretos).

## Antes de entregar

- 1080×1920, 30 fps, até 60 s, sem quadros pretos, loudness entre -16 e -14 LUFS (o master mira -15) e pico
  verdadeiro de no máximo -1 dBTP: o `medir.mjs` dá `RESULTADO: APROVADO`.
- Nenhuma afirmação na tela que o texto não sustente; "Cenário ilustrativo." legível quando houver dados simulados.
- Origem e licença da trilha anotadas; crédito pronto se a licença pedir.
- `REVIEW.md` no projeto com versões, linha do tempo, decisões, som, créditos e pendências.
