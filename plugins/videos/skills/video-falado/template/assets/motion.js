/*
  Movimento comum das cenas (skill video-falado; o index.html carrega este arquivo antes de montar as cenas).
  Cada cena usa: const M = window.MOV;
  Tudo é função do tempo da timeline: sem relógio, sem medida de layout, sem aleatório.

  Gramática (references/movimento.md da skill):
  - câmera: empurrão lento e contínuo 1,00 -> 1,05-1,12 em cada plano, linear, sem volta;
    um corte dentro da cena zera a câmera (M.zera) no mesmo quadro em que o conteúdo troca;
  - soco: a câmera vai até a linha marcada (até ~1,22, 0,6 s in-out) e volta;
  - entradas: mola (back.out) em cartões, chips e ícones; power3.out de baixo em janelas grandes;
  - marca-texto: wipe da esquerda para a direita em 0,35 s; números contam até o valor final;
  - transições entre cenas (no máximo 3 ou 4 no vídeo): push (sobe) e whip (de lado, com desfoque horizontal).
    A cena que sai e a que entra fazem o mesmo movimento, na mesma curva: M.sai_cena e M.entra_cena.
*/
(function () {
  const FPS = 30;
  const M = {};

  // câmera: empurrão lento, linear, sem volta (t0 -> t1)
  M.camera = function (tl, sel, t0, t1, s, origem) {
    tl.fromTo(
      sel,
      { scale: 1, transformOrigin: origem || "50% 45%" },
      { scale: s || 1.12, duration: Math.max(0.05, t1 - t0), ease: "none" },
      t0,
    );
  };

  // corte: devolve a camada ao enquadramento neutro num quadro só
  M.zera = function (tl, sel, t) {
    tl.set(sel, { scale: 1, x: 0, y: 0 }, t);
  };

  // soco de câmera: o ponto p (coordenadas da cena) vai para c com escala s; volta em tOut (null = fica)
  M.soco = function (tl, sel, p, s, tIn, tOut, c) {
    c = c || p;
    tl.fromTo(
      sel,
      { scale: 1, x: 0, y: 0, transformOrigin: "0px 0px" },
      { scale: s, x: c.x - p.x * s, y: c.y - p.y * s, duration: 0.6, ease: "power2.inOut" },
      tIn,
    );
    if (tOut != null) tl.to(sel, { scale: 1, x: 0, y: 0, duration: 0.6, ease: "power2.inOut" }, tOut);
  };

  // entradas (mola, janela, linhas): o.ir === false = reentrada de algo que já apareceu antes
  // na cena (o estado inicial só vale a partir de t; antes disso o elemento fica como estava)

  // entrada com mola: cartões, chips, ícones, palavras grandes
  M.mola = function (tl, sel, t, o) {
    o = o || {};
    const st = o.st == null ? 0.12 : o.st;
    tl.fromTo(
      sel,
      { scale: o.de == null ? 0.8 : o.de, x: o.x || 0, y: o.y || 0, transformOrigin: o.origem || "50% 50%" },
      { scale: 1, x: 0, y: 0, duration: o.dur || 0.55, ease: o.ease || "back.out(1.6)", stagger: st, immediateRender: o.ir !== false },
      t,
    );
    tl.fromTo(sel, { opacity: 0 }, { opacity: 1, duration: 0.16, ease: "power1.out", stagger: st, immediateRender: o.ir !== false }, t);
  };

  // entrada de janela grande: sobe de y +80 com power3.out
  M.janela = function (tl, sel, t, o) {
    o = o || {};
    tl.fromTo(
      sel,
      { opacity: 0, y: o.y == null ? 80 : o.y },
      { opacity: 1, y: 0, duration: o.dur || 0.55, ease: "power3.out", stagger: o.st == null ? 0.12 : o.st, immediateRender: o.ir !== false },
      t,
    );
  };

  // linhas de código/texto entrando em cascata (sobreposição: a próxima começa antes da anterior pousar)
  M.linhas = function (tl, sel, t, o) {
    o = o || {};
    tl.fromTo(
      sel,
      { opacity: 0, x: o.x == null ? -18 : o.x },
      { opacity: 1, x: 0, duration: 0.45, ease: "power3.out", stagger: o.st == null ? 0.06 : o.st, immediateRender: o.ir !== false },
      t,
    );
  };

  // saída curta: encolhe e sai na direção do movimento
  M.sai = function (tl, sel, t, o) {
    o = o || {};
    tl.to(
      sel,
      { opacity: 0, scale: o.s == null ? 0.9 : o.s, x: o.x || 0, y: o.y || 0, duration: o.dur || 0.25, ease: "power3.in", stagger: o.st || 0 },
      t,
    );
  };

  // corte seco: some / aparece num quadro
  M.some = function (tl, sel, t) {
    tl.set(sel, { opacity: 0 }, t);
  };
  M.mostra = function (tl, sel, t) {
    tl.set(sel, { opacity: 1 }, t);
  };

  // marca-texto dourado: wipe da esquerda para a direita
  M.marca = function (tl, sel, t, dur) {
    tl.fromTo(
      sel,
      { clipPath: "inset(0% 100% 0% 0%)" },
      { clipPath: "inset(0% 0% 0% 0%)", duration: dur || 0.35, ease: "power2.inOut" },
      t,
    );
  };

  // sublinhado que corre (classe .ul dourada ou .bad vermelha); esp = espessura em px
  M.sublinha = function (tl, sel, t, esp, dur) {
    tl.fromTo(
      sel,
      { backgroundSize: "0% " + esp + "px" },
      { backgroundSize: "100% " + esp + "px", duration: dur || 0.35, ease: "power2.inOut" },
      t,
    );
  };

  // número que conta até o valor escrito no HTML (formato brasileiro: 1.121 / 0,60).
  // O texto final é exatamente o do HTML; antes de t o elemento mostra zero.
  M.conta = function (tl, sel, t, dur) {
    const el = document.querySelector(sel);
    if (!el) return;
    const final = el.textContent.trim();
    const dec = final.indexOf(",") >= 0 ? final.split(",")[1].length : 0;
    const alvo = parseFloat(final.replace(/\./g, "").replace(",", "."));
    const fmt = function (v) {
      const s = v.toFixed(dec).split(".");
      const i = s[0].replace(/\B(?=(\d{3})+(?!\d))/g, ".");
      return s.length > 1 ? i + "," + s[1] : i;
    };
    const ease = gsap.parseEase("power2.out");
    const n = Math.max(1, Math.round((dur || 0.8) * FPS));
    tl.set(sel, { textContent: fmt(0) }, 0);
    for (let k = 1; k <= n; k++) {
      tl.set(sel, { textContent: k === n ? final : fmt(alvo * ease(k / n)) }, t + ((dur || 0.8) * k) / n);
    }
  };

  // digitação: a camada sel (com --p de 0 a 1) revela n caracteres em degraus; o cursor pisca e some
  M.digita = function (tl, sel, cursor, t, dur, n) {
    tl.fromTo(sel, { "--p": 0 }, { "--p": 1, duration: dur, ease: "steps(" + n + ")" }, t);
    tl.set(cursor, { opacity: 1 }, t);
    tl.to(cursor, { opacity: 0.15, duration: 0.18, ease: "none", repeat: 3, yoyo: true }, t + dur);
    tl.set(cursor, { opacity: 0 }, t + dur + 0.72);
  };

  // contorno que se desenha em volta de uma área (foco num print): a caixa cresce do centro e acende
  M.foco = function (tl, sel, t, dur) {
    tl.fromTo(
      sel,
      { opacity: 0, scale: 1.08, transformOrigin: "50% 50%" },
      { opacity: 1, scale: 1, duration: dur || 0.4, ease: "back.out(1.7)" },
      t,
    );
  };

  // cor do tema (variável de assets/theme.css), para animar cor com a paleta do projeto
  M.cor = function (nome, reserva) {
    const v = getComputedStyle(document.documentElement).getPropertyValue(nome).trim();
    return v || reserva;
  };

  // ---- transições entre cenas. id = prefixo da cena (o mesmo do data-composition-id).
  // A cena precisa ter #<id>-tr (camada de transição) e, para o whip, o filtro SVG #<id>-hb com #<id>-hbg.
  // Os tempos vêm do retime (ENTRA, SAI, D, TAIL no bloco de tempos): a saída começa em D e dura TAIL.
  M.PUSH = 0.45;
  M.WHIP = 0.4;

  M.entra_cena = function (tl, id, tipo) {
    const tr = "#" + id + "-tr";
    if (tipo === "push") {
      tl.fromTo(tr, { yPercent: 100 }, { yPercent: 0, duration: M.PUSH, ease: "expo.inOut" }, 0);
    } else if (tipo === "whip") {
      tl.set(tr, { filter: "url(#" + id + "-hb)" }, 0);
      tl.fromTo(tr, { xPercent: 100 }, { xPercent: 0, duration: M.WHIP, ease: "expo.inOut" }, 0);
      // desfoque máximo até o meio do movimento (onde a velocidade é maior), depois some
      tl.set("#" + id + "-hbg", { attr: { stdDeviation: "40 0" } }, 0);
      tl.to("#" + id + "-hbg", { attr: { stdDeviation: "0 0" }, duration: M.WHIP / 2, ease: "power2.out" }, M.WHIP / 2);
      tl.set(tr, { filter: "none" }, M.WHIP);
    }
  };

  M.sai_cena = function (tl, id, tipo, t) {
    const tr = "#" + id + "-tr";
    if (tipo === "push") {
      tl.to(tr, { yPercent: -100, duration: M.PUSH, ease: "expo.inOut" }, t);
    } else if (tipo === "whip") {
      tl.set(tr, { filter: "url(#" + id + "-hb)" }, t);
      tl.to(tr, { xPercent: -100, duration: M.WHIP, ease: "expo.inOut" }, t);
      tl.fromTo("#" + id + "-hbg", { attr: { stdDeviation: "0 0" } }, { attr: { stdDeviation: "40 0" }, duration: M.WHIP / 2, ease: "power2.in", immediateRender: false }, t);
    }
  };

  window.MOV = M;
})();
