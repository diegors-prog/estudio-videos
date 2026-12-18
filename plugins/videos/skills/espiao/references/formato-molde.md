# Formato do molde

Um molde é a forma de um vídeo que funcionou, separada do conteúdo dele. Cada um fica em
`<pasta de trabalho>/conteudo/moldes/<id>/`: `molde.json` (os dados, fonte da verdade) e `molde.md` (gerado a partir do
JSON; para corrigir, edite o JSON e rode `node "<skill>/scripts/biblioteca.mjs" renderizar <id>`, que recalcula os
rótulos e os avisos). Quem cria: `dissecar.mjs`. Quem lista, registra e descarta: `biblioteca.mjs`.

## Campos

| Campo | O que é |
|---|---|
| `id` | `M-AAAAMMDD-<canal>-<vídeo>`; arquivo local: `M-AAAAMMDD-arquivo-<nome>-<sha256>` |
| `conta` | a conta para a qual foi coletado; a forma serve a qualquer conta |
| `fonte` | link ou arquivo (com sha256), canal, título, data e, se veio da busca, as métricas da coleta |
| `analise.formato`, `duracao_s`, `idioma`, `resumo` | o tipo de vídeo, a duração, o idioma da fala e o que ele conta |
| `analise.anuncio_de`, `produto_aparece_s` | a marca que o vídeo vende (vazio se nenhuma) e o segundo em que o produto aparece |
| `analise.estrutura_nome`, `estrutura` | a estrutura que o vídeo usa e os trechos, com Ki, Shô, Ten, Ketsu só quando segue o método; cada trecho guarda o rótulo em `tempo_gemini`, e trocar o `tempo` à mão (seguido de `renderizar`) passa a valer como o guardado |
| `analise.segue_metodo` | calculado pelo `dissecar` e de novo pelo `renderizar`: produto só a partir de 72% e gancho de família do método; falso põe "fora do método" em todos os trechos |
| `analise.gancho` | até que segundo vai, fala, texto na tela, imagem, família e por que prende |
| `analise.ritmo`, `legenda`, `visual`, `som` | estimativas do Gemini |
| `analise.cta` | tipo, texto e segundo da chamada |
| `analise.por_que_funciona` | o mecanismo que fez o vídeo crescer, em até 4 frases |
| `analise.copiar`, `nao_copiar` | a forma reaproveitável e o que é do dono (as falas e a trilha originais entram sempre) |
| `analise.receita` | a produção sugerida (fala gravada, video-de-texto, antes-e-depois ou outra), e como |
| `analise.ideia` | uma ideia de vídeo para a conta, no idioma dela e no método (rascunho do Gemini) |
| `analise.avisos` | o que o script detectou: produto cedo, família fora do método, anúncio de concorrente, receita que não bate |
| `analise.transcricao` | a fala do original, só para referência |
| `usos` | um registro por versão publicada: data, conta, peça, números do Insights e nota |
| `descartado` | data e motivo, quando o molde não serve (some do `listar`) |
| `criado`, `refeito`, `modelo`, `fps`, `tokens` | datas da análise, modelo do Gemini, quadros por segundo e custo em tokens |

## Famílias de gancho

As do método, que valem para as aberturas dos roteiros: dor vizinha, medo na medida, fato estranho, custo escondido,
cena testemunhada e recusa (`references/metodo.md` da skill `roteiro`, seção 3). As outras vêm com "(fora do método)" no nome: o molde fica com a forma, e a abertura do roteiro segue
uma família do método.
