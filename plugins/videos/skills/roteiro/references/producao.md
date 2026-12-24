# Produção: metas, gravação e entrega

## Ritmo

Medido num anúncio real de um narrador brasileiro (dezembro de 2026), depois da edição: ~2,75 palavras por segundo em
português e ~2,9 em espanhol. Uma conta conservadora usa 2,3, o que sobra respiro. Meça o narrador desta peça: leia o teleprompter em
voz alta com cronômetro e, se der muito diferente, troque os números. Conte as palavras na forma falada: "100%" são três
("cem por cento"), "30" é uma ("trinta").

## Metas por duração

A fala é o vídeo menos a cartela final (~2,5 s no anúncio; post orgânico sem cartela usa a duração inteira). No
anúncio, a meta vale e reprova. No post orgânico, ela é só referência: a fala tem o tamanho que a ideia pede, do começo
ao fim, e nada sai só para caber no tempo; informe a duração estimada e siga. As proporções abaixo valem para os dois.

| Vídeo | Fala | Português | Espanhol |
|---|---|---|---|
| post de 30 s | ~30 s | 70 a 80 | 75 a 85 |
| post de 45 s | ~45 s | 105 a 120 | 115 a 128 |
| anúncio de 60 s | ~57 s | 130 a 150 | 140 a 160 |

Post de outra duração (25 a 45 s): palavras = segundos de fala × 2,3 a 2,65 (PT) ou × 2,5 a 2,8 (ES); 25 s dá 58 a 66
(PT) e 63 a 70 (ES).

Duração estimada = palavras faladas ÷ 2,75 (PT) ou ÷ 2,9 (ES) + 0,5 s por pausa longa + cartela.

## Proporções (sobre a fala, sem a cartela)

- Abertura (Ki): até ~8%.
- Junção da virada (primeira menção à dor do produto, primeiro cartão de chat): a partir de ~35%.
- Virada (Ten): até ~72%.
- Produto: começa entre ~72% e ~82%, em até ~12 palavras (da primeira menção à última frase sobre ele, sem contar a
  chamada); eco da abertura em até ~5 palavras (todas as frases que devolvem a abertura). O resto do fecho é o convite
  e, se houver `[dado real]`, o motivo do narrador.
- Não coube: a garantia vai para a cartela (ou para a primeira conversa, com destino formulário ou conversa) e sai a
  frase sem função; o produto fica na faixa.

## Frase = tomada

Na gravação, o narrador lê cada frase 2 ou 3 vezes, e a edição escolhe a melhor tentativa de cada frase e só usa frase
inteira.

- Cada frase cabe numa respiração: até ~15 palavras faladas (~5 s). Frase maior se divide entre orações, antes de
  "que", "porque" ou "e"; entre artigo e nome, nome e complemento, verbo e objeto, nunca. Passou pouco das 15, fica
  inteira.
- Ids `f01`, `f02`… O texto é o que ele vai ler; depois da gravação, o `roteiro.json` passa a ser o texto como foi
  falado.
- Marcas de voz (`/` respiro curto, `//` pausa longa) ficam em linha própria entre as frases do teleprompter, nunca
  dentro do texto; o `roteiro.json` não as leva. A edição costuma emendar as frases com ~0,3 s: as pausas longas a
  manter vão listadas no fim do teleprompter.

## Camadas e cartões

Cartões (chat do atendimento, mensagens não lidas, contador, chamada, cartela) ocupam a tela inteira, no fundo da marca,
sem barra de status, hora nem ícone de app; o chat e as mensagens entram da junção da virada em diante. Balão, chat ou
notificação por cima de uma cena (filmagem ou imagem), só dentro de um celular em cena: sobrepostos, parecem
notificação do sistema, o que arrisca a política de anúncios.

## `roteiro.md`, nesta ordem

1. **1a Briefing** (cada item com a origem; no post orgânico, também o molde, a forma usada e o que foi ajustado ao
   método), **1b Ficha prévia**, **1c Virada em quatro linhas** (com o pensamento do espectador marcado como nota de
   escrita).
2. **Roteiro recomendado**: tabela bloco | tempo (Ki, Shô, Ten, Ketsu) | faixa em segundos | frases | fala | letreiro
   (frase de impacto) | cena (apoio ou cartão) | emoção | voz | som.
3. **Teleprompter**: as frases numeradas, com as marcas entre elas; no fim, palavras faladas, duração estimada e as
   pausas longas que a edição deve manter.
4. **Folha de gravação**:
   - por frase, a intenção (método, seção 7) e as palavras de risco com a sílaba forte em maiúsculas (`to-KÁ`; em espanhol,
     pela lista de `espanhol.md`);
   - como gravar: o teleprompter lido em voz alta com cronômetro antes; cada frase 2 ou 3 vezes seguidas, com ~1 s de
     silêncio entre as tentativas; errou, recomeça a frase inteira; voz de conversa, não de locutor; nomes, marca e
     palavras estrangeiras ensaiados antes.
5. **Revisão**: a auditoria, as 12 respostas da seção 8 do método e os critérios.
6. **Alternativas**.
7. **Plano de teste**: a pergunta ao mercado, o sinal de cada bloco (método, seção 9) e quando desligar; metas e
   montagem da campanha, com o que falta à vista (se houver skills de campanha instaladas, elas fazem essa parte). Fora
   do Brasil, réguas em dólar, com a cotação e a data.
8. **Pendências** e **Assumi**.

Post orgânico: no lugar do 7, o texto do post, a palavra da chamada e a mensagem do direct.

## `roteiro.json`

O formato que a skill `assistir-video` (`--roteiro`) lê:

```json
{
  "idioma": "pt",
  "fonte": "roteiro, 2026-12-08, versão recomendada",
  "frases": [
    { "id": "f01", "texto": "O jardim mais bonito da rua quase nunca é o que dá mais trabalho." },
    { "id": "f02", "texto": "E não é sorte de quem tem a mão boa para planta." }
  ]
}
```

## Onde salvar

`<conteudo>` é `<pasta de trabalho>/conteudo`.

- Anúncio: `<conteudo>/roteiros/<id>/` (ex.: `ad11-pt`).
- Post orgânico: a pasta do post do maestro, `<conteudo>/posts/<conta>/<data>-<slug>/`, com um JSON por versão
  (`roteiro-A.json`, `roteiro-B.json`, `roteiro-C.json`).
- Variação: pasta própria (`ad10b-pt`), uma por variação que for gravar; a do aprovado fica como está.
- Análise de anúncio aprovado: `analise.md` em `<conteudo>/roteiros/<id>-analise/`.
