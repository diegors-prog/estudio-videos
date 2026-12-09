# Comece aqui

Este arquivo é para você e para o seu Claude Code. Se preferir, abra o Claude Code e cole:
**"leia o COMECE-AQUI.md desta pasta e me ajude a instalar"**.

## O que é

Um plugin do Claude Code que produz vídeos verticais (1080x1920, para Reels, TikTok e Shorts) com a HyperFrames:

- **antes e depois**: das fotos do cliente a um vídeo de antes e depois, mais um pacote de entrega. Serve para obra
  já feita (com as fotos reais do depois) e para proposta (o depois simulado por IA em cima da foto). Paisagismo e
  reforma já vêm prontos; outros ramos podem ser acrescentados;
- **gerar imagem**: com a sua conta de IA (Codex logado no seu ChatGPT, ou à mão no navegador);
- **vídeo de texto**: um texto vira um vídeo animado;
- **preparar**: confere o computador, instala o que falta e faz um teste;
- **roteiro**: o roteiro falado de um anúncio ou de um post, pelo método kishotenketsu, com folha de gravação;
- **espião**: acha o que viralizou no seu nicho e disseca a forma de qualquer vídeo;
- **maestro**: conduz o conteúdo do seu Instagram, do vídeo viral ao post e de volta;
- **assistir vídeo**: o Gemini assiste ao seu vídeo com som e aponta os defeitos antes de postar;
- **garimpo**: acha clientes potenciais no Instagram e prepara a abordagem de cada um, que só sai com a sua aprovação
  (pede uma conta na Apify).

## Requisitos

- Claude Code instalado e logado (plano que inclua o Claude Code).
- Windows 10/11 ou macOS, com 8 GB de memória ou mais (funciona com menos, só mais devagar) e uns 5 GB livres.
- Internet na primeira vez (a HyperFrames e o Chrome do render são baixados sozinhos).
- Node.js, FFmpeg e, no Windows, Git for Windows. Se faltar algum, a skill **preparar** instala com a sua aprovação.

## Instalar

Os comandos vão num terminal (no Windows, PowerShell; no Mac, Terminal), fora do Claude Code. Confira antes a versão
com `claude --version`; se o comando `claude plugin` não existir, atualize com `claude update` ou use o plano C.
Dentro do Claude Code, os mesmos comandos funcionam como `/plugin marketplace add ...` e `/plugin install ...`.

Para copiar o caminho de uma pasta: no Windows, clique na pasta com Shift e o botão direito e escolha "Copiar como
caminho"; no Mac, arraste a pasta para a janela do Terminal.

### Rota A: pelo GitHub (a mais simples)

Precisa do Git. Confira com `git --version`; se não existir, instale: no Windows, `winget install --id Git.Git -e`;
no Mac, `xcode-select --install`. Feche e abra o terminal e rode:

```
claude plugin marketplace add diegors-prog/estudio-videos
claude plugin install videos@estudio-videos
```

Para conferir: `claude plugin list` deve mostrar `videos@estudio-videos` como enabled.

### Rota B: pelo zip

1. Extraia o zip numa pasta fixa, que você não vai apagar nem mover. Exemplos:
   Windows `C:\Users\<voce>\claude-plugins\estudio-videos`; Mac `~/claude-plugins/estudio-videos`.
   Evite Downloads, pastas temporárias e pastas do OneDrive ou iCloud.
2. Rode, trocando `<pasta>` pelo caminho da pasta extraída (a que tem este arquivo):

```
claude plugin marketplace add "<pasta>"
claude plugin install videos@estudio-videos
```

### Plano C: sem o comando de plugin

Se a sua versão do Claude Code não tiver `claude plugin`, copie as pastas de `plugins/videos/skills/` (antes-e-depois,
gerar-imagem, preparar, video-de-texto, roteiro, espiao, maestro, assistir-video e garimpo) para a pasta de skills do usuário:

- Windows: `%USERPROFILE%\.claude\skills\`
- Mac: `~/.claude/skills/` (a pasta `.claude` fica oculta no Finder; pelo Terminal, dentro da pasta extraída:
  `mkdir -p ~/.claude/skills && cp -R plugins/videos/skills/* ~/.claude/skills/`)

Todas precisam ficar lado a lado (umas usam os scripts das outras). Se já existir uma pasta com o mesmo nome, renomeie
a antiga antes de copiar. Nesse caso os comandos não têm o prefixo `videos:` (por exemplo, `/preparar` em vez de
`/videos:preparar`).

## Depois de instalar

Feche e abra o Claude Code. Em qualquer pasta, peça:

> prepare meu computador para os vídeos

(ou digite `/videos:preparar`). O Claude confere tudo, instala o que faltar com a sua aprovação, pergunta onde guardar
os projetos e faz um vídeo de teste curto. No meio do caminho ele pode pedir para você fechar e abrir o Claude Code de
novo; depois disso, diga "continue preparando meu computador".

## O que pedir ao Claude

Fale do jeito que quiser; o Claude escolhe a skill. Exemplos:

- "faz um vídeo de antes e depois com estas fotos" (antes-e-depois);
- "transforma este texto num vídeo" (video-de-texto);
- "escreve o roteiro de um anúncio de 60 segundos para o meu negócio" (roteiro; na primeira vez ele pergunta o que o
  seu negócio faz e guarda);
- "o que está viralizando no meu nicho?" ou "disseca este vídeo: <link>" (espião; na primeira vez ele monta com você o
  radar da sua conta);
- "faz o próximo post do meu Instagram" ou "monta a semana de conteúdo" (maestro);
- "revisa este vídeo antes de eu postar" (assistir-video);
- "acha clientes no Instagram para o meu negócio" (garimpo; na primeira vez ele te guia a criar a conta na Apify e a
  salvar o token num arquivo, nunca no chat; cada coleta mostra o custo antes).

## Chaves opcionais (espião, revisão com som e garimpo)

As chaves são suas e ficam num arquivo no seu computador; nunca cole uma chave no chat. Peça ao Claude "me ajuda a
salvar a minha chave do Gemini": ele cria o arquivo vazio, e você cola a chave nele.

- **Gemini** (dissecar vídeos e revisar com som): em aistudio.google.com, entre com a sua conta Google, abra "API keys"
  e crie uma chave; ative o pagamento pré-pago (a partir de US$ 5; cada vídeo custa centavos). A chave vai sozinha,
  numa linha, no arquivo `.config/gemini/chave.txt` dentro da sua pasta de usuário.
- **YouTube Data API** (só a busca automática do espião; grátis): em console.cloud.google.com, APIs e serviços →
  Biblioteca → "YouTube Data API v3" → Ativar → Credenciais → Criar credencial → Chave de API; restrinja a chave a essa
  API e salve em `.config/youtube/chave.txt`. Sem ela, o espião trabalha com os links e vídeos que você mandar.
- **Apify** (garimpo): crie a conta grátis em apify.com e, no console, copie o seu token de API (fica nas
  configurações da conta). Salve em `.config/apify/chave.txt`. O plano grátis traz crédito todo mês; o garimpo mostra o
  custo de cada coleta antes e respeita o teto do mês que você combinar.

## Atualizar

- Rota A: `claude plugin marketplace update estudio-videos` e depois `claude plugin update videos@estudio-videos`.
- Rota B: troque o conteúdo da pasta pela versão nova (no mesmo lugar) e rode os mesmos dois comandos.
- Plano C: copie as pastas de skill de novo, por cima das antigas.

Feche e abra o Claude Code depois de atualizar. Seus projetos, os ramos novos que o Claude criar para você (em `ramos/`) e o conteúdo (roteiros, moldes e posts, em
`conteudo/`) ficam na pasta de trabalho, fora do plugin: a atualização não mexe neles.

## Se travar

**Na instalação:**

- "claude não é reconhecido" ou "command not found": abra um terminal novo; se continuar, instale o Claude Code de novo
  pelo site oficial.
- "a execução de scripts foi desabilitada neste sistema" (PowerShell): troque `claude` por `claude.cmd` no comando, ou
  rode-o no Git Bash, ou peça ao Claude Code para rodar por você, colando a frase do começo deste arquivo.
- Na Rota A, erro ao baixar o repositório: confira se o Git está instalado (`git --version`) e a internet; ou use a
  Rota B.

**Depois de instalado,** mande a quem te passou o plugin:

1. um print da tela com o erro;
2. a saída do diagnóstico. Peça ao Claude: "rode o diagnóstico do preparar com --json e me mostre a saída". Ela não
   tem senha nem credencial, só a lista do que está instalado e os caminhos das pastas.
