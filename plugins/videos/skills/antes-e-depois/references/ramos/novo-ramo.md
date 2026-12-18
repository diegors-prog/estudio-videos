# Como criar o especialista de um ramo novo

Consulte este arquivo quando o pedido for de um ramo que ainda não tem guia (nem `<pasta de trabalho>/ramos/<ramo>.md`
nem `references/ramos/<ramo>.md`): piscina, pintura, marcenaria e móveis planejados, decoração de interiores, fachada,
iluminação, limpeza pós-obra, energia solar no telhado, ou qualquer outro serviço que muda a cara de um lugar e cabe
num "antes e depois".

O motor é um só para todos os ramos. Ramo novo é, no mínimo, **um arquivo de texto**: `<pasta de trabalho>/ramos/<ramo>.md`.
O visual pode ser emprestado de um pacote que já existe (seção 3). Pacote visual próprio é opcional e vem depois.

**Onde gravar**: tudo o que você criar para um ramo novo (o `.md` e, se houver, o pacote `.mjs`) vai para
`<pasta de trabalho>/ramos/`, fora do plugin. A pasta do plugin é uma cópia que o Claude Code troca a cada
atualização: o que fosse gravado nela sumiria na próxima versão. `node "<pasta da skill>/../preparar/scripts/pasta_trabalho.mjs"`
mostra a pasta de trabalho e os ramos que já estão lá; o `novo_projeto.mjs` e o build procuram ali primeiro e depois na
skill.

Ordem do trabalho:

1. Responder as perguntas que definem o ramo (seção 1), com o usuário e com pesquisa.
2. Escrever `<pasta de trabalho>/ramos/<ramo>.md` no modelo da seção 2.
3. Escolher o pacote visual mais parecido e passar `--pacote <pacote>` ao `novo_projeto.mjs` (seção 3).
4. Fazer o primeiro projeto. O que der errado vira linha na seção "Erros que viraram regra" do arquivo novo.
5. Só se o ramo se repetir e valer a pena, criar um pacote visual próprio (seção 4).
6. Dizer à pessoa que mande o arquivo do ramo (e o pacote, se houver) a quem passou o plugin, para entrar na próxima versão do
   plugin. Quando entrar, o `novo_projeto.mjs` e o build avisam que há duas cópias; aí, compare e apague a da pasta de
   trabalho.

Nome do ramo: uma palavra, minúscula, sem acento (`piscina`, `pintura`, `marcenaria`, `fachada`, `iluminacao`,
`solar`). Prefira a palavra que um leigo entenderia. Hífen é aceito, mas evite. O prompt da imagem fala do ramo pelo
campo `ramo_nome` do projeto.json, escrito certo ("iluminação", "energia solar"); sem ele, usa o nome do ramo.

---

## 1. As perguntas que definem o ramo

Antes de escrever o arquivo, tenha resposta para cada linha. Quem sabe melhor é o próprio usuário, se ele é do ramo:
pergunte a ele só as que você não conseguir responder sozinho, no máximo 3 por mensagem (o limite da SKILL.md). O
resto, pesquise em fonte confiável (seção 1.1) e marque o que foi presumido.

| # | Pergunta | Para que serve no arquivo | Exemplo (piscina) |
|---|---|---|---|
| 1 | O que o cliente costuma pedir? Quais são os 3 a 5 pedidos mais comuns? | seção "O que propor" e o `pedido` das áreas | piscina nova no quintal; reformar piscina velha; borda e deck; aquecimento; iluminação |
| 2 | Que áreas aparecem nas fotos? Como o cliente fotografa? | os `id` e `rotulo` das áreas; a orientação de como pedir as fotos | quintal visto da casa; a piscina de perto; o canto da casa de máquinas |
| 3 | O que fica fixo em toda foto desse ramo? | a lista de `ancoras` típicas | muro, casa, árvores do vizinho, desnível do terreno, ralo de fundo, escada da piscina |
| 4 | O que muda de verdade e o que **não pode** mudar? | a seção "Como ler as fotos" e as regras do `muda` | muda: revestimento, borda, deck, luz. Não muda: tamanho do lote, muro de divisa, posição da casa |
| 5 | O que é perigoso prometer? | a seção "Limites" e o texto do REVIEW.md | prazo e preço; que cabe no terreno sem medir; água "cristalina" sem tratamento; aquecimento sem saber o clima |
| 6 | Quais normas, leis e profissionais entram? | a seção "Cuidados técnicos" e as fontes | norma de piscina, NBR 5410 para a parte elétrica, engenheiro para estrutura e escavação, eletricista |
| 7 | Tem uma camada extra que faz sentido? (noite com luz acesa; móveis e decoração) | o campo `camadas` e a escolha do pacote | noite: a luz dentro da piscina acesa é o melhor quadro do vídeo |
| 8 | Que palavras viram nota no vídeo? (curtas, o que se vê) | a seção "Notas do vídeo" | `BORDA ATÉRMICA`, `DECK DE MADEIRA`, `LUZ NA PISCINA`, `PASTILHA AZUL` |

Perguntas que ajudam a responder a 4 e a 5 em qualquer ramo:
- O que, se der errado, machuca alguém? (estrutura, eletricidade, gás, altura, água parada, produto químico)
- O que depende de autorização? (condomínio, prefeitura, distribuidora de energia, órgão ambiental)
- O que a imagem pode mostrar e a obra real talvez não entregue? (medida, cor exata, tempo de crescimento, desempenho)

### 1.1 Onde pesquisar

Busque com termos genéricos do ramo, nunca com o nome do cliente. Prefira, nesta ordem:
- **Normas técnicas**: o catálogo da ABNT diz quais normas existem para o assunto (o texto integral é pago; cite o
  número e o título). A CBIC publica resumos quando uma norma de construção sai ou é revisada.
- **Conselhos profissionais**: CREA e Confea (engenharia, ART), CAU (arquitetura e interiores, RRT), e o conselho do
  ramo quando houver.
- **Órgãos públicos**: leis no Planalto, agências (ANEEL para energia), corpo de bombeiros do estado (notas técnicas
  de segurança), órgão ambiental, prefeitura.
- **Guias técnicos e universidades**: Embrapa, apostilas e trabalhos acadêmicos, manuais de fabricante (só para o
  que é do produto).
- Blog e matéria de jornal servem para achar a fonte, não como fonte final.

Exemplos de partida (confira a versão vigente antes de citar):

| Ramo | Normas e regras | Profissionais |
|---|---|---|
| Piscina | ABNT NBR 10339 (piscina: projeto, execução e manutenção); NBR 5410 na parte elétrica; nota técnica de segurança em piscinas do corpo de bombeiros do estado | engenheiro (estrutura, escavação), eletricista, técnico de tratamento de água |
| Energia solar no telhado | Lei 14.300/2022 (micro e minigeração distribuída); ABNT NBR 16690 (instalações elétricas de arranjos fotovoltaicos, junto com a NBR 5410); homologação na distribuidora; trabalho em altura com proteção | engenheiro eletricista ou técnico habilitado, com ART |
| Pintura, fachada, marcenaria, decoração, iluminação, limpeza pós-obra | partem do que já está em `reforma.md` (NBR 16280 em condomínio, NBR 5410, fachada pelo Código Civil art. 1.336) e acrescentam o que for do ramo | pintor, marceneiro, designer de interiores, arquiteto, eletricista, conforme o caso |

---

## 2. O modelo do arquivo `<pasta de trabalho>/ramos/<ramo>.md`

Mesmas seções dos especialistas que já existem (`paisagismo.md` e `reforma.md`), na mesma ordem, para o Claude achar
tudo sempre no mesmo lugar. Escrito para o Claude, em português do Brasil, sem emoji. As fontes vão num arquivo à
parte, `<pasta de trabalho>/ramos/fontes/<ramo>.md`, apontado na última seção: o guia é lido inteiro antes do passo 1,
e as fontes só quando é preciso citar ou conferir. Tabelas quando houver escolha entre opções; listas curtas no resto.
Copie o esqueleto abaixo e preencha.

````markdown
# Ramo: <nome> (<o que cobre, em poucas palavras>)

Consulte este arquivo quando o pedido for de <lista de pedidos típicos>. Ele diz o que perguntar, como ler as fotos,
o que propor, os cuidados técnicos e como passar tudo para o `projeto.json`.

Regras que valem para o ramo inteiro:

- A imagem é **ilustração**, não <orçamento / projeto / laudo>. <Quem executa> fica com profissional habilitado.
- O que nunca muda na imagem: <estrutura, limites do lote, posição de ...>.
- Proponha no estilo do lugar e sem exagero: <um ponto focal por área, ...>.

---

## 1. Perguntas ao cliente

Até 6 perguntas, cada uma com a resposta padrão para quando ele não souber. Ao cliente, faça só as que as fotos não
respondem, no máximo 3 por mensagem (o limite da SKILL.md).

| # | Pergunta | Se ele não souber, use |
|---|---|---|
| 1 | ... | ... |

Se o cliente pediu algo num lugar exato, a foto com o retângulo vermelho (`guia.mjs`) e o ok dele vêm antes de gerar.

---

## 2. Como ler as fotos

O que procurar em cada foto, em blocos curtos: <sinais de problema>, <o que já existe e dá para manter>,
<o que é fixo e não pode mudar>, <limites: vizinho, rua, rede elétrica, condomínio>.
O que se vê levanta hipóteses; quem confirma é o profissional na visita.

---

## 3. O que propor quando o cliente não pediu

Por área ou por estilo (tabela "Propor / Evitar"). Uma ideia clara por área. Proporção e coerência entre áreas.

---

## 4. <Conhecimento técnico do ramo>

O catálogo do ramo: materiais, peças, espécies, cores, sistemas, com a coluna **"No prompt"** (como descrever a
aparência para a IA: forma, cor, material, textura, tamanho), descrita como fica de verdade no dia da entrega.

---

## 5. Cuidados técnicos

Normas, leis e profissionais, cada um com o que exige em uma ou duas linhas. O que pede ART ou RRT. O que pede
autorização (condomínio, prefeitura, distribuidora). Segurança de quem usa (criança, idoso, bicho).

---

## 6. Da proposta para o `projeto.json`

| Campo | <Ramo> |
|---|---|
| `ramo` | `"<ramo>"` |
| `ramo_nome` | o nome escrito certo, quando o id perde o acento (`"iluminação"`); é o que vai para o prompt |
| `pacote` | `"<reforma ou paisagismo>"` (enquanto não houver pacote próprio) |
| `regiao` | cidade + o que pesa neste ramo (clima, sol, maresia, tipo de imóvel) |
| `estilo` | materiais e cores (no prompt, "Materiais e cores") |
| `area.pedido` / `area.proposta` | ... |
| `foto.muda` | como descrever, como fica na entrega e com imperfeição real (exemplo bom e exemplo ruim) |
| `foto.remove` | o que costuma sair |
| `foto.ancoras` | âncoras típicas do ramo, com posição |
| `foto.na_sombra` (opcional) | o que costuma estar na sombra nas fotos do ramo e precisa continuar na sombra |
| `foto.camadas` | `["depois"]` ou com a camada extra do pacote |

### Notas do vídeo

Caixa alta, até uns 22 caracteres, nome do que se vê; de 1 a 3 por cena; sem preço, marca nem medida.
Lista de notas típicas do ramo.

---

## 7. Erros que viraram regra

| O que aconteceu | Regra |
|---|---|

(Começa vazia. Cada erro de um projeto real vira uma linha: o que aconteceu e a regra que evita.)

---

## 8. O visual do vídeo deste ramo

Qual pacote usa (`pacote` no projeto.json) e por quê; qual camada extra faz sentido e quando. Se um dia tiver pacote
próprio: o rótulo, o objeto que revela, a camada extra e os sons.

---

## 9. Limites: o que a imagem não é

O que não prometer, e o texto sugerido para o REVIEW.md.

---

## Fontes

Ficam em `fontes/<ramo>.md`, nesta pasta. Abra quando precisar citar ou conferir uma norma ou uma lei.
````

No `fontes/<ramo>.md`: as fontes agrupadas por assunto, com o link; normas pagas com número e título.

**Regra do vocabulário**: a coluna "No prompt" e os exemplos de `muda` descrevem como fica de verdade no dia da
entrega, com a imperfeição de uma obra real (pequenas variações de tom, emendas, marcas leves, porte de entrega), sem
adjetivos de catálogo ("perfeito", "impecável", "uniforme", "luxuoso", "aconchegante", "de revista"). O `prompt.mjs`
pede foto real de celular, mas os exemplos de imperfeição dele são de paisagismo e de reforma; num ramo novo ele usa um
texto geral, e o jeito de entrega do ramo vem do `muda`. Palavra de catálogo no `muda` puxa a imagem para render (o
`prompt.mjs` avisa quando acha uma).

Conferência antes de dar o arquivo por pronto:
- [ ] O guia está em `<pasta de trabalho>/ramos/<ramo>.md` e as fontes em `<pasta de trabalho>/ramos/fontes/<ramo>.md`,
  não na pasta do plugin.
- [ ] Cada pergunta (até 6) tem resposta padrão.
- [ ] Há uma lista de `ancoras` típicas e uma de `remove` típicos.
- [ ] Há exemplo bom e exemplo ruim de `muda`.
- [ ] A coluna "No prompt" e os exemplos de `muda` descrevem como fica na entrega, com imperfeição real e sem adjetivos
  de catálogo.
- [ ] O que é perigoso prometer está na seção 9 e no texto do REVIEW.md.
- [ ] Cada norma ou lei citada tem número e título, e as que têm página aberta têm link nas fontes.
- [ ] Nenhum nome de cliente, empresa real ou dado pessoal.

---

## 3. A escolha do visual: comece reusando um pacote

Pacote visual (`<pacote>.mjs`) é o rótulo, o objeto que revela o "depois", a camada extra e os sons. No começo,
**não crie pacote**: escolha o mais parecido na tabela abaixo e passe ao criar o projeto, que grava no `projeto.json`:

```
node "<pasta da skill>/scripts/novo_projeto.mjs" "<projeto>" --ramo piscina --pacote paisagismo ...
```

```jsonc
{ "ramo": "piscina", "pacote": "paisagismo", ... }
```

Sem `--pacote`, num ramo que não tem pacote próprio, o `novo_projeto.mjs` grava `paisagismo` para piscina e
iluminação e `reforma` para os outros ramos, e avisa: confira na tabela e troque no projeto.json se outro servir melhor.

| Pacote | Rótulo e revelação | Camada extra | Serve para |
|---|---|---|---|
| `reforma` | fita crepe com marcador; rolo de tinta na vertical (`desce`/`sobe`) | `decor`: móveis sobem do chão, fita `+ MÓVEIS` | obra e interiores: pintura, marcenaria, decoração, limpeza pós-obra, fachada, telhado |
| `paisagismo` | etiqueta de viveiro em kraft; cortina de folhas na horizontal (`dir`/`esq`) | `noite`: escurece, um clique acende as luzes, etiqueta `+ ILUMINAÇÃO` | área externa e jardim: piscina, deck, área de lazer, iluminação externa |

A camada extra é a do pacote, não a do ramo: camada que o pacote não conhece fica fora do vídeo (o build avisa).
Camada nova (por exemplo, portas de armário abrindo na marcenaria) ainda não tem prompt pronto no `prompt.mjs`: é
pedido ao mantenedor do plugin; até lá, o prompt dela é escrito à mão e passado ao `gerar.mjs`. Se o
ramo é de obra mas o melhor quadro é a luz acesa à noite (iluminação de fachada, por exemplo), use `paisagismo`.

Sugestão para os ramos mais pedidos:

| Ramo | Pacote | Camada extra |
|---|---|---|
| Piscina | `paisagismo` | `noite` com a luz da piscina e do jardim acesa |
| Pintura (interna ou de fachada) | `reforma` | nenhuma, ou `decor` se o cômodo está vazio |
| Marcenaria e móveis planejados | `reforma` | nenhuma: os móveis planejados já são o `depois` |
| Decoração de interiores | `reforma` | `decor`: o `depois` traz piso, parede e luz; a decor traz os móveis |
| Fachada | `reforma` | nenhuma; `paisagismo` com `noite` se a proposta for de iluminação |
| Iluminação | `paisagismo` | `noite`: é o ponto do vídeo |
| Limpeza pós-obra | `reforma` | nenhuma |
| Energia solar no telhado | `reforma` | nenhuma |

---

## 4. Pacote visual próprio, só se valer a pena

Vale criar quando o ramo se repete (vários clientes, anúncio recorrente) e o objeto do meio do pacote emprestado
destoa (folhas numa piscina de prédio, rolo de tinta num painel solar). A interface (o que o pacote exporta) está em
`references/cenas-e-tempos.md`, seção "Pacote visual". Copie o pacote mais parecido da skill
(`scripts/ramos/paisagismo.mjs` revela na horizontal; `scripts/ramos/reforma.mjs`, na vertical) para
`<pasta de trabalho>/ramos/<ramo>.mjs`, troque o `nome` exportado e o vocabulário do ramo. A cópia funciona fora da
skill porque o pacote não importa nada (as medidas da tela, `W` e `H`, ficam nele mesmo); mantenha assim.

O que muda e o que fica:
- **Muda**: a cor e a textura da etiqueta, o objeto que revela o "depois", a camada extra e os sons.
- **Fica**: a letra de marcador (Permanent Marker) e a seta laranja. São o que liga a série.
- **Não pode quebrar**: nada aleatório no vídeo (semente fixa); a cena sem fundo próprio; o revelador cobre a emenda
  entre antes e depois o tempo todo e entra e sai inteiro da tela; a máscara do `depois` anda junto com ele.
- Teste com o exemplo `teste-rapido` (troque `ramo` e `pacote`): build, `check`, um `snapshot` no meio da revelação e
  outro com as notas na tela. Nada de render inteiro só para testar o pacote.

Objetos do meio para ramos novos (ideias de partida, todos desenháveis em SVG e CSS):

| Ramo | Rótulo | O que revela o "depois" | Camada extra |
|---|---|---|---|
| Piscina | plaquinha de plástico azul de borda de piscina | uma **onda** atravessa a tela na horizontal, com espuma branca na crista | noite: a água acende em azul por dentro |
| Pintura | fita crepe ou etiqueta da lata de tinta com a cor escrita | um **respingo** de tinta que se espalha a partir de um ponto, ou uma **trincha** larga passando em faixas | nenhuma; a cor nova pode "secar" com um brilho rápido |
| Marcenaria e móveis planejados | etiqueta de peça de MDF com o código a lápis | uma **trena** que se estica de um lado a outro e a **serragem** que cai e assenta sobre o novo | portas dos armários abrindo para mostrar o interior |

Outros que já se desenham bem: fachada (andaime com tela que desce), limpeza pós-obra (rodo que passa e deixa o piso
brilhando), energia solar (sombra de nuvem que passa e o sol que bate nos painéis), decoração (tecido que é puxado
como uma capa).
