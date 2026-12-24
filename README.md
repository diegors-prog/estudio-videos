# Estúdio de vídeos

**Seus próprios Reels com IA, dentro do Claude Code. De graça.**

Feito para quem tem um pequeno negócio e quer produzir vídeo sem editor, sem agência e sem aprender programa de
edição. Você pede em português (ou espanhol), e o Claude monta o vídeo no seu computador.

Por baixo, ferramentas de código aberto: [HyperFrames](https://github.com/heygen-com/hyperframes) (vídeo feito em
HTML), FFmpeg e Parakeet ou Whisper (transcrição da fala, pela própria HyperFrames).

## O que dá para fazer

| Peça assim | O que sai |
|---|---|
| "faz um vídeo de antes e depois com estas fotos" | Vídeo vertical de antes e depois a partir das fotos do cliente, com setas no que muda, e uma pasta de entrega (vídeo, comparativos e imagens). Serve para obra pronta (fotos reais do depois) e para proposta (o depois simulado com IA em cima da foto). Paisagismo e reforma já vêm prontos; outro ramo, o Claude cria com você. |
| "transforma este texto num vídeo" | Um vídeo animado de até 60 s a partir de um post, artigo ou ideia. |
| "edita minha gravação com as telas por cima" | Você falando para a câmera e, em cima, a prova do que você diz (print da ferramenta, linha do código, número, link), com legenda palavra por palavra e efeitos. Grave cada frase quantas vezes quiser: o Claude acha cada uma na gravação e fica com a última inteira. Ou fale solto, sem roteiro: ele aponta silêncio, "hum", palavra repetida e frase recomeçada e só corta o que você aprovar. A música abaixa sozinha quando você fala. Antes de gravar, o vídeo inteiro já aparece na prévia. |
| "que efeito eu uso para abrir?" ou "tira o meu fundo e me põe na frente do print" | Um catálogo de 15 efeitos de vídeo vertical (parede de manchetes, zoom que atravessa, vertigem, tela verde, mockup de celular, órbita, texto adesivo, antes e depois e outros), cada um com quando usar, a frase para pedir e um exemplo pronto. O recorte do seu fundo sai no seu computador: com fundo verde pelo FFmpeg, sem ele por IA. Também: 12 jeitos de animar texto e 5 passagens entre cenas, com a prova de 3 s da emenda antes do render inteiro. |
| "escreve o roteiro de um anúncio de 60 segundos" ou "transforma esta fala minha num roteiro" | Roteiro falado pelo método kishotenketsu (abertura, desenvolvimento, virada e fecho), com folha de gravação, escrito a partir de como você fala. Um verificador aponta o que soa como texto de IA, e a voz do computador lê o roteiro para você ouvir o ritmo antes de gravar. |
| "quero pôr uma música em alta pelo app" | O vídeo sai sem a faixa, com o segundo em que a música deve entrar e as batidas anotados para você escolher no Instagram ou no TikTok. |
| "o que está viralizando no meu nicho?" ou "disseca este vídeo" | Os vídeos curtos que mais cresceram no seu nicho no YouTube e a forma de um vídeo que deu certo (link do YouTube ou arquivo que você salvou do Instagram ou do TikTok), num molde para reaproveitar. |
| "faz o próximo post do meu Instagram" | Do molde ao post: roteiro, produção, revisão, três aberturas para testar e o registro dos números. |
| "revisa este vídeo antes de eu postar" | A IA assiste com som e aponta corte seco, palavra comida e erro de fala. |
| "acha clientes no Instagram para o meu negócio" | Uma lista de clientes potenciais com o motivo de cada um e a mensagem pronta, que só sai com a sua aprovação. |
| "cria uma imagem de capa para o meu post" | Uma imagem gerada com a sua conta do ChatGPT. |

## Do que você precisa e quanto custa

- **Claude Code**, num plano que o inclua. É onde tudo roda.
- **Um computador** com Windows 10/11 ou macOS, 8 GB de memória e uns 5 GB livres. O resto (Node.js, FFmpeg e as
  ferramentas de vídeo) a skill `preparar` instala com a sua aprovação.
- **O plugin é grátis.** Alguns recursos usam serviços da sua própria conta, que você só cria se quiser:
  - imagem com IA: ChatGPT Plus, ou à mão no navegador, de graça;
  - espião e revisão com som: chave do Gemini, pré-paga a partir de US$ 5 (cada vídeo custa centavos); a busca
    automática do espião usa a chave do YouTube, que é grátis;
  - garimpo: conta na Apify, com crédito grátis todo mês; cada coleta mostra o custo antes e respeita o teto do mês
    que você combinar;
  - trilha: uma música baixada por você (a Pixabay Music permite uso comercial), ou a música do próprio app, posta
    por você na hora de publicar.
- **Vídeo falado:** a gravação é do seu celular. A transcrição roda no seu computador, com o Parakeet: na primeira
  vez ele é baixado (uns 670 MB). Português, espanhol e mais 23 línguas europeias; para outra língua entra o Whisper,
  que no Windows e no Linux pede git, cmake e um compilador C.

## Instalar

Três passos. O passo a passo completo, com o que fazer se travar, está no [COMECE-AQUI.md](COMECE-AQUI.md).

1. Instale o Git, se ainda não tiver: no Windows, `winget install --id Git.Git -e`; no Mac, `xcode-select --install`.
2. Num terminal, rode:

   ```
   claude plugin marketplace add diegors-prog/estudio-videos
   claude plugin install videos@estudio-videos
   ```

3. Abra o Claude Code e peça: **"prepare meu computador para os vídeos"**. Ele confere tudo, instala o que falta e faz
   um vídeo de teste.

Para atualizar: `claude plugin marketplace update estudio-videos` e depois `claude plugin update videos@estudio-videos`.
Seus projetos ficam na sua pasta de trabalho, fora do plugin, e a atualização não mexe neles.

## Seus dados

- As fotos e os projetos ficam no seu computador. Uma foto só sai quando você gera imagem com IA, e vai para a sua
  própria conta (no ChatGPT, por exemplo). Antes, o Claude borra placa de carro, rosto e número da casa, e você confere.
- O espião e a revisão com som mandam o vídeo para o Gemini, do Google, pela sua chave; o arquivo enviado é apagado no
  fim.
- As chaves (Gemini, YouTube e Apify) ficam em arquivos no seu computador e nunca aparecem no chat: o plugin as usa e
  recusa chave mal colada sem mostrar o valor. O login no Codex e na HeyGen é você quem faz.
- O garimpo lê perfis públicos do Instagram pela Apify, sem usar a sua conta do Instagram. Os termos do Instagram
  proíbem coleta automatizada sem permissão, e quem usa o garimpo responde pelo uso. A lista fica no seu computador, a
  abordagem é uma a uma, com saída educada, e quem pede para sair nunca mais entra.
- As ferramentas da HyperFrames são de terceiros e podem mandar dados de uso ao fornecedor, pelas regras dele.

## Aviso sobre as imagens

Todo vídeo de antes e depois diz na tela final de onde vêm as imagens, e o build recusa montar um vídeo sem esse aviso.
Na proposta, as imagens do depois são **simulações feitas com IA** a partir das fotos: mostram uma possibilidade, não
uma obra pronta. Na obra pronta, as fotos do depois são reais.

## Licença

Creative Commons Atribuição-NãoComercial 4.0 (CC BY-NC 4.0), texto completo em [LICENSE](LICENSE). Use, copie, adapte
e repasse de graça, citando a autoria. Usar para produzir vídeos e materiais, no seu negócio ou para clientes,
inclusive cobrando pelo serviço, é permitido: o que você produz é seu. O que não pode é vender o plugin, partes dele ou
versões adaptadas.

Os componentes de terceiros (HyperFrames e a fonte Permanent Marker) e os serviços usados (Gemini, YouTube, Apify,
ChatGPT e HeyGen) estão em [CREDITOS.md](CREDITOS.md), com a licença e os termos de cada um. Nenhum arquivo de áudio vem
no plugin.

## Para quem mantém

Pastas, formatos, interface dos scripts e como lançar uma versão: [dev/CONTRATO.md](dev/CONTRATO.md).
