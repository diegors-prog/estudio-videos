# Texto animado: 12 entradas medidas em quadros

Jeitos de fazer uma palavra ou frase entrar na tela, com a duração em quadros a 30 fps (1 quadro = 0,033 s), a curva
do GSAP e quando cada um combina. O mostruário está em `exemplos/texto-animado.html`: as 12 em sequência no quadro
vertical, 2 s cada; copie o bloco da que quiser para a sua cena e troque o seletor e o tempo.

## Regras que valem para todas

- **Na palavra.** A entrada começa no segundo em que a palavra é falada (`at("palavra")` na cena do vídeo falado),
  nunca antes. Texto que chega antes da voz entrega a fala; o que chega 6 quadros depois parece atrasado.
- **Uma entrada forte por frase.** Carimbo, mola e contador chamam o olho; dois na mesma frase brigam. O resto da
  frase entra com uma das discretas (sobe da fenda, palavra na fala, desfoque).
- **Saída mais curta que a entrada.** Sair leva de metade a dois terços dos quadros de entrar, com a curva espelhada
  (`power2.in` se entrou com `power2.out`). Quando a cena corta, o texto nem precisa sair.
- **Render sempre igual.** Nada de `Math.random`, `onUpdate` ou `tl.call` mexendo no texto: troca de letra ou de
  número é `tl.set` quadro a quadro, numa sequência fixa, e digitação é a variável `--p` com `steps(n)`.
- **Legível parado.** Pause no último quadro de cada entrada: o texto tem que estar inteiro, nítido, com 28 px ou mais
  e dentro da área de ação (y 200 a 1180 no vídeo falado).

## As 12

| # | Nome | Quadros | Curva | Combina com | Cuidado |
|---|---|---|---|---|---|
| 01 | Carimbo | 5 | `power4.out`, escala 1,25 → 1 | uma palavra que fecha a ideia ("aprovado", "pronto") | mais de um por vídeo vira barulho; pede som de impacto curto |
| 02 | Mola | 12 | `back.out(1.6)`, escala 0,8 → 1 | número ou rótulo curto que aparece contente | em frase longa a mola sobra; o pico passa uns 8% do tamanho final, deixe folga na borda |
| 03 | Sobe da fenda | 10 por palavra, 3 entre uma e outra | `power3.out`, de 105% abaixo dentro de uma máscara | frase de 2 a 5 palavras, título de cena | a máscara corta acento e perna de letra se a linha for justa: dê `line-height` 1,05 ou mais |
| 04 | Palavra na fala | 6 por palavra | `power2.out`, opacidade e 24 px | legenda forte, frase que a pessoa diz devagar | cada palavra no seu `at()`; sem a fala medida, a reserva fixa desanda do ritmo |
| 05 | Digitação | 1 a 2 por letra; cursor pisca 15 quadros depois | `steps(n)` na variável `--p` | código, comando, busca, mensagem | a caixa do texto tem a largura do texto (senão o recorte anda no vazio); mais de 30 letras demora: mostre o começo digitado e o resto já escrito |
| 06 | Contador | 20 a 30 | `power2.out`, um valor por quadro | número que é a prova da fala | o último quadro mostra exatamente o número escrito; fonte de largura fixa (`tabular-nums`) para não tremer |
| 07 | Marca-texto | 10 | `power2.out`, faixa de 0 a 100% da esquerda | o trecho que a pessoa quer que fique na cabeça | uma marcação por tela; a faixa vai atrás do texto (a palavra precisa de `z-index: 0`, senão a faixa some atrás do fundo) e a letra escurece junto com ela |
| 08 | Risco | 8, e 6 depois o texto apaga a 40% | `power2.inOut` | o jeito errado, o mito, o preço velho | sempre com a versão certa logo em seguida, senão a tela fica só com o erro |
| 09 | Troca de palavra | 8 | `power3.inOut`, a velha sobe e sai enquanto a nova sobe e entra | "não é a ferramenta, é a camada" dito em voz | a caixa tem a largura da maior palavra; troca curta demais (menos de 6) parece falha |
| 10 | Embaralha e assenta | 14 | letras trocadas quadro a quadro, assentando da esquerda | palavra técnica, nome de conceito, revelação | sequência fixa de letras (nada sorteado); use em uma palavra só, com fonte larga |
| 11 | Espaço que fecha | 18 | `expo.out`, `letter-spacing` 0,5em → 0 | título de abertura, nome de seção | palavra curta (até 8 letras): a palavra larga estoura a tela no começo |
| 12 | Desfoque que foca | 10 | `power2.out`, desfoque 14 px → 0 | frase de transição, a ideia que "fica clara" | desfoque pesa no render: uma camada de texto, nunca a cena inteira |

## Como escolher

- Pela fala, não pelo gosto: a palavra que a pessoa enfatiza pede entrada forte (01, 02, 06, 07); a frase que só
  conduz pede discreta (03, 04, 12).
- Pelo que a palavra é: código e mensagem digitam (05), número conta (06), erro risca (08), comparação troca (09).
- Duas cenas seguidas com a mesma entrada forte cansam; alterne com uma discreta.
- No vídeo falado, marca-texto, digitação e contador já existem prontos no `motion.js` (`M.marca`, `M.digita`,
  `M.conta`, no `references/movimento.md` de lá); o texto adesivo é o efeito 12 do catálogo dos 15.
