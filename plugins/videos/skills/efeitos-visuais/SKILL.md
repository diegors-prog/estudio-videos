---
name: efeitos-visuais
description: Catálogo de 15 efeitos para vídeo vertical (parede de manchetes, zoom que atravessa, vertigem, tela verde, mockup de celular, zoom digital, recorte de papel, mundo de interface, órbita, quebra de moldura, rabisco tremido, texto adesivo, antes e depois, recuo que revela, camadas em profundidade), cada um com quando usar, como pedir e um exemplo pronto em 1080x1920, mais o recorte de fundo verde. Use quando a pessoa pedir um desses efeitos pelo nome ou pelo jeito ("tira o meu fundo", "faz aquele zoom que entra na tela", "põe um adesivo escrito grátis", "que efeito eu uso para abrir?"), num vídeo da skill video-falado ou em outro projeto HyperFrames. O vídeo inteiro continua com a skill do tipo dele (video-falado, video-de-texto, antes-e-depois).
---

# Efeitos visuais

Quinze movimentos de câmera, recorte e grafismo que aparecem nos vídeos curtos de quem ensina na internet, prontos
para vídeo vertical. O catálogo diz quando cada um serve e como pedir; o exemplo mostra o movimento funcionando em
1080x1920, com a ação entre y 200 e 1180 (a área da cena no vídeo falado). Nesta skill, `<skill>` é a pasta desta
skill (o "Base directory" que aparece quando ela carrega). Caminhos com espaço sempre entre aspas.

## Ferramentas

- **Catálogo:** `node "<skill>/scripts/catalogo.mjs"` lista os 15 (nome, quando usar, como pedir);
  `catalogo.mjs <id ou número>` mostra um inteiro, com o caminho do exemplo. A fonte é `references/catalogo.md`: os
  textos de lá são os mesmos do mostruário e do carrossel. Mudou um texto, mude lá.
- **Exemplos:** `exemplos/NN-<id>.html`, um por efeito (os efeitos 01, 08 e 12 são modelos de cena da skill
  `video-falado`, em `<skill>/../video-falado/template/cenas/`). Todos seguem o formato de cena do vídeo falado:
  prefixo `CENA`, bloco de tempos com `const D = ...` e `at("palavra")`, batidas em `T` e sons em `SFX`.
- **Texto animado:** `references/texto-animado.md` traz 12 entradas de texto medidas em quadros (curva, quando usar,
  cuidado), e `exemplos/texto-animado.html` mostra as 12 no quadro vertical. Não fazem parte dos 15 efeitos: servem a
  qualquer cena que tenha texto.
- **Passagens entre cenas:** `references/passagens.md` traz cinco jeitos de ligar uma cena à outra (íris, lateral,
  fenda, ponto de contato, câmera contínua), as regras de curva e velocidade e como conferir a emenda com a prova.
- **Tela verde:** `node "<skill>/scripts/tela-verde.mjs" "<gravação>" -o "<saída>.webm"` tira o fundo verde ou azul
  com o FFmpeg e grava VP9 com transparência (`.mov` dá ProRes 4444, para outro editor). `--previa [segundo]` grava
  antes um PNG do recorte sobre magenta e sobre branco, ao lado da saída, para conferir a borda. `--cor auto` (padrão)
  lê a cor nas bordas e recusa se o fundo não for verde nem azul.
- **Sem fundo verde:** o `remove-background` da HyperFrames recorta a pessoa com IA no computador (modelo
  u2net_human_seg, sem internet depois do primeiro download, mais lento):
  `node "<skill>/../antes-e-depois/scripts/hf.mjs" "<projeto>" remove-background "<gravação>" -o "<saída>.webm"`
  (`--quality fast|balanced|best`; `--background-output fundo.webm` guarda o fundo sem a pessoa).
- **Itens do registry** que o catálogo cita entram no projeto na hora, como código-fonte que é seu depois:
  `node "<skill>/../antes-e-depois/scripts/hf.mjs" "<projeto>" add <item>`. A maioria foi desenhada em 1920x1080:
  troque o conteúdo de exemplo, as cores e o tamanho.

## Passos

1. **Escolher.** Com o que a pessoa quer mostrar, ache o efeito no catálogo ("Quando usar"). Se ela já pediu um pelo
   nome, confira o "Cuidado" dele antes. Mais de 3 ou 4 efeitos fortes num vídeo de 1 minuto cansa: sugira o que
   tirar.
   *Concluído quando* cada efeito do vídeo tem o trecho e a palavra da fala em que entra.

2. **Mídia.** Os efeitos 03, 04, 10, 13 e 15 usam a gravação ou a pessoa recortada, em `assets/efeitos/` do projeto
   (`rosto.mp4`, `rosto-recorte.webm`, `foto-recorte.png`; o nome é livre, desde que a cena aponte para ele). Recorte
   com o `tela-verde.mjs` se houver fundo verde, senão com o `remove-background`. Confira a borda (prévia ou
   `snapshot`) antes de seguir: cabelo e cadeira são onde o recorte erra.
   *Concluído quando* cada arquivo que as cenas pedem existe e a borda do recorte foi vista.

3. **Montar.**
   - No vídeo falado: `"modelo": "<id>"` no trecho do timing.json (o zoom digital é o campo `"zoom"` do trecho;
     `<skill>/../video-falado/references/projeto-modelo.md`). O retime cria a cena do exemplo, acerta a duração dos
     vídeos marcados com `data-dura-cena` e avisa se falta mídia.
   - Em outro projeto: copie o exemplo para `compositions/<id>.html`, troque `CENA` pelo id e a linha `const D` pela
     duração da cena, e ponha o host no index.html (`data-composition-src`).
   - Troque o conteúdo de exemplo (textos, prints, a lista da cena) pelo do vídeo e prenda as batidas às palavras com
     `at("palavra")` (a busca ignora acento e maiúscula).
   *Concluído quando* `check --json` sai sem erros e um `snapshot --at` no meio de cada efeito mostra o movimento.

4. **Conferir.** Snapshot no começo, no meio e no fim de cada efeito: nada importante cortado na borda, texto com
   28 px ou mais, o recorte sem halo. O som do efeito (`SFX`) cai no movimento, não antes.
   *Concluído quando* a pessoa viu os quadros e aprovou, ou cada ajuste pedido entrou.

## Cuidados que valem para todos

- Manchete, print e número na tela precisam ser de verdade e ter fonte; manchete é recriada em texto, nunca print de
  site de notícia. Nada de dado de cliente, telefone ou conversa de terceiro.
- Os dois vídeos de um mesmo efeito (gravação e recorte) começam juntos: `data-start` e `data-media-start` iguais.
- Um item do registry é Apache-2.0 e pode trazer fonte ou biblioteca com licença própria (o catálogo diz qual);
  anote no `REVIEW.md` do projeto o que entrou.
- A gravação da pessoa e os recortes ficam no projeto dela; não vão para repositório público sem ela pedir.
