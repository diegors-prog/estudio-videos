---
name: roteiro
description: Roteiro (copy falada) de vídeo curto pelo método kishotenketsu — anúncio de ~60 s ou post orgânico curto, para qualquer negócio, em português ou espanhol, pronto para gravar. Use para escrever um roteiro novo, uma variação de um anúncio aprovado, a versão em outro idioma, revisar um roteiro antes de gravar ou analisar um anúncio pelo método. Post orgânico começa pelo maestro, que chama esta skill com o molde e a pasta do post.
---

# Roteiro kishotenketsu

O método está em `references/metodo.md`. Antes de escrever, leia a seção 1 (os quatro tempos: abertura ou Ki,
desenvolvimento ou Shô, virada ou Ten, fecho ou Ketsu) e a 11 (glossário); as outras entram nos passos que as citam.

**Narrador** é quem fala para a câmera (em geral, o dono do negócio). Os fatos do negócio ficam em
`<pasta de trabalho>/conteudo/negocio.md` (a pasta de trabalho é a que a skill `preparar` guardou). Nesta pasta:
- `references/caminhos.md`: as regras de cada caminho além do roteiro novo.
- `references/producao.md`: metas de palavras e proporções por duração, frase como tomada, formatos e onde salvar.
- `references/espanhol.md`: espanhol rioplatense falado por brasileiro (voseo, glossário, botão, sons de risco).
- `references/negocio-modelo.md`: o modelo do `negocio.md`.
- `references/escrita-para-o-ouvido.md`: amostras da fala do narrador, frase que se ouve, fala separada das notas,
  versões, o gancho sozinho e o caminho da fala livre. Vale para todo roteiro: leia antes do passo 1.

Ferramentas (Node, sem instalar nada; `<skill>` é a pasta desta skill):
- `node "<skill>/scripts/cara-de-ia.mjs" "<arquivo>"`: aponta o que soa como texto gerado (travessão, "não é X, é Y",
  trio de efeito, fecho de efeito, palavra de redação, trecho sem pausa que não cabe numa respiração, frase que não
  cabe numa tomada, começo repetido), com a linha e uma sugestão. Não reescreve. Lê `.txt`, `.md` ou o
  `roteiro.json`. As regras estão em `scripts/lib/sinais.mjs`.
- `node "<skill>/scripts/voz-guia.mjs" "<arquivo>"`: lê a fala com a voz do computador (Windows, Mac; no Linux, com o
  espeak-ng) e grava um áudio de ensaio. Opcional: serve para a pessoa ouvir o ritmo antes de gravar; `--frases 1-2`
  lê só o gancho.
- `node "<skill>/scripts/narracao.mjs" "<arquivo>"`: grava ao lado a fala como se diz, uma frase por linha (números e
  dinheiro por extenso; siglas com `--siglas "ADK=a dê cá"`), e lista as siglas e os gêneros para conferir.

## Passo 0: qual caminho

- **Roteiro novo** → passos 1 a 7.
- **Post orgânico** (vem do maestro, com um molde), **variação** de um anúncio aprovado, **outro idioma**, **revisar
  antes de gravar**, **analisar anúncio aprovado**, **anúncio no ar com números** ou **fala livre** (a pessoa fala
  solto e o roteiro sai das frases dela) → leia a seção do caminho em `references/caminhos.md` antes do passo 1; ela
  diz quais passos rodam e o que muda neles.

## Passos

1. **Briefing.** Sem `negocio.md`, crie a partir de `references/negocio-modelo.md` com a pessoa, numa conversa curta, e
   guarde. Funções e garantia: confirmadas pela pessoa ou do `negocio.md`. Destino do clique e botão: confirmados para
   esta peça; sem confirmação, fala neutra e pendência. País, idioma, nicho com o recorte e duração: confirmados ou
   assumidos. Preço: só para o plano de teste. Desejáveis: um episódio real do narrador ligado ao tema (ou caso de
   cliente com permissão), palavras reais do público, verba e taxas do funil, métricas de peças anteriores. Sem a seção
   Tom preenchida, peça as amostras da fala (`references/escrita-para-o-ouvido.md`).
   *Concluído quando* cada item tem a origem anotada (confirmado, `negocio.md`, assumido ou `[dado real]`) na seção 1a
   do `roteiro.md`.
2. **Ficha prévia e perguntas.** Uma linha para cada: oferta (partida) e desejo real (chegada); subnicho (quem empacou,
   em que etapa, por quê); dor do produto; dor vizinha (incômodo de outro domínio da vida de quem paga, causado pela dor
   do produto: família, rotina, imagem, a experiência dele como cliente); mecanismo checável e diferente do que os
   concorrentes do país já prometem; nível de consciência, formato e destino; mercado e ferida; quem paga (método,
   seção 2). Pesquisa de uns 15 min: a Biblioteca de Anúncios da Meta com 2 ou 3 termos no país, os sites dos 2 ou 3 maiores
   do nicho e os comentários de 3 anúncios dele; 5 frases reais do público vão para a ficha. A Biblioteca recusa acesso
   automático: abra pelo navegador ou peça prints à pessoa. Se os concorrentes já prometem o mesmo mecanismo, troque o
   recorte ou a dor (outra função do `negocio.md`) ou faça da diferença checável do negócio o próprio mecanismo;
   mecanismo igual ao do concorrente, só com o ok da pessoa. No fim, uma rodada só de até 3 perguntas, numa mensagem,
   nesta prioridade: o que sustenta uma frase da fala (episódio, caso, número); o que decide um critério (destino,
   botão, garantia); o que serve ao plano de teste.
   *Concluído quando* cada linha é concreta a ponto de alguém poder discordar dela, a promessa dos concorrentes está
   anotada com a fonte e as perguntas foram feitas ou dispensadas.
3. **A virada primeiro.** Que dor causa a outra (causa, não parecença); o pensamento do espectador naquele segundo
   (nota de escrita); o mecanismo contra a saída habitual, que falha de verdade para esse público (se funciona em parte,
   diga onde não alcança), e contra a oferta do concorrente, se ele já vende algo parecido; a dúvida principal e a
   resposta (em quem já conhece a saída, ela costuma ser "por que não faço eu mesmo?" ou "meu app já não faz isso?").
   *Concluído quando* a virada cabe em quatro linhas (junção, quebra, mecanismo em contraste, objeção respondida), está
   na seção 1c e continua fazendo sentido com o produto apagado.
4. **Três aberturas**, de três famílias diferentes entre as seis do método (seção 3): dor vizinha, medo na medida,
   fato estranho, custo escondido, cena testemunhada (só com o `[dado real]` confirmado) e recusa; da quarta em diante,
   pode repetir família com assunto novo. Cada uma passa primeiro pelo teste do gancho sozinho
   (`references/escrita-para-o-ouvido.md`) e depois pelos quatro filtros da seção 3, respondidos sim ou não, com o
   motivo, numa linha por abertura: verdade (o público concorda calado?); longe do produto, com caminho de volta (e não é a dor do produto
   vista do outro lado do balcão?); não culpa ninguém; teste do domingo. O gancho se ouve uma vez só: frase de duplo
   sentido reprova.
   Resposta "médio", condicionada ou que dependa de `[dado real]` reprova. Compare família, assunto e virada com o que
   já foi usado (`negocio.md`). Cada abertura vem com a sua costura (primeira frase do Shô) e o seu eco no fecho.
   *Concluído quando* três aberturas passaram nos quatro filtros sem ressalva, com a família nomeada, e uma está
   recomendada com o motivo.
5. **Desenvolvimento, virada e fecho em blocos** (método, seções 4 a 6; colunas e proporções em `references/producao.md`).
   Uma ideia por bloco. Até a junção da virada, as camadas (fala, letreiro, cena, cartão) ficam no mundo do problema,
   sem a solução nem a dor do produto; o celular, por exemplo, pode. A pista do Shô mostra o sintoma, não a causa. O
   fecho traz o produto de passagem, ecoa a abertura e convida sem pedir.
   *Concluído quando* a tabela de blocos está completa e as palavras faladas, a duração, as proporções e o tamanho das
   frases estão dentro de `references/producao.md`.
6. **Alternativas**, antes da revisão: as aberturas que passaram no passo 4; de 5 a 10 fechos com o corpo intacto
   (marque quais ecoam a abertura); uma peça B, diferente na entrada, na virada e na emoção (teleprompter, virada em
   quatro linhas, contagem, duração e comparação com o que já foi usado). Todas na mesma meta de palavras.
   *Concluído quando* cada alternativa tem teleprompter e contagem.
7. **Revisão e entrega.** Primeiro a auditoria pelos Padrões de Publicidade da Meta (se houver uma skill de auditoria de
   políticas instalada, use-a), bloco a bloco, sobre fala, letreiros, cenas, cartões e cartela; texto principal, título
   e destino entram como pendência; risco escrito em palavras (alto, moderado, baixo). Corrija os riscos altos e, em
   espanhol, faça a passada de `references/espanhol.md`; em português, rode o `cara-de-ia.mjs` no teleprompter e
   ajuste ou justifique cada suspeita. Depois as 12 perguntas da seção 8 do método, cada uma
   respondida "passa" ou "não passa" (onde a pergunta procura um defeito, passa quem não o tem; pergunta sem dado para
   responder vira pendência, nunca "passa"; a pergunta 3 se responde parando a ~33% da fala), e os critérios abaixo,
   para a versão recomendada e as alternativas. Grave `roteiro.md` e `roteiro.json` onde `references/producao.md` manda
   (mais a narração, com o `narracao.mjs`; revisão pedida depois grava a v2 ao lado, sem sobrescrever) e entregue à
   pessoa: o roteiro recomendado, a duração, as alternativas numa linha cada, as pendências `[dado real]`
   separadas entre as que mudam a fala (bloqueiam a gravação) e as que só servem à campanha, e até 3 decisões.
   *Concluído quando* nenhum "não passa" ficou sem ajuste ou justificativa, o plano de teste (no post, o texto do post, a
   palavra e a mensagem) está na seção 7 do `roteiro.md` e as frases de cada `roteiro.json` são as do teleprompter,
   letra por letra. Critério reprovado não sai como pronto: reescreva, ou entregue como "reprovado no critério N", com a
   decisão para a pessoa.

## Critérios (qualquer falha reprova)

1. Abertura de uma família do método, verdadeira a ponto de o público concordar calado, com volta natural até o
   produto, aprovada no teste do domingo e nova (família ou assunto) frente às já usadas.
2. Virada em que uma dor causa a outra, com mecanismo em contraste com a saída habitual (e com o concorrente, se ele
   vende algo parecido) e ao menos uma dúvida respondida antes do convite; nova frente às viradas usadas no mesmo
   público.
3. Produto só no fecho, na faixa de `references/producao.md`, em meia frase, sem preço.
4. O narrador fala como ele mesmo (eu, a gente): a primeira pessoa sobre o trabalho que ele faz (`negocio.md`, Tom) já
   cumpre; um episódio dele pede `[dado real]`, e sem ele a peça passa com ressalva e a pergunta vai para as pendências.
5. Frases dentro de `references/producao.md`; no anúncio, palavras faladas e duração também. No post orgânico, a
   duração é só informação e não reprova.
6. Espanhol para Argentina ou Uruguai inteiro no voseo.

## Sempre

- **Dado real.** Entra sem confirmação: cena típica do ofício, sem nome, número, data ou fato atribuído a alguém; as
  funções e a garantia do `negocio.md`. Pede `[dado real]`: episódio do narrador ("eu vejo isso toda semana", "um
  cliente meu"), caso de cliente, número, prazo, recurso novo. O teleprompter e o `roteiro.json` levam só a versão
  segura; a frase que depende do dado vai como variante (f02b) no `roteiro.md`, dizendo qual frase ela troca. Número
  público com fonte vai para a ficha e o plano; na fala, só com o ok da pessoa.
- **Texto aprovado não muda.** Melhoria vira versão ao lado (f03b, AD10b); só erro de transcrição se corrige.
- Escreva só o que o narrador diria em voz alta sem constrangimento e o produto cumpre à risca (método, seção 3,
  recusa).
