require("dotenv").config();

const express = require("express");
const mongoose = require("mongoose");
const cors = require("cors");
const crypto = require("crypto");
const path = require("path");
const { enviarPush } = require("./push");

const app = express();

// ========================================
// CONFIGURAÇÕES
// ========================================

app.use(cors());
app.use(express.json({ limit: "20mb" }));
app.use(express.static(path.join(__dirname, "public")));

mongoose.set("strictQuery", true);

const PORT = process.env.PORT || 3000;
const MONGODB_URI = process.env.MONGODB_URI;


// ========================================
// CONEXÃO COMPARTILHADA COM O MONGODB
// RECONEXÃO AUTOMÁTICA PARA VERCEL
// ========================================

let dbPromise = null;

// Se o MongoDB desconectar, libera a promessa antiga.
mongoose.connection.on("disconnected", () => {
  console.log("MongoDB desconectado. Preparando reconexão...");
  dbPromise = null;
});

// Evita várias conexões simultâneas.
async function conectarMongoDB() {

  // Já está conectado.
  if (mongoose.connection.readyState === 1) {
    return;
  }

  // Já existe uma conexão em andamento.
  if (mongoose.connection.readyState === 2) {
    await mongoose.connection.asPromise();
    return;
  }

  // Cria uma única promessa compartilhada.
  if (!dbPromise) {
    dbPromise = mongoose.connect(MONGODB_URI)
      .catch((erro) => {
        dbPromise = null;
        throw erro;
      });
  }

  await dbPromise;

  // Confirma que a conexão terminou de abrir.
  if (mongoose.connection.readyState === 2) {
    await mongoose.connection.asPromise();
  }

  if (mongoose.connection.readyState !== 1) {
    dbPromise = null;
    throw new Error("MongoDB não conseguiu estabelecer conexão.");
  }
}

// Todas as rotas aguardam a conexão com o banco.
app.use(async (req, res, next) => {
  try {
    await conectarMongoDB();
    next();
  } catch (erro) {
    console.error("Erro na conexão com MongoDB:", erro.message);
    next(erro);
  }
});


if (!MONGODB_URI) {
  console.error("ERRO: defina MONGODB_URI no arquivo .env");
  process.exit(1);
}

const newId = (prefix) => `${prefix}_${crypto.randomUUID()}`;

const toNumber = (value, fallback = 0) => {
  const n = Number(value);
  return Number.isFinite(n) ? n : fallback;
};

const roundMoney = (value) =>
  Math.round((Number(value) + Number.EPSILON) * 100) / 100;

const isValidDate = (value) => {
  if (!value || typeof value !== "string") return false;
  const d = new Date(`${value}T12:00:00`);
  return !Number.isNaN(d.getTime());
};

const addDays = (dateString, days) => {
  const d = new Date(`${dateString}T12:00:00`);
  d.setDate(d.getDate() + days);

  return [
    d.getFullYear(),
    String(d.getMonth() + 1).padStart(2, "0"),
    String(d.getDate()).padStart(2, "0")
  ].join("-");
};

function asyncRoute(handler) {
  return (req, res, next) =>
    Promise.resolve(handler(req, res, next)).catch(next);
}

// ========================================
// MODELO DOS PRODUTOS
// ========================================

const ProductSchema = new mongoose.Schema({
  id: { type: Number, required: true, unique: true, index: true },
  gender: { type: String, default: "" },
  name: { type: String, required: true, trim: true },
  category: { type: String, default: "" },
  label: { type: String, default: "" },
  price: { type: Number, min: 0, default: 0 },
  cost: { type: Number, min: 0, default: 0 },
  stock: { type: Number, min: 0, default: 0 },
  sizes: { type: [String], default: [] },
  description: { type: String, default: "" },
  likes: { type: Number, min: 0, default: 0 },
  colors: {
  type: [{
    name: { type: String, default: "" },
    image: { type: String, default: "" },
    soldOut: { type: Boolean, default: false }
  }],
  default: []
}
}, { timestamps: true });

const Product = mongoose.model("Product", ProductSchema);

// ========================================
// MODELO DOS CLIENTES
// ========================================

const ClientSchema = new mongoose.Schema({
  id: { type: String, required: true, unique: true, index: true },
  name: { type: String, required: true, trim: true },
  phone: { type: String, required: true, trim: true },
  notes: { type: String, default: "" },
  active: { type: Boolean, default: true }
}, { timestamps: true });

const Client = mongoose.model("Client", ClientSchema);

// ========================================
// MODELO DAS VENDAS
// ========================================

// ========================================
// MODELO DAS VENDAS — CM MODAS
// ========================================

const SaleSchema = new mongoose.Schema({
  id: { type: String, required: true, unique: true, index: true },

  type: { type: String, default: "client" },
  clientId: { type: String, default: null, index: true },
  clientName: { type: String, default: "Venda direta" },

  // Compatibilidade com vendas antigas
  productId: { type: Number, default: null },
  productName: { type: String, default: "" },
  qty: { type: Number, default: 1 },
  unitPrice: { type: Number, default: 0 },
  unitCost: { type: Number, default: 0 },

  // Carrinho com vários produtos
  items: [{
    productId: Number,
    productName: String,
    qty: Number,
    unitPrice: Number,
    unitCost: Number,
    subtotal: Number
  }],

  subtotal: { type: Number, default: 0 },
  discount: { type: Number, default: 0 },
  total: { type: Number, required: true, min: 0 },
  costTotal: { type: Number, default: 0 },
  entry: { type: Number, default: 0 },
  profit: { type: Number, default: 0 },

  paymentMode: { type: String, default: "cash" },
  installmentCount: { type: Number, default: 0 },

  payments: [{
    amount: Number,
    date: Date,
    description: String
  }],

  date: { type: Date, default: Date.now }
}, { timestamps: true });

const Sale = mongoose.model("Sale", SaleSchema);


// ========================================
// MODELO DAS PARCELAS — CM MODAS
// ========================================

const InstallmentSchema = new mongoose.Schema({
  id: { type: String, required: true, unique: true, index: true },
  saleId: { type: String, required: true, index: true },

  clientId: { type: String, default: null, index: true },
  clientName: { type: String, default: "Venda direta" },
  productName: { type: String, default: "" },

  amount: { type: Number, required: true, min: 0 },
  dueDate: { type: String, default: null, index: true },

  noDueDate: { type: Boolean, default: false },

  paidAmount: { type: Number, min: 0, default: 0 },
  paid: { type: Boolean, default: false },
  paidAt: { type: Date, default: null },

  payments: [{
    id: String,
    amount: { type: Number, required: true, min: 0 },
    date: Date,
    paidAt: Date
  }]
}, { timestamps: true });

const Installment = mongoose.model("Installment", InstallmentSchema);

// ========================================
// MODELO DAS MOVIMENTAÇÕES DO CAIXA
// RECEITAS E DESPESAS MANUAIS
// ========================================

const CashMovementSchema = new mongoose.Schema({
  id: {
    type: String,
    required: true,
    unique: true,
    index: true
  },

  type: {
    type: String,
    required: true,
    enum: ["revenue", "expense"]
  },

  description: {
    type: String,
    required: true,
    trim: true
  },

  amount: {
    type: Number,
    required: true,
    min: 0
  },

  date: {
    type: String,
    required: true
  }

}, { timestamps: true });

const CashMovement = mongoose.model(
  "CashMovement",
  CashMovementSchema
);



// ========================================
// MODELO DOS BANNERS
// ========================================

const BannerSchema = new mongoose.Schema({
  id: {
    type: String,
    required: true,
    unique: true,
    index: true
  },
  image: {
    type: String,
    required: true
  },
  order: {
    type: Number,
    default: 0
  }
}, { timestamps: true });

const Banner = mongoose.model("Banner", BannerSchema);


// ========================================
// MOVIMENTO DA LOJA — ANALYTICS
// REGISTRA SOMENTE ATIVIDADES DO CATÁLOGO
// ========================================

const StoreVisitorSchema = new mongoose.Schema({
  sessionId: {
    type: String,
    required: true,
    unique: true,
    index: true
  },

  firstSeen: {
    type: Date,
    default: Date.now,
    index: true
  },

  lastSeen: {
    type: Date,
    default: Date.now,
    index: true
  },

  activeSeconds: {
    type: Number,
    default: 0,
    min: 0
  }
}, { timestamps: true });

const StoreVisitor = mongoose.model(
  "StoreVisitor",
  StoreVisitorSchema
);


// EVENTOS DO CATÁLOGO
const StoreEventSchema = new mongoose.Schema({
  sessionId: {
    type: String,
    required: true,
    index: true
  },

  type: {
    type: String,
    required: true,
    enum: [
      "like",
      "whatsapp",
      "cart"
    ],
    index: true
  },

  productId: {
    type: Number,
    default: null
  },

  createdAt: {
    type: Date,
    default: Date.now,
    index: true
  }
}, {
  versionKey: false
});

const StoreEvent = mongoose.model(
  "StoreEvent",
  StoreEventSchema
);

// ========================================
// CM MODAS — DISPOSITIVOS DE NOTIFICAÇÃO
// ========================================

const PushSubscriptionSchema = new mongoose.Schema({
  endpoint: {
    type: String,
    required: true,
    unique: true
  },

  subscription: {
    type: mongoose.Schema.Types.Mixed,
    required: true
  },

  createdAt: {
    type: Date,
    default: Date.now
  }
});

const PushSubscription =
  mongoose.models.PushSubscription ||
  mongoose.model("PushSubscription", PushSubscriptionSchema);


// ========================================
// CM MODAS — CONTROLE DE PESSOAS ONLINE
// ========================================

const OnlineNotificationStateSchema = new mongoose.Schema({
  key: {
    type: String,
    unique: true,
    required: true
  },
  online: {
    type: Number,
    default: -1
  }
});

const OnlineNotificationState =
  mongoose.models.OnlineNotificationState ||
  mongoose.model(
    "OnlineNotificationState",
    OnlineNotificationStateSchema
  );

// ========================================
// ENVIAR PUSH QUANDO A QUANTIDADE MUDAR
// ========================================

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


// ========================================
// STATUS DO SERVIDOR
// ========================================

app.get("/api/status", (req, res) => {
  res.json({
    sucesso: true,
    mensagem: "Servidor CM Modas funcionando!",
    banco: mongoose.connection.readyState === 1
      ? "conectado"
      : "desconectado"
  });
});

// ========================================
// PRODUTOS
// ========================================



app.get("/api/products", asyncRoute(async (req, res) => {
  const products = await Product.find({})
    .select("-colors.image")
    .lean();

  console.log(
    `[PRODUTOS] ${products.length} produtos carregados sem imagens`
  );

  res.set("Cache-Control", "no-store");
  res.status(200).json(products);
}));


app.get("/api/products/:id/images", asyncRoute(async (req, res) => {
  const id = Number(req.params.id);

  const product = await Product.findOne({ id })
    .select("id colors")
    .lean();

  if (!product) {
    return res.status(404).json({
      erro: "Produto não encontrado."
    });
  }

  res.json({
    id: product.id,
    colors: product.colors || []
  });
}));


app.post("/api/products", asyncRoute(async (req, res) => {
  const body = req.body || {};

  const id = body.id !== undefined
    ? Number(body.id)
    : ((await Product.findOne()
        .sort({ id: -1 })
        .select("id")
        .lean())?.id || 0) + 1;

  if (!Number.isInteger(id) || id <= 0) {
    return res.status(400).json({
      erro: "ID do produto inválido."
    });
  }

  if (!String(body.name || "").trim()) {
    return res.status(400).json({
      erro: "Informe o nome do produto."
    });
  }

  const product = await Product.create({
    id,
    gender: body.gender || "",
    name: String(body.name).trim(),
    category: body.category || "",
    label: body.label || "",
    price: Math.max(0, toNumber(body.price)),
    cost: Math.max(0, toNumber(body.cost)),
    stock: Math.max(0, Math.floor(toNumber(body.stock))),
    sizes: Array.isArray(body.sizes) ? body.sizes : [],
    description: body.description || "",
    likes: Math.max(0, Math.floor(toNumber(body.likes))),
    colors: Array.isArray(body.colors) ? body.colors : []
  });

  res.status(201).json({
    sucesso: true,
    produto: product
  });
}));


app.put("/api/products/:id", asyncRoute(async (req, res) => {
  const id = Number(req.params.id);

  if (!Number.isInteger(id)) {
    return res.status(400).json({
      erro: "ID do produto inválido."
    });
  }

  const body = req.body || {};

  const allowed = [
    "gender",
    "name",
    "category",
    "label",
    "price",
    "cost",
    "stock",
    "sizes",
    "description",
    "likes"
  ];

  const update = {};

  for (const key of allowed) {
    if (Object.prototype.hasOwnProperty.call(body, key)) {
      update[key] = body[key];
    }
  }

  if (update.name !== undefined) {
    update.name = String(update.name).trim();

    if (!update.name) {
      return res.status(400).json({
        erro: "Informe o nome do produto."
      });
    }
  }

  if (update.price !== undefined) {
    update.price = Math.max(0, toNumber(update.price));
  }

  if (update.cost !== undefined) {
    update.cost = Math.max(0, toNumber(update.cost));
  }

  if (update.stock !== undefined) {
    update.stock = Math.max(0, Math.floor(toNumber(update.stock)));
  }

  if (update.likes !== undefined) {
    update.likes = Math.max(0, Math.floor(toNumber(update.likes)));
  }

  // SÓ ATUALIZA AS FOTOS SE TODAS ESTIVEREM PRESENTES E VÁLIDAS
  if (Array.isArray(body.colors) && body.colors.length > 0) {
    const validColors = body.colors.every(color =>
      color &&
      typeof color === "object" &&
      typeof color.image === "string" &&
      color.image.trim() !== ""
    );

    if (!validColors) {
      return res.status(400).json({
        erro: "As fotos das cores não foram carregadas corretamente. As fotos originais foram preservadas."
      });
    }

    update.colors = body.colors.map(color => ({
  name: String(color.name || "Cor").trim() || "Cor",
  image: color.image.trim(),
  soldOut: Boolean(color.soldOut)
}));
  }

  // Se colors vier vazio ou ausente, as fotos existentes não serão alteradas.
  const product = await Product.findOneAndUpdate(
    { id },
    { $set: update },
    { new: true, runValidators: true }
  );

  if (!product) {
    return res.status(404).json({
      erro: "Produto não encontrado."
    });
  }

  res.json({
    sucesso: true,
    produto: product
  });
}));


app.delete("/api/products/:id", asyncRoute(async (req, res) => {
  const id = Number(req.params.id);

  const product = await Product.findOneAndDelete({ id });

  if (!product) {
    return res.status(404).json({
      erro: "Produto não encontrado."
    });
  }

  res.json({ sucesso: true });
}));

app.post("/api/products/:id/like", asyncRoute(async (req, res) => {
  const product = await Product.findOneAndUpdate(
    { id: Number(req.params.id) },
    { $inc: { likes: 1 } },
    { new: true }
  );

  if (!product) {
    return res.status(404).json({
      erro: "Produto não encontrado."
    });
  }

  res.json({
    sucesso: true,
    likes: product.likes
  });
}));


// ========================================
// BANNERS
// ========================================

// LISTAR BANNERS
app.get("/api/banners", asyncRoute(async (req, res) => {
  const banners = await Banner.find()
    .sort({ order: 1, createdAt: 1 })
    .lean();

  res.json(banners);
}));

// ADICIONAR BANNER
app.post("/api/banners", asyncRoute(async (req, res) => {
  const image = String(req.body?.image || "");

  if (!image.startsWith("data:image/")) {
    return res.status(400).json({
      erro: "Imagem inválida."
    });
  }

  const banner = await Banner.create({
    id: newId("b"),
    image,
    order: Math.max(0, Math.floor(toNumber(req.body?.order)))
  });

  res.status(201).json({
    sucesso: true,
    banner
  });
}));

// ATUALIZAR ORDEM DOS BANNERS
app.put("/api/banners/order", asyncRoute(async (req, res) => {
  const ids = req.body?.ids;

  if (!Array.isArray(ids)) {
    return res.status(400).json({
      erro: "Lista de banners inválida."
    });
  }

  const operations = ids.map((id, index) => ({
    updateOne: {
      filter: { id: String(id) },
      update: { $set: { order: index } }
    }
  }));

  if (operations.length) {
    await Banner.bulkWrite(operations);
  }

  res.json({
    sucesso: true,
    mensagem: "Ordem dos banners atualizada."
  });
}));

// EXCLUIR BANNER
app.delete("/api/banners/:id", asyncRoute(async (req, res) => {
  const banner = await Banner.findOneAndDelete({
    id: req.params.id
  });

  if (!banner) {
    return res.status(404).json({
      erro: "Banner não encontrado."
    });
  }

  res.json({
    sucesso: true
  });
}));


// ========================================
// CLIENTES
// ========================================

app.get("/api/clients", asyncRoute(async (req, res) => {
  const clients = await Client.find({ active: true })
    .sort({ name: 1 })
    .lean();

  res.json(clients);
}));

app.post("/api/clients", asyncRoute(async (req, res) => {
  const name = String(req.body?.name || "").trim();
  const phone = String(req.body?.phone || "").trim();

  if (!name || !phone) {
    return res.status(400).json({
      erro: "Nome e telefone do cliente são obrigatórios."
    });
  }

  const client = await Client.create({
    id: String(req.body?.id || newId("c")),
    name,
    phone,
    notes: String(req.body?.notes || "").trim(),
    active: true
  });

  res.status(201).json({
    sucesso: true,
    cliente: client
  });
}));

app.put("/api/clients/:id", asyncRoute(async (req, res) => {
  const update = {};

  if (req.body?.name !== undefined) {
    update.name = String(req.body.name).trim();
  }

  if (req.body?.phone !== undefined) {
    update.phone = String(req.body.phone).trim();
  }

  if (req.body?.notes !== undefined) {
    update.notes = String(req.body.notes).trim();
  }

  const client = await Client.findOneAndUpdate(
    {
      id: req.params.id,
      active: true
    },
    { $set: update },
    { new: true, runValidators: true }
  );

  if (!client) {
    return res.status(404).json({
      erro: "Cliente não encontrado."
    });
  }

  res.json({
    sucesso: true,
    cliente: client
  });
}));


app.delete("/api/clients/:id", asyncRoute(async (req, res) => {
  const clientId = String(req.params.id);

  const session = await mongoose.startSession();

  let resultado;

  try {
    await session.withTransaction(async () => {

      // Confere se o cliente existe.
      const client = await Client.findOne({
        id: clientId
      }).session(session);

      if (!client) {
        throw Object.assign(
          new Error("Cliente não encontrado."),
          { statusCode: 404 }
        );
      }

      // Localiza todas as vendas deste cliente.
      const vendas = await Sale.find({
        clientId
      })
        .select("id")
        .session(session)
        .lean();

      const saleIds = vendas.map(v => String(v.id));

      // Apaga todas as parcelas vinculadas ao cliente
      // ou às vendas dele.
      const parcelasExcluidas = await Installment.deleteMany({
        $or: [
          { clientId },
          { saleId: { $in: saleIds } }
        ]
      }).session(session);

      // Apaga todas as vendas do cliente.
      const vendasExcluidas = await Sale.deleteMany({
        clientId
      }).session(session);

      // Apaga definitivamente o cadastro do cliente.
      await Client.deleteOne({
        id: clientId
      }).session(session);

      resultado = {
        vendas: vendasExcluidas.deletedCount || 0,
        parcelas: parcelasExcluidas.deletedCount || 0
      };
    });

    return res.json({
      sucesso: true,
      mensagem: "Cliente e todo o histórico foram excluídos definitivamente.",
      excluidos: resultado
    });

  } finally {
    await session.endSession();
  }
}));


// ========================================
// VENDAS
// REGISTRA A VENDA E BAIXA O ESTOQUE
// ========================================

app.get("/api/sales", asyncRoute(async (req, res) => {
  const sales = await Sale.find()
    .sort({ date: -1 })
    .lean();

  res.json(sales);
}));



app.post("/api/sales", asyncRoute(async (req, res) => {
  const data = req.body || {};
  const sale = data.sale || {};
  const items = Array.isArray(data.items) ? data.items : [];
  const newInstallments = Array.isArray(data.installments)
    ? data.installments
    : [];

  if (!sale.id || !items.length) {
    return res.status(400).json({
      erro: "Dados da venda incompletos."
    });
  }

  const total = roundMoney(toNumber(sale.total, NaN));
  const entry = roundMoney(toNumber(sale.entry));

  if (
    !Number.isFinite(total) ||
    total <= 0 ||
    !Number.isFinite(entry) ||
    entry < 0 ||
    entry > total
  ) {
    return res.status(400).json({
      erro: "Valores da venda inválidos."
    });
  }

  const session = await mongoose.startSession();
  let responseData;

  try {
    await session.withTransaction(async () => {
      let client = null;

      if (sale.type === "client") {
        client = await Client.findOne({
          id: String(sale.clientId),
          active: true
        }).session(session);

        if (!client) {
          throw Object.assign(
            new Error("Cliente não encontrado."),
            { statusCode: 404 }
          );
        }
      }

      const updatedProducts = [];

      // Confere e baixa o estoque de cada produto.
      for (const item of items) {
        const productId = Number(item.productId);
        const qty = Math.floor(toNumber(item.qty));

        if (
          !Number.isInteger(productId) ||
          !Number.isInteger(qty) ||
          qty < 1
        ) {
          throw Object.assign(
            new Error("Produto ou quantidade inválida."),
            { statusCode: 400 }
          );
        }

        const product = await Product.findOneAndUpdate(
          {
            id: productId,
            stock: { $gte: qty }
          },
          {
            $inc: { stock: -qty }
          },
          {
            new: true,
            session
          }
        );

        if (!product) {
          const exists = await Product.findOne({
            id: productId
          }).session(session);

          if (!exists) {
            throw Object.assign(
              new Error("Produto não encontrado: " + productId),
              { statusCode: 404 }
            );
          }

          throw Object.assign(
            new Error(
              `Estoque insuficiente para ${exists.name}. Disponível: ${exists.stock}.`
            ),
            { statusCode: 409 }
          );
        }

        updatedProducts.push(product);
      }

      const saleItems = items.map(item => {
        const product = updatedProducts.find(
          p => String(p.id) === String(item.productId)
        );

        const qty = Math.floor(toNumber(item.qty));
        const unitPrice = roundMoney(toNumber(item.unitPrice));
        const unitCost = roundMoney(
          toNumber(item.unitCost, product.cost || 0)
        );

        return {
          productId: product.id,
          productName: product.name,
          qty,
          unitPrice,
          unitCost,
          subtotal: roundMoney(qty * unitPrice)
        };
      });

      const saleDocument = new Sale({
        ...sale,

        id: String(sale.id),
        type: sale.type === "direct" ? "direct" : "client",

        clientId: client ? client.id : null,
        clientName: client ? client.name : "Venda direta",

        items: saleItems,

        // Compatibilidade com relatórios antigos.
        productId: saleItems[0]?.productId || null,
        productName: saleItems.map(i => i.productName).join(", "),
        qty: saleItems.reduce((sum, i) => sum + i.qty, 0),

        total,
        entry,
        date: sale.date ? new Date(sale.date) : new Date(),

        installmentCount: newInstallments.length
      });

      await saleDocument.save({ session });

      const installmentDocuments = newInstallments.map(item => ({
        id: String(item.id),
        saleId: String(sale.id),
        clientId: client ? client.id : null,
        clientName: client ? client.name : "Venda direta",
        productName: saleDocument.productName,
        amount: roundMoney(toNumber(item.amount)),
        dueDate: item.dueDate || null,
        noDueDate: Boolean(item.noDueDate),
        paidAmount: 0,
        paid: false,
        payments: []
      }));

      if (installmentDocuments.length) {
        await Installment.insertMany(
          installmentDocuments,
          { session }
        );
      }

      responseData = {
        venda: saleDocument.toObject(),
        parcelas: installmentDocuments,
        estoque: updatedProducts.map(p => ({
          id: p.id,
          stock: p.stock
        }))
      };
    });

    res.status(201).json({
      sucesso: true,
      ...responseData
    });

  } finally {
    await session.endSession();
  }
}));




// ============================================================
// CM MODAS — EDITAR VENDA EXISTENTE
// Atualiza produtos, valores, estoque e parcelas.
// Preserva todos os recebimentos já realizados.
// ============================================================

app.patch("/api/sales/:id", asyncRoute(async (req, res) => {
  const saleId = String(req.params.id);
  const data = req.body || {};
  const items = Array.isArray(data.items) ? data.items : [];

  if (!items.length) {
    return res.status(400).json({
      erro: "O pedido precisa ter pelo menos um produto."
    });
  }

  const discount = roundMoney(toNumber(data.discount));

  if (!Number.isFinite(discount) || discount < 0) {
    return res.status(400).json({
      erro: "Desconto inválido."
    });
  }

  const session = await mongoose.startSession();
  let responseData;

  try {
    await session.withTransaction(async () => {

      const sale = await Sale.findOne({ id: saleId }).session(session);

      if (!sale) {
        throw Object.assign(
          new Error("Venda não encontrada."),
          { statusCode: 404 }
        );
      }

      if (!sale.items || !sale.items.length) {
        throw Object.assign(
          new Error("Esta venda antiga não possui itens editáveis."),
          { statusCode: 400 }
        );
      }

      // Quantidade original por produto.
      const oldQuantities = new Map();

      sale.items.forEach(item => {
        const id = String(item.productId);
        oldQuantities.set(
          id,
          (oldQuantities.get(id) || 0) + Number(item.qty || 0)
        );
      });

      // Validar e agrupar os novos produtos.
      const newQuantities = new Map();

      for (const item of items) {
        const productId = Number(item.productId);
        const qty = Number(item.qty);
        const unitPrice = roundMoney(toNumber(item.unitPrice, NaN));

        if (
          !Number.isInteger(productId) ||
          !Number.isInteger(qty) ||
          qty < 1 ||
          !Number.isFinite(unitPrice) ||
          unitPrice < 0
        ) {
          throw Object.assign(
            new Error("Confira os produtos, quantidades e preços."),
            { statusCode: 400 }
          );
        }

        newQuantities.set(
          String(productId),
          (newQuantities.get(String(productId)) || 0) + qty
        );
      }

      const affectedIds = [
        ...new Set([
          ...oldQuantities.keys(),
          ...newQuantities.keys()
        ])
      ].map(Number);

      const products = await Product.find({
        id: { $in: affectedIds }
      }).session(session);

      const productMap = new Map(
        products.map(p => [String(p.id), p])
      );

      // Atualizar estoque considerando a devolução dos itens
      // antigos e a retirada dos novos.
      const updatedStock = [];

      for (const id of affectedIds) {
        const product = productMap.get(String(id));

        if (!product) {
          throw Object.assign(
            new Error("Um dos produtos selecionados não existe mais."),
            { statusCode: 404 }
          );
        }

        const oldQty = oldQuantities.get(String(id)) || 0;
        const newQty = newQuantities.get(String(id)) || 0;

        const nextStock = Number(product.stock || 0) + oldQty - newQty;

        if (nextStock < 0) {
          throw Object.assign(
            new Error(
              `Estoque insuficiente para ${product.name}. Disponível: ${Number(product.stock || 0) + oldQty}.`
            ),
            { statusCode: 409 }
          );
        }

        product.stock = nextStock;
        await product.save({ session });

        updatedStock.push({
          id: product.id,
          stock: product.stock
        });
      }

      // Montar os novos itens.
      const newItems = items.map(item => {
        const product = productMap.get(String(item.productId));

        const previousItem = sale.items.find(
          old => String(old.productId) === String(product.id)
        );

        const qty = Number(item.qty);
        const unitPrice = roundMoney(toNumber(item.unitPrice));
        const unitCost = roundMoney(
          previousItem
            ? previousItem.unitCost
            : product.cost || 0
        );

        return {
          productId: product.id,
          productName: product.name,
          qty,
          unitPrice,
          unitCost,
          subtotal: roundMoney(qty * unitPrice)
        };
      });

      const subtotal = roundMoney(
        newItems.reduce((sum, item) => sum + item.subtotal, 0)
      );

      if (discount > subtotal) {
        throw Object.assign(
          new Error("O desconto não pode ser maior que o subtotal."),
          { statusCode: 400 }
        );
      }

      const total = roundMoney(subtotal - discount);

      const costTotal = roundMoney(
        newItems.reduce(
          (sum, item) => sum + item.qty * item.unitCost,
          0
        )
      );

      // Preservar todos os recebimentos.
      const saleInstallments = await Installment.find({
        saleId
      }).session(session);

      const installmentReceived = roundMoney(
        saleInstallments.reduce(
          (sum, item) => sum + Number(item.paidAmount || 0),
          0
        )
      );

      const alreadyReceived = roundMoney(
        Number(sale.entry || 0) + installmentReceived
      );

      if (total + 0.009 < alreadyReceived) {
        throw Object.assign(
          new Error(
            "O novo total não pode ser menor que o valor já recebido: " +
            alreadyReceived.toFixed(2)
          ),
          { statusCode: 400 }
        );
      }

      const remaining = roundMoney(
        Math.max(0, total - alreadyReceived)
      );

      // Distribuir o novo saldo nas parcelas ainda não quitadas.
      const unpaid = saleInstallments.filter(item =>
        Number(item.amount || 0) -
        Number(item.paidAmount || 0) > 0.009
      );

      if (remaining <= 0.009) {

        await Installment.deleteMany({
          saleId,
          paidAmount: { $lte: 0.009 }
        }).session(session);

        for (const item of saleInstallments) {
          if (Number(item.paidAmount || 0) > 0.009) {
            item.amount = roundMoney(item.paidAmount);
            item.paid = true;
            await item.save({ session });
          }
        }

      } else {

        if (!unpaid.length) {
          const newInstallment = new Installment({
            id: newId("p"),
            saleId,
            clientId: sale.clientId,
            clientName: sale.clientName,
            productName: newItems.map(i => i.productName).join(", "),
            amount: remaining,
            dueDate: null,
            noDueDate: true,
            paidAmount: 0,
            paid: false,
            payments: []
          });

          await newInstallment.save({ session });

        } else {

          const oldBalances = unpaid.map(item =>
            Math.max(
              0,
              Number(item.amount || 0) -
              Number(item.paidAmount || 0)
            )
          );

          const oldTotal = oldBalances.reduce(
            (sum, value) => sum + value,
            0
          );

          let distributed = 0;

          for (let i = 0; i < unpaid.length; i++) {
            const item = unpaid[i];

            const newBalance = i === unpaid.length - 1
              ? roundMoney(remaining - distributed)
              : roundMoney(
                  oldTotal > 0
                    ? remaining * oldBalances[i] / oldTotal
                    : remaining / unpaid.length
                );

            distributed = roundMoney(distributed + newBalance);

            item.amount = roundMoney(
              Number(item.paidAmount || 0) + newBalance
            );

            item.productName = newItems
              .map(i => i.productName)
              .join(", ");

            item.paid = false;

            await item.save({ session });
          }
        }
      }

      // Atualizar venda.
      sale.items = newItems;
      sale.productId = newItems[0].productId;
      sale.productName = newItems.map(i => i.productName).join(", ");
      sale.qty = newItems.reduce((sum, i) => sum + i.qty, 0);

      sale.subtotal = subtotal;
      sale.discount = discount;
      sale.total = total;
      sale.costTotal = costTotal;
      sale.profit = roundMoney(total - costTotal);

      await sale.save({ session });

      const updatedInstallments = await Installment.find({
        saleId
      }).session(session).lean();


  sale.installmentCount = updatedInstallments.length;
await sale.save({ session });

      responseData = {
        venda: sale.toObject(),
        parcelas: updatedInstallments,
        estoque: updatedStock
      };
    });

    res.json({
      sucesso: true,
      ...responseData
    });

  } finally {
    await session.endSession();
  }
}));


// ========================================
// PARCELAS E PAGAMENTOS
// PAGAMENTO NÃO ALTERA O ESTOQUE
// ========================================

app.get("/api/installments", asyncRoute(async (req, res) => {
  const installments = await Installment.find()
    .sort({ dueDate: 1 })
    .lean();

  res.json(installments);
}));

app.post("/api/installments/:id/payments", asyncRoute(async (req, res) => {
  const amount = roundMoney(
    toNumber(req.body?.amount, NaN)
  );

  if (!Number.isFinite(amount) || amount <= 0) {
    return res.status(400).json({
      erro: "Informe um valor de pagamento válido."
    });
  }

  const installment = await Installment.findOne({
    id: req.params.id
  });

  if (!installment) {
    return res.status(404).json({
      erro: "Parcela não encontrada."
    });
  }

  const balance = roundMoney(
    installment.amount - installment.paidAmount
  );

  if (amount > balance + 0.009) {
    return res.status(400).json({
      erro: "O pagamento não pode ser maior que o saldo da parcela."
    });
  }

  installment.paidAmount = roundMoney(
    installment.paidAmount + amount
  );

  installment.paid =
    installment.paidAmount >= installment.amount - 0.009;

  const paymentDate = new Date();

installment.payments.push({
  id: newId("pay"),
  amount,
  date: paymentDate,
  paidAt: paymentDate
});

if (installment.paid) {
  installment.paidAt = paymentDate;
}
  await installment.save();

  res.json({
    sucesso: true,
    parcela: installment
  });
}));



// ========================================
// MOVIMENTAÇÕES DO CAIXA — MONGODB
// ========================================

// LISTAR RECEITAS E DESPESAS
app.get("/api/cash-movements", asyncRoute(async (req, res) => {

  const movements = await CashMovement.find()
    .sort({ date: -1, createdAt: -1 })
    .lean();

  res.set("Cache-Control", "no-store");
  res.json(movements);

}));

// REGISTRAR RECEITA OU DESPESA
app.post("/api/cash-movements", asyncRoute(async (req, res) => {

  const body = req.body || {};

  const type = String(body.type || "");
  const description = String(body.description || "").trim();
  const amount = roundMoney(toNumber(body.amount, NaN));
  const date = String(body.date || "");

  if (!["revenue", "expense"].includes(type)) {
    return res.status(400).json({
      erro: "Tipo de movimentação inválido."
    });
  }

  if (!description) {
    return res.status(400).json({
      erro: "Informe a descrição."
    });
  }

  if (!Number.isFinite(amount) || amount <= 0) {
    return res.status(400).json({
      erro: "Valor inválido."
    });
  }

  if (!isValidDate(date)) {
    return res.status(400).json({
      erro: "Data inválida."
    });
  }

  const movement = await CashMovement.create({
    id: String(body.id || newId("mov")),
    type,
    description,
    amount,
    date
  });

  res.status(201).json({
    sucesso: true,
    movimentacao: movement
  });

}));


// ========================================
// RESET GERAL — LIMPA DADOS FINANCEIROS
// PRESERVA PRODUTOS, ESTOQUE E BANNERS
// ========================================

app.post("/api/admin/reset", asyncRoute(async (req, res) => {

  // Exige a chave administrativa configurada no servidor.
  const chaveConfigurada = process.env.ADMIN_API_KEY;
  const chaveEnviada = req.get("x-admin-api-key");

  if (!chaveConfigurada) {
    return res.status(503).json({
      sucesso: false,
      erro: "ADMIN_API_KEY não está configurada no servidor."
    });
  }

  if (!chaveEnviada || chaveEnviada !== chaveConfigurada) {
    return res.status(403).json({
      sucesso: false,
      erro: "Chave administrativa inválida."
    });
  }

  // Confirmação adicional da operação.
  if (req.body?.confirmacao !== "RESETAR") {
    return res.status(400).json({
      sucesso: false,
      erro: "Confirmação de reset inválida."
    });
  }

  const session = await mongoose.startSession();

  let excluidos = {};

  try {
    await session.withTransaction(async () => {

      // Apaga todas as parcelas e seus pagamentos.
      const parcelas = await Installment.deleteMany({})
        .session(session);

      // Apaga todas as vendas e seus pagamentos de entrada.
      const vendas = await Sale.deleteMany({})
        .session(session);

      // Apaga todos os clientes.
      const clientes = await Client.deleteMany({})
        .session(session);
        const movimentacoes = await CashMovement.deleteMany({})
  .session(session);

      excluidos = {
        vendas: vendas.deletedCount || 0,
        parcelas: parcelas.deletedCount || 0,
        clientes: clientes.deletedCount || 0,
        movimentacoes: movimentacoes.deletedCount || 0
      };
    });

    return res.json({
      sucesso: true,
      mensagem: "Sistema financeiro resetado com sucesso.",
      excluidos
    });

  } finally {
    await session.endSession();
  }
}));



// ========================================
// DASHBOARD
// ========================================


app.get("/api/dashboard", asyncRoute(async (req, res) => {
  const [
    products,
    sales,
    clients,
    installments,
    productsCount
  ] = await Promise.all([
    Product.find()
      .select("stock cost price")
      .lean(),

    Sale.find().lean(),

    Client.countDocuments({ active: true }),

    Installment.find().lean(),

    Product.countDocuments()
  ]);

  const revenue = roundMoney(
    sales.reduce(
      (sum, sale) => sum + Number(sale.total || 0),
      0
    )
  );

  const realizedProfit = roundMoney(
    sales.reduce(
      (sum, sale) => sum + Number(sale.profit || 0),
      0
    )
  );

  const inventoryInvestment = roundMoney(
    products.reduce(
      (sum, p) =>
        sum + Number(p.stock || 0) * Number(p.cost || 0),
      0
    )
  );

  const potentialProfit = roundMoney(
    products.reduce(
      (sum, p) =>
        sum +
        Number(p.stock || 0) *
        (Number(p.price || 0) - Number(p.cost || 0)),
      0
    )
  );

  const receivedFromEntries = sales.reduce(
    (sum, sale) => sum + Number(sale.entry || 0),
    0
  );

  const receivedFromInstallments = installments.reduce(
    (sum, item) => sum + Number(item.paidAmount || 0),
    0
  );

  const pending = installments
    .filter(item => !item.paid)
    .reduce(
      (sum, item) =>
        sum +
        Number(item.amount || 0) -
        Number(item.paidAmount || 0),
      0
    );

  res.json({
    sucesso: true,
    faturamento: revenue,
    lucroRealizado: realizedProfit,
    investimentoEstoque: inventoryInvestment,
    lucroPotencialEstoque: potentialProfit,
    produtosCadastrados: productsCount,
    unidadesEmEstoque: products.reduce(
      (sum, p) => sum + Number(p.stock || 0),
      0
    ),
    clientes,
    pagamentosRecebidos: roundMoney(
      receivedFromEntries + receivedFromInstallments
    ),
    parcelasPendentes: roundMoney(pending),
    quantidadeParcelasPendentes:
      installments.filter(item => !item.paid).length
  });
}));



// ========================================
// MOVIMENTO DA LOJA — ROTAS DE ANALYTICS
// ========================================

// Verifica se a chamada veio da área pública do catálogo
function validarOrigemCatalogo(req, res) {
  if (req.body?.source !== "catalog") {
    res.status(403).json({
      erro: "Origem não autorizada."
    });
    return false;
  }

  return true;
}


// Valida o identificador da sessão
function validarSessaoCatalogo(sessionId) {
  return (
    typeof sessionId === "string" &&
    /^[a-zA-Z0-9_-]{10,100}$/.test(sessionId)
  );
}


// Calcula o início do dia no horário de Brasília
function inicioDiaBrasilia() {
  const partes = new Intl.DateTimeFormat("en-CA", {
    timeZone: "America/Sao_Paulo",
    year: "numeric",
    month: "2-digit",
    day: "2-digit"
  }).formatToParts(new Date());

  const valores = {};

  partes.forEach(parte => {
    valores[parte.type] = parte.value;
  });

  const data = `${valores.year}-${valores.month}-${valores.day}`;

  return new Date(`${data}T00:00:00-03:00`);
}


// ========================================
// 1. REGISTRAR ACESSO E TEMPO DE PERMANÊNCIA
// ========================================

// ========================================
// 1. REGISTRAR ACESSO E TEMPO DE PERMANÊNCIA
// + NOTIFICAR ADMINISTRADOR
// ========================================

app.post("/api/store-movement/heartbeat", async (req, res) => {
  try {
    if (!validarOrigemCatalogo(req, res)) return;

    const { sessionId } = req.body;

    if (!validarSessaoCatalogo(sessionId)) {
      return res.status(400).json({
        erro: "Sessão inválida."
      });
    }

    const segundosRecebidos = Number(
      req.body.activeSeconds || 0
    );

    if (
      !Number.isFinite(segundosRecebidos) ||
      segundosRecebidos < 0
    ) {
      return res.status(400).json({
        erro: "Tempo inválido."
      });
    }

    const segundos = Math.min(
      Math.floor(segundosRecebidos),
      45
    );

    const agora = new Date();

    // Verifica se esta sessão já foi registrada
    const visitanteJaExistia = await StoreVisitor.exists({
      sessionId
    });

    // Mantém o registro original de visitantes
    await StoreVisitor.findOneAndUpdate(
      { sessionId },
      {
        $setOnInsert: {
          firstSeen: agora
        },
        $set: {
          lastSeen: agora
        },
        $inc: {
          activeSeconds: segundos
        }
      },
      {
        upsert: true,
        new: true,
        setDefaultsOnInsert: true
      }
    );

    // Atualiza a quantidade de pessoas online.
const pessoasOnline = await StoreVisitor.countDocuments({
  lastSeen: {
    $gte: new Date(Date.now() - 75000)
  }
});

await notificarMudancaPessoasOnline(pessoasOnline);

    // Envia notificação somente na primeira entrada
    if (!visitanteJaExistia) {
      try {
        const dispositivos = await PushSubscription.find()
          .lean();

        await Promise.allSettled(
          dispositivos.map(async dispositivo => {
            try {
              const enviado = await enviarPush(
                dispositivo.subscription,
                {
                  title: "CM MODAS",
                  body: "Uma pessoa acabou de entrar no seu catálogo!",
                  url: "/painel/"
                }
              );

              // Remove inscrições expiradas
              if (!enviado) {
                await PushSubscription.deleteOne({
                  _id: dispositivo._id
                });
              }

            } catch (erroPush) {
              // Remove inscrições que o serviço
              // informou estarem expiradas
              if (
                erroPush.statusCode === 404 ||
                erroPush.statusCode === 410
              ) {
                await PushSubscription.deleteOne({
                  _id: dispositivo._id
                });
              }

              console.error(
                "Erro no envio para dispositivo:",
                erroPush.message
              );
            }
          })
        );

      } catch (erroPush) {
        console.error(
          "Erro ao consultar dispositivos:",
          erroPush.message
        );
      }
    }

    return res.json({
      sucesso: true
    });

  } catch (erro) {
    console.error(
      "Erro no heartbeat da loja:",
      erro
    );

    return res.status(500).json({
      erro: "Não foi possível registrar o acesso."
    });
  }
});

// ========================================
// CM MODAS — REGISTRAR SAÍDA DO CATÁLOGO
// ========================================

app.post("/api/store-movement/leave", async (req, res) => {
  try {
    if (!validarOrigemCatalogo(req, res)) return;

    const { sessionId } = req.body;

    if (!validarSessaoCatalogo(sessionId)) {
      return res.status(400).json({
        erro: "Sessão inválida."
      });
    }

    const segundosRecebidos = Number(
      req.body.activeSeconds || 0
    );

    if (
      !Number.isFinite(segundosRecebidos) ||
      segundosRecebidos < 0
    ) {
      return res.status(400).json({
        erro: "Tempo inválido."
      });
    }

    const segundos = Math.min(
      Math.floor(segundosRecebidos),
      45
    );

    // Marca a sessão como offline.
    await StoreVisitor.updateOne(
      { sessionId },
      {
        $set: {
          lastSeen: new Date(0)
        },
        $inc: {
          activeSeconds: segundos
        }
      }
    );

    // Recalcula quem continua online.
    const pessoasOnline = await StoreVisitor.countDocuments({
      lastSeen: {
        $gte: new Date(Date.now() - 75000)
      }
    });

    // Atualiza a notificação se a quantidade mudou.
    await notificarMudancaPessoasOnline(pessoasOnline);

    console.log(
      `[CM MODAS] Saída registrada. Pessoas online: ${pessoasOnline}`
    );

    return res.json({
      sucesso: true,
      online: pessoasOnline
    });

  } catch (erro) {
    console.error("Erro ao registrar saída:", erro);

    return res.status(500).json({
      erro: "Não foi possível registrar a saída."
    });
  }
});


// ========================================
// 2. REGISTRAR EVENTOS DO CATÁLOGO
// Curtidas, WhatsApp e carrinho
// ========================================

app.post("/api/store-movement/event", async (req, res) => {
  try {
    if (!validarOrigemCatalogo(req, res)) return;

    const { sessionId, type } = req.body;

    if (!validarSessaoCatalogo(sessionId)) {
      return res.status(400).json({
        erro: "Sessão inválida."
      });
    }

    const tiposPermitidos = [
      "like",
      "whatsapp",
      "cart"
    ];

    if (!tiposPermitidos.includes(type)) {
      return res.status(400).json({
        erro: "Tipo de evento inválido."
      });
    }

    // Só registra eventos de sessões que já acessaram o catálogo
    const visitanteExiste = await StoreVisitor.exists({
      sessionId
    });

    if (!visitanteExiste) {
      return res.status(404).json({
        erro: "Sessão não encontrada."
      });
    }

    let productId = null;

    if (req.body.productId !== undefined && req.body.productId !== null) {
      productId = Number(req.body.productId);

      if (!Number.isFinite(productId)) {
        return res.status(400).json({
          erro: "Produto inválido."
        });
      }
    }

    await StoreEvent.create({
      sessionId,
      type,
      productId,
      createdAt: new Date()
    });

    return res.json({
      sucesso: true
    });

  } catch (erro) {
    console.error("Erro ao registrar evento da loja:", erro);

    return res.status(500).json({
      erro: "Não foi possível registrar o evento."
    });
  }
});


// ========================================
// 3. PROTEGER CONSULTA DAS ESTATÍSTICAS
// ========================================

function requireAdminAnalytics(req, res, next) {
  const chaveConfigurada = process.env.ADMIN_API_KEY;
  const chaveEnviada = req.get("x-admin-api-key");

  if (!chaveConfigurada) {
    return res.status(503).json({
      erro: "Configure ADMIN_API_KEY no servidor."
    });
  }

  if (!chaveEnviada || chaveEnviada !== chaveConfigurada) {
    return res.status(403).json({
      erro: "Acesso administrativo não autorizado."
    });
  }

  next();
}

// ========================================
// CM MODAS — NOTIFICAÇÕES PUSH
// ========================================

// Entrega a chave pública ao painel
app.get("/api/push/public-key", (req, res) => {
  res.json({
    publicKey: process.env.VAPID_PUBLIC_KEY || ""
  });
});

// Cadastra o dispositivo do administrador
app.post(
  "/api/push/subscribe",
  requireAdminAnalytics,
  asyncRoute(async (req, res) => {
    const subscription = req.body?.subscription;

    if (
      !subscription?.endpoint ||
      !subscription?.keys?.p256dh ||
      !subscription?.keys?.auth
    ) {
      return res.status(400).json({
        success: false,
        message: "Inscrição inválida."
      });
    }

    await PushSubscription.findOneAndUpdate(
      { endpoint: subscription.endpoint },
      {
        $set: {
          subscription,
          createdAt: new Date()
        }
      },
      {
        upsert: true,
        new: true
      }
    );

    res.json({
      success: true,
      message: "Dispositivo cadastrado com sucesso."
    });
  })
);



// ========================================
// CM MODAS — DETECTAR NOVAS VISITAS
// CONSULTA EXCLUSIVA DO PAINEL ADMINISTRATIVO
// ========================================

app.get(
  "/api/store-movement/new-visits",
  requireAdminAnalytics,
  asyncRoute(async (req, res) => {

    const since = Number(req.query.since);

    if (!Number.isFinite(since) || since <= 0) {
      return res.status(400).json({
        erro: "Data de consulta inválida."
      });
    }

    const agora = new Date();

    const visitas = await StoreVisitor.find({
      firstSeen: {
        $gt: new Date(since),
        $lte: agora
      }
    })
      .sort({ firstSeen: 1 })
      .limit(100)
      .select("_id firstSeen")
      .lean();

    res.set("Cache-Control", "no-store");

    return res.json({
      sucesso: true,
      serverNow: agora.getTime(),
      total: visitas.length,
      visits: visitas.map(visita => ({
        id: String(visita._id),
        firstSeen: visita.firstSeen
      }))
    });
  })
);


// ========================================
// 4. CONSULTAR ESTATÍSTICAS DA LOJA
// ========================================

app.get(
  "/api/store-movement/stats",
  requireAdminAnalytics,
  async (req, res) => {
    try {
      const periodo = req.query.period || "today";

      const periodosPermitidos = {
        today: 1,
        "7d": 7,
        "30d": 30
      };

      if (!periodosPermitidos[periodo]) {
        return res.status(400).json({
          erro: "Período inválido."
        });
      }

      const agora = new Date();
      const dias = periodosPermitidos[periodo];

      const inicio = inicioDiaBrasilia();

      inicio.setTime(
        inicio.getTime() - (dias - 1) * 86400000
      );

      // Visitantes únicos dentro do período
      const visitantes = await StoreVisitor.find({
        firstSeen: {
          $gte: inicio,
          $lte: agora
        }
      })
        .select("firstSeen activeSeconds")
        .lean();

      const totalVisitas = visitantes.length;

      const tempoTotal = visitantes.reduce(
        (total, visitante) => total + (visitante.activeSeconds || 0),
        0
      );

      const tempoMedio = totalVisitas
        ? Math.round(tempoTotal / totalVisitas)
        : 0;

      // Pessoas online: atividade nos últimos 75 segundos
      const online = await StoreVisitor.countDocuments({
        lastSeen: {
          $gte: new Date(agora.getTime() - 75000)
        }
      });

await notificarMudancaPessoasOnline(online);

      // Eventos do período
      const eventos = await StoreEvent.aggregate([
        {
          $match: {
            createdAt: {
              $gte: inicio,
              $lte: agora
            }
          }
        },
        {
          $group: {
            _id: "$type",
            total: {
              $sum: 1
            }
          }
        }
      ]);

      const totaisEventos = {
        like: 0,
        whatsapp: 0,
        cart: 0
      };

      eventos.forEach(evento => {
        totaisEventos[evento._id] = evento.total;
      });

      // Total atual de curtidas dos produtos
      const resultadoCurtidas = await Product.aggregate([
        {
          $group: {
            _id: null,
            total: {
              $sum: {
                $ifNull: ["$likes", 0]
              }
            }
          }
        }
      ]);

      const curtidasGerais = resultadoCurtidas[0]?.total || 0;

      // Visitas agrupadas por dia
      const visitasPorDia = await StoreVisitor.aggregate([
        {
          $match: {
            firstSeen: {
              $gte: inicio,
              $lte: agora
            }
          }
        },
        {
          $group: {
            _id: {
              $dateToString: {
                format: "%Y-%m-%d",
                date: "$firstSeen",
                timezone: "America/Sao_Paulo"
              }
            },
            total: {
              $sum: 1
            }
          }
        }
      ]);

      // Eventos agrupados por dia e tipo
      const eventosPorDia = await StoreEvent.aggregate([
        {
          $match: {
            createdAt: {
              $gte: inicio,
              $lte: agora
            }
          }
        },
        {
          $group: {
            _id: {
              data: {
                $dateToString: {
                  format: "%Y-%m-%d",
                  date: "$createdAt",
                  timezone: "America/Sao_Paulo"
                }
              },
              tipo: "$type"
            },
            total: {
              $sum: 1
            }
          }
        }
      ]);

      // Monta todos os dias do período, inclusive dias sem movimento
      const mapaDias = {};

      for (let i = 0; i < dias; i++) {
        const data = new Date(
          inicio.getTime() + i * 86400000
        );

        const partes = new Intl.DateTimeFormat("en-CA", {
          timeZone: "America/Sao_Paulo",
          year: "numeric",
          month: "2-digit",
          day: "2-digit"
        }).formatToParts(data);

        const valores = {};

        partes.forEach(parte => {
          valores[parte.type] = parte.value;
        });

        const chave = `${valores.year}-${valores.month}-${valores.day}`;

        mapaDias[chave] = {
          date: chave,
          visits: 0,
          likes: 0,
          whatsapp: 0,
          cart: 0
        };
      }

      visitasPorDia.forEach(item => {
        if (mapaDias[item._id]) {
          mapaDias[item._id].visits = item.total;
        }
      });

      eventosPorDia.forEach(item => {
        const data = item._id.data;
        const tipo = item._id.tipo;

        if (mapaDias[data] && mapaDias[data][tipo] !== undefined) {
          mapaDias[data][tipo] = item.total;
        }
      });

      const chart = Object.values(mapaDias);

      return res.json({
        period: periodo,
        visits: totalVisitas,
        online,
        activeSeconds: tempoTotal,
        averageSeconds: tempoMedio,
        likesTotal: curtidasGerais,
        likesClicks: totaisEventos.like,
        whatsappClicks: totaisEventos.whatsapp,
        cartClicks: totaisEventos.cart,
        chart
      });

    } catch (erro) {
      console.error("Erro ao consultar movimento da loja:", erro);

      return res.status(500).json({
        erro: "Não foi possível carregar as estatísticas."
      });
    }
  }
);


// ========================================
// TRATAMENTO DE ERROS
// ========================================

app.use((req, res) => {
  res.status(404).json({
    erro: "Rota não encontrada."
  });
});


app.use((erro, req, res, next) => {
  console.error("================================");
  console.error("ERRO NA API CM MODAS");
  console.error("Rota:", req.method, req.originalUrl);
  console.error("Mensagem:", erro.message);
  console.error("Código:", erro.code);
  console.error("Stack:", erro.stack);
  console.error("================================");

  if (erro.code === 11000) {
    return res.status(409).json({
      erro: "Já existe um registro com esse identificador."
    });
  }

  if (
    erro.name === "ValidationError" ||
    erro.name === "CastError"
  ) {
    return res.status(400).json({
      erro: "Dados inválidos.",
      detalhe: erro.message
    });
  }

  return res.status(erro.statusCode || 500).json({
    erro: erro.statusCode
      ? erro.message
      : "Erro interno ao processar a operação.",
    detalhe: erro.message
  });
});


// ========================================
// INICIAR SERVIDOR
// ========================================

async function startServer() {
  try {
    await mongoose.connect(MONGODB_URI);

    console.log("MongoDB conectado com sucesso!");

    app.listen(PORT, () => {
      console.log(`CM Modas rodando na porta ${PORT}`);
    });

  } catch (erro) {
    console.error(
      "Não foi possível conectar ao MongoDB:",
      erro.message
    );

    process.exit(1);
  }
}
if (require.main === module) {
  startServer();
}

module.exports = app;