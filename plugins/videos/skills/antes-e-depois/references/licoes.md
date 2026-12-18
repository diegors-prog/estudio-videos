# Lições

Cada regra abaixo veio de um erro que um revisor ou um teste pegou nos três projetos que deram origem a esta skill
(reforma de 3 cômodos, paisagismo de uma casa simples e o projeto-piloto, uma casa no litoral) ou nos testes do motor
e da composição. É a lista do passo 8 e a lista de quem criar um pacote visual novo. O que o motor já garante está
marcado "(o motor faz)", e o que o `compor.mjs` garante, "(o compor.mjs faz)": continue conferindo no snapshot e na
folha.

## Revelação e trocas de cena

- **A emenda entre antes e depois fica sempre escondida sob o revelador.** O rolo cobre a emenda de -110 a H+480 e a
  cortina de folhas de -520 a W+520 (o motor faz). Conferir: snapshot no meio de cada revelação.
- **O revelador entra e sai inteiro da tela, com o cabo.** No teste de reforma, o cabo do rolo aparecia no fim da
  passada; agora o rolo e a emenda percorrem a mesma distância (o motor faz). Conferir: snapshot no fim da revelação.
- **A cortina de folhas começa e termina fora da tela.** As pontas das folhas apareciam na borda antes e depois da
  passagem, até a margem crescer (o motor faz).
- **A cortina é cheia no meio**: um galho central com as folhas nascendo dele, mais folhas de miolo. Havia um vão bem
  em cima da emenda (o motor faz).
- **Só a raiz do vídeo tem fundo; cada cena é transparente.** O fundo de cada cena cobria a anterior e aparecia uma
  faixa escura na troca (o motor faz). Conferir: snapshot no meio de cada troca.
- **Quando o final usa a mesma imagem da última cena, ele continua nela, sem troca** (`final.continua`, automático). A
  troca rápida sobre a mesma foto parecia um tranco.
- **A foto ocupa sempre a tela inteira, sem véu escuro por cima.** A noite é tinta azul multiplicada seguida da foto
  noturna, como um interruptor.

## Texto na tela

- **Todo texto fica dentro da área segura** (os limites estão em `references/cenas-e-tempos.md`, seção "Área segura e
  tamanhos mínimos").
  No teste de paisagismo, o gancho, a chamada e o aviso passavam do limite. O build avisa, o check confere; mude `etq`,
  encurte o texto ou diminua até o mínimo.
- **Notas grandes o bastante para o celular, e nada abaixo do mínimo** (tamanhos na mesma seção). As notas do teste
  de reforma tinham 46 px e ficavam pequenas no celular (o motor fixa o tamanho das notas e avisa abaixo do mínimo).
- **Etiquetas com folga entre si e longe das setas das outras notas.** No teste de paisagismo, PEDRISCO e PISANTES se
  encostavam e a etiqueta do pergolado cobria a ponta da seta do jardim vertical. Conferir: snapshot com todas as notas
  na tela.
- **O sublinhado do final passa longe das outras linhas.** No teste de reforma, ele caiu em cima da linha de baixo.
- **Texto parado enquanto é lido.** A câmera anda até a revelação e depois que as notas saem; com as notas na tela ela
  fica parada em 1,04 (o motor faz). Etiqueta nova entra batendo e fica quieta.
- **Gancho legível no quadro 0**: o quadro 0 é a miniatura nos apps. Sem gancho, o check acusa quadro 0 vazio.
- **Cada linha fica na tela o tempo de ler** (a regra de leitura está em `references/cenas-e-tempos.md`, em "Tempos"
  e "O final"). No teste rápido, o aviso de 10 palavras pedia 2,63 s e o final era curto demais (o build calcula e
  avisa quando `final.dur` não dá).
- **Aviso curto**, em até 2 linhas: "imagens simuladas com IA a partir das fotos da casa" (ou "fotos reais do antes e
  do depois", na obra pronta). O aviso longo do teste de paisagismo saía da área segura e foi encurtado.
- **Um foco laranja por vez**: só as setas e o sublinhado são laranja.
- **Notas curtas, em caixa alta, com o nome do que se vê** (até uns 22 caracteres, de 1 a 3 por cena). Preço, marca,
  medida e nome científico vão para o REVIEW.md.

## Setas

- **A seta aponta para o objeto na imagem atual.** Toda imagem gerada de novo pede `preparar_fotos.mjs --video`, ler
  os `alvo` de novo na grade (`grade.mjs --video`) e um snapshot: no projeto-piloto, uma imagem refeita mudou 4 alvos.
- **A etiqueta fica fora do alvo da própria seta** (o build avisa quando cobre).
- **O alvo fica na parte da imagem que aparece no vídeo** (a faixa visível está em `references/cenas-e-tempos.md`,
  seção "Coordenadas").

## Imagens

- **O antes é a foto real do cliente, recortada em 2:3 antes de editar.** Nos testes o antes também foi gerado por IA;
  num vídeo de cliente, nunca.
- **A foto do cliente chega no arquivo original.** As fotos do projeto-piloto vieram pelo WhatsApp (1200x1600, de 280 a
  440 KB): a preparada já saía mole e com blocos de JPEG, e o gerador inventou a textura que faltava. Peça o original
  (Google Fotos: Baixar; WhatsApp: como Documento); o `novo_projeto.mjs` e o `preparar_fotos.mjs` avisam.
- **Objeto pedido em lugar exato só é gerado com a guia confirmada.** O pergolado pedido "só no trecho plano" avançou
  sobre a rampa nas primeiras tentativas, até a guia vermelha limitar o lugar.
- **O mesmo lugar tem o mesmo projeto em todas as vistas**: a mestre aprovada vai de referência (só do desenho) e as
  vistas são comparadas lado a lado. O pergolado mudou de desenho de uma foto para outra antes disso.
- **Imagem de IA que vai de referência serve só para o desenho.** Uma vista do projeto-piloto, gerada com a mestre de
  referência e "use exatamente o mesmo projeto", mudou o enquadramento e a sombra e saiu com cara de render. O prompt
  manda copiar o que é e onde fica; textura, nitidez, luz e cores vêm da foto.
- **Na vista oposta, o `muda` diz como os lados se invertem e o que sai do quadro.** Na lateral do projeto-piloto, o
  canteiro foi para a esquerda e os pisantes para a direita; no quintal, o deck ficou fora da 2ª vista.
- **Planta da região, descrita pela forma.** A palmeira de uma casa do litoral sul saiu como rabo-de-raposa; ali o
  natural era butiá ou jerivá.
- **Noite e decor são edição do depois em uso (o composto)**, nunca de outra noite ou decor: as três camadas saem
  alinhadas no pixel e a troca no vídeo fica limpa.
- **Imagem errada se gera de novo**, com guia, âncoras e `muda` melhores. O remendo por colagem do projeto-piloto só
  servia para uma imagem e só rodava no Windows. A composição do `compor.mjs` não é remendo: só devolve a própria foto.
- **Corrigir também é gerar de novo a partir da preparada; editar a imagem gerada piora a textura.** As imagens com
  mais cara de pintura do projeto-piloto eram de 3ª e 4ª passada: num gramado, o detalhe fino caiu de 11,3 para 5,3 em
  três passadas, e a saturação da noite subiu de 24,6 para 31,9 entre a v1 e a v3.
- **A 1ª linha do prompt diz que é foto real de celular, e o "Fica idêntico" inclui a aparência.** O único pedido de
  foto era a última linha ("foto realista de celular"), e as âncoras travavam só posição, forma, cor e tamanho: o
  gerador redesenhou céu e paredes com textura própria e achatou os tons (a faixa de 10% a 90% do brilho encolheu de
  14% a 21%).
- **Vocabulário de entrega, não de catálogo.** O texto antigo pedia grama "verde-esmeralda uniforme", "canteiro
  florido", muro e fachada repintados e, à noite, "céu azul-escuro profundo" e luz "aconchegante". Vieram grama de
  tapete, palmeira adulta, clúsia esférica, seixo branco uniforme e céu noturno azul-marinho chapado. O `muda` diz como
  fica no dia da entrega (mudas espaçadas, terra aparecendo, grama em placas com emendas), muro e fachada só mudam se o
  cliente pediu, e o prompt.mjs avisa palavra de catálogo.
- **Confira o PROMPT USADO.** O Codex reescreve o pedido antes de chamar o gerador, e nada disso ficava registrado.
  Agora o gerar.mjs pede que ele devolva o texto que usou e o grava em `_codex/<foto>-<camada>.prompt-usado.txt`;
  avisa quando falta ou veio com menos de 60% do tamanho do pedido.
- **Na aprovação, a pergunta é "parece foto do mesmo celular?"** A aprovação conferia âncoras, câmera, vistas, texto e
  plantas, nunca a textura, e as folhas eram miniaturas. O `conferir.mjs realismo` mostra céu, parede e chão em 1:1 e
  2x ao lado do antes. Reprova: céu com estrias, rejunte desenhado, grama de tapete, planta recortada, muro que clareou.
- **Placa, rosto e número da casa borrados antes de a foto ir para a IA**, e conferidos também nas imagens geradas.
- **Dois objetos novos perto um do outro pedem uma guia cada.** No teste de 10/12, o deck pedido "no canto onde os
  muros se encontram" saiu colado no último pilar do pergolado (naquela vista, o canto é onde o pergolado termina) e
  parecia estar ao lado dele. O `muda` diz a profundidade ("no gramado, à frente da cerquinha") e cada objeto tem a
  sua guia.
- **De dia nada acende.** No teste de 10/12, com "fogo de chão" no `muda` e sem "apagado", o Codex acendeu o fogo em
  pleno sol, e o deck e as cadeiras vieram com madeira lisa de catálogo nas duas IAs. O prompt agora manda fogo e
  luminárias novos apagados e madeira com veio e diferença de tom entre as tábuas; fogo aceso à noite vai em `luzes`.

## Composição

- **A IA redesenha a foto inteira, por isso a composição.** Nos 8 pares do projeto-piloto, céu, muros, gramado e piso
  que deviam ficar voltaram com textura, cor e luz novas, e o gerador do Codex não aceita máscara. O `compor.mjs` deixa
  a IA só onde ela mudou de verdade: nos testes, com os padrões, 70,4% e 59,9% da imagem voltaram a ser a foto, bit a
  bit. Na segunda, a IA tinha refeito sem pedido a grama de baixo, que ficou da IA; com `limitar` na faixa da obra,
  81,4%. A pessoa aprova o composto. Conferir: a folha da composição e o recorte da borda, a cada imagem.
- **A máscara pega tudo o que a IA mexeu, inclusive o que ninguém pediu**: gramado refeito, nuvens no céu, um tijolo
  falso na parede. Sai com `excluir` ou `limitar`.
- **Objeto novo da mesma cor do fundo sai cortado se a máscara olha só a cor** (meia agave, espeto de luz sem a
  cabeça). A `estrutura` pega a diferença de bordas (o compor.mjs faz, com limiar 8 de padrão); se ainda cortar,
  `incluir` no objeto ou `estrutura` menor.
- **Zona marcada antes de gerar corta objeto novo.** A IA põe as coisas onde quer: no teste da 0.4.0, as zonas
  desenhadas antes de gerar cortaram em linha reta uma palmeira junto ao muro, meia cadeira e a sombra das ripas, e só
  uma das 3 fotos deu aviso. Zona se marca ou se ajusta depois de ver a imagem da IA. O compor.mjs avisa e pinta de
  amarelo na folha onde a mudança atravessa a borda de um `limitar` ou `excluir`. Rodado depois nas 22 imagens do
  teste com vídeo, que já tinham passado pela conferência a olho, achou um deck cortado que tinha passado; o aviso também
  sai onde a IA só repintou grama, cerca ou parede (ΔE de 8 a 18), e aí não há o que mudar.
- **Remoção fina pedida pode voltar** (o conector da mangueira voltou no teste): cano, fio ou poste a remover pedem
  `incluir`.
- **Sombra e luz da IA**: a sombra que cai fora da área da IA é cortada e some aos poucos; a luz incoerente dentro dela
  (sol num muro que, na foto, está na sombra) continua lá. Inclua a sombra, aceite ou gere de novo. Para prevenir,
  `na_sombra` lista o que está na sombra, e o prompt manda manter assim.
- **Alinhamento que sobra vira aresta dupla.** Numa vista, a IA achatou a imagem 2,8% na vertical e deixou a casa do
  fundo 4 a 5 px fora; sem o campo local, janelas e beirais entravam na área da IA. O campo local e o aviso de 1,5 a
  3 px (o compor.mjs faz) não dispensam olhar as arestas retas na folha.
- **Cena refeita é recusada** (o compor.mjs faz): com 3 de 96 blocos batendo, só deu para salvar o céu e o piso da
  frente. O que resolve é gerar de novo segurando a geometria.
- **A composição não tira a cara de render do que a IA desenhou**: planta, seixo e madeira continuam como vieram, só com
  a cor mais contida, e o grão não ajudou nas fotos de dia (a foto tem menos ruído que a IA). Melhorar o próprio objeto
  depende do prompt.

## Som

- **A trilha cobre o vídeo inteiro com o corpo da música**, conferida pelo RMS por segundo, sem introdução vazia.
- **O loudness é corrigido no arquivo quando só ele reprova** (`master.mjs`, sem novo render). O teste de paisagismo
  passou do alvo por 0,1 LU.
- **O REVIEW.md diz se o som foi ouvido ou só medido.** Os testes foram só medidos.

## Entrega

- **Aviso sempre na tela, com a origem certa das imagens**, na entrega e no anúncio ("simulação com IA · nome
  fictício" quando o nome da empresa é inventado; "fotos reais" na obra pronta). O build recusa sem aviso e avisa
  quando o texto não combina com as imagens.
- **Medidas, posições e espécies são ilustração**, e o REVIEW.md diz o que conferir com profissional (no pergolado:
  altura livre, fixação no muro e drenagem).
- **Entrega leva o nome do cliente e nenhuma chamada; anúncio leva pergunta, chamada e marca.**

## Processo e ambiente

- **Antes do render final, uma leitura em três lentes**: fidelidade ao pedido (guia respeitada, nada inventado), texto
  (ortografia, tamanho, leitura) e ritmo (tempo de ler, cena que arrasta).
- **Toda mudança passa pelo projeto.json e pelo build.** O build reescreve o index.html e as composições: ajuste feito à
  mão ali, ou no Studio do preview, some.
- **Edite o projeto.json com a ferramenta de edição de arquivos.** No Git Bash do Windows, heredoc com acento sai
  quebrado.
- **check e render rodam com o FFmpeg no PATH.** Sem ele, o áudio falha com `audio_source_unreadable`.
- **No Windows, espere uns 5 minutos depois de um check para mover ou apagar a pasta do vídeo**: o Chrome da CLI ainda
  está usando a pasta.
