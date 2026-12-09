/* CND Motors — prévia "Estúdio". O conteúdo (estoque, ficha, perguntas, dados estruturados) já vem
   no HTML, gerado por gerar-site.py: o Google e as IAs leem sem rodar JavaScript.
   Este arquivo só acrescenta comportamento: giro do carro, filtros, detalhes e galeria. */
(() => {
  const reduz = matchMedia("(prefers-reduced-motion: reduce)").matches;
  const raiz = document.body.dataset.raiz || "";

  /* Carros com giro montado a partir das fotos da plataforma (ordem dos ângulos conferida à mão).
     Com 36 fotos por carro (uma a cada 10°) o giro fica contínuo; aqui são os 6 ângulos que já existem. */
  const GIROS = {
    "17095": { pasta: "img/huracan-sto/", quadros: ["giro-1", "giro-2", "giro-3", "giro-4", "giro-5", "giro-6"], pintura: "#9acb3c" },
  };

  /* Menu do celular */
  const topo = document.querySelector(".topo"), mb = document.querySelector(".menu-bt");
  if (mb) mb.addEventListener("click", () => { const a = topo.classList.toggle("aberto"); mb.setAttribute("aria-expanded", a); });

  /* ---------- Giro ----------
     Pilha de fotos; a posição p (0..n) vem do arraste. Entre dois ângulos a foto seguinte entra por
     transparência, então o arraste é contínuo mesmo com poucas fotos. Solta com inércia. */
  function montarGiro(el, giro) {
    const n = giro.quadros.length, pasta = raiz + giro.pasta;
    const q = el.querySelector(".quadros");
    const alt = q.querySelector("img")?.alt || "";
    q.innerHTML = giro.quadros.map((f, i) =>
      `<img src="${pasta + f}.webp" srcset="${pasta + f}-p.webp 800w, ${pasta + f}.webp 1600w" sizes="100vw" alt="${i ? "" : alt}" draggable="false"${i ? ' loading="lazy"' : ' fetchpriority="high" style="view-transition-name:carro"'}>`).join("");
    const imgs = [...q.querySelectorAll("img")];
    const ponteiro = el.querySelector(".ponteiro"), rot = el.querySelector(".dial .rotulo");
    el.style.setProperty("--pintura", giro.pintura);
    document.documentElement.style.setProperty("--pintura", giro.pintura);
    el.tabIndex = 0; el.setAttribute("role", "slider"); el.setAttribute("aria-label", "Girar o carro (setas esquerda e direita)");
    el.setAttribute("aria-valuemin", 0); el.setAttribute("aria-valuemax", 360);
    let p = 0, vel = 0, raf = 0, x0 = null, ult = 0, tUlt = 0;
    const mod = (x) => ((x % n) + n) % n;
    function pinta() {
      const a = mod(p), i = Math.floor(a), f = a - i, j = (i + 1) % n;
      imgs.forEach((im, k) => { im.style.opacity = k === i ? 1 : k === j ? f : 0; });
      const graus = Math.round(a / n * 360) % 360;
      ponteiro.setAttribute("transform", `rotate(${graus} 26 26)`);
      el.setAttribute("aria-valuenow", graus);
    }
    pinta();
    const porPx = () => n / Math.max(el.clientWidth * 0.9, 320); // uma volta ≈ largura do palco
    el.addEventListener("pointerdown", (e) => {
      if (e.button) return;
      cancelAnimationFrame(raf); x0 = ult = e.clientX; tUlt = performance.now(); vel = 0;
      el.setPointerCapture(e.pointerId); el.classList.add("arrastando"); rot.textContent = "Girando";
    });
    el.addEventListener("pointermove", (e) => {
      if (x0 === null) return;
      const agora = performance.now(), dx = e.clientX - ult;
      p -= dx * porPx(); vel = (-dx * porPx() / Math.max(agora - tUlt, 1)) * 16;
      ult = e.clientX; tUlt = agora; pinta();
    });
    const solta = () => {
      if (x0 === null) return; x0 = null; el.classList.remove("arrastando"); rot.textContent = "Arraste para girar";
      if (reduz) return;
      const inercia = () => { vel *= 0.92; p += vel; pinta(); if (Math.abs(vel) > 0.002) raf = requestAnimationFrame(inercia); };
      raf = requestAnimationFrame(inercia);
    };
    el.addEventListener("pointerup", solta); el.addEventListener("pointercancel", solta);
    el.addEventListener("keydown", (e) => {
      if (e.key !== "ArrowRight" && e.key !== "ArrowLeft") return;
      e.preventDefault(); cancelAnimationFrame(raf); p = Math.round(p) + (e.key === "ArrowRight" ? 1 : -1); pinta();
    });
    // A única animação automática do site: uma volta inteira ao abrir, para mostrar que dá para girar.
    if (!reduz) {
      const comeca = () => {
        const ini = performance.now(), dur = 2600;
        const volta = (t) => {
          if (x0 !== null) return;
          const k = Math.min((t - ini) / dur, 1), ease = k < .5 ? 4 * k * k * k : 1 - Math.pow(-2 * k + 2, 3) / 2;
          p = ease * n; pinta(); if (k < 1) raf = requestAnimationFrame(volta);
        };
        raf = requestAnimationFrame(volta);
      };
      Promise.all(imgs.map((im) => (im.loading = "eager", im.decode().catch(() => {})))).then(() => setTimeout(comeca, 300));
    }
  }
  document.querySelectorAll(".estudio[data-id]").forEach((el) => { const g = GIROS[el.dataset.id]; if (g) montarGiro(el, g); else el.querySelector(".dial")?.remove(); });

  /* ---------- Estoque: filtro por marca, ordenação e "mostrar mais" sobre a lista que já está no HTML ---------- */
  const lista = document.getElementById("lista");
  if (lista) {
    const itens = [...lista.children], fil = document.getElementById("filtro-marcas"), mais = document.getElementById("mais");
    let marca = "", ordem = "preco-desc", mostrar = 12;
    const v = (li, k) => +li.dataset[k];
    const ord = { "preco-desc": (a, b) => v(b, "preco") - v(a, "preco"), "preco-asc": (a, b) => v(a, "preco") - v(b, "preco"),
      novo: (a, b) => v(b, "ano") - v(a, "ano") || v(b, "preco") - v(a, "preco"), km: (a, b) => v(a, "km") - v(b, "km") };
    function desenha() {
      const xs = itens.filter((li) => !marca || li.dataset.marca === marca).sort(ord[ordem]);
      itens.forEach((li) => (li.hidden = true));
      xs.forEach((li, i) => { lista.appendChild(li); li.hidden = i >= mostrar; });
      mais.hidden = xs.length <= mostrar;
      mais.textContent = "Mostrar mais " + Math.min(12, xs.length - mostrar) + " carros";
    }
    fil.hidden = false; document.getElementById("ordem-rot").hidden = false;
    fil.addEventListener("click", (e) => {
      const b = e.target.closest("button[data-m]"); if (!b) return;
      marca = b.dataset.m; mostrar = 12;
      fil.querySelectorAll("button[data-m]").forEach((x) => x.setAttribute("aria-pressed", x === b));
      desenha();
    });
    document.getElementById("ordem").addEventListener("change", (e) => { ordem = e.target.value; mostrar = 12; desenha(); });
    mais.addEventListener("click", () => { mostrar += 12; desenha(); });
    desenha();
  }
  // transição de elemento compartilhado: a foto clicada vira o palco da página do carro
  // (o nome tem que ser único na página: tira da foto do palco antes de dar à miniatura clicada)
  document.addEventListener("click", (e) => {
    const a = e.target.closest(".lista a"); if (!a) return;
    document.querySelectorAll("img").forEach((im) => { if (im.style.viewTransitionName) im.style.viewTransitionName = "none"; });
    a.querySelector("img").style.viewTransitionName = "carro";
  });

  /* ---------- Detalhes: cada item do anúncio mostra a foto daquilo ---------- */
  const detLista = document.getElementById("det-lista");
  if (detLista) {
    const fig = document.getElementById("det-foto"), cap = document.getElementById("det-legenda");
    const troca = (e) => {
      const b = e.target.closest("button[data-foto]"); if (!b) return;
      detLista.querySelectorAll("button").forEach((x) => x.setAttribute("aria-pressed", x === b));
      cap.textContent = b.textContent;
      const src = raiz + b.dataset.foto;
      if (!fig.src.endsWith(b.dataset.foto)) { fig.style.opacity = 0; setTimeout(() => { fig.src = src; fig.alt = b.textContent; fig.style.opacity = 1; }, 160); }
    };
    detLista.addEventListener("click", troca);
    if (matchMedia("(hover: hover)").matches) detLista.addEventListener("pointerover", troca);
  }

  /* ---------- Galeria em tela cheia (setas do teclado e botões) ---------- */
  const gal = document.getElementById("galeria"), dlg = document.getElementById("luzbox");
  if (gal && dlg) {
    const fotos = [...gal.querySelectorAll("a")].map((a) => a.href), dImg = dlg.querySelector("img");
    let atual = 0;
    const abre = (i) => { atual = (i + fotos.length) % fotos.length; dImg.src = fotos[atual]; dImg.alt = `Foto ${atual + 1} de ${fotos.length}`; };
    gal.addEventListener("click", (e) => { const a = e.target.closest("a"); if (!a) return; e.preventDefault(); abre(+a.dataset.i); dlg.showModal(); });
    dlg.querySelector(".fechar").onclick = () => dlg.close();
    dlg.querySelector(".ant").onclick = () => abre(atual - 1);
    dlg.querySelector(".prox").onclick = () => abre(atual + 1);
    dlg.addEventListener("keydown", (e) => { if (e.key === "ArrowLeft") abre(atual - 1); if (e.key === "ArrowRight") abre(atual + 1); });
    dlg.addEventListener("click", (e) => { if (e.target === dlg || e.target === dImg) dlg.close(); });
  }
})();
