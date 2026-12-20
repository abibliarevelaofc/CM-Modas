
const onlineEl = document.getElementById("online");
const visitasEl = document.getElementById("visitas");
const atualizadoEl = document.getElementById("atualizado");

const ativarBtn = document.getElementById("ativar");
const statusEl = document.getElementById("status");

const adminKeyInput = document.getElementById("adminKey");
const conectarBtn = document.getElementById("conectar");
const statusAcesso = document.getElementById("statusAcesso");

let adminKey = sessionStorage.getItem("cm_admin_key") || "";
let intervaloPainel = null;

if (adminKeyInput) {
  adminKeyInput.value = adminKey;
}

function atualizarStatus(mensagem) {
  if (statusEl) statusEl.textContent = mensagem;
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

// ATUALIZAR ESTATÍSTICAS
async function atualizarPainel() {
  if (!adminKey) return;

  try {
    const resposta = await fetch("/api/store-movement/stats", {
      headers: {
        "x-admin-api-key": adminKey
      },
      cache: "no-store"
    });

    if (resposta.status === 403) {
      throw new Error("Chave administrativa incorreta.");
    }

    if (!resposta.ok) {
      throw new Error("Não foi possível consultar as estatísticas.");
    }

    const dados = await resposta.json();

    onlineEl.textContent = dados.online ?? 0;
    visitasEl.textContent = dados.visits ?? 0;

    atualizadoEl.textContent =
      "Atualizado às " +
      new Date().toLocaleTimeString("pt-BR");

  } catch (erro) {
    atualizadoEl.textContent = erro.message;
  }
}

// CONECTAR AO PAINEL
async function conectarPainel() {
  const chaveDigitada = adminKeyInput.value.trim();

  if (!chaveDigitada) {
    statusAcesso.textContent = "Digite sua chave administrativa.";
    return;
  }

  conectarBtn.disabled = true;
  statusAcesso.textContent = "Verificando acesso...";

  adminKey = chaveDigitada;

  try {
    const resposta = await fetch("/api/store-movement/stats", {
      headers: {
        "x-admin-api-key": adminKey
      },
      cache: "no-store"
    });

    if (!resposta.ok) {
      throw new Error(
        resposta.status === 403
          ? "Chave administrativa incorreta."
          : "Não foi possível conectar ao painel."
      );
    }

    const dados = await resposta.json();

    sessionStorage.setItem("cm_admin_key", adminKey);

    onlineEl.textContent = dados.online ?? 0;
    visitasEl.textContent = dados.visits ?? 0;

    atualizadoEl.textContent =
      "Atualizado às " +
      new Date().toLocaleTimeString("pt-BR");

    statusAcesso.textContent = "Painel conectado com sucesso!";

    if (intervaloPainel) {
      clearInterval(intervaloPainel);
    }

    intervaloPainel = setInterval(atualizarPainel, 5000);

  } catch (erro) {
    adminKey = "";
    sessionStorage.removeItem("cm_admin_key");
    statusAcesso.textContent = erro.message;

  } finally {
    conectarBtn.disabled = false;
  }
}

// ATIVAR NOTIFICAÇÕES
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
      throw new Error("Este navegador não oferece suporte a notificações push.");
    }

    ativarBtn.disabled = true;
    atualizarStatus("Solicitando permissão...");

    const permissao = await Notification.requestPermission();

    if (permissao !== "granted") {
      throw new Error("Permissão de notificações não concedida.");
    }

    atualizarStatus("Registrando dispositivo...");

    const registro = await navigator.serviceWorker.register(
      "/service-worker.js"
    );

    await navigator.serviceWorker.ready;

    const respostaChave = await fetch("/api/push/public-key", {
      cache: "no-store"
    });

    if (!respostaChave.ok) {
      throw new Error("Não foi possível obter a chave pública VAPID.");
    }

    const dadosChave = await respostaChave.json();

    if (!dadosChave.publicKey) {
      throw new Error("Chave pública VAPID não configurada.");
    }

    let subscription = await registro.pushManager.getSubscription();

    if (!subscription) {
      subscription = await registro.pushManager.subscribe({
        userVisibleOnly: true,
        applicationServerKey: converterChaveBase64(
          dadosChave.publicKey
        )
      });
    }

    atualizarStatus("Salvando dispositivo no servidor...");

    const respostaCadastro = await fetch("/api/push/subscribe", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-admin-api-key": adminKey
      },
      body: JSON.stringify({
        subscription
      })
    });

    if (!respostaCadastro.ok) {
      throw new Error("Não foi possível cadastrar o dispositivo.");
    }

    atualizarStatus("Notificações ativadas neste dispositivo!");

    ativarBtn.textContent = "NOTIFICAÇÕES ATIVADAS";

  } catch (erro) {
    atualizarStatus(erro.message);
    ativarBtn.disabled = false;
  }
}

// EVENTOS
if (conectarBtn) {
  conectarBtn.addEventListener("click", conectarPainel);
}

if (ativarBtn) {
  ativarBtn.addEventListener("click", ativarNotificacoes);
}

// RECONECTAR SE JÁ EXISTIR UMA CHAVE SALVA
if (adminKey) {
  conectarPainel();
}
