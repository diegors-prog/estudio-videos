# Lições

Cada regra abaixo veio de um erro que um revisor ou um teste pegou nos três projetos que deram origem a esta skill
(reforma de 3 cômodos, paisagismo de uma casa simples e o projeto-piloto, uma casa no litoral) ou nos testes do motor. É a lista do passo 8
e a lista de quem criar um pacote visual novo. O que o motor já garante está marcado "(o motor faz)": continue
conferindo no snapshot.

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
- **Objeto pedido em lugar exato só é gerado com a guia confirmada.** O pergolado pedido "só no trecho plano" avançou
  sobre a rampa nas primeiras tentativas, até a guia vermelha limitar o lugar.
- **O mesmo lugar tem o mesmo projeto em todas as vistas**: a mestre aprovada vai de referência e as vistas são
  comparadas lado a lado. O pergolado mudou de desenho de uma foto para outra antes disso.
- **Na vista oposta, o `muda` diz como os lados se invertem e o que sai do quadro.** Na lateral do projeto-piloto, o
  canteiro foi para a esquerda e os pisantes para a direita; no quintal, o deck ficou fora da 2ª vista.
- **Planta da região, descrita pela forma.** A palmeira de uma casa do litoral sul saiu como rabo-de-raposa; ali o
  natural era butiá ou jerivá.
- **Noite e decor são edição do depois aprovado**: as três camadas saem alinhadas no pixel e a troca no vídeo fica
  limpa.
- **Imagem errada se gera de novo**, com guia, âncoras e `muda` melhores. O remendo por colagem do projeto-piloto só
  servia para uma imagem e só rodava no Windows.
- **Placa, rosto e número da casa borrados antes de a foto ir para a IA**, e conferidos também nas imagens geradas.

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
