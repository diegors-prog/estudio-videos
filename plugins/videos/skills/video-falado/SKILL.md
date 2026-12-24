---
name: video-falado
description: Vídeo vertical com a pessoa falando para a câmera e as telas por cima (print de uma ferramenta, código, número, lista, link do repositório), legenda palavra por palavra, palavras grandes, cortes nas tomadas boas e efeitos, feito com HyperFrames. Use quando a pessoa quiser gravar a própria fala para mostrar uma ferramenta, um repositório ou um passo a passo ("edita minha gravação com as telas", "vídeo comigo falando e os prints em cima", "vídeo falado"), antes da skill hyperframes, que esta usa por baixo. Texto sem gravação vira vídeo animado com a skill video-de-texto; fotos de antes e depois, com a antes-e-depois.
---

# Vídeo falado (rosto + telas por cima)

A pessoa fala para a câmera; em cima, a prova do que ela diz: o print da ferramenta, a linha do código, o número, o
link. O tempo do vídeo vem da fala: cada trecho da tela começa quando a frase (ou a palavra) dele é dita, e a legenda e
os efeitos seguem os mesmos tempos. Antes de gravar, os tempos são estimados e o vídeo inteiro já dá para ver na prévia,
com um lugar cinza no rosto; quando a gravação chega, o `tomadas.mjs` acha cada frase nela, fica com a melhor tomada,
monta o rosto e tudo se ajusta sozinho.

Antes de montar, leia a skill `hyperframes` instalada (a SKILL.md, que é o contrato). Onde ela e esta skill divergirem
sobre como rodar a CLI, vale esta (seção Ferramentas). Nesta skill, `<skill>` é a pasta desta skill (o "Base
directory" que aparece quando ela carrega) e `<projeto>` é a pasta do projeto. Caminhos com espaço sempre entre aspas.

## Ferramentas

- **HyperFrames** sempre pela skill irmã, que trava a versão da CLI:
  `node "<skill>/../antes-e-depois/scripts/hf.mjs" "<projeto>" <comando>` (`check --json`, `snapshot --at 1.5,4`,
  `snapshot --review`, `preview`, `render ...`). Todo `npx hyperframes <comando>` que a skill `hyperframes` ou os
  arquivos `CLAUDE.md` e `AGENTS.md` do projeto mandam rodar passa pelo hf.mjs, nunca direto nem por `npm run`.
- **Projeto:** `node "<skill>/scripts/novo.mjs" "<nome curto>"` cria o projeto (init da HyperFrames na pasta de
  projetos) e põe o modelo desta skill. `--em "<pasta>"` cria em outra pasta; `--demo` traz o roteiro de demonstração;
  `--serie "<projeto>"` copia o visual de um vídeo anterior da mesma série (bloco serie do `assets/theme.css`);
  `--perfil "<cliente>"` usa o perfil visual guardado do cliente.
- **Perfil visual por cliente:** `node "<skill>/scripts/perfil.mjs" ver | guardar | restaurar | aplicar ...` guarda o
  bloco serie com versões (v1, v2...) em `<pasta de trabalho>/conteudo/perfis/<cliente>/`; nada é sobrescrito.
- **Efeitos visuais:** a skill irmã `efeitos-visuais` tem o catálogo dos 15 efeitos (quando usar, como pedir) e um
  exemplo vertical de cada; aqui eles entram pelo id no `"modelo"` do timing.json.
- **Tempos:** `node "<skill>/scripts/retime.mjs" "<projeto>"` refaz tudo o que depende do tempo (cenas, rosto,
  legenda, palavras grandes, efeitos). Rode depois de qualquer mudança.
- **Gravação:** `node "<skill>/scripts/tomadas.mjs" transcrever | escolher | limpar | livre | montar "<projeto>" ...`
  (passo 4).
- **Efeitos:** saem sozinhos no retime, das batidas das cenas, com os sons da skill `media-use` (pelo `efeitos.mjs` da
  skill `video-de-texto`). **Trilha** (opcional): `trilha.mjs` da skill `antes-e-depois` (`references/projeto-modelo.md`).
- **Conferência e mix:** `prova.mjs`, `medir.mjs` e `movimento.mjs` da `antes-e-depois` e `master.mjs` da
  `video-de-texto` (passo 8).
- **Ouvir:** a skill `assistir-video` (Gemini, opcional e pago pela pessoa) ouve o que a transcrição não distingue:
  pronúncia das tomadas e a revisão final com som.

Precisa de Node.js 22.19 ou mais novo, FFmpeg (PATH, ou `HYPERFRAMES_FFMPEG_PATH`/`HYPERFRAMES_FFPROBE_PATH`) e das
skills `hyperframes` e `media-use` instaladas. A primeira transcrição baixa o Parakeet (uns 670 MB, roda no
computador da pessoa, sem compilador; cobre português e espanhol). Língua fora da lista dele: `--motor whisper`, que
no Windows e no Linux precisa de git, cmake e compilador C. Se algo faltar, a skill `preparar` confere e explica.

## Referências desta skill

- `references/roteiro.md`: o roteiro que funciona aqui (frase curta, uma prova na tela por frase) e os dois ângulos:
  guia de decisão e vitrine de ferramenta.
- `references/gravacao.md`: a folha que a pessoa leva para gravar e o que conferir no arquivo que chega.
- `references/movimento.md`: a gramática de movimento em números, as transições e o que já deu errado.
- `references/projeto-modelo.md`: pastas e arquivos do projeto, o timing.json, os modelos de cena, como escrever uma
  cena nova, o rosto, a trilha.

## Passos

0. **Projeto.** `node "<skill>/scripts/novo.mjs" "<nome curto>"` (ou `--em "<pasta>"` se a pessoa disser onde). Se
   ele disser que a pasta de projetos ainda não foi escolhida, pergunte uma vez onde guardar (sugira a que ele
   mostrou, fora do OneDrive ou iCloud), guarde com o comando que ele mostra e rode de novo. O projeto nasce limpo:
   uma frase de exemplo e o rosto na tela toda. Para ver tudo funcionando antes, `--demo` traz 7 frases e uma cena de
   cada modelo, já no tempo. Cliente com perfil guardado (`perfil.mjs ver "<cliente>"`): diga a versão atual e as
   cores dela e pergunte se usa essa, outra versão ou um visual novo; com o sim, `--perfil "<cliente>"`.
   *Concluído quando* o novo.mjs termina com o resumo do retime.

1. **Roteiro** (`references/roteiro.md`). Escreva as frases com a pessoa, cada uma com a prova que vai na tela.
   Mostre no chat e espere o ok antes de mexer nos arquivos. Aprovado, grave em `captions/frases.json` (uma frase por
   item, na ordem; `destaque` nas 2 ou 3 frases que merecem palavra grande). Número, nome de ferramenta e resultado
   na tela precisam ter fonte (o repositório, a documentação, um teste da pessoa); o que não tiver, sai.
   Se a pessoa quiser falar solto, sem roteiro, pule este passo e o 2 e vá ao 3 (a fala livre está no passo 4).
   *Concluído quando* a pessoa aprovou o roteiro e ele está no `frases.json`.

2. **Telas.** Em `timing.json`, um trecho por mudança de tela, preso à frase (ou à palavra) em que ela muda, com o
   layout (`face`, `split`, `full`, `sobre`) e o modelo da cena (`janela`, `codigo`, `codigo-tela`, `clipe`, `numero`,
   `lista`, `link`, `parede-de-manchetes`, `mundo-de-interface`, `texto-adesivo` ou o id de um efeito da skill
   `efeitos-visuais`; `references/projeto-modelo.md`). Gravação de tela vai no modelo `clipe`; ênfase no rosto, no
   campo `zoom` do trecho. Prints de verdade em `assets/telas/` (só telas da pessoa ou públicas; nada de
   cliente, senha, e-mail ou dado de terceiro à mostra). Rode o retime: ele cria as cenas que faltam; então troque o
   conteúdo de cada uma pelo do vídeo e prenda as batidas às falas com `at("palavra")` (bloco de tempos da cena). Se a
   pessoa pedir um movimento que os modelos não têm, escreva a cena com a gramática de `references/movimento.md`.
   Apague as cenas que o retime avisar que sobraram do modelo de demonstração. Para vários vídeos com a mesma cara,
   veja "Visual de uma série" em `references/projeto-modelo.md`.
   *Concluído quando* `check --json` sai sem erros e a prévia (`preview`), com tempos estimados, conta o vídeo inteiro.

3. **Gravação.** Entregue à pessoa a folha de `references/gravacao.md`, com as frases numeradas. Ela grava em pé ou
   sentada, celular na vertical, e pode repetir cada frase quantas vezes quiser. Os arquivos vão para
   `<projeto>/gravacao/` (ou ficam onde ela disser).
   Para ensaiar o ritmo antes, a voz-guia da skill `roteiro` lê as frases com a voz do computador.
   *Concluído quando* os arquivos chegaram e o `ffprobe` mostra vídeo e som.

4. **Tomadas.**
   - `tomadas.mjs transcrever "<projeto>" "<gravação 1>" ["<gravação 2>" ...]` (com microfone separado:
     `--audio "<áudio 1>" ...` no fim, um por gravação, e uma palma no começo de cada uma). Confira o começo do texto
     reconhecido que ele mostra: se saiu em outro idioma ou sem sentido, rode de novo com `--modelo medium`.
   - `tomadas.mjs escolher "<projeto>"`: mostre a tabela à pessoa (tomadas de cada frase, a escolhida marcada com `>`,
     o que foi ouvido). Para trocar uma tomada, mude `escolhida` em `gravacao/cortes.json`. Se ela quiser escolher pela
     pronúncia, a skill `assistir-video` (modo tomadas) ouve com o `gravacao/roteiro.json` e o
     `gravacao/tomadas-<n>.json` da gravação, sobre o áudio dela. Frase que faltou: a pessoa grava só ela, e o
     transcrever e o escolher rodam de novo com o arquivo novo.
   - `tomadas.mjs limpar "<projeto>"`: dentro de cada tomada escolhida, lista o que tirar: silêncio de 0,45 s ou mais
     (medido no áudio; fica 0,1 s de respiro de cada lado), som de hesitação ("ãh", "hum"), palavra repetida e frase
     recomeçada (fica a última tentativa), com a borda de cada corte no ponto mais quieto da pausa. Palavra que o
     roteiro tem nunca entra. Mostre a lista à pessoa: `[x]` corta, `[ ]` é sugestão ("né", "tipo", repetição que
     pode ser de propósito). Ela decide; mude o `aplicar` em `gravacao/limpeza.json`. Sem o limpar, o montar corta
     só as bordas das tomadas, como antes.
   - `tomadas.mjs montar "<projeto>"`: corta (as tomadas e os cortes aprovados), junta em `assets/rosto/rosto.mp4`
     (voz nivelada em -18 LUFS), escreve `captions/palavras.json`, põe o rosto no index.html e roda o retime, que
     agora usa os tempos reais.
   - **Fala livre (sem roteiro):** a pessoa grava falando solto. Pule o passo 1; aqui, depois do `transcrever`, rode
     `tomadas.mjs livre "<projeto>"` no lugar do `escolher` e do `limpar`: o que foi dito vira as frases
     (`captions/frases.json`, uma por pausa longa ou ponto), cada uma com a sua tomada, e a lista de cortes sai do
     mesmo jeito para aprovar. Depois do `montar`, faça o passo 2 (telas) com as frases que saíram.
   *Concluído quando* a pessoa aprovou a lista de cortes (se houve limpar ou livre) e o retime diz "tempos reais" sem
   sobrar aviso.

5. **Ajuste fino.** Enquadre o rosto na caixa de baixo (`CAIXA` no script do index.html: `y` desce, `scale` aproxima;
   confira com `snapshot --at` num trecho split). Confira nas cenas se cada batida cai na palavra certa; quem manda é
   o `at()`, e as reservas dele só valem para palavras que a frase não tem. Rode o retime depois de cada mudança.
   *Concluído quando* `check --json` sai sem erros e os snapshots nos tempos das batidas mostram cada coisa na hora
   da fala dela.

6. **Som.** A voz já vem nivelada. Os efeitos vêm do retime (confira com
   `node "<skill>/../video-de-texto/scripts/efeitos.mjs" "<projeto>" --conferir`). Trilha, se a pessoa quiser: veja
   `references/projeto-modelo.md`, seção Trilha (`data-nivel` perto de 0,2 por baixo de voz; entrada, saída e a
   música abaixando sob a fala ficam com o retime). Efeito alto ou baixo demais: `"volumes"` no timing.json.
   *Concluído quando* o `--conferir` sai sem problemas.

7. **Revisão.** `snapshot --review` (folhas com cada cena, cada emenda e a vista de celular) e snapshots nas batidas.
   Três passadas com lentes separadas (subagentes, se houver): texto e verdade (cada coisa na tela é verdade e tem
   fonte; nada de dado de terceiro), tempo e movimento (a tela muda na palavra, nada fica rápido demais para ler, as
   transições são poucas), rosto e som (corte que come palavra, enquadramento, efeito por cima de fala). Notas
   `t · onde · problema → mudança` em P0/P1/P2. Aplique e olhe de novo.
   *Concluído quando* não resta P0 e cada P1 está aplicado ou justificado no `REVIEW.md` do projeto.

8. **Render e entrega.**
   - **Prova do trecho difícil**, antes de qualquer render inteiro:
     `node "<skill>/../antes-e-depois/scripts/prova.mjs" "<projeto>"` acha os 4 s onde mais coisa acontece (troca de
     cena, transição, troca do rosto, emenda, efeito, cena pesada), renderiza só eles e monta a folha das emendas
     (quadros 1, 2, 6 e 12 de cada lado de cada troca). `--plano` só mostra a janela; `--em <segundo>` escolhe outra;
     `--emenda <segundo>` prova uma troca escolhida (começa 1 s antes dela).
     Olhe a folha: o -1 e o +1 de cada linha não podem ter quadro vazio, elemento pela metade ou texto que pula. Achou
     problema: corrija e prove de novo.
   - Render em PC fraco é lento e esquenta a máquina: primeiro um rascunho,
     `render --quality draft -o renders/<slug>_vN-rascunho.mp4` (com `--workers 1` se travar). Depois o final,
     `render --quality delivery -o renders/<slug>_vN-som.mp4`, em segundo plano, com a saída num log.
   - Confira pelo arquivo, não pelo aviso de término: o MP4 existe, não está vazio, `ffprobe` dá a duração da raiz,
     1080x1920 e 30 fps.
   - Mix: `node "<skill>/../video-de-texto/scripts/master.mjs" "<projeto>/renders/<slug>_vN-som.mp4" "<projeto>/renders/<slug>_vN.mp4"`.
   - `node "<skill>/../antes-e-depois/scripts/medir.mjs" "<projeto>/renders/<slug>_vN.mp4"` e olhe os quadros dele.
   - Régua de movimento: `node "<skill>/../antes-e-depois/scripts/movimento.mjs" "<arquivo.mp4>"` (quadros que mudam
     por segundo, tempo parado, maior parada, trancos e cortes por minuto, ao lado da faixa dos vídeos aprovados).
     Fora da faixa não reprova: é o trecho para olhar de novo.
   - Se a pessoa tiver a chave do Gemini, a skill `assistir-video` (modo revisar, com o `gravacao/roteiro.json`) faz a
     última escuta: palavra comida, emenda, legenda fora de hora.
   - Copie para `<projeto>/entrega/<slug>.mp4` e abra a pasta para a pessoa.
   - Visual novo ou ajustado neste vídeo: pergunte se pode guardar como o perfil do cliente. Só com o "pode guardar",
     `perfil.mjs guardar "<cliente>" "<projeto>" --nota "<o que mudou>"`. Para voltar a um visual antigo,
     `perfil.mjs restaurar "<cliente>" v<N>`: ele vira a versão nova, e a atual continua guardada.
   *Concluído quando* a mensagem final traz os números medidos no arquivo (duração, LUFS, pico, quadros pretos), o
   caminho e até 3 pendências.

## Antes de entregar

- 1080×1920, 30 fps, sem quadros pretos, loudness entre -16 e -14 LUFS, pico de no máximo -1 dBTP: o `medir.mjs` dá
  `RESULTADO: APROVADO`.
- Nenhuma tela mostra o que a fala não sustenta, nem dado de cliente, senha ou e-mail de terceiro.
- A legenda bate com a fala (tempos reais, não estimados) e nenhuma palavra grande cobre o rosto na hora errada.
- Origem e licença da trilha anotadas no `REVIEW.md`; crédito pronto se a licença pedir.
