---
name: gerar-imagem
description: Gerar ou editar uma imagem avulsa com IA pelo Codex logado no ChatGPT da pessoa ou à mão no ChatGPT do navegador - maquete, ambiente ilustrativo, ilustração, capa ou miniatura, fundo para vídeo, post ou página, ou um ajuste numa foto. Use quando um trabalho precisar de uma imagem que ainda não existe. Proposta de obra em cima das fotos de um cliente (o antes e depois) é com a skill antes-e-depois, que chama esta.
---

# Gerar imagem

O Claude não gera imagem. Quem gera é a conta de IA da própria pessoa, de um destes dois jeitos:

- **Modo Codex**: o Codex CLI, logado na conta do ChatGPT dela, gera e salva o arquivo sozinho. A imagem sai da cota
  do plano, sem chave de API.
- **Modo manual**: a pessoa gera no ChatGPT do navegador (ou em outra plataforma), baixa e salva no lugar que você
  indicar. Você escreve o prompt, diz quais imagens anexar e confere o resultado.

Os dois modos usam o mesmo script: `node "<pasta da skill>/scripts/gerar.mjs" ...` (a pasta da skill é o "Base
directory" que aparece quando a skill carrega). Caminhos com espaço sempre entre aspas.

## Passo 0: escolher o modo

Faça isto uma vez por conversa, antes da primeira imagem.

1. Detecte, sem expor segredo: `node "<pasta da skill>/scripts/gerar.mjs" --verificar` imprime uma linha de resumo e o
   bloco `codex` em JSON (`instalado`, `logado`, `conta`, `image_generation`, `aceita_config`). Nunca abra, mostre ou
   copie `~/.codex/auth.json` nem qualquer token; diga só "logado com ChatGPT" ou "não logado". Logado com chave de API
   (`conta` diz isso), cada imagem é cobrada à parte: avise antes de usar.
2. Decida:
   - Codex instalado, logado com ChatGPT e `image_generation` ligado: ofereça o modo Codex.
   - Qualquer outra situação: modo manual. Se a pessoa quiser o Codex, ela instala com `npm i -g @openai/codex`
     (no Windows, pelo Git Bash; no PowerShell, `npm.cmd i -g @openai/codex`, porque a política padrão bloqueia o
     `npm`) e faz o login ela mesma, no terminal dela: no Claude Code, digitando `! codex login` (no PowerShell,
     `! codex.cmd login`), que abre o navegador para entrar com a conta do ChatGPT. Você não faz login por ela.
     Recurso desligado: `codex features enable image_generation`.
3. Pergunte uma vez, numa frase: "Gero as imagens pelo Codex, usando a cota do seu ChatGPT, ou prefere gerar você
   mesmo no ChatGPT e salvar onde eu indicar?". Lembre a resposta pelo resto da conversa e não pergunte de novo a cada
   imagem. Se ela pedir para valer nas próximas vezes, ofereça anotar uma linha na memória do Claude dela (por exemplo,
   no CLAUDE.md da pasta onde ela trabalha): `Imagens: modo codex` ou `Imagens: modo manual`. No começo, procure essa
   linha antes de perguntar.

## Modo Codex

1. Escreva o prompt num arquivo `.txt` (no antes e depois, o `prompt.mjs` da skill antes-e-depois já grava em
   `prompts/<foto>-<camada>.txt` e diz as referências e a saída).
2. Confira o comando sem gastar nada:

```bash
node "<pasta da skill>/scripts/gerar.mjs" --modo codex --pasta "<pasta>" --prompt prompts/<nome>.txt \
  --saida geradas/<nome>.png --refs preparadas/<foto>.jpg --refs guias/<foto>.jpg --formato retrato --dry-run
```

3. Rode o mesmo comando sem `--dry-run`. Leva de 2 a 4 minutos por imagem; para várias, rode cada uma em segundo
   plano (até 3 ao mesmo tempo funcionou bem).

O que você precisa saber do script:

- Cada `--refs` é uma imagem de referência, na ordem (imagem 1, imagem 2...). Use uma `--refs` por imagem; nome de
  arquivo com vírgula (os downloads do ChatGPT têm) só funciona assim.
- O Codex roda numa pasta temporária de nome neutro, que recebe só as referências: não vê o resto da `--pasta` nem o
  nome dela. A imagem volta para a `--saida` (relativa à `--pasta`); a pasta temporária é apagada no fim.
- O log fica em `<pasta>/_codex/<nome>.log` e a resposta do Codex em `_codex/<nome>.resposta.txt`. Se já existia um
  arquivo com o nome da saída, ele vai para `_codex/<nome>.anterior.png` e volta para o lugar se a geração falhar.
- Se o Codex salvar com outro nome, o script usa a imagem nova desta geração (avisa). Se não houver nenhuma, ou houver
  mais de uma diferente, termina com erro, sem copiar nada: gere de novo.
- No fim, imprime um JSON com `status` `ok`, `aviso` ou `erro` (dimensões e proporção conferidas com o ffprobe).
  `--esforco low` é o padrão (esforço alto gasta mais cota sem melhorar a imagem).

Depois de gerar, sempre olhe a imagem (Read) antes de usar: o script confere o arquivo, não o conteúdo.

## Modo manual

```bash
node "<pasta da skill>/scripts/gerar.mjs" --modo manual --pasta "<pasta>" --prompt prompts/<nome>.txt \
  --saida geradas/<nome>.png --refs preparadas/<foto>.jpg --refs guias/<foto>.jpg --formato retrato
```

O script imprime o passo a passo, a lista de anexos na ordem, o texto para colar e o caminho completo do arquivo, e
termina com `"status": "aguardando"` (o JSON traz `pastas_dos_anexos`). Passe isso para a pessoa assim:

1. Abrir o ChatGPT no navegador (chatgpt.com) numa conversa nova. Outra plataforma de imagem também serve.
2. Anexar as imagens na ordem indicada (a imagem 1 é a foto base da edição). Abra para ela a pasta dos anexos
   (Windows: `explorer "<pasta>"`; Mac: `open "<pasta>"`) e diga o nome de cada arquivo, na ordem: os caminhos são
   longos para achar à mão.
3. Colar o texto (mostre num bloco de código, para ela copiar de uma vez).
4. Baixar a imagem e salvar com o nome e na pasta exatos que o script mostrou.
5. Avisar você. Se ela baixou em outro lugar ou em outro formato (webp, jpg), traga para o lugar certo com
   `node "<pasta da skill>/scripts/gerar.mjs" --importar "<arquivo baixado>" --pasta "<pasta>" --saida geradas/<nome>.png`
   (copia ou converte para PNG e confere).
6. Conferir: `node "<pasta da skill>/scripts/gerar.mjs" --conferir "<pasta>/geradas/<nome>.png" --formato retrato` e
   olhar a imagem antes de seguir.

Se a imagem do ChatGPT vier com proporção diferente da pedida, peça para ela pedir de novo "em retrato 2:3" (ou o
formato certo) na mesma conversa.

## Conferir qualquer imagem

`node "<pasta da skill>/scripts/gerar.mjs" --conferir <arquivo> [--formato retrato|paisagem|quadrada]`: diz se existe,
largura x altura, proporção e tamanho em KB. Tamanhos que a IA devolve: retrato 1024x1536 (2:3), paisagem 1536x1024
(3:2), quadrada 1024x1024. Para 1080x1920, gere em retrato e escale e recorte depois.

## Escrever a descrição

Ordem: estilo, assunto, ação, cenário, luz, ângulo de câmera, clima, detalhe técnico. O mais importante primeiro.
Descreva o que deve aparecer; use negação só como limite duro (onde o objeto não entra, "sem texto", "nada sobre a
rampa"), sempre junto da descrição positiva. Texto, números e logos ficam fora da imagem: entram depois, no vídeo ou na
página, porque modelo de imagem erra letras. Termine com "sem texto nem letras".

Exemplo: "maquete ilustrativa em 3D isométrico de um apartamento de 2 quartos, 1 suíte e sala integrada com varanda,
vista de cima com cortes nas paredes, móveis claros, render arquitetônico limpo, luz suave, sem texto nem letras".

## Editar uma foto existente

Vale para foto ou quadro parado. Vídeo filmado precisa de IA de vídeo, fora desta skill.

- **Peça edição, não cena nova**: "edite a imagem 1 (não crie uma cena nova)", com "exatamente o mesmo enquadramento, a
  mesma posição e altura da câmera, a mesma lente e a mesma perspectiva".
- **Âncoras nomeadas**: liste de 3 a 6 elementos fixos que ficam no mesmo lugar (janela, porta, bancada, muro com
  arandelas, portão). É o que segura a geometria: num teste de reforma (antes, depois e decorado), janela, porta, luzes
  e bancada saíram no mesmo pixel nas três imagens, e deu para animar uma por cima da outra.
- **Várias referências, com papel claro**: imagem 1 é a base; as outras são explicadas no texto ("a imagem 2 é a mesma
  foto com retângulos vermelhos", "a imagem 3 é o projeto já aprovado desta área").
- **Retângulo-guia**: para dizer onde entra um objeto, mande uma cópia da foto com um retângulo vermelho no lugar e
  escreva que o objeto fica só dentro dele e que a imagem final não pode ter retângulo, linha ou contorno vermelho.
- **Imagem mestre**: numa área fotografada de vários ângulos, gere e aprove primeiro uma foto (a mestre), guarde a
  aprovada como referência e use-a nas outras vistas ("o mesmo projeto; de outro lado, esquerda e direita se invertem").
  Camadas seguintes (noite, decorado) são edição do "depois" aprovado, não da foto original.
- Na skill antes-e-depois, o `prompt.mjs` já monta o texto com essas regras a partir do `projeto.json` e devolve as
  `refs` na ordem e a `saida`: passe esses valores direto para `--refs`, `--prompt` e `--saida`, com `--pasta` = a
  pasta do projeto.
- Corrigir uma imagem quase boa: edite a própria imagem gerada, dizendo só o que muda e "todo o resto exatamente
  igual". Salve com nome novo (v2, v3) e mantenha a anterior até aprovar.

## Cota e custo

- O modo Codex exige plano pago do ChatGPT (Plus ou superior). A conta Free não gera imagem pelo Codex: use o modo
  manual.
- Cada imagem gasta da cota do plano. Uso ocasional cabe; um lote grande (perto de 20 imagens de uma vez) esgota.
  Gere poucas, aprove e reaproveite. Cota esgotada: o Codex termina sem arquivo; espere a renovação ou vá para o manual.
- Logado com chave de API, cada imagem é cobrada à parte na conta da pessoa: avise antes de um lote.
- Para volume alto, o caminho é a API de imagens da OpenAI, paga por imagem, com a chave da pessoa. Esta skill ainda
  não tem script para isso.

## Sempre

- Imagem gerada é ilustração. Ela não é foto real de lugar, paciente ou cliente, e o material mostra isso ("imagem
  ilustrativa", "imagens simuladas com IA").
- Rosto de pessoa real só com autorização dela.
- Marca e logo de terceiros ficam fora da imagem e do prompt.
- O prompt e as imagens de referência vão para a OpenAI pela conta da pessoa: dado sensível de cliente fica de fora
  (nome, endereço, documentos, telas com dados).
- Antes de mandar uma foto como referência, borre placa de carro, número da casa e rostos que não autorizaram (na skill
  antes-e-depois, campo `borrar` e `preparar_fotos.mjs`).
