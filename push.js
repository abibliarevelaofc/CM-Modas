
const webpush = require("web-push");

const publicKey = process.env.VAPID_PUBLIC_KEY;
const privateKey = process.env.VAPID_PRIVATE_KEY;

if (!publicKey || !privateKey) {
  console.warn("Chaves VAPID não configuradas.");
} else {
  webpush.setVapidDetails(
    "mailto:admin@cmmodas.com.br",
    publicKey,
    privateKey
  );
}

async function enviarPush(subscription, payload) {
  if (!publicKey || !privateKey) {
    throw new Error("Chaves VAPID não configuradas.");
  }

  try {
    await webpush.sendNotification(
      subscription,
      JSON.stringify(payload)
    );
    return true;
  } catch (error) {
    if (error.statusCode === 404 || error.statusCode === 410) {
      return false;
    }
    throw error;
  }
}

module.exports = { enviarPush };
