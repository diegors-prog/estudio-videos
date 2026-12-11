# Estúdio de vídeos (plugin `videos` para o Claude Code)

Plugin do Claude Code para produzir vídeos verticais (1080x1920, 30 fps) com a [HyperFrames](https://github.com/heygen-com/hyperframes),
a partir das fotos e do pedido de um cliente. Roda no computador da própria pessoa, sem servidor, em Windows e macOS.

## O que ele faz

| Skill | Para quê |
|---|---|
| `antes-e-depois` | Das fotos do cliente a um vídeo de antes e depois e a um pacote de entrega (vídeo, comparativos e imagens). Serve para proposta (o depois simulado com IA em cima da foto) e para obra pronta (as fotos reais do depois). Na proposta, fora da área da obra o depois volta a ser a foto real, pixel por pixel, quando a IA mantém o enquadramento. Uma skill para qualquer ramo: **paisagismo** e **reforma** já vêm prontos, e um ramo novo é um arquivo de referência a mais, guardado na pasta de trabalho da pessoa. Traz exemplos fictícios para montar sem gastar imagem. |
| `gerar-imagem` | Gera ou edita imagem com a conta de IA da própria pessoa: Codex CLI logado no ChatGPT dela, ou à mão no navegador (modo manual). |
| `video-de-texto` | Transforma um texto num vídeo animado. |
| `roteiro` | Roteiro falado de anúncio (~60 s) ou post orgânico (25 a 45 s) pelo método kishotenketsu, em português ou espanhol, com folha de gravação. Guarda os fatos do negócio em `conteudo/negocio.md`. |
| `espiao` | Acha os vídeos curtos que mais cresceram no nicho (com a chave da YouTube Data API) e disseca a forma de qualquer vídeo com o Gemini num molde reaproveitável. |
| `maestro` | Conduz o conteúdo orgânico: escolhe o molde, chama o roteiro, a produção, a revisão e o teste de três aberturas com Reels de teste, e registra os números de cada post no molde. |
| `assistir-video` | O Gemini assiste ao vídeo com som e aponta corte seco, palavra comida e erro de fala; escolhe a melhor tomada pela pronúncia. |
| `garimpo` | Acha clientes potenciais no Instagram para o negócio da pessoa: coleta perfis públicos pela Apify (com o token dela, custo mostrado antes e teto do mês), lê cada um, guarda dores, desejos e objeções com a frase original, acha o e-mail público e prepara a abordagem um a um (DM numa fila, enviada à mão; e-mail pelo Gmail só com aprovação). |
| `preparar` | Confere o computador, instala o que falta com aprovação, escolhe a pasta de trabalho e roda um teste curto. |

## Requisitos

- Claude Code.
- Windows 10/11 ou macOS; 8 GB de memória recomendados; uns 5 GB livres.
- Node.js 22.19 ou mais novo, FFmpeg e FFprobe e, no Windows, Git for Windows (a skill `preparar` instala).
- Skills da HyperFrames (`hyperframes`, `hyperframes-cli`, `hyperframes-registry` e `media-use`) instaladas como skills
  avulsas, na revisão da versão da CLI que o plugin usa (a skill `preparar` mostra o comando).
- Para o espião e a revisão com som (opcional): chave do Gemini (Google AI Studio, pré-pago a partir de US$ 5) em
  `~/.config/gemini/chave.txt`; para a busca automática do espião, chave da YouTube Data API v3 (grátis) em
  `~/.config/youtube/chave.txt`. O COMECE-AQUI ensina a criar.
- Para o garimpo: uma conta na Apify (o plano grátis traz crédito todo mês), com o token em
  `~/.config/apify/chave.txt`, e, opcional, o Gmail conectado no Claude.
- Para gerar imagem: ChatGPT Plus ou superior com o Codex CLI, ou o modo manual. Para trilha: uma música baixada pela
  pessoa (por exemplo, da Pixabay Music, que permite uso comercial) ou o catálogo da HeyGen com a conta dela (na conta
  grátis, o uso pode ser só pessoal: para vídeo de negócio, prefira a Pixabay).

## Instalação

Veja o [COMECE-AQUI.md](COMECE-AQUI.md). Em resumo, pelo GitHub (precisa do Git instalado):

```
claude plugin marketplace add diegors-prog/estudio-videos
claude plugin install videos@estudio-videos
```

Depois, no Claude Code: "prepare meu computador para os vídeos" (ou `/videos:preparar`).

## Atualização

```
claude plugin marketplace update estudio-videos
claude plugin update videos@estudio-videos
```

Feche e abra o Claude Code depois. O Claude Code guarda uma cópia do plugin por versão: uma versão nova só chega
quando o campo `version` de `plugins/videos/.claude-plugin/plugin.json` muda. Nada que a pessoa cria fica dentro do
plugin: projetos e ramos novos ficam na pasta de trabalho dela.

## Privacidade

- As fotos do cliente ficam no computador da pessoa. Só vão para fora quando ela gera imagem, e aí vão para o
  provedor de imagem da própria pessoa (a conta dela no ChatGPT, por exemplo), sob as regras desse provedor; ou quando
  ela aprova o render na nuvem da HeyGen (último recurso), que recebe o projeto inteiro.
- Antes de mandar uma foto para a IA, o Claude marca e borra placa de carro, rosto e número da casa (as coordenadas são
  marcadas por ele, olhando a foto); a pessoa confere na folha `conferencia/preparadas.jpg`.
- O espião e o assistir-video mandam o vídeo (ou o link do YouTube) para o Gemini, do Google, pela chave da própria
  pessoa; o arquivo enviado é apagado no fim. A busca do espião usa a API oficial do YouTube; Instagram e TikTok entram
  só como arquivo que a pessoa salvou.
- O garimpo lê perfis públicos do Instagram pela Apify, com o token da própria pessoa; a conta de Instagram dela não
  entra nisso. Os termos do Instagram proíbem coleta automatizada sem permissão, e quem usa o garimpo responde pelo
  uso. A lista tem dados pessoais e fica no computador da pessoa: abordagem um a um, com saída educada, sem vender nem
  repassar; quem pede para sair nunca mais entra.
- O plugin não guarda nem lê senhas ou credenciais. Login (Codex, HeyGen) é feito pela própria pessoa.
- As skills e a CLI da HyperFrames são de terceiros e podem mandar dados de uso ao fornecedor (a `media-use`, por
  exemplo), pelas regras dele. O instalador de skills mostra uma avaliação de segurança com alertas sobre isso.

## Licença

Creative Commons Atribuição-NãoComercial 4.0 (CC BY-NC 4.0), texto completo em [LICENSE](LICENSE): use, copie, adapte
e repasse de graça, citando a autoria; vender o plugin, partes dele ou versões adaptadas não pode. Usar no próprio
negócio para fazer os seus vídeos e materiais, inclusive com fins comerciais, é permitido: o que você produz é seu.
Os componentes de terceiros (HyperFrames, fonte Permanent Marker) e os serviços usados (Gemini, YouTube, Apify, ChatGPT,
HeyGen) estão em [CREDITOS.md](CREDITOS.md), com a licença e os termos de cada um. Nenhum arquivo de áudio vem no plugin:
os efeitos vêm da skill `media-use` instalada, e a trilha é baixada pela pessoa, que responde pela licença dela.

## Aviso

Todo vídeo de antes e depois diz na tela final de onde vêm as imagens, e o build recusa montar um vídeo sem esse aviso.
Na proposta, as imagens do depois são **simulações feitas com IA** a partir das fotos: mostram uma possibilidade, não
uma obra pronta. Na obra pronta, as fotos do depois são reais.

## Para quem mantém

- O contrato de desenvolvimento (layout, convenção de pastas, schema do `projeto.json`, interface dos scripts) está em
  [dev/CONTRATO.md](dev/CONTRATO.md).
- Para lançar uma versão: suba o `version` de `plugins/videos/.claude-plugin/plugin.json` gravando o arquivo **sem
  BOM** (o `Set-Content -Encoding utf8` do PowerShell 5.1 grava com BOM, e aí o `claude plugin update` instala a versão
  como "unknown" sem dar erro) e rode `claude plugin validate .` e `claude plugin validate plugins/videos` antes de mandar.
