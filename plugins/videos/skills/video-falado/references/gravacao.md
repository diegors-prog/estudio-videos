# Gravação

## Folha para a pessoa (copie, com as frases numeradas do roteiro)

```
GRAVAÇÃO: <título do vídeo>

Celular
- Na vertical, câmera de trás se der (melhor imagem) ou a da frente, na altura dos olhos, a um braço de distância.
- 30 quadros por segundo, 1080p ou 4K. Desligue o vídeo HDR (no iPhone: Ajustes > Câmera > Formatos).
- Rosto um pouco acima do meio da tela, com espaço acima da cabeça. O vídeo usa a tela inteira em alguns trechos
  e só a faixa do rosto em outros.

Luz e som
- Luz de frente (uma janela na sua frente é ótimo). Nada de janela atrás de você.
- Lugar quieto, sem eco (quarto com cortina e cama é melhor que sala vazia).
- Microfone de lapela no celular, se tiver. Gravador separado: bata uma palma no começo de cada arquivo.

Como gravar
- Fique 2 segundos parado e em silêncio antes da primeira frase.
- Fale uma frase, respire, fale a próxima. Pode ser tudo num arquivo só, ou vários.
- Errou? Pare, respire e comece a MESMA frase de novo, do começo (nunca do meio).
- Repita cada frase quantas vezes quiser: fica a ÚLTIMA inteira. Se a última não ficou boa, fale de novo.
- Na última frase, depois de terminar, fique 2 segundos olhando para a câmera, em silêncio.
- Fale exatamente o texto da folha. Mudou uma palavra? Avise, que a legenda é tirada do texto.

Frases
1. <frase 1>
2. <frase 2>
...
```

## O que conferir quando o arquivo chega

- `ffprobe` mostra vídeo e som (o `transcrever` recusa arquivo sem som, a não ser com `--audio`).
- Vertical (altura maior que a largura); deitado ele corta para 1080x1920 e o rosto pode sair do quadro.
- HDR / 10 bits: o `transcrever` avisa; as cores saem lavadas. Peça para gravar de novo em SDR se der.
- 4K e 60 fps funcionam (o `montar` reduz para 1080x1920 e 30 fps), mas pesam: o `montar` demora mais.
- Áudio separado: um arquivo de áudio por arquivo de vídeo, na mesma ordem, cada par com a palma no começo.

## Como a escolha das tomadas funciona (para explicar à pessoa)

O Parakeet (ou o Whisper) transcreve a gravação com o tempo de cada palavra. Para cada frase do roteiro, o `escolher` procura onde ela
começa (as duas primeiras palavras) e compara a frase inteira com o que foi dito dali em diante, aceitando palavras
parecidas ("vidio" e "vídeo"). Cada trecho que bate é uma tomada; "inteira" quando o começo e o fim batem. Por padrão
fica a última inteira; a pessoa troca na tabela se quiser outra. O corte deixa ~0,1 s antes da primeira palavra e
~0,2 s depois da última, sem invadir a palavra vizinha, com 30 ms de fade em cada emenda. Se o fim da frase saiu
embolado na transcrição mas a última palavra foi reconhecida logo depois, a tomada vai até ela. Uma pausa longa no
meio só é atravessada se a fala que vem depois dela for a continuação da frase.

O que ele não sabe: se a tomada ficou boa de ouvir (tropeço que a transcrição corrigiu, entonação, pronúncia). Para isso,
a pessoa ouve, ou a skill `assistir-video` no modo tomadas.
