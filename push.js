
// ========================================
// ENVIAR PUSH QUANDO A QUANTIDADE MUDAR
// SÓ ATUALIZA O ESTADO DEPOIS DO ENVIO
// ========================================

async function notificarMudancaPessoasOnline(online) {
  try {
    const chave = "catalogo-online";

    // Consulta a última quantidade realmente notificada.
    const estado = await OnlineNotificationState.findOne({
      key: chave
    }).lean();

    if (estado && Number(estado.online) === Number(online)) {
      return;
    }

    // Busca os dispositivos cadastrados.
    const dispositivos = await PushSubscription.find().lean();

    // Sem dispositivos, não marca a quantidade como notificada.
    // Assim, uma próxima chamada poderá tentar novamente.
    if (!dispositivos.length) return;

    let falhaEnvio = false;

    await Promise.allSettled(
      dispositivos.map(async dispositivo => {
        try {
          await enviarPush(
            dispositivo.subscription,
            {
              type: "online_count",
              online,
              title: "CM MODAS | Catálogo ao Vivo",
              url: "/painel/"
            }
          );

        } catch (erro) {
          if (
            erro.statusCode === 404 ||
            erro.statusCode === 410
          ) {
            await PushSubscription.deleteOne({
              _id: dispositivo._id
            });
            return;
          }

          falhaEnvio = true;

          console.error(
            "Erro ao atualizar pessoas online:",
            erro.message
          );
        }
      })
    );

    // Se algum envio falhou, deixa para tentar novamente.
    if (falhaEnvio) return;

    // Só registra a quantidade depois dos envios concluídos.
    await OnlineNotificationState.updateOne(
      { key: chave },
      {
        $set: { online },
        $setOnInsert: { key: chave }
      },
      { upsert: true }
    );

    console.log(
      `[CM MODAS] Notificação enviada: ${online} pessoa(s) online.`
    );

  } catch (erro) {
    console.error(
      "Erro na notificação de pessoas online:",
      erro.message
    );
  }
}
