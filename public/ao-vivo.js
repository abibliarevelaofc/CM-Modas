// ========================================
// CM MODAS — PAINEL AO VIVO
// Acesso persistente + Push persistente
// ========================================

const onlineEl = document.getElementById("movementOnline");
const visitasEl = document.getElementById("movementVisits");
const atualizadoEl = document.getElementById("movementUpdated");

const ativarBtn = document.getElementById("ativar");
const statusEl = document.getElementById("status");

const adminKeyInput = document.getElementById("adminKey");
const conectarBtn = document.getElementById("conectar");
const statusAcesso = document.getElementById("statusAcesso");

const chartCanvas = document.getElementById("movementChart");
const chartEmpty = document.getElementById("chartEmpty");

// ========================================
// ESTADO DO PAINEL
// ========================================

let adminKey =
  localStorage.getItem("cm_admin_key") ||
  localStorage.getItem("92533911_") ||
  "";

let intervaloPainel = null;
let periodoAtual = "today";
let ultimosDados = null;
let ultimaVisitaVerificada = Date.now();
const alarmeVisita = new Audio("/painel/alarme.mp3");

alarmeVisita.preload = "auto";
alarmeVisita.volume = 1.0;
let conectandoPainel = false;

// ========================================
// BOTÃO SAIR DO PAINEL
// Cria automaticamente caso não exista no HTML.
// ========================================

let sairPainelBtn = document.getElementById("sairPainel");

if (!sairPainelBtn && statusAcesso) {
  sairPainelBtn = document.createElement("button");
  sairPainelBtn.id = "sairPainel";
  sairPainelBtn.type = "button";
  sairPainelBtn.textContent = "SAIR DO PAINEL";
  sairPainelBtn.style.display = "none";
  statusAcesso.insertAdjacentElement("afterend", sairPainelBtn);
}

// ========================================
// MOSTRAR / ESCONDER ACESSO
// ========================================

function mostrarTelaConectada(conectado) {
  if (adminKeyInput) {
    adminKeyInput.hidden = conectado;
  }

  if (conectarBtn) {
    conectarBtn.hidden = conectado;
  }

  // Esconde também a linha de acesso, se existir.
  const linhaAcesso = adminKeyInput?.closest(".acesso-linha");

  if (linhaAcesso) {
    linhaAcesso.hidden = conectado;
  }

  if (sairPainelBtn) {
    sairPainelBtn.style.display = conectado ? "block" : "none";
  }
}

// ========================================
// ALERTA SONORO DE NOVA VISITA
// ========================================

// ========================================
// CM MODAS — ALARME PERSONALIZADO
// ========================================

function liberarAudio() {
  alarmeVisita.play()
    .then(() => {
      alarmeVisita.pause();
      alarmeVisita.currentTime = 0;
    })
    .catch(erro => {
      console.log("Áudio aguardando interação:", erro);
    });
}

function tocarAlertaVisita() {
  try {
    alarmeVisita.pause();
    alarmeVisita.currentTime = 0;

    alarmeVisita.play().catch(erro => {
      console.warn("Erro ao reproduzir alarme:", erro);
    });

  } catch (erro) {
    console.warn("Erro no alarme:", erro);
  }
}
// ========================================
// VERIFICAR NOVAS VISITAS
// ========================================

async function verificarNovasVisitas() {
  if (!adminKey) return;

  try {
    const resposta = await fetch(
      `/api/store-movement/new-visits?since=${ultimaVisitaVerificada}`,
      {
        headers: {
          "x-admin-api-key": adminKey
        },
        cache: "no-store"
      }
    );

    if (resposta.status === 403) {
      encerrarSessaoInvalida();
      return;
    }

    if (!resposta.ok) return;

    const dados = await resposta.json();

    if (Number.isFinite(dados.serverNow)) {
      ultimaVisitaVerificada = dados.serverNow;
    }

    if (Array.isArray(dados.visits) && dados.visits.length > 0) {
      tocarAlertaVisita();

      console.log(
        `[CM MODAS] ${dados.visits.length} nova(s) visita(s) no catálogo.`
      );
    }

  } catch (erro) {
    console.warn("Erro ao verificar novas visitas:", erro);
  }
}

// ========================================
// FUNÇÕES AUXILIARES
// ========================================

function atualizarStatus(mensagem) {
  if (statusEl) {
    statusEl.textContent = mensagem;
  }
}

function formatarNumero(valor) {
  return Number(valor || 0).toLocaleString("pt-BR");
}

function formatarTempo(segundos) {
  segundos = Math.max(0, Number(segundos) || 0);

  const horas = Math.floor(segundos / 3600);
  const minutos = Math.floor((segundos % 3600) / 60);
  const resto = Math.floor(segundos % 60);

  if (horas > 0) {
    return `${horas}h ${minutos}min`;
  }

  if (minutos > 0) {
    return `${minutos}min ${resto}s`;
  }

  return `${resto}s`;
}

function converterChaveBase64(chave) {
  const padding = "=".repeat((4 - chave.length % 4) % 4);

  const base64 = (chave + padding)
    .replace(/-/g, "+")
    .replace(/_/g, "/");

  const raw = atob(base64);
  const resultado = new Uint8Array(raw.length);

  for (let i = 0; i < raw.length; i++) {
    resultado[i] = raw.charCodeAt(i);
  }

  return resultado;
}

// ========================================
// ATUALIZAR INDICADORES
// ========================================

function preencherIndicadores(dados) {
  if (visitasEl) {
    visitasEl.textContent = formatarNumero(dados.visits);
  }

  if (onlineEl) {
    onlineEl.textContent = formatarNumero(dados.online);
  }

  const media = document.getElementById("movementAverage");
  const curtidas = document.getElementById("movementLikes");
  const cliquesCurtidas = document.getElementById("movementLikesClicks");
  const whatsapp = document.getElementById("movementWhatsapp");
  const carrinho = document.getElementById("movementCart");
  const tempoTotal = document.getElementById("movementTotalTime");

  if (media) {
    media.textContent = formatarTempo(dados.averageSeconds);
  }

  if (curtidas) {
    curtidas.textContent = formatarNumero(dados.likesTotal);
  }

  if (cliquesCurtidas) {
    cliquesCurtidas.textContent =
      `${formatarNumero(dados.likesClicks)} curtidas no período`;
  }

  if (whatsapp) {
    whatsapp.textContent = formatarNumero(dados.whatsappClicks);
  }

  if (carrinho) {
    carrinho.textContent = formatarNumero(dados.cartClicks);
  }

  if (tempoTotal) {
    tempoTotal.textContent = formatarTempo(dados.activeSeconds);
  }

  if (atualizadoEl) {
    atualizadoEl.textContent =
      "Última atualização: " +
      new Date().toLocaleTimeString("pt-BR");
  }

  ultimosDados = dados;

  desenharGrafico(dados.chart || []);
}

// ========================================
// GRÁFICO DO MOVIMENTO
// ========================================

function desenharGrafico(dados) {
  if (!chartCanvas) return;

  const ctx = chartCanvas.getContext("2d");

  const largura = chartCanvas.clientWidth;
  const altura = chartCanvas.clientHeight;

  if (!largura || !altura) return;

  const proporcao = Math.min(window.devicePixelRatio || 1, 2);

  chartCanvas.width = largura * proporcao;
  chartCanvas.height = altura * proporcao;

  ctx.setTransform(proporcao, 0, 0, proporcao, 0, 0);
  ctx.clearRect(0, 0, largura, altura);

  if (!dados.length) {
    if (chartEmpty) chartEmpty.hidden = false;
    return;
  }

  if (chartEmpty) chartEmpty.hidden = true;

  const series = [
    { key: "visits", color: "#d7b56d" },
    { key: "likes", color: "#8ca7ff" },
    { key: "whatsapp", color: "#35d58a" },
    { key: "cart", color: "#e59b6b" }
  ];

  const margem = {
    top: 18,
    right: 12,
    bottom: 34,
    left: 35
  };

  const graficoLargura =
    largura - margem.left - margem.right;

  const graficoAltura =
    altura - margem.top - margem.bottom;

  const valores = dados.flatMap(item =>
    series.map(serie => Number(item[serie.key] || 0))
  );

  const maximo = Math.max(5, ...valores);
  const escala = Math.ceil(maximo / 4) * 4;

  ctx.font = "10px Arial";
  ctx.textAlign = "right";
  ctx.textBaseline = "middle";

  for (let i = 0; i <= 4; i++) {
    const valor = escala - (escala / 4) * i;
    const y = margem.top + (graficoAltura / 4) * i;

    ctx.beginPath();
    ctx.strokeStyle = "rgba(255,255,255,0.08)";
    ctx.lineWidth = 1;
    ctx.moveTo(margem.left, y);
    ctx.lineTo(largura - margem.right, y);
    ctx.stroke();

    ctx.fillStyle = "#858078";
    ctx.fillText(Math.round(valor), margem.left - 7, y);
  }

  const distancia = dados.length > 1
    ? graficoLargura / (dados.length - 1)
    : 0;

  series.forEach(serie => {
    ctx.beginPath();
    ctx.strokeStyle = serie.color;
    ctx.lineWidth = 2;
    ctx.lineJoin = "round";
    ctx.lineCap = "round";

    dados.forEach((item, index) => {
      const valor = Number(item[serie.key] || 0);

      const x = dados.length > 1
        ? margem.left + distancia * index
        : margem.left + graficoLargura / 2;

      const y =
        margem.top +
        graficoAltura -
        (valor / escala) * graficoAltura;

      if (index === 0) {
        ctx.moveTo(x, y);
      } else {
        ctx.lineTo(x, y);
      }
    });

    ctx.stroke();

    dados.forEach((item, index) => {
      const valor = Number(item[serie.key] || 0);

      const x = dados.length > 1
        ? margem.left + distancia * index
        : margem.left + graficoLargura / 2;

      const y =
        margem.top +
        graficoAltura -
        (valor / escala) * graficoAltura;

      ctx.beginPath();
      ctx.fillStyle = serie.color;
      ctx.arc(x, y, 3, 0, Math.PI * 2);
      ctx.fill();
    });
  });

  ctx.fillStyle = "#858078";
  ctx.font = "9px Arial";
  ctx.textAlign = "center";
  ctx.textBaseline = "top";

  const intervalo = Math.max(1, Math.ceil(dados.length / 7));

  dados.forEach((item, index) => {
    if (index % intervalo !== 0 && index !== dados.length - 1) {
      return;
    }

    const x = dados.length > 1
      ? margem.left + distancia * index
      : margem.left + graficoLargura / 2;

    const data = String(item.date || "");

    const rotulo = data.includes("-")
      ? data.slice(8, 10) + "/" + data.slice(5, 7)
      : data;

    ctx.fillText(rotulo, x, altura - margem.bottom + 12);
  });
}

// ========================================
// CONSULTAR ESTATÍSTICAS
// ========================================

async function atualizarPainel() {
  if (!adminKey) return;

  try {
    const resposta = await fetch(
      `/api/store-movement/stats?period=${encodeURIComponent(periodoAtual)}`,
      {
        headers: {
          "x-admin-api-key": adminKey
        },
        cache: "no-store"
      }
    );

    if (resposta.status === 403) {
      encerrarSessaoInvalida();
      return;
    }

    if (!resposta.ok) {
      throw new Error("Não foi possível consultar as estatísticas.");
    }

    const dados = await resposta.json();

    // Evita atualizar a tela caso o usuário tenha saído
    // enquanto a consulta estava em andamento.
    if (!adminKey) return;

    preencherIndicadores(dados);
    await verificarNovasVisitas();

  } catch (erro) {
    if (atualizadoEl && adminKey) {
      atualizadoEl.textContent = erro.message;
    }
  }
}

// ========================================
// INICIAR MONITORAMENTO
// ========================================

function iniciarMonitoramento() {
  if (intervaloPainel) {
    clearInterval(intervaloPainel);
  }

  intervaloPainel = setInterval(atualizarPainel, 5000);
}

// ========================================
// CONECTAR AO PAINEL
// ========================================

async function conectarPainel(chaveInformada = "", restauracao = false) {
  if (conectandoPainel) return;

  const chaveDigitada = (
    chaveInformada ||
    adminKeyInput?.value ||
    adminKey
  ).trim();

  if (!chaveDigitada) {
    if (statusAcesso) {
      statusAcesso.textContent = "Digite sua chave administrativa.";
    }
    return;
  }

  conectandoPainel = true;

  if (conectarBtn) conectarBtn.disabled = true;

  if (statusAcesso) {
    statusAcesso.textContent = restauracao
      ? "Restaurando acesso ao painel..."
      : "Verificando acesso...";
  }

  try {
    const resposta = await fetch(
      `/api/store-movement/stats?period=${encodeURIComponent(periodoAtual)}`,
      {
        headers: {
          "x-admin-api-key": chaveDigitada
        },
        cache: "no-store"
      }
    );

    if (!resposta.ok) {
      throw new Error(
        resposta.status === 403
          ? "Chave administrativa incorreta."
          : "Não foi possível conectar ao painel."
      );
    }

    const dados = await resposta.json();

    adminKey = chaveDigitada;

    localStorage.setItem("cm_admin_key", adminKey);
    localStorage.removeItem("92533911_");
    sessionStorage.removeItem("92533911_");
    sessionStorage.removeItem("cm_admin_key");

    if (adminKeyInput) {
      adminKeyInput.value = "";
    }

    // Não dispara alertas para visitas antigas.
    ultimaVisitaVerificada = Date.now();

    preencherIndicadores(dados);
    mostrarTelaConectada(true);

    if (statusAcesso) {
      statusAcesso.textContent = "Painel conectado com sucesso!";
    }

    iniciarMonitoramento();

    // Recupera a inscrição Push já existente.
    restaurarEstadoNotificacoes();

  } catch (erro) {
    adminKey = "";

    localStorage.removeItem("cm_admin_key");
    localStorage.removeItem("92533911_");
    sessionStorage.removeItem("cm_admin_key");
    sessionStorage.removeItem("92533911_");

    if (intervaloPainel) {
      clearInterval(intervaloPainel);
      intervaloPainel = null;
    }

    mostrarTelaConectada(false);

    if (statusAcesso) {
      statusAcesso.textContent = erro.message;
    }

    if (atualizadoEl) {
      atualizadoEl.textContent = "Sem conexão.";
    }

  } finally {
    conectandoPainel = false;

    if (conectarBtn) {
      conectarBtn.disabled = false;
    }
  }
}

// ========================================
// ENCERRAR SESSÃO INVÁLIDA
// ========================================

function encerrarSessaoInvalida() {
  adminKey = "";

  localStorage.removeItem("cm_admin_key");
  localStorage.removeItem("92533911_");
  sessionStorage.removeItem("cm_admin_key");
  sessionStorage.removeItem("92533911_");

  if (intervaloPainel) {
    clearInterval(intervaloPainel);
    intervaloPainel = null;
  }

  mostrarTelaConectada(false);

  if (statusAcesso) {
    statusAcesso.textContent =
      "Sua sessão expirou. Conecte-se novamente.";
  }

  if (atualizadoEl) {
    atualizadoEl.textContent = "Acesso encerrado.";
  }
}

// ========================================
// SAIR DO PAINEL
// ========================================

function sairDoPainel() {
  if (intervaloPainel) {
    clearInterval(intervaloPainel);
    intervaloPainel = null;
  }

  adminKey = "";

  localStorage.removeItem("cm_admin_key");
  localStorage.removeItem("92533911_");
  sessionStorage.removeItem("cm_admin_key");
  sessionStorage.removeItem("92533911_");

  if (adminKeyInput) {
    adminKeyInput.value = "";
  }

  mostrarTelaConectada(false);

  if (statusAcesso) {
    statusAcesso.textContent = "Você saiu do painel.";
  }

  if (atualizadoEl) {
    atualizadoEl.textContent = "Monitoramento pausado.";
  }

  // A inscrição Push permanece salva no navegador e no servidor.
  console.log("CM MODAS — sessão do painel encerrada.");
}

// ========================================
// FILTROS DE PERÍODO
// ========================================

document.querySelectorAll(".movement-period").forEach(botao => {
  botao.addEventListener("click", () => {
    document.querySelectorAll(".movement-period").forEach(item => {
      item.classList.remove("active");
    });

    botao.classList.add("active");
    periodoAtual = botao.dataset.period;

    if (adminKey) {
      atualizarPainel();
    }
  });
});

// ========================================
// CADASTRAR INSCRIÇÃO PUSH NO SERVIDOR
// ========================================

async function cadastrarInscricaoPush(subscription) {
  if (!adminKey || !subscription) return;

  const resposta = await fetch("/api/push/subscribe", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "x-admin-api-key": adminKey
    },
    body: JSON.stringify({
      subscription: subscription.toJSON()
    })
  });

  let resultado = {};

  try {
    resultado = await resposta.json();
  } catch (_) {}

  if (!resposta.ok || !resultado.success) {
    throw new Error(
      resultado.message || "Não foi possível registrar o dispositivo."
    );
  }

  return resultado;
}

// ========================================
// RECUPERAR ESTADO DAS NOTIFICAÇÕES
// ========================================

async function restaurarEstadoNotificacoes() {
  if (!ativarBtn || !("Notification" in window)) return;

  if (Notification.permission === "denied") {
    ativarBtn.textContent = "NOTIFICAÇÕES BLOQUEADAS";
    atualizarStatus(
      "As notificações estão bloqueadas nas configurações do navegador."
    );
    return;
  }

  if (Notification.permission !== "granted") {
    ativarBtn.textContent = "ATIVAR NOTIFICAÇÕES";
    atualizarStatus("Ative as notificações para receber alertas.");
    return;
  }

  if (!("serviceWorker" in navigator) || !("PushManager" in window)) {
    atualizarStatus("Este navegador não oferece suporte a notificações Push.");
    return;
  }

  try {
    const registro = await navigator.serviceWorker.register(
      "/painel/painel-sw.js",
      { scope: "/painel/" }
    );

    const subscription = await registro.pushManager.getSubscription();

    if (!subscription) {
      ativarBtn.textContent = "ATIVAR NOTIFICAÇÕES";
      atualizarStatus("Permissão concedida. Ative para cadastrar este dispositivo.");
      return;
    }

    ativarBtn.textContent = "NOTIFICAÇÕES ATIVADAS";
    atualizarStatus("Notificações Push já estão ativadas neste dispositivo.");

    // Atualiza o cadastro no servidor usando a inscrição existente.
    if (adminKey) {
      await cadastrarInscricaoPush(subscription);
      atualizarStatus("Notificações ativadas e dispositivo sincronizado.");
    }

  } catch (erro) {
    console.warn("Erro ao recuperar inscrição Push:", erro);
    atualizarStatus("Não foi possível verificar as notificações.");
  }
}

// ========================================
// ATIVAR NOTIFICAÇÕES PUSH
// ========================================

async function ativarNotificacoes() {
  try {
    if (!adminKey) {
      throw new Error("Conecte-se ao painel primeiro.");
    }

    if (
      !("serviceWorker" in navigator) ||
      !("PushManager" in window) ||
      !("Notification" in window)
    ) {
      throw new Error(
        "Este navegador não oferece suporte a notificações Push."
      );
    }

    ativarBtn.disabled = true;

    let permissao = Notification.permission;

    if (permissao === "default") {
      atualizarStatus("Solicitando permissão para notificações...");
      permissao = await Notification.requestPermission();
    }

    if (permissao !== "granted") {
      throw new Error(
        permissao === "denied"
          ? "Notificações bloqueadas. Libere a permissão nas configurações do navegador."
          : "Permissão de notificações não concedida."
      );
    }

    atualizarStatus("Preparando aplicativo...");

    const registro = await navigator.serviceWorker.register(
      "/painel/painel-sw.js",
      { scope: "/painel/" }
    );

    await navigator.serviceWorker.ready;

    let subscription = await registro.pushManager.getSubscription();

    if (!subscription) {
      const respostaChave = await fetch(
        "/api/push/public-key",
        { cache: "no-store" }
      );

      if (!respostaChave.ok) {
        throw new Error("Erro ao consultar a chave VAPID.");
      }

      const dadosChave = await respostaChave.json();

      if (!dadosChave.publicKey) {
        throw new Error("Chave pública VAPID não configurada.");
      }

      subscription = await registro.pushManager.subscribe({
        userVisibleOnly: true,
        applicationServerKey: converterChaveBase64(
          dadosChave.publicKey
        )
      });
    }

    atualizarStatus("Registrando este dispositivo no servidor...");

    await cadastrarInscricaoPush(subscription);

    ativarBtn.textContent = "NOTIFICAÇÕES ATIVADAS";

    atualizarStatus(
      "Dispositivo cadastrado! Notificações Push ativadas."
    );

    console.log(
      "CM MODAS — dispositivo cadastrado:",
      subscription.endpoint
    );

  } catch (erro) {
    console.error("Erro nas notificações Push:", erro);
    atualizarStatus(erro.message);

  } finally {
    if (ativarBtn) {
      ativarBtn.disabled = false;
    }
  }
}

// ========================================
// EVENTOS
// ========================================

if (conectarBtn) {
  conectarBtn.addEventListener("click", () => {
    liberarAudio();
    conectarPainel();
  });
}

if (adminKeyInput) {
  adminKeyInput.addEventListener("keydown", event => {
    if (event.key === "Enter") {
      liberarAudio();
      conectarPainel();
    }
  });
}

if (sairPainelBtn) {
  sairPainelBtn.addEventListener("click", sairDoPainel);
}

if (ativarBtn) {
  ativarBtn.addEventListener("click", ativarNotificacoes);
}

// ========================================
// REDESENHAR GRÁFICO AO REDIMENSIONAR
// ========================================

window.addEventListener("resize", () => {
  if (ultimosDados) {
    desenharGrafico(ultimosDados.chart || []);
  }
});

// ========================================
// RESTAURAR ACESSO AUTOMATICAMENTE
// Apenas uma tentativa, sem duplicidade.
// ========================================

mostrarTelaConectada(false);

if (adminKey) {
  conectarPainel(adminKey, true);
} else {
  atualizarStatus(
    "Aguardando ativação."
  );
}

// ========================================
// INSTALAR PAINEL AO VIVO
// ========================================

const downloadLivePanelBtn =
  document.getElementById("downloadLivePanel");

let promptInstalacaoPainel = null;

window.addEventListener("beforeinstallprompt", event => {
  event.preventDefault();
  promptInstalacaoPainel = event;

  if (downloadLivePanelBtn) {
    downloadLivePanelBtn.disabled = false;
    downloadLivePanelBtn.textContent = "↓ INSTALAR PAINEL";
  }
});

if (downloadLivePanelBtn) {
  downloadLivePanelBtn.addEventListener("click", async event => {
    event.preventDefault();
    event.stopPropagation();

    if (
      window.matchMedia("(display-mode: standalone)").matches
    ) {
      window.location.href = "/painel/";
      return;
    }

    if (promptInstalacaoPainel) {
      promptInstalacaoPainel.prompt();

      const resultado = await promptInstalacaoPainel.userChoice;

      if (resultado.outcome === "accepted") {
        downloadLivePanelBtn.textContent = "✓ PAINEL INSTALADO";
      } else {
        downloadLivePanelBtn.textContent = "↓ INSTALAR PAINEL";
      }

      promptInstalacaoPainel = null;
      return;
    }

    window.open("/painel/", "_blank");
  });
}

// ========================================
// REGISTRAR SERVICE WORKER DO PAINEL
// ========================================

if ("serviceWorker" in navigator) {
  navigator.serviceWorker.register(
    "/painel/painel-sw.js",
    { scope: "/painel/" }
  ).then(registration => {
    console.log(
      "CM MODAS PWA registrado:",
      registration.scope
    );
  }).catch(error => {
    console.error("Erro no Service Worker:", error);
  });
}