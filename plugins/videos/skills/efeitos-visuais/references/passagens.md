# Passagens entre cenas

A passagem liga a saída de uma cena à entrada da próxima. Boa passagem é a que o olho não percebe como troca: ele
continua no mesmo lugar e na mesma velocidade. Corte seco na palavra da fala continua sendo o padrão; passagem animada,
no máximo 3 ou 4 por vídeo.

## Três regras

- **Mesma curva, mesma duração dos dois lados.** A cena que sai e a que entra fazem o mesmo movimento, no mesmo tempo.
- **O olho fica onde estava.** O que a cena nova mostra primeiro aparece onde a velha terminou: o ponto da íris, o
  elemento de contato, o lado de onde a lateral entra.
- **A velocidade passa adiante.** Cena que termina em movimento entrega para uma que começa no mesmo movimento, na
  mesma direção e velocidade. Freada no fim de uma ("out") seguida de arrancada na outra ("in") parece um tranco.

## As cinco

| Passagem | Quadros | Curva | Quando | Como |
|---|---|---|---|---|
| Íris | 15 | `power2.inOut` | o detalhe vira o assunto (o botão, o número, o rosto) | no vídeo falado, `"transicao": "iris"` e `"ponto"` no trecho |
| Lateral | 12 a 14 | `expo.inOut` | o próximo item de uma sequência | no vídeo falado, `push` (sobe) ou `whip` (de lado) |
| Fenda | 12 | `power3.inOut` | capítulo novo, mudança de assunto | no vídeo falado, `"transicao": "fenda"` |
| Ponto de contato | 14 a 18 | `power2.inOut` | um elemento existe nas duas cenas (o cartão que vira tela, a palavra que vira título) | à mão, com corte seco (abaixo) |
| Câmera contínua | o que durar o movimento | `power1.in` e `power1.out` | as duas cenas são partes de um mesmo espaço (etapa 1 e etapa 2, antes e depois) | à mão, com corte seco (abaixo) |

Íris e fenda funcionam com qualquer das duas cenas desenhada por cima: a que entra abre por um recorte (`clip-path`) e
a que sai ganha um buraco do mesmo tamanho (`mask-image`), os dois pela mesma variável CSS (`--iris`, `--fenda`). Fora
do vídeo falado, copie `M.entra_cena` e `M.sai_cena` do `assets/motion.js` dele.

## Ponto de contato, à mão

Nos últimos quadros da cena A, o elemento vai até o lugar, o tamanho e a cor exatos que ele tem no primeiro quadro da
cena B. A cena B começa com ele já ali, e o corte é seco: quem olha vê um elemento só, que cresceu.

```js
// cena A: o cartão vira o painel da cena B (x 60, y 220, 960 x 900, cantos de 28 px) nos últimos 15 quadros
tl.to("#CENA-cartao", { left: 60, top: 220, width: 960, height: 900, borderRadius: 28, duration: 0.5, ease: "power2.inOut" }, D - 0.5);
// cena B: o painel nasce nesse lugar, com a mesma cor; o conteúdo dele entra depois, não no primeiro quadro
```

## Câmera contínua, à mão

A câmera da cena A termina andando e a da cena B começa andando, na mesma direção e velocidade. Com `power1.in` e
`power1.out`, a velocidade na ponta é o dobro da média: para chegar à emenda a `V` px por segundo em `T` segundos, a
distância de cada lado é `V × T / 2`.

```js
const V = 360, T = 0.8; // 12 px por quadro a 30 fps, nos dois lados
// cena A: acelera para a esquerda e chega à emenda a V
tl.to("#CENA-cam", { x: -(V * T) / 2, duration: T, ease: "power1.in" }, D - T);
// cena B: sai da emenda a V, na mesma direção, e para
tl.fromTo("#CENA-cam", { x: (V * T) / 2 }, { x: 0, duration: T, ease: "power1.out" }, 0);
```

## Conferir a emenda

Antes do render inteiro, cada passagem passa pela prova:
`node "<skill>/../antes-e-depois/scripts/prova.mjs" "<projeto>" --emenda <segundo da troca> --dur 3` renderiza 3 s a
partir de 1 s antes da troca e monta a folha com os quadros 1, 2, 6 e 12 de cada lado. No último quadro de uma cena e
no primeiro da outra:

- nenhum quadro só com o fundo (a cena nova chegou tarde ou a velha saiu cedo);
- o elemento que o olho segue está no mesmo lugar dos dois lados;
- no contato e na câmera contínua, o elemento anda a mesma distância, na mesma direção, do quadro -2 ao -1 e do +1 ao
  +2;
- sem clarão: o brilho geral não pula de um quadro para o outro.
