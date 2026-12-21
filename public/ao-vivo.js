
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

let adminKey =
  localStorage.getItem("cm_admin_key") ||
  localStorage.getItem("92533911_") ||
  "";

let intervaloPainel = null;
let periodoAtual = "today";
let ultimosDados = null;
// ========================================
// CM MODAS — ALERTA SONORO DE NOVA VISITA
// ========================================

let ultimaVisitaVerificada = Date.now();
let contextoAudio = null;

function liberarAudio() {
  try {
    const AudioContextClass =
      window.AudioContext || window.webkitAudioContext;

    if (!AudioContextClass) return;

    if (!contextoAudio) {
      contextoAudio = new AudioContextClass();
    }

    if (contextoAudio.state === "suspended") {
      contextoAudio.resume();
    }
  } catch (erro) {
    console.warn("Não foi possível liberar o áudio:", erro);
  }
}

function tocarAlertaVisita() {
  if (!contextoAudio || contextoAudio.state !== "running") {
    return;
  }

  try {
    const agora = contextoAudio.currentTime;

    const oscilador = contextoAudio.createOscillator();
    const volume = contextoAudio.createGain();

    oscilador.type = "sine";
    oscilador.frequency.setValueAtTime(880, agora);
    oscilador.frequency.setValueAtTime(1174, agora + 0.12);

    volume.gain.setValueAtTime(0.0001, agora);
    volume.gain.exponentialRampToValueAtTime(0.25, agora + 0.025);
    volume.gain.exponentialRampToValueAtTime(0.0001, agora + 0.45);

    oscilador.connect(volume);
    volume.connect(contextoAudio.destination);

    oscilador.start(agora);
    oscilador.stop(agora + 0.46);

  } catch (erro) {
    console.warn("Erro ao tocar alerta:", erro);
  }
}

// Consulta visitantes que chegaram depois da última verificação.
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
  if (statusEl) statusEl.textContent = mensagem;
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

  document.getElementById("movementAverage").textContent =
    formatarTempo(dados.averageSeconds);

  document.getElementById("movementLikes").textContent =
    formatarNumero(dados.likesTotal);

  document.getElementById("movementLikesClicks").textContent =
    `${formatarNumero(dados.likesClicks)} curtidas no período`;

  document.getElementById("movementWhatsapp").textContent =
    formatarNumero(dados.whatsappClicks);

  document.getElementById("movementCart").textContent =
    formatarNumero(dados.cartClicks);

  document.getElementById("movementTotalTime").textContent =
    formatarTempo(dados.activeSeconds);

  atualizadoEl.textContent =
    "Última atualização: " +
    new Date().toLocaleTimeString("pt-BR");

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
    chartEmpty.hidden = false;
    return;
  }

  chartEmpty.hidden = true;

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

  // LINHAS DE REFERÊNCIA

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
    ctx.fillText(
      Math.round(valor),
      margem.left - 7,
      y
    );
  }

  // POSIÇÃO DOS PONTOS

  const distancia = dados.length > 1
    ? graficoLargura / (dados.length - 1)
    : 0;

  // LINHAS DO GRÁFICO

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

    // MARCADORES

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

  // DATAS NO EIXO INFERIOR

  ctx.fillStyle = "#858078";
  ctx.font = "9px Arial";
  ctx.textAlign = "center";
  ctx.textBaseline = "top";

  const intervalo = Math.max(1, Math.ceil(dados.length / 7));

  dados.forEach((item, index) => {
    if (
      index % intervalo !== 0 &&
      index !== dados.length - 1
    ) {
      return;
    }

    const x = dados.length > 1
      ? margem.left + distancia * index
      : margem.left + graficoLargura / 2;

    const data = String(item.date || "");

    const rotulo = data.includes("-")
      ? data.slice(8, 10) + "/" + data.slice(5, 7)
      : data;

    ctx.fillText(
      rotulo,
      x,
      altura - margem.bottom + 12
    );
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
      throw new Error("Chave administrativa incorreta.");
    }

    if (!resposta.ok) {
      throw new Error("Não foi possível consultar as estatísticas.");
    }

    const dados = await resposta.json();

preencherIndicadores(dados);

await verificarNovasVisitas();

  } catch (erro) {
    atualizadoEl.textContent = erro.message;
  }
}

// ========================================
// CONECTAR AO PAINEL
// ========================================

async function conectarPainel() {
  const chaveDigitada = adminKeyInput.value.trim();

  if (!chaveDigitada) {
    statusAcesso.textContent =
      "Digite sua chave administrativa.";
    return;
  }

  conectarBtn.disabled = true;
  statusAcesso.textContent = "Verificando acesso...";

  adminKey = chaveDigitada;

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

    if (!resposta.ok) {
      throw new Error(
        resposta.status === 403
          ? "Chave administrativa incorreta."
          : "Não foi possível conectar ao painel."
      );
    }

    const dados = await resposta.json();

    // Define o início do monitoramento.
// Não dispara alarmes para visitas antigas.
ultimaVisitaVerificada = Date.now();

    localStorage.setItem("cm_admin_key", adminKey);
    sessionStorage.removeItem("92533911_");

    preencherIndicadores(dados);

    statusAcesso.textContent =
      "Painel conectado com sucesso!";

    if (intervaloPainel) {
      clearInterval(intervaloPainel);
    }

    intervaloPainel = setInterval(
      atualizarPainel,
      5000
    );

  } catch (erro) {
    adminKey = "";

    sessionStorage.removeItem("cm_admin_key");
    sessionStorage.removeItem("92533911_");

    statusAcesso.textContent = erro.message;
    atualizadoEl.textContent = "Sem conexão.";
  } finally {
    conectarBtn.disabled = false;
  }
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
      throw new Error("Este navegador não oferece suporte a notificações Push.");
    }

    ativarBtn.disabled = true;
    atualizarStatus("Solicitando permissão para notificações...");

    const permissao = await Notification.requestPermission();

    if (permissao !== "granted") {
      throw new Error("Permissão de notificações não concedida.");
    }

    atualizarStatus("Preparando aplicativo...");

    const registro = await navigator.serviceWorker.register(
      "/painel/painel-sw.js",
      { scope: "/painel/" }
    );

    await navigator.serviceWorker.ready;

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

    let subscription =
      await registro.pushManager.getSubscription();

    if (!subscription) {
      subscription = await registro.pushManager.subscribe({
        userVisibleOnly: true,
        applicationServerKey: converterChaveBase64(
          dadosChave.publicKey
        )
      });
    }

    atualizarStatus("Registrando este celular no servidor...");

    const respostaCadastro = await fetch(
      "/api/push/subscribe",
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-admin-api-key": adminKey
        },
        body: JSON.stringify({
          subscription: subscription.toJSON()
        })
      }
    );

    const resultado = await respostaCadastro.json();

    if (!respostaCadastro.ok || !resultado.success) {
      throw new Error(
        resultado.message || "Não foi possível registrar o celular."
      );
    }

    atualizarStatus(
      "Celular cadastrado! Notificações Push ativadas."
    );

    ativarBtn.textContent = "NOTIFICAÇÕES ATIVADAS";

    console.log("CM MODAS — dispositivo cadastrado:", subscription.endpoint);

  } catch (erro) {
    console.error("Erro nas notificações Push:", erro);

    atualizarStatus(erro.message);

  } finally {
    ativarBtn.disabled = false;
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

if (ativarBtn) {
  ativarBtn.addEventListener(
    "click",
    ativarNotificacoes
  );
}

// REDESENHAR GRÁFICO AO REDIMENSIONAR

window.addEventListener("resize", () => {
  if (ultimosDados) {
    desenharGrafico(ultimosDados.chart || []);
  }
});

// ========================================
// RECONECTAR COM CHAVE SALVA
// ========================================

if (adminKey) {
  adminKeyInput.value = adminKey;
  conectarPainel();
}

// ========================================
// RESTAURAR PAINEL AUTOMATICAMENTE
// ========================================

async function restaurarPainelAutomaticamente() {
  if (!adminKey) return;

  if (adminKeyInput) {
    adminKeyInput.value = adminKey;
  }

  try {
    await conectarPainel();
  } catch (error) {
    console.error("Erro ao restaurar conexão do painel:", error);
  }
}

if (document.readyState === "loading") {
  document.addEventListener(
    "DOMContentLoaded",
    restaurarPainelAutomaticamente
  );
} else {
  restaurarPainelAutomaticamente();
}


// ========================================
// CM MODAS — INSTALAR PAINEL AO VIVO
// ========================================

const downloadLivePanelBtn =
  document.getElementById("downloadLivePanel");

let promptInstalacaoPainel = null;

window.addEventListener("beforeinstallprompt", (event) => {
  event.preventDefault();
  promptInstalacaoPainel = event;

  if (downloadLivePanelBtn) {
    downloadLivePanelBtn.disabled = false;
    downloadLivePanelBtn.textContent = "↓ INSTALAR PAINEL";
  }
});

if (downloadLivePanelBtn) {
  downloadLivePanelBtn.addEventListener("click", async (event) => {
    event.preventDefault();
    event.stopPropagation();

    // Se já estiver instalado, abrir o painel.
    if (
      window.matchMedia("(display-mode: standalone)").matches
    ) {
      window.location.href = "/painel/";
      return;
    }

    // Se o navegador disponibilizou a instalação.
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

    // Se não houver convite automático, abrir o painel.
    window.open("/painel/", "_blank");
  });
}

// Registrar o Service Worker do painel.
if ("serviceWorker" in navigator) {
  navigator.serviceWorker.register(
    "/painel/painel-sw.js",
    { scope: "/painel/" }
  ).then(registration => {
    console.log("CM MODAS PWA registrado:", registration.scope);
  }).catch(error => {
    console.error("Erro no Service Worker:", error);
  });
}

// ========================================
// CM MODAS — CADASTRAR PUSH DO CELULAR
// ========================================

function converterChaveVapid(base64String) {
  const padding = "=".repeat(
    (4 - base64String.length % 4) % 4
  );

  const base64 = (base64String + padding)
    .replace(/-/g, "+")
    .replace(/_/g, "/");

  const raw = atob(base64);

  return Uint8Array.from(
    [...raw].map(char => char.charCodeAt(0))
  );
}

