---
name: antes-e-depois
description: Antes e depois a partir das fotos do cliente, em qualquer ramo (paisagismo, reforma ou outro), de dois jeitos - proposta, com imagens de IA fiéis à foto mostrando como vai ficar, ou obra já pronta, com as fotos reais do depois - mais vídeo vertical com setas no que muda e pasta de entrega. Use quando pedirem um vídeo de antes e depois (de uma proposta ou de um trabalho já feito), uma proposta visual em cima das fotos de casa, jardim, cômodo ou fachada (só as imagens ou também o vídeo), ou para mostrar ao cliente como vai ficar.
---

# Antes e depois

Das fotos do cliente sai um vídeo 1080x1920 que revela cada área com setas, mais a pasta de entrega com comparativos e
REVIEW.md. O depois vem de um destes dois jeitos:

- **Proposta**: imagens de IA de como vai ficar, editadas em cima da foto (a mesma foto, com a obra pronta).
- **Obra pronta**: a foto real do depois, tirada depois do trabalho, no mesmo ponto da foto do antes.

`<pasta da skill>` é a pasta desta skill (o "Base directory" que aparece quando ela carrega) e `<projeto>` é a pasta
do projeto do cliente. Os scripts ficam em `<pasta da skill>/scripts/` e mostram o uso quando rodados sem argumentos.
Caminhos com espaço sempre entre aspas. Precisa de Node.js 22.19+, FFmpeg e das skills `hyperframes` e `media-use`;
se algo faltar, a skill `preparar` confere e explica como instalar. Todo comando da HyperFrames vai pelo `hf.mjs`
(`references/render-e-verificacao.md`), mesmo onde a skill `hyperframes` mande usar outro lançador.

## Ramo e referências

O conhecimento de cada ramo fica num arquivo: primeiro `<pasta de trabalho>/ramos/<ramo>.md` (ramos criados pela
pessoa; `node "<pasta da skill>/../preparar/scripts/pasta_trabalho.mjs"` mostra a pasta e lista esses ramos), senão
`references/ramos/<ramo>.md` (paisagismo e reforma vêm prontos). Antes do passo 1, leia o do ramo: perguntas, como ler
as fotos, o que propor, cuidados técnicos e como passar a proposta para o projeto.json. Ramo sem arquivo: siga
`references/ramos/novo-ramo.md` primeiro (ele grava o arquivo novo na pasta de trabalho, que sobrevive às atualizações
do plugin).

- `references/metodo-imagem.md`: por que as imagens saem fiéis à foto, a composição que devolve a foto real fora da
  área da obra e o modelo de prompt. Leia antes do passo 2.
- `references/cenas-e-tempos.md`: o que o build entende em `cena` e `final`, coordenadas e área segura. Passo 6 e
  sempre que o build avisar.
- `references/render-e-verificacao.md`: check, snapshot, preview, render, medir e envio ao celular. Passos 7 a 11.
- `references/som.md`: trilha (fontes e licenças), efeitos e loudness. Passos 9 e 11.
- `references/licoes.md`: o que as revisões já pegaram. É a lista do passo 8.

Os exemplos montam o vídeo sem gastar imagem e servem de modelo de projeto.json:
`node "<pasta da skill>/scripts/novo_projeto.mjs" "<pasta>" --exemplo <nome>`, com `paisagismo-ficticio`,
`reforma-ficticia` (modo anúncio, imagens 100% IA) ou `teste-rapido` (1 cena, uma casa fictícia). Eles vêm sem trilha
de propósito (nenhum arquivo de áudio vai no plugin) e o build segue sem ela: nos dois primeiros, que apontam para `video/assets/bgm/track.mp3`, ele avisa que o arquivo falta; no `teste-rapido`
(`"trilha": null`), só escreve "sem trilha" na linha `ok:`.

## Antes de tudo: proposta, obra pronta ou só imagens

Pergunte, se o pedido não disser: "a obra já foi feita e você tem as fotos de depois, ou é uma proposta do que fazer?".

- **Proposta**: os 12 passos abaixo.
- **Obra pronta**: crie o projeto com `--obra`. No passo 1, junte cada par numa foto: a do antes em `original` e a
  do depois em `depois_original` (as duas em `fotos-originais/`). No passo 2, o `preparar_fotos.mjs` prepara também o
  depois (`recorte_depois` e `borrar_depois` funcionam como `recorte` e `borrar`); confira na folha `preparadas` se os
  dois enquadramentos batem e acerte com os recortes. Pule os passos 3 a 5 (nenhuma imagem é gerada; noite ou decor só
  se a pessoa pedir, e aí elas são simulação). Do passo 6 em diante, igual. Peça as duas fotos do mesmo ponto, com o
  mesmo enquadramento: quanto mais iguais, mais limpa a revelação.
- **Só as imagens da proposta, sem vídeo**: passos 1 a 5 e o `entregar.mjs` sem `--video`. Sem build, o REVIEW.md
  sai no modelo de entrega só de imagens: troque cada "(preencha ...)" pelo que a folha de pares mostrou e pelos limites.

## Regras que não se negociam

- **Local confirmado antes de gerar**: objeto pedido em lugar exato só é gerado depois do ok explícito na folha de guias.
- **Foto real fora da área da obra**: cada depois e cada decor gerados passam pelo `compor.mjs` antes de a pessoa ver,
  e é o composto que ela aprova. Corrigir é gerar de novo a partir da preparada; editar a imagem gerada é o último
  recurso.
- **Mesmo projeto em todas as vistas do mesmo lugar**: a mestre aprovada vai de referência (só do desenho) para as
  outras vistas, e as vistas são comparadas lado a lado antes do vídeo.
- **Aviso honesto no final do vídeo e no REVIEW.md**: "imagens simuladas com IA a partir das fotos" na proposta;
  "fotos reais do antes e do depois" na obra pronta (o que for simulado, diga que é). O build recusa sem `final.aviso`
  e avisa quando o texto não combina com a origem das imagens.
- **Imagem gerada é ilustração**: medidas, estrutura, elétrica e execução ficam com profissional habilitado, e a
  entrega diz isso. Em projeto de cliente, o antes é sempre a foto real dele.
- **Privacidade**: o prompt e as fotos vão para a conta de IA da pessoa. Nome, endereço e documentos do cliente ficam
  fora do prompt; placa, rosto e número da casa são borrados antes de qualquer imagem sair. Vídeo de divulgação (modo
  `anuncio`) com fotos de cliente real só com a autorização dele.
- **Custo de imagem** (proposta): de 7 a 16 imagens por projeto; um lote de umas 20 esgota a cota do ChatGPT Plus no
  dia. Antes de cada lote, diga quantas imagens vêm e espere o ok.

## Passos

Ao longo do trabalho, anote em `<projeto>/conferencia/notas-review.md` o que foi presumido, cada aviso aceito (com o
motivo), a decisão sobre a trilha e o que o arquivo do ramo manda dizer no REVIEW.md (recomendações e limites): o
REVIEW.md só nasce no passo 12, e o `entregar.mjs` leva essas notas para ele.

1. **Briefing e mapa de áreas.** Peça as fotos **originais** como arquivos numa pasta, e o caminho dela: no Google
   Fotos, Baixar; no WhatsApp, mandar como Documento (a foto mandada como foto chega comprimida, e baixá-la pelo
   WhatsApp Web não desfaz isso); ou passadas do celular por cabo. Foto colada no chat não vira arquivo que os scripts
   leiam. O projeto fica numa subpasta com um nome curto dentro da pasta de trabalho
   (`node "<pasta da skill>/../preparar/scripts/pasta_trabalho.mjs"` mostra qual é; sem nenhuma guardada, pergunte e
   guarde com `--definir "<pasta>"`). Crie:
   `node "<pasta da skill>/scripts/novo_projeto.mjs" "<projeto>" --ramo <ramo> --titulo "<título>" --fotos "<pasta ou arquivos>"`
   (obra pronta: `--obra`; ramo sem pacote visual próprio: `--pacote <pacote>`, pela tabela do `novo-ramo.md`). Ele
   renumera as fotos (foto1..N) e mostra de qual arquivo veio cada uma. Foto que parece ter passado por app de
   mensagem (lado maior abaixo de 2000 px, ou JPEG muito comprimido) sai com a nota "comprimida" e um aviso no fim:
   peça o original, porque a IA inventa a textura que falta e o depois sai com cara de desenho. Sem o original, siga
   com a que tem e anote em `conferencia/notas-review.md`.
   Olhe `conferencia/fotos.jpg` (Read) e reescreva o projeto.json: uma área por lugar, com as fotos do mesmo lugar
   juntas e a `mestre` (a vista que mostra mais); em cada área, `rotulo` em caixa alta e curto (no tamanho padrão cabem
   uns 10 caracteres), `pedido` (o que o cliente pediu, com as palavras e o limite dele, ou "") separado de `proposta`
   (o que nós propomos, no estilo da casa; na obra pronta, o que foi feito); `regiao` (cidade e clima), `estilo`
   (materiais e cores) e `modo` (`entrega` para o cliente, `anuncio` para divulgação). Ramo com nome sem acento
   (`iluminacao`): ponha `ramo_nome` com o nome escrito certo ("iluminação"), que é o que vai para o prompt. Das
   perguntas do arquivo do ramo, faça só as que as fotos não respondem, no máximo 3 por mensagem, mesmo que o arquivo
   do ramo liste mais; o que ficar sem resposta usa o padrão do ramo e vai para `conferencia/notas-review.md`.
   *Concluído quando* toda foto está numa área, cada área tem `pedido` e `proposta`, `regiao` e `estilo` estão
   preenchidos e a pessoa confirmou a lista de áreas e o que é pedido e o que é proposta.

2. **Preparar as fotos.** `node "<pasta da skill>/scripts/preparar_fotos.mjs" "<projeto>"` e
   `node "<pasta da skill>/scripts/conferir.mjs" "<projeto>" preparadas`; olhe a folha. Placa, rosto e número da casa vão
   em `borrar` (px da preparada, lidos em `grade.mjs --foto "<projeto>/preparadas/<foto>.jpg"`); se o recorte central
   cortar o que importa, `recorte` em px do original (`grade.mjs --foto` no arquivo de `fotos-originais/`). Rode de novo
   só a foto alterada (`--foto <id>`).
   *Concluído quando* cada preparada foi olhada: a área inteira no quadro e nenhuma placa, rosto ou número legível.

3. **Marcar e confirmar o local.** Cada objeto pedido num lugar exato ("só no trecho plano", "só nesta parede") vira
   `"guias": [{ "rect": [x, y, largura, altura], "objeto": "pergolado" }]` (px da preparada, lidos na grade) em todas as
   fotos onde ele aparece. Dois ou mais objetos novos perto um do outro na mesma foto (deck e pergolado) ganham uma guia
   cada, mesmo sem lugar exato pedido, e o `muda` diz a profundidade de cada um (na frente ou atrás de quê).
   Rode `node "<pasta da skill>/scripts/guia.mjs" "<projeto>"`, olhe `conferencia/guias.jpg`,
   abra para a pessoa (Windows: `explorer "<arquivo>"`; Mac: `open "<arquivo>"`) e pergunte se é ali.
   *Concluído quando* a pessoa deu ok explícito ao local de cada objeto pedido, ou não há pedido com lugar exato.
   Nenhuma imagem é gerada antes disso.

4. **Imagem mestre de cada área.** Escolha o modo de imagem uma vez por conversa, pelo passo 0 da skill `gerar-imagem`
   (Codex na conta da pessoa ou manual), e siga a skill para gerar. Diga quantas imagens o projeto deve gastar e espere
   o ok. Na foto mestre, preencha `ancoras`, `muda` e `remove` (método e arquivo do ramo) e, se parte da foto está na
   sombra, `na_sombra` (muro ou parede na sombra, que a IA tende a pôr ao sol); gere primeiro a área onde o objeto
   pedido aparece mais de perto. Para cada imagem:
   ```
   node "<pasta da skill>/scripts/prompt.mjs" "<projeto>" <foto>
   node "<pasta da skill>/../gerar-imagem/scripts/gerar.mjs" --modo <codex|manual> --pasta "<projeto>" --prompt <prompt> --saida <saida> --refs <ref 1> --refs <ref 2> --formato retrato
   node "<pasta da skill>/scripts/compor.mjs" "<projeto>" <foto>
   ```
   `<prompt>`, `<saida>` e as refs, na ordem, vêm do JSON que o prompt.mjs imprime. No modo Codex, rode o gerar.mjs em
   segundo plano, de 2 a 3 imagens ao mesmo tempo no máximo, e leia o `_codex/<foto>-depois.prompt-usado.txt` (o texto
   que o Codex diz ter passado ao gerador; se faltou a 1ª linha, o "Fica idêntico" ou o "Evite", diga isso ao mostrar
   a imagem).
   O compor.mjs roda uma imagem por vez (uns 30 s, sem gastar cota) e devolve a foto real fora da área da obra
   (`references/metodo-imagem.md`, seção 8): olhe (Read) a folha `conferencia/composicao-<foto>-depois.jpg` e o recorte
   `-borda.jpg` e, se a folha pedir, ajuste `composicao` no projeto.json e componha de novo. As zonas (`limitar`,
   `excluir`) se marcam ou se ajustam depois de ver a imagem da IA: ela põe as coisas onde quer, e a borda da zona corta
   o que passar dela. Com o aviso "a mudança da IA passa da borda da zona", olhe o trecho amarelo da folha: objeto novo
   cortado ali (ΔE acima de uns 20, quase sempre) pede o `limitar` maior (ou o `excluir` menor) até envolvê-lo
   inteiro; grama, cerca ou parede só repintadas podem ficar. Código 2 (recusado): a IA refez a cena, gere de novo. No composto, ao lado da preparada: âncoras no lugar, objeto pedido só dentro da guia,
   plantas e materiais da região, nada de texto, pessoas ou contorno vermelho. Rode `conferir.mjs "<projeto>" realismo`
   e pergunte: céu, parede e chão parecem foto do mesmo celular? Gere de novo o que falhar, sempre a partir da
   preparada. Mostre à pessoa a folha da composição (ela aprova o composto, não a imagem da IA) e, aprovado, copie a
   imagem em uso para `referencias/<area>.png`: `geradas/<foto>-depois-composto.png` (com `composicao.usar: false`, a
   própria `geradas/<foto>-depois.png`).
   *Concluído quando* a mestre de cada área foi composta e aprovada pela pessoa, e a imagem em uso dela está em
   `referencias/<area>.png`.

5. **Demais vistas e camadas extras.** Nas outras fotos da área, o `muda` diz "o mesmo jardim (ou acabamento) da foto
   mestre" e onde os lados se invertem; o prompt.mjs já manda a mestre como referência, só do desenho. Cada vista passa
   pelos três comandos do passo 4 (prompt, gerar e compor). Depois, cada camada extra de `camadas` (`--camada noite` ou
   `--camada decor` no prompt.mjs) é edição do depois em uso daquela foto (o composto), a da mestre primeiro. A decor
   também se compõe (`compor.mjs "<projeto>" <foto> --camada decor`); a noite, não. Compare com
   `conferir.mjs "<projeto>" vistas` (o mesmo lugar tem o mesmo projeto?), `conferir.mjs "<projeto>" pares` (antes,
   depois e camada extra lado a lado) e `conferir.mjs "<projeto>" realismo` (ainda parece foto?). Gere de novo o que
   divergir, a partir da preparada, com `muda` ou guia mais claros, nunca com remendo (a composição não é remendo: só
   devolve a foto; editar a imagem gerada é o último recurso, seção 10 do método).
   *Concluído quando* `vistas.jpg` e `pares.jpg` mostram o mesmo projeto em cada lugar, nada fora das guias, as âncoras
   no lugar e todas as camadas geradas, o depois e a decor compostos, a folha de realismo parece foto do mesmo celular e
   a pessoa aprovou as imagens.

6. **Imagens do vídeo e setas.** `node "<pasta da skill>/scripts/preparar_fotos.mjs" "<projeto>" --video` (a cópia
   sai da imagem em uso, o composto quando há; rode de novo a cada imagem refeita ou composta: o build avisa quando a
   cópia do vídeo ou o composto ficou velho). Para cada foto,
   `node "<pasta da skill>/scripts/grade.mjs" --video "<projeto>/video/assets/fotos/<foto>-depois.jpg"` e leia na
   grade o `alvo` de cada nota (um ponto no objeto). Em `cena.notas`, de 1 a 3 notas por foto, como
   `{ "texto": "PERGOLADO DE MADEIRA", "alvo": [500, 800] }` (caixa alta, até uns 22 caracteres, o nome do que se vê).
   Preencha `gancho` (1 ou 2 linhas) e `final` (linhas e `aviso`). O resto o build calcula.
   *Concluído quando* toda foto tem notas com `alvo` lido na grade da imagem atual e `final.aviso` diz a origem certa
   das imagens (simulação com IA ou fotos reais).

7. **Build e check.**
   ```
   node "<pasta da skill>/scripts/build.mjs" "<projeto>"
   node "<pasta da skill>/scripts/hf.mjs" "<projeto>/video" check
   ```
   Corrija cada `erro:` e cada `aviso:` do build e cada warning do check. O aviso de trilha (arquivo de trilha que
   falta) espera o passo 9.
   *Concluído quando* o build sai com `ok:` e sem `aviso:` além do de trilha, e o check termina em "Check passed" sem
   nenhum error, warning ou issue em seção alguma (um warning que não dá para tirar fica justificado em
   `conferencia/notas-review.md`).

8. **Revisão por snapshot.** Tire os quadros-chave nos instantes que o `instantes.mjs` calcula (comando em
   `references/render-e-verificacao.md`) e olhe as folhas. Lista mínima: gancho legível no quadro 0; meio de cada
   revelação com a emenda escondida; fim da revelação sem resto do revelador; cada seta no objeto certo; nenhuma
   etiqueta sobreposta, cobrindo seta ou fora da área segura; trocas sem faixa escura; noite ou móveis no lugar; final
   legível com o aviso e sem tranco. Leia também como o cliente: o pedido foi atendido, o texto está certo e dá tempo
   de ler. O resto da lista está em `references/licoes.md`.
   *Concluído quando* cada item foi visto num snapshot tirado depois do último build e nada ficou para corrigir.

9. **Trilha** (`references/som.md`). Pixabay Music (a pessoa baixa) com `trilha.mjs usar "<arquivo>" "<projeto>"`, ou o
   catálogo da HeyGen com o login dela (`trilha.mjs buscar "<clima, em inglês>"` e `trilha.mjs baixar`), conferindo a
   licença para uso comercial. Meça com
   `node "<pasta da skill>/scripts/trilha.mjs" medir "<projeto>/video/assets/bgm/track.mp3" --duracao <total>` (o
   `total` está no `resolvido.json`) e rode o build e o check de novo.
   *Concluído quando* o medir diz que a trilha cobre o vídeo e o build sai "com trilha", ou a pessoa decidiu ficar sem
   trilha e as notas dizem isso.

10. **Render** (`references/render-e-verificacao.md`). Em segundo plano, com a saída num log, conferindo pelo arquivo:
    o aviso de término pode não chegar. Em PC fraco, ou no primeiro render da máquina, faça antes o rascunho e olhe a
    folha de quadros dele (`medir.mjs`):
    ```
    node "<pasta da skill>/scripts/hf.mjs" "<projeto>/video" render --quality draft --workers 2 -o renders/rascunho.mp4 > "<projeto>/conferencia/render.log" 2>&1
    ```
    O final é o mesmo comando com `--quality delivery -o renders/final.mp4`. Lento demais: `"render_leve": true` no
    projeto.json, build e render de novo.
    *Concluído quando* `video/renders/final.mp4` existe e a duração dele bate com o `total` do `resolvido.json`.

11. **Medir.** `node "<pasta da skill>/scripts/medir.mjs" "<projeto>/video/renders/final.mp4"` e olhe a folha
    `conferencia/render-quadros.jpg`. O medir confere também se a duração é a do último build (render velho reprova).
    Loudness ou pico fora: corrija sem novo render com o `master.mjs`, pelo comando que o medir mostra, e meça o
    arquivo novo. Quadro preto: snapshot no instante, corrija e renderize de novo.
    *Concluído quando* o medir dá `RESULTADO: APROVADO` no arquivo que vai para o cliente e a folha foi olhada.

12. **Entregar.** `node "<pasta da skill>/scripts/entregar.mjs" "<projeto>" --video "<mp4 aprovado>"` monta `entrega/`
    (recusa vídeo com duração diferente da do projeto) e escreve o `entrega/REVIEW.md` com as notas de trabalho.
    Troque cada linha "(preencha ...)": "Conferido" com os números do medir, os quadros olhados, se o som foi ouvido ou
    só medido e a trilha (nome, autor, link e licença); "Limites e próximos passos" com o que conferir com profissional.
    Abra a pasta para a pessoa. Mensagem final: onde está a entrega; duração, LUFS, pico e quadros pretos medidos;
    origem e licença da trilha; os limites (imagem gerada é ilustração); como passar o vídeo para o celular (como
    documento); até 3 pendências.
    *Concluído quando* nenhuma linha "(preencha ...)" sobrou no REVIEW.md e a mensagem traz os números medidos no
    arquivo final.

## Se falhar

- **Build com `erro:`**: a mensagem diz o que falta; imagem faltando vem com o comando que a gera.
- **Check com erro ou warning**: quase sempre área segura ou tempo de leitura. Na nota, mude `etq` ou encurte o texto;
  no rótulo, encurte o `rotulo` da área ou ponha `size` menor em `cena.rotulo`; no final, aumente `final.dur`
  (`references/cenas-e-tempos.md`). `audio_source_unreadable` é FFmpeg fora do PATH (skill `preparar`).
- **Imagem fora da guia ou diferente da mestre**: gere de novo com guia e `muda` mais claros ("nada sobre a rampa").
  Duas tentativas ruins pedem revisar a guia e as âncoras (`references/metodo-imagem.md`).
- **compor.mjs recusou (código 2)**: as âncoras não seguraram e a IA refez a cena. Gere de novo a partir da preparada,
  com âncoras e `muda` mais claros. Para salvar só uma parte (o céu, o piso da frente), marque `limitar` ou `excluir`
  e rode com `--mesmo-assim`, olhando a folha inteira (`references/metodo-imagem.md`, seção 8).
- **Aviso de composto velho** (build, preparar_fotos, entregar ou grade): a imagem da IA, a preparada (borrão novo) ou o
  depois sob a noite e a decor mudou depois da composição ou da geração, ou o compor.mjs recusou a imagem atual. Faça o
  que o aviso diz (o compor.mjs de novo, com o comando nele, ou gerar a camada de novo) e, depois, o
  `preparar_fotos.mjs --video`.
- **Depois com cara de desenho**: confira se a foto é o original (sem o aviso de comprimida), se a imagem passou pelo
  compor.mjs e se o `_codex/<foto>-depois.prompt-usado.txt` trouxe a 1ª linha, o "Fica idêntico" e o "Evite". Gere de
  novo a partir da preparada: editar a imagem gerada piora a textura a cada passada.
- **Seta no lugar errado**: a imagem mudou. Rode `preparar_fotos.mjs --video`, leia o `alvo` de novo na grade da imagem
  atual, rode o build e um snapshot.
- **Render lento ou travado**: `render_leve`, `--workers 2` (ou 1) e rascunho; confira pelo log e pelo arquivo. A nuvem
  da HeyGen é o último recurso, só com o ok da pessoa (pode cobrar e leva as fotos do cliente).
- **Cota de imagem acabou**: o Codex termina sem arquivo. Espere a cota renovar ou siga no modo manual.
- **Sem trilha**: o vídeo pode sair só com os efeitos (`"trilha": null`), anotado nas notas. A Pixabay Music não
  depende do login da HeyGen.
