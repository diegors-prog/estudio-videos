---
name: assistir-video
description: Assistir a um vídeo ou áudio local COM SOM pelo Gemini — revisão final antes de entregar ou postar (palavra comida, corte seco, início abrupto, pronúncia, boca fora do som, cena que contradiz a fala, legenda fora de hora), escolha da melhor tomada de cada frase num bruto pela pronúncia, ou pergunta livre sobre um vídeo. Use antes de entregar qualquer vídeo com fala e quando precisar ouvir o que a transcrição não distingue.
---

# Assistir a vídeo com som (Gemini)

O Claude mede o som e olha quadros, mas não ouve. Esta skill manda o arquivo para o Gemini, que assiste com som, e
traz a resposta. Nesta skill, `<skill>` é a pasta dela (o "Base directory" que aparece quando ela carrega). Script:
`<skill>/scripts/assistir.mjs` (Node, sem dependências).

**Chave:** a própria pessoa cria em aistudio.google.com (API keys), ativa o pagamento pré-pago do Google (a partir de
US$ 5) e salva a chave no arquivo `~/.config/gemini/chave.txt`, nunca no chat. Custo de centavos por minuto de vídeo; o
script mostra o uso de tokens no fim.

## Passos

1. **Conferir a chave e o modelo**: `node "<skill>/scripts/assistir.mjs" modelos`. O padrão é `gemini-pro-latest`
   (sempre o Pro mais novo); para gastar menos, um modelo "flash" da lista com `--modelo`.
   *Pronto quando* a lista sai sem erro.
2. **Revisão final de um vídeo** (antes de entregar ou postar um vídeo com fala):
   `node "<skill>/scripts/assistir.mjs" "<video.mp4>" --modo revisar --roteiro "<roteiro.json>" --idioma pt --fps 6
   --saida "<revisao.md>"` (`--idioma es` para espanhol da Argentina ou do Uruguai, com voseo; `es-MX`, `es-CO` etc. para outro país, sem voseo). O vídeo final já é pequeno; para um bruto 4K, mande só o
   áudio (`ffmpeg -i bruto.MOV -vn -ac 1 -ar 16000 bruto.wav`) ou uma versão em 540p.
   *Pronto quando* cada P0/P1 apontado foi conferido no próprio arquivo (medindo o som ou olhando o quadro) e
   corrigido ou descartado com o motivo. O Gemini também erra: trate a resposta como um revisor, não como verdade.
3. **Escolha de tomadas pela pronúncia** (bruto com várias tentativas de cada frase): áudio do bruto + `lista.json`
   ({id, n, ini, dur} de cada tomada) + roteiro: `node "<skill>/scripts/assistir.mjs" "<bruto.wav>" --modo tomadas
   --lista "<lista.json>" --roteiro "<roteiro.json>" --idioma es --saida "<tomadas.md>"`. A última palavra é do dono da
   voz.
4. **Pergunta livre**: `--pergunta "..."`, com `--de 10s --ate 40s` para um trecho.

## Em que confiar (testado num anúncio de 64 s em espanhol)

- **Fala e emendas: confiável.** Bom como segunda opinião de ouvido para cortes e palavras comidas.
- **Defeito de imagem: não confiável.** Já viu "mãos derretidas" e um "congelamento de 1 s" que não existiam (ele
  amostra poucos quadros em baixa resolução). Todo apontamento visual se confere em quadro a 100%.
- **Acento tônico (tocá/toca, tenés/tienes): instável.** A mesma tomada saiu "toca" numa pergunta e "tocá" em outra;
  pergunta que cita as opções puxa a resposta para o texto citado. Use pergunta neutra ("transcreva sem corrigir"),
  compare tomadas entre si e deixe a decisão com o dono da voz.
- Sotaque: ele aponta sotaque estrangeiro geral; é informação para o dono, não erro de edição.
- Custo: ~25 mil tokens por revisão de 64 s com `--fps 4` (centavos no `gemini-pro-latest`).

## Cuidados

- O arquivo vai para o Google (o script apaga o envio no fim, a não ser com `--manter`). Gravação com dado sensível de
  cliente só com o ok do dono.
- `--fps` alto (até 24) pega cortes de 1 quadro, mas custa mais; 4 a 6 basta para fala e legenda.
- Erro 404 de modelo: o Google desligou o modelo; rode `modelos` e troque. Erro 429: falta o pagamento pré-pago ou
  acabou o limite.
