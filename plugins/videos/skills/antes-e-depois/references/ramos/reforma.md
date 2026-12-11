# Ramo: reforma (obra e interiores)

Consulte este arquivo quando o pedido for de reforma de casa ou apartamento: sala, cozinha, banheiro, quarto, área de
serviço, varanda, fachada, troca de piso, revestimento, pintura, gesso, iluminação, armários. Ele diz o que perguntar,
como ler as fotos, o que propor por cômodo, os cuidados técnicos e como passar tudo para o `projeto.json`.

Regras que valem para o ramo inteiro:

- A imagem é **ilustração**, não orçamento nem projeto. Ela mostra uma possibilidade de acabamento; não diz quanto
  custa, quanto tempo leva nem se a instalação escondida comporta. Diga isso no REVIEW.md da entrega (seção 9).
- **Não mexa em estrutura.** Paredes, pilares, vigas e laje ficam no lugar, mesmo que o cliente sonhe com "integrar
  tudo". Exceção: a parede que o cliente pediu para tirar pode sumir na imagem, com o aviso da seção 4.1 (avaliação de
  engenheiro ou arquiteto) no REVIEW.md.
- **Mesmo ângulo, mesma geometria.** O "depois" é edição da foto do cliente: janela, porta, bancada, box, pontos de
  água e esgoto ficam onde estão. Muda o acabamento, não a planta.
- Proponha **no estilo de quem mora** e **sem exagero**: uma paleta por casa, um ponto de destaque por cômodo
  (bancada, parede de revestimento, painel, iluminação), acabamentos que existem no mercado brasileiro.

---

## 1. Perguntas ao cliente

No máximo estas 6, e só as que as fotos não respondem, até 3 por mensagem (o limite da SKILL.md). Se ele não souber
ou não responder, use a resposta padrão e anote o que foi presumido em `conferencia/notas-review.md` (vai para o
REVIEW.md).

| # | Pergunta | Se ele não souber, use |
|---|---|---|
| 1 | Quais cômodos entram? (manda uma foto de cada, de pé na porta, com a luz do dia) | Só os cômodos das fotos que ele mandou, um por área |
| 2 | Pode quebrar ou só "por cima"? (trocar piso e azulejo quebrando, ou cobrir o que existe; mexer em ponto de água e de luz) | Reforma **sem quebra-quebra**: piso e revestimento sobrepostos, pintura, gesso, iluminação, armários, metais e louças trocados nos mesmos pontos; nada de mudar ponto de água, esgoto ou gás de lugar |
| 3 | Tem uma ideia de quanto quer gastar? (pintura e detalhes; acabamentos novos; reforma completa) | Faixa média: acabamentos de linha comum (porcelanato, vinílico, laminado, quartzo ou granito), sem marcenaria de alto padrão nem automação |
| 4 | Tem prazo ou vai morar durante a obra? | Sem prazo apertado; prefira soluções de obra seca e rápida (vinílico, porcelanato sobreposto, gesso, armário modulado) se ele vai morar durante a obra |
| 5 | Que estilo agrada? (moderno, clássico, industrial, escandinavo, rústico, colorido; pode mandar foto de referência) | Claro e neutro, com madeira clara e um contraste (preto ou uma cor), no estilo que a casa já sugere (seção 3) |
| 6 | Quem mora? (criança pequena, idoso, pessoa com mobilidade reduzida, bicho, quem cozinha muito, quem trabalha em casa) | Família comum: piso que não escorrega nas áreas molhadas, quinas arredondadas na bancada se houver criança, cozinha prática; com idoso, barra de apoio e box sem degrau (seção 3.3) |

Se o cliente pediu algo num lugar exato ("armário só nesta parede", "nicho aqui no box"), há uma 7ª pergunta, que não
é opcional: mostrar a foto com o retângulo vermelho (`guia.mjs`) e esperar o ok **antes** de gerar qualquer imagem.

---

## 2. Como ler as fotos

Olhe todas as fotos juntas (`conferir.mjs <projeto> fotos`) e anote, por cômodo. O que você vê levanta hipóteses;
quem confirma é o profissional que vai na obra. Nunca escreva diagnóstico como certeza.

**Umidade e mofo**
- Mancha escura ou bolor no canto do teto, atrás de armário, perto da janela: costuma ser **condensação** (cômodo pouco
  ventilado, banho quente sem exaustão). Mancha na base da parede, tinta estufando até uns 50 cm do chão, salitre
  branco: **umidade que sobe do piso** (capilaridade). Mancha que acompanha a parede do banheiro ou da cozinha do outro
  lado: **vazamento** de cano embutido. Mancha no teto do último andar ou sob a janela: **infiltração de chuva**.
- A origem precisa ser tratada antes do acabamento. Tinta antimofo por cima de vazamento não resolve; impermeabilizante
  em parede que só tem condensação também não, se a ventilação continuar ruim.
- Na imagem, a mancha some (vai em `remove`). No REVIEW.md, uma linha: "a mancha indica umidade; a causa precisa ser
  vista por um profissional antes do acabamento".

**Fiação aparente e instalação velha**
- Fio correndo pela parede ou pelo teto, emenda com fita, lâmpada pendurada no fio, tomada de dois pinos, benjamim,
  extensão fixa, interruptor de porcelana: instalação antiga, provavelmente sem aterramento nem DR.
- Proponha tomadas e interruptores novos nos **mesmos lugares** e luminárias novas. A troca da fiação não aparece na
  imagem, mas vai para o REVIEW.md como recomendação (seção 4.2).
- Parede de concreto ou que não pode ser cortada: eletroduto aparente bem alinhado (preto ou da cor da parede) é uma
  solução honesta e combina com estilo industrial.

**Piso e revestimento**
- Taco de madeira, mesmo gasto, quase sempre pode ser raspado e envernizado: é bom candidato a **manter**.
- Cerâmica antiga inteira e nivelada aceita porcelanato ou vinílico por cima (sobreposição). Peça solta, oca ou trincada
  pede remoção.
- Piso sobreposto sobe o nível: a porta pode precisar ser cortada embaixo e a soleira trocada. Não mostre degrau novo.
- Azulejo até o teto em cozinha e banheiro antigos: aceita revestimento sobreposto, pintura epóxi própria para azulejo
  (fora do box) ou troca.

**Iluminação natural e janelas**
- De onde vem a luz, se a janela é grande ou pequena, se há prédio colado. Cômodo escuro pede cores claras, acabamento
  acetinado (não brilhante) e iluminação artificial bem distribuída, não uma janela maior.
- Esquadria velha (ferro enferrujado, madeira apodrecida, vidro canelado): pode trocar **no mesmo vão**, mesmo tamanho e
  mesma divisão de folhas. Em prédio, a cor e o desenho da esquadria seguem o padrão da fachada (seção 4.5).

**Pé-direito**
- Estime pela porta (porta comum tem 2,10 m). Pé-direito baixo, perto de 2,40 m ou menos, não aceita forro de gesso
  rebaixado no cômodo todo: proponha trilho ou spots sobrepostos, ou sanca só na borda.
- A NBR 15575 usa 2,50 m como referência geral de pé-direito em habitação nova (2,30 m em banheiro, corredor e
  despensa). Na reforma, não proponha nada que tire altura de um cômodo que já está no limite.

**O que é estrutural (não muda nunca na imagem)**
- **Pilar**: saliência vertical no canto ou no meio da parede. **Viga**: faixa mais baixa atravessando o teto, em geral
  sobre uma parede ou um vão. **Laje**: o teto de concreto.
- **Alvenaria estrutural**: prédio de blocos (comum em conjuntos habitacionais e prédios baixos), sem pilares e vigas
  aparentes. Nele, **toda parede pode ser estrutural**: nem rasgo para cano, nem nicho, nem porta nova sem engenheiro.
- Parede externa, parede de divisa com o vizinho e parede de shaft (onde passam canos e prumadas do prédio) também
  não se mexe.
- Trinca inclinada saindo do canto de porta ou janela, trinca em viga ou pilar, piso afundado: anote, **não esconda** na
  imagem como se estivesse resolvido, e recomende avaliação de engenheiro no REVIEW.md.

**O que já existe e dá para manter**
- Taco, granito inteiro, louças boas, armário de madeira maciça que aceita pintura, porta de madeira boa, esquadria nova.
  Manter economiza e deixa o "antes e depois" crível.

---

## 3. O que propor por cômodo (sem mexer em estrutura)

Uma ideia clara por cômodo vale mais que cinco. Se o cliente pediu uma coisa só (a bancada), o resto é apoio discreto.
Coerência entre cômodos: o mesmo piso nas áreas secas, a mesma família de metais, a mesma madeira.

### 3.1 Sala

- Piso: vinílico ou laminado amadeirado (seco e silencioso), porcelanato grande (60x60, 90x90) ou taco restaurado.
- Paredes lisas pintadas (tons claros ou uma parede de destaque), rodapé alto branco ou da cor da parede.
- Forro de gesso com sanca e luz indireta, ou spots e trilho se o pé-direito for baixo.
- Painel ripado de madeira na parede da TV, cortina do teto ao chão, porta interna nova lisa no mesmo vão.
- Evitar: muitos materiais diferentes, papel de parede em parede com umidade, lustre enorme em pé-direito baixo.

### 3.2 Cozinha

- Revestimento na parede da pia e do fogão (metrô branco, porcelanato, ladrilho hidráulico), do tampo até os armários
  aéreos ou até o teto.
- Bancada nova **no mesmo lugar e na mesma altura** (quartzo, granito, porcelanato laminado), cuba e torneira novas
  no mesmo ponto de água.
- Armários sob medida ou modulados (inferiores e aéreos), puxador cava ou perfil, fita de LED sob o aéreo.
- Eletrodomésticos embutidos só onde já há tomada e espaço; fogão e cooktop **no mesmo ponto de gás**.
- Evitar: ilha nova que exija levar água, esgoto ou gás para o meio da cozinha; tirar a parede da cozinha (estrutural ou
  com prumada).

### 3.3 Banheiro

- Porcelanato ou revestimento nas paredes e no piso (piso antiderrapante ou acetinado na área do box), uma faixa ou
  parede de destaque dentro do box.
- Box de vidro temperado no mesmo lugar, com perfil preto, branco ou inox; bancada suspensa com cuba de apoio ou
  semiencaixe, espelho com LED, metais novos (misturador, chuveiro) nos mesmos pontos.
- Vaso sanitário novo **no mesmo ponto de esgoto**; ralo linear só se o caimento permitir.
- Nicho no box só em parede que comprovadamente não é estrutural nem tem cano (seção 2); se houver dúvida, prateleira
  de canto.
- Com idoso ou mobilidade reduzida: box sem degrau, barra de apoio, piso antiderrapante, porta abrindo para fora.
- Evitar: mudar o vaso ou o chuveiro de lugar em apartamento (o esgoto passa pela laje, no teto do vizinho), banheira
  onde não havia, papel de parede, madeira natural sem proteção dentro do box.

### 3.4 Quarto

- Piso vinílico ou laminado, rodapé alto, pintura clara e uma parede de destaque (cor, cabeceira estofada ou ripado).
- Armário planejado do piso ao teto numa parede livre, sem tapar janela, tomada do ar-condicionado nem quadro de luz.
- Cortina blackout no trilho embutido no gesso, iluminação indireta na cabeceira, pendentes no lugar dos abajures.
- Home office: bancada fixa na parede com tomada próxima.
- Evitar: espelho de frente para a cama em quarto pequeno (questão de gosto, pergunte), carpete em clima úmido.

### 3.5 Área de serviço

- Revestimento lavável na parede do tanque, piso antiderrapante, tanque ou cuba de inox com bancada.
- Armário para produtos (alto, longe de criança), varal de teto retrátil, nicho para máquina de lavar no mesmo ponto
  de água e esgoto.
- Porta de correr ou cortina para esconder a área quando integrada à cozinha.
- Evitar: fechar a ventilação permanente onde há aquecedor a gás (seção 4.3).

### 3.6 Fachada

- Casa: pintura nova (textura ou lisa), revestimento em parte da fachada (pedra, porcelanato, ripado), portão novo no
  mesmo vão, iluminação de fachada (arandelas, embutidos), número da casa, jardineira.
- Prédio: fachada é área comum. Unidade isolada não troca cor de esquadria, não fecha varanda nem muda revestimento
  sem aprovação do condomínio (seção 4.5). A proposta, aí, é para o prédio inteiro ou fica só no interior.
- Janelas e portas continuam no mesmo lugar e no mesmo tamanho; não proponha abrir vão novo.
- Se a proposta tem jardim ou iluminação noturna forte, veja também `references/ramos/paisagismo.md`.

---

## 4. Cuidados técnicos

Toda instalação, impermeabilização e estrutura na imagem é ilustração. Na entrega, escreva que a execução pede
profissional habilitado e, em condomínio, o plano de reforma da seção 4.5.

### 4.1 Paredes e estrutura

- Tirar, abrir ou criar parede, alargar vão, fazer nicho, rasgar parede para cano: **só com avaliação de engenheiro
  civil ou arquiteto**, que assume a responsabilidade (ART ou RRT, seção 4.6). O CAU/BR põe construção e demolição de
  paredes no topo da lista de serviços de reforma que exigem profissional habilitado.
- Em alvenaria estrutural, a resposta padrão é "não pode": a parede é a estrutura do prédio.
- Nunca proponha cortar pilar, viga ou laje, nem furar laje para passar cano novo.
- Peso novo (bancada de pedra muito grande, banheira, armário cheio pendurado, jardim vertical) também é conversa
  com o engenheiro.

### 4.2 Elétrica (ABNT NBR 5410, com eletricista)

- Instalação nova ou trocada segue a NBR 5410 e é feita por eletricista qualificado.
- **DR de 30 mA** nos circuitos de banheiro com chuveiro, tomadas de cozinha, copa, área de serviço, área externa e
  locais molhados ou lavados.
- **Circuito exclusivo** para equipamento de corrente alta (acima de 10 A): chuveiro elétrico, forno, cooktop de
  indução, ar-condicionado, aquecedor.
- No banheiro, a norma define volumes em volta do chuveiro e da banheira: tomada e interruptor ficam fora da área do
  box, longe dos respingos.
- Tomada de três pinos com aterramento, quadro com disjuntores identificados.
- Se a foto mostra fiação aparente, emenda ou tomada de dois pinos, recomende no REVIEW.md a revisão da instalação.
- Na imagem: tomadas e interruptores novos nos mesmos pontos, luminárias novas; não invente ponto de luz em lugar sem
  apoio (spot no meio de uma laje sem forro, por exemplo).

### 4.3 Hidráulica e gás

- Água fria e quente: ABNT NBR 5626; esgoto: ABNT NBR 8160. Projeto e execução com profissional habilitado.
- Mudar ponto de água é possível com quebra; mudar ponto de **esgoto** (vaso, ralo, pia) é a parte difícil: precisa de
  caimento e, em apartamento, passa pela laje e pelo teto do vizinho de baixo. Padrão da proposta: **mesmos pontos**.
- Troque registros e conexões velhas quando o piso e a parede forem abertos; peça teste de estanqueidade antes de
  fechar.
- Gás: fogão, cooktop e aquecedor no mesmo ponto. Rede de gás e instalação de aquecedor seguem normas próprias (ABNT
  NBR 15526 e NBR 13103) e precisam de profissional habilitado. Aquecedor a gás pede ventilação permanente: nada de
  fechar a área de serviço com vidro sem conferir.

### 4.4 Impermeabilização de área molhada

- Banheiro, box, área de serviço, varanda descoberta e cozinha com ralo: piso trocado pede impermeabilização refeita,
  com projeto pela ABNT NBR 9575 (seleção e projeto) e execução pela NBR 9574.
- A impermeabilização sobe pelas paredes: dentro do box, na altura que o projeto definir; nas demais paredes, um
  rodapé (manuais técnicos citam cerca de 30 cm acima do piso acabado). Confira na norma vigente e com o fornecedor do
  sistema.
- Teste de estanqueidade (lâmina d'água por 72 horas é a prática comum) antes de assentar o piso.
- Piso sobreposto em área molhada sem refazer a impermeabilização é risco de infiltração no vizinho de baixo: diga no
  REVIEW.md.

### 4.5 Reforma em condomínio (ABNT NBR 16280)

- Em prédio ou condomínio, a reforma da unidade segue a ABNT NBR 16280: antes da obra, o morador entrega ao síndico um
  **plano de reforma** com o responsável técnico (engenheiro ou arquiteto com ART ou RRT); no fim, os documentos de
  encerramento. A responsabilidade pela obra é do proprietário ou responsável pela unidade.
- Até troca de piso com quebra, mudança de instalação e qualquer coisa em parede costuma entrar no plano. Pintura e
  troca de móveis, em geral, não.
- Fachada, esquadria externa e varanda: o Código Civil (art. 1.336, III) proíbe o condômino de alterar a forma e a cor
  da fachada, das partes e esquadrias externas. Esquadria nova segue o padrão do prédio; fechamento de varanda só no
  padrão aprovado pelo condomínio.
- Horário de obra, transporte de material e caçamba seguem o regulamento interno.

### 4.6 ART e RRT

- **ART** (Anotação de Responsabilidade Técnica, no CREA): obrigatória em todo contrato de obra ou serviço de
  engenharia (Lei 6.496/1977), registrada antes do início da execução. **RRT** (Registro de Responsabilidade Técnica,
  no CAU): o equivalente para arquitetos e urbanistas.
- Na prática: projeto de interiores e acompanhamento, RRT do arquiteto; estrutura, elétrica e hidráulica, ART do
  engenheiro (ou RRT do arquiteto, dentro das atribuições dele). Reforma grande costuma ter as duas.
- Pintura e troca de móveis soltos não pedem responsável técnico; quebra de parede, instalação e impermeabilização,
  sim.

---

## 5. Como descrever os acabamentos no prompt

O modelo de imagem entende **aparência**, não código de produto. Cada acabamento em `muda` leva:

| Item | Diga | Exemplo |
|---|---|---|
| Cor | tom com referência comum | branco quente, cinza-claro, verde-sálvia, preto fosco, madeira clara tipo carvalho |
| Material | o que é | porcelanato, vinílico, quartzo, granito, vidro temperado, laca, MDF amadeirado |
| Textura e brilho | como a luz bate | acetinado, fosco, polido brilhante, veios suaves, ripado, rejunte fino |
| Formato da peça | tamanho e forma | placas grandes 90x90, retangular 7,5x15 estilo metrô, réguas longas, hexagonal pequeno |
| Paginação | como assenta | réguas na direção da janela, metrô em junta amarrada na horizontal, espinha de peixe |
| Rejunte | cor e largura | rejunte branco fino, rejunte cinza-claro |
| Posição | onde, referida a uma âncora | do tampo da bancada até os armários aéreos; só na parede do fundo do box; do piso ao teto na parede da TV |

Bom (adaptado do exemplo `reforma-ficticia`, cozinha):
> revestimento branco retangular estilo metrô em junta amarrada horizontal, rejunte branco fino, do tampo da bancada até
> o teto na parede da pia; bancada de quartzo branco no mesmo lugar e altura, com cuba de inox embutida e torneira preta
> fosca no mesmo ponto; armários inferiores e aéreos de madeira clara com puxadores pretos finos; esquadria de alumínio
> preto no mesmo vão da janela; piso porcelanato cinza-claro acetinado em placas grandes

Ruim: "cozinha moderna e bonita com acabamento de luxo". Sem cor, sem peça, sem lugar: a IA inventa e muda a planta.

Regras:
- Diga o que **fica no mesmo lugar** ("no mesmo vão", "no mesmo ponto", "na mesma altura") junto do que muda.
- Metais com acabamento e cor (preto fosco, inox escovado, cromado, dourado escovado), todos da mesma família.
- Iluminação de dia aparece **apagada ou discreta**; não descreva lâmpada acesa em foto de dia, a não ser fita de LED
  sob armário que o cliente quer ver.
- Textura de obra real: o que não muda continua com a textura da foto (o prompt pede isso), e o acabamento novo tem
  rejunte visível, veio, pequenas variações de tom e de brilho entre as peças, pintura fosca que deixa ver as ondulações
  da parede. Nada de superfície lisa e perfeita de render.
- Se o cômodo está vazio e vai ter a camada `decor`, termine o `muda` com "o cômodo continua sem móveis". Os móveis
  ficam para a camada de decoração (seção 6).
- Nada de marca comercial de revestimento ou metal no prompt.

---

## 6. Da proposta para o `projeto.json`

| Campo | Reforma |
|---|---|
| `ramo` | `"reforma"` (o pacote visual é o mesmo) |
| `regiao` | cidade e o tipo de imóvel: "Curitiba/PR, apartamento dos anos 1980, inverno frio e úmido" (clima úmido pesa em mofo e no material) |
| `estilo` | materiais e cores (no prompt, "Materiais e cores"): "branco quente, madeira clara e preto fosco"; sem adjetivo de catálogo ("aconchegante", "luxuoso", "de revista") |
| `area` | uma área por cômodo (`sala`, `cozinha`, `banheiro`...) com `rotulo` em maiúsculas: `SALA`, `COZINHA` |
| `area.pedido` | o que o cliente pediu, com as palavras e o limite dele ("" se nada) |
| `area.proposta` | o que nós propomos, em uma linha |
| `foto.muda` | descrição dos acabamentos (seção 5) |
| `foto.remove` | o que sai: manchas de umidade, fiação aparente, lâmpada no fio, luminária fluorescente, entulho, caixas, roupa, produtos de limpeza, azulejo quebrado |
| `foto.ancoras` | de 3 a 6 elementos fixos, com posição e tamanho (abaixo) |
| `foto.na_sombra` (opcional, lido pelo `prompt.mjs`) | o que está na sombra na foto e continua na sombra (a IA tende a clarear): "a parede do fundo, longe da janela", "o canto atrás da porta" |
| `foto.guias` | retângulos para objeto pedido em lugar exato (armário, nicho, painel) |
| `foto.camadas` | `["depois"]` ou `["depois", "decor"]` |
| `foto.decoracao` (opcional, lido pelo `prompt.mjs`) | móveis e objetos de uso real da camada decor: "sofá de linho cinza-claro de três lugares encostado na parede da direita, com almofadas um pouco amassadas e uma manta no braço, tapete bege, mesa de centro redonda de madeira clara com um livro, cortina de linho branco, planta grande no canto da janela" |

### `ancoras` típicas de interior

- janela "no mesmo lugar e tamanho" (com a divisão das folhas), porta e batente, porta-balcão
- bancada "no mesmo lugar e altura", pia, cuba, fogão, ponto de gás
- vaso sanitário, box, chuveiro, ralo
- pilar e viga ("viga atravessando o teto perto da janela"), canto da parede, quina
- quadro de luz, interfone, ar-condicionado, aquecedor
- vista da janela (prédio em frente, céu)

Não use âncoras vagas como "paredes", "teto" e "piso" sozinhas: diga qual parede e o que ela tem ("parede da janela
com o ar-condicionado no alto à direita").

### Camadas

- **`depois`**: sempre. Edição da foto preparada com os acabamentos novos e a geometria igual; o que não muda continua
  com a textura da foto.
- **`decor`**: a mesma imagem do `depois` aprovado (o que está em uso, com a composição), agora com móveis e decoração.
  Use **quando o cômodo está vazio** (imóvel para vender, alugar, recém-comprado, ou cômodo esvaziado para a obra). Não
  muda parede, piso, janela nem luz; só entram móveis e objetos soltos, sem tapar porta e janela. Móveis de uso real,
  como numa casa onde alguém mora (tecido que amassa, almofada fora do lugar, poucos objetos), nunca catálogo nem
  render de decoração. Gere a decor só depois de aprovar o `depois`.
- Cômodo já mobiliado na foto: sem `decor`. Os móveis que ficam entram em `ancoras`; os que saem, em `remove`.
- Em geral, **uma** cena com decor (a sala, quase sempre): ela alonga a cena em cerca de 2,4 s. Boa escolha para a
  1ª cena ou para o fundo do final (`final.fundo` com `camada: "decor"`).

### Notas do vídeo

- Caixa alta, até uns 22 caracteres, nome do que se vê: `PISO NOVO`, `LUZ EMBUTIDA`, `JANELA NOVA`, `AZULEJO NOVO`,
  `BANCADA DE QUARTZO`, `ARMÁRIO SOB MEDIDA`, `BOX DE VIDRO`, `ESPELHO COM LED`, `BANCADA SUSPENSA`, `PAINEL RIPADO`.
- De 1 a 3 notas por cena; cada seta aponta para o objeto visível na imagem do depois (`alvo`).
- Nada de preço, marca nem medida na nota. Detalhes vão para o REVIEW.md.
- Etiqueta extra da decor: `+ MÓVEIS` (padrão do pacote).
- Posições, tempos e tamanhos: `references/cenas-e-tempos.md`. Confira os alvos sempre que uma imagem for gerada de novo.

---

## 7. Armadilhas do ramo e a regra para cada uma

| Armadilha | Regra |
|---|---|
| A IA "melhora" a planta: janela maior, porta em outro lugar, bancada mais comprida, parede que some. | Âncoras com posição e tamanho ("janela no mesmo lugar e tamanho"); no `muda`, "no mesmo vão", "no mesmo ponto". Ao conferir (`conferir.mjs pares`), compare janela, porta, bancada e box com o antes; se mudou, gere de novo. No teste do ramo, gerar o depois e a decor como edição da imagem anterior manteve janela, porta, bancada e box no mesmo lugar. |
| A decor muda o piso, a cor da parede ou a luz do depois. | A decor é edição do `depois` aprovado, nunca do antes; `ancoras` repetidas; se mudou, gere de novo. |
| O depois já vem mobiliado e a camada decor fica sem graça. | Cômodo vazio com decor: termine o `muda` com "o cômodo continua sem móveis". |
| A mancha de mofo some na imagem e o cliente entende que pintar resolve. | Mancha vai em `remove`, e o REVIEW.md diz que a causa precisa ser vista antes. |
| O "antes" usado no teste era gerado por IA. | Em projeto de cliente, o antes é sempre a foto real dele (preparada), nunca uma imagem inventada. |
| Ao gerar a imagem de novo, as setas passam a apontar para o lugar errado. | Toda imagem nova pede conferir os `alvo` das notas (`grade.mjs --video`) e um snapshot. |

---

## 8. O visual do vídeo deste ramo

O pacote `scripts/ramos/reforma.mjs` troca os objetos do meio e mantém o que liga a série (letra de marcador
Permanent Marker e seta laranja):

- **Fita crepe escrita com marcador**: tira de fita crepe bege com fibra de papel e pontas rasgadas, letra preta de
  pincel marcador. É o rótulo do cômodo (96 px), a nota (52 px) e o extra.
- **Rolo de tinta**: um rolo de pintura atravessa a tela na vertical e revela o "depois"; a emenda entre antes e depois
  fica sempre escondida sob o cilindro. O sentido (`cena.dir`: `desce` ou `sobe`) alterna entre as cenas por padrão.
  Na tabela de tempos, o revelador se chama `rolo`.
- **Móveis subindo do chão** (camada `decor`): a versão mobiliada sobe de baixo para cima por uma máscara, e bate a fita
  `+ MÓVEIS`.
- Sons: pop quando a fita bate, whoosh no rolo, whoosh curto quando os móveis sobem.

---

## 9. Limites: o que a imagem não é

- **Não é orçamento.** Nenhum preço, metro quadrado ou prazo sai da imagem. Nada de valor na nota nem na legenda.
- **Não é projeto.** Não substitui projeto de arquitetura, de interiores, elétrico, hidráulico ou estrutural, nem a
  visita de um profissional. A instalação escondida (cano, fio, viga) pode impedir parte do que aparece.
- **Cores e materiais são aproximados.** A tela não mostra a cor exata da tinta nem o veio exato da pedra; a escolha
  final é com amostra na mão.
- **Móveis e objetos da decor são ilustrativos**, não uma lista de compras.

Texto sugerido para o REVIEW.md:
> As imagens são simulações feitas com IA a partir das fotos do imóvel, para mostrar uma possibilidade de acabamento.
> Não são orçamento nem projeto. Antes da obra, um profissional habilitado precisa avaliar estrutura, instalações e
> impermeabilização; em condomínio, a reforma segue a ABNT NBR 16280 (plano de reforma entregue ao síndico, com ART ou
> RRT).

---

## Fontes

Ficam em `fontes/reforma.md`, nesta pasta. Abra quando precisar citar ou conferir uma norma ou uma lei.
