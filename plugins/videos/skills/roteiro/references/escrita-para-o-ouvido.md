# Escrita para o ouvido

Vale para todo roteiro desta skill. O roteiro é lido em voz alta pela pessoa, uma vez, e ouvido uma vez só por quem
passa o dedo na tela: ele é escrito a partir do jeito que ela fala, não do jeito que se escreve. `<skill>` é a pasta
desta skill.

## Amostras da fala

Antes da primeira linha, ouça a pessoa falando sem roteiro: 2 a 5 minutos de um áudio que ela mandou para alguém, de
uma live, de um vídeo antigo ou de uma fala livre gravada agora (seção "Da fala livre ao roteiro"). Com a transcrição na
mão, anote na seção Tom do `negocio.md`:

- as palavras e expressões dela, inclusive as que ligam uma ideia na outra ("aí", "então", "por exemplo", "tipo
  assim") e as que ela nunca diz;
- o tamanho das frases: conte as palavras de 10 frases seguidas e anote o meio da lista;
- como ela abre e fecha um assunto, e onde faz graça ou provoca;
- os exemplos que ela puxa sem pensar (o cliente, a ferramenta, a situação do dia a dia).

Cada frase do roteiro tem que soar como uma frase dessas amostras. A que só cabe num texto escrito volta para a mesa.

## Frase que se ouve

O tamanho máximo (uma respiração) está em `producao.md`, "Frase = tomada". Além dele:

- uma ideia por frase, com o sujeito perto do verbo e a palavra que importa no fim, onde a voz pousa;
- o caso concreto no lugar da categoria: "a clínica que perde a agenda da sexta" no lugar de "empresas de vários
  setores";
- um número por frase, redondo quando o exato não muda nada, e dito como a pessoa diz;
- sigla ou termo técnico explicado na primeira vez, com as palavras de quem ouve, ou fora da fala;
- cada frase responde à anterior (causa, exemplo, consequência, objeção). Se duas frases trocam de lugar sem perda,
  sobra uma ou a ordem está errada.

Leia em voz alta, ou ouça a voz-guia (`scripts/voz-guia.mjs`): onde a leitura emperra, reescreva. O `cara-de-ia.mjs`
aponta o que soa como texto gerado; a lista de sinais está em `scripts/lib/sinais.mjs`.

## Ideia do começo ao fim, sem meta de tempo

Meta de palavras e de duração só onde `producao.md` pede. O vídeo de conteúdo (explicar, demonstrar, ensinar) e o
caminho da fala livre não têm meta: nenhuma frase sai nem se espreme para caber num tempo. O critério é a ideia
central numa frase, escrita no topo do `roteiro.md`, e cada frase da fala servindo a ela e respondendo à anterior. A
duração que o `cara-de-ia.mjs` e o `narracao.mjs` mostram é só informação.

## Fala de um lado, notas do outro

- O `roteiro.json` e o teleprompter levam só o que se diz. Decisão, fonte, alternativa, dúvida e instrução de cena vão
  para o `roteiro.md`.
- `node "<skill>/scripts/narracao.mjs" "<roteiro.json>"` grava ao lado a narração: uma frase por linha, com número,
  dinheiro, porcentagem e hora por extenso. Siglas ficam como estão e voltam numa lista: pergunte à pessoa como ela
  diz cada uma e rode de novo com `--siglas "ADK=a dê cá"`. O gênero do número ("duas pessoas") é adivinhado pela
  palavra seguinte e também volta numa lista para conferir.

## Versões

A primeira entrega é a v1. Cada rodada de mudança que a pessoa pedir grava arquivos novos com o sufixo da versão
(`roteiro-v2.md`, `roteiro-v2.json`; no post com três versões, `roteiro-A-v2.json`), com uma linha por mudança no topo
do `.md` dizendo o que mudou e por quê. Nada sobrescreve a versão anterior: a pessoa pode querer voltar a uma frase
de antes.

## O gancho sozinho

Antes de escrever o resto, ouça só o gancho, uma vez: `voz-guia.mjs "<arquivo>" --frases 1-2`, ou leia para alguém
que não sabe o assunto. Passa quando, depois de ouvir uma vez, dá para dizer do que o vídeo trata e sobra uma pergunta
que se quer ver respondida. Precisou ouvir duas vezes, ou a pergunta que sobrou é "do que ele está falando?",
reescreva. Esse teste vem antes dos filtros de abertura do passo 4, não no lugar deles.

## Nada inventado

Relato, preço, resultado, depoimento, prazo e número seguem a regra "Dado real" da SKILL.md. O que a pessoa contou nas
amostras ou na fala livre vale como confirmado por ela, no sentido em que ela contou; número dito de passagem ainda
pede a fonte se for para a tela.

## Da fala livre ao roteiro

Para quem explica melhor falando do que escrevendo. A pessoa grava de 2 a 5 minutos sobre o assunto, como se
explicasse para um amigo, sem roteiro (o celular serve).

1. **Transcrever.** Com a skill `video-falado`: projeto novo (`novo.mjs`), depois `tomadas.mjs transcrever` e
   `tomadas.mjs livre`. As frases ditas ficam em `captions/frases.json` e as muletas, repetições e recomeços em
   `gravacao/limpeza.json`.
   *Concluído quando* a transcrição está separada em frases e a lista de limpeza existe.
2. **Enxugar mantendo as frases dela.** Saem as muletas, os recomeços (fica a última tentativa), a ideia repetida e o
   desvio que não serve à ideia central. Duas metades de frase ditas em duas vezes podem virar uma. Muda a ordem só
   quando a sequência quebra a resposta de uma frase à anterior. Nenhuma palavra dela troca por outra "melhor"; frase
   nova, só uma ponte curta, marcada como sua no `roteiro.md` para ela aprovar.
   *Concluído quando* cada frase do roteiro é uma frase dela (ou uma ponte marcada) e a lista do que saiu, frase por
   frase, está no `roteiro.md`.
3. **Marcar o que a tela mostra.** Para cada frase, a palavra, número, nome ou passo que precisa aparecer na tela vai
   na coluna de letreiro da tabela de blocos (`producao.md`); no vídeo falado, vira palavra grande ou cena.
   *Concluído quando* cada frase com termo técnico, número ou passo tem a sua marcação, e as outras estão sem.
4. **Conferir e entregar.** `cara-de-ia.mjs` e `narracao.mjs` sobre o `roteiro.json`; leitura em voz alta pela
   própria pessoa. Entregue a v1 com a transcrição original ao lado.
   *Concluído quando* a pessoa leu a v1 em voz alta e disse se soa como ela.

Se a própria fala livre já saiu boa, ela pode ser o vídeo: a skill `video-falado` monta a gravação direto pelo modo
"fala livre" do passo 4, sem regravar.
