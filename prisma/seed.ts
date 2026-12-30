/**
 * Development seed.
 *
 * Creates:
 *  - the three default subscription plans (idempotent)
 *  - the delivery providers (DEMO, MANUAL, HTTP_CARRIER)
 *  - two independent businesses with realistic Moroccan COD data, so tenant isolation can be
 *    tested for real (each business has its own orders, customers, products, team and finance).
 *
 * Accounts created (development only — change the password before any real use):
 *   owner1@atlasstore.example / WaselOps2026!   (Atlas Store, Casablanca — plan PRO)
 *   owner2@darzahra.example  / WaselOps2026!   (Dar Zahra, Marrakech — plan FREE)
 *   admin@waselops.example   / (from SUPER_ADMIN_PASSWORD, or WaselOps2026! in dev)
 *
 * Run: npm run db:seed
 */
import "dotenv/config";
import { PrismaClient, type OrderStatus, type Role } from "@prisma/client";
import { hash } from "@node-rs/argon2";

const prisma = new PrismaClient();

const PASSWORD = process.env.SEED_PASSWORD ?? "WaselOps2026!";
const ARGON = { algorithm: 2 as const, memoryCost: 19456, timeCost: 2, parallelism: 1 };

const CITIES = ["Casablanca", "Rabat", "Marrakech", "Fès", "Tanger", "Agadir", "Meknès", "Oujda", "Kénitra", "Tétouan"];
const FIRST = ["Fatima", "Youssef", "Salma", "Karim", "Amina", "Mehdi", "Hajar", "Omar", "Nadia", "Rachid", "Imane", "Hamza", "Sara", "Anas", "Khadija", "Bilal", "Ghita", "Zakaria"];
const LAST = ["El Amrani", "Bennani", "Alami", "Idrissi", "Chraibi", "Ouazzani", "Berrada", "Tazi", "Fassi", "Sbai", "Lahlou", "Mansouri", "El Idrissi", "Benjelloun"];

let seedState = 42;
function rand(): number {
  seedState = (seedState * 1103515245 + 12345) % 2147483648;
  return seedState / 2147483648;
}
function pick<T>(arr: T[]): T {
  return arr[Math.floor(rand() * arr.length)];
}
function randInt(min: number, max: number): number {
  return Math.floor(rand() * (max - min + 1)) + min;
}

async function main() {
  console.log("→ Seeding WaselOps…");

  // ---------------------------------------------------------------- plans
  const plansData = [
    { code: "FREE", name: "Free", description: "Pour démarrer et tester WaselOps sur vos premières commandes.", priceMonthly: 0, priceYearly: 0, orderLimit: 50, memberLimit: 1, sortOrder: 0, features: ["basic_dashboard"] },
    { code: "PRO", name: "Pro", description: "Pour les vendeurs actifs qui veulent piloter leurs opérations au quotidien.", priceMonthly: 14900, priceYearly: 149000, orderLimit: 1500, memberLimit: 3, sortOrder: 1, features: ["basic_dashboard", "advanced_analytics", "customers", "products", "delivery_tracking", "csv_io", "advanced_filters"] },
    { code: "BUSINESS", name: "Business", description: "Pour les équipes et les boutiques à fort volume qui ont besoin de contrôle total.", priceMonthly: 29900, priceYearly: 299000, orderLimit: 10000, memberLimit: 15, sortOrder: 2, features: ["basic_dashboard", "advanced_analytics", "customers", "products", "delivery_tracking", "csv_io", "advanced_filters", "multi_user", "financial_reports", "automations", "priority_support", "advanced_delivery"] },
  ];
  const plans: Record<string, { id: string }> = {};
  for (const p of plansData) {
    plans[p.code] = await prisma.subscriptionPlan.upsert({
      where: { code: p.code },
      update: { name: p.name, description: p.description, priceMonthly: p.priceMonthly, priceYearly: p.priceYearly, orderLimit: p.orderLimit, memberLimit: p.memberLimit, features: p.features, sortOrder: p.sortOrder, isActive: true, isPublic: true },
      create: { ...p, isActive: true, isPublic: true },
    });
  }

  // ------------------------------------------------------------ providers
  const providersData = [
    { key: "DEMO", name: "WaselOps Demo Express", description: "Transporteur simulé pour tester le cycle complet de livraison. Aucune donnée ne quitte WaselOps.", isDemo: true, supportsApi: false, capabilities: ["createShipment", "tracking", "cancel"] },
    { key: "MANUAL", name: "Livraison manuelle", description: "Vous gérez l'expédition vous-même. Saisissez le numéro de suivi et mettez à jour les statuts.", isDemo: false, supportsApi: false, capabilities: ["createShipment"] },
    { key: "HTTP_CARRIER", name: "Transporteur HTTP (modèle d'intégration)", description: "Modèle d'intégration pour un transporteur disposant d'une API HTTP documentée.", isDemo: false, supportsApi: true, capabilities: ["createShipment", "tracking", "cancel", "webhooks"] },
  ];
  const providers: Record<string, { id: string }> = {};
  for (const p of providersData) {
    providers[p.key] = await prisma.deliveryProvider.upsert({
      where: { key: p.key },
      update: { name: p.name, description: p.description, isDemo: p.isDemo, supportsApi: p.supportsApi, capabilities: p.capabilities },
      create: { ...p, isAvailable: true },
    });
  }

  const passwordHash = await hash(PASSWORD, ARGON);

  // ------------------------------------------------------------ admin user
  const adminEmail = process.env.SUPER_ADMIN_EMAIL || "admin@waselops.example";
  const admin = await prisma.user.upsert({
    where: { email: adminEmail },
    update: { isPlatformAdmin: true },
    create: {
      email: adminEmail,
      name: process.env.SUPER_ADMIN_NAME || "Administrateur WaselOps",
      passwordHash,
      isPlatformAdmin: true,
      emailVerifiedAt: new Date(),
    },
  });
  console.log(`  ✓ admin: ${admin.email}`);

  await seedBusiness({
    plans,
    providers,
    name: "Atlas Store",
    slug: "atlas-store",
    ownerEmail: "owner1@atlasstore.example",
    ownerName: "Yassine El Amrani",
    city: "Casablanca",
    phone: "0522334455",
    planCode: "PRO",
    passwordHash,
    orderCount: 140,
    providerKey: "DEMO",
    team: [
      { email: "agent1@atlasstore.example", name: "Nadia Chraibi", role: "CONFIRMATION_AGENT" },
      { email: "fin1@atlasstore.example", name: "Omar Tazi", role: "FINANCIAL_ANALYST" },
    ],
    products: [
      { name: "Montre connectée Série 8", sku: "MONTRE-S8", price: 34900, cost: 14500, stock: 64 },
      { name: "Sac à main cuir urbain", sku: "SAC-CUIR", price: 29900, cost: 12000, stock: 38 },
      { name: "Kit soin visage 5 pièces", sku: "KIT-SOIN", price: 19900, cost: 6500, stock: 120 },
      { name: "Écouteurs sans fil Pro", sku: "ECO-PRO", price: 24900, cost: 9000, stock: 6 },
      { name: "Tapis de yoga premium", sku: "TAPIS-YG", price: 15900, cost: 5200, stock: 0 },
    ],
  });

  await seedBusiness({
    plans,
    providers,
    name: "Dar Zahra",
    slug: "dar-zahra",
    ownerEmail: "owner2@darzahra.example",
    ownerName: "Salma Bennani",
    city: "Marrakech",
    phone: "0524332211",
    planCode: "FREE",
    passwordHash,
    orderCount: 32,
    providerKey: "MANUAL",
    team: [],
    products: [
      { name: "Théière artisanale cuivre", sku: "THE-CUIVRE", price: 21900, cost: 8800, stock: 24 },
      { name: "Coussin brodé fait main", sku: "COUSSIN-BR", price: 12900, cost: 4200, stock: 41 },
      { name: "Plateau en bois d'arganier", sku: "PLATEAU-AR", price: 18900, cost: 7000, stock: 3 },
    ],
  });

  console.log("\n✓ Seed terminé.");
  console.log("\nComptes de développement :");
  console.log("  Propriétaire 1 : owner1@atlasstore.example / " + PASSWORD + "  (PRO, 140 commandes)");
  console.log("  Propriétaire 2 : owner2@darzahra.example  / " + PASSWORD + "  (FREE, 32 commandes)");
  console.log("  Administrateur : " + adminEmail + " / " + PASSWORD + "\n");
}

async function seedBusiness(input: {
  plans: Record<string, { id: string }>;
  providers: Record<string, { id: string }>;
  name: string;
  slug: string;
  ownerEmail: string;
  ownerName: string;
  city: string;
  phone: string;
  planCode: string;
  passwordHash: string;
  orderCount: number;
  providerKey: string;
  team: { email: string; name: string; role: Role }[];
  products: { name: string; sku: string; price: number; cost: number; stock: number }[];
}) {
  const existing = await prisma.business.findUnique({ where: { slug: input.slug } });
  if (existing) {
    console.log(`  · ${input.name} existe déjà, ignorée.`);
    return;
  }

  const owner = await prisma.user.create({
    data: {
      email: input.ownerEmail,
      name: input.ownerName,
      phone: input.phone,
      passwordHash: input.passwordHash,
      emailVerifiedAt: new Date(),
      locale: "fr",
    },
  });

  const business = await prisma.business.create({
    data: {
      name: input.name,
      slug: input.slug,
      city: input.city,
      phone: input.phone,
      email: input.ownerEmail,
      country: "MA",
      currency: "MAD",
      businessType: "INSTAGRAM",
      monthlyVolume: input.orderCount > 100 ? "100 – 500" : "Moins de 100",
      onboardedAt: new Date(Date.now() - 75 * 86400000),
      onboardingStep: 6,
    },
  });

  await prisma.businessMember.create({ data: { businessId: business.id, userId: owner.id, role: "OWNER" } });

  for (const member of input.team) {
    const user = await prisma.user.create({
      data: {
        email: member.email,
        name: member.name,
        passwordHash: input.passwordHash,
        emailVerifiedAt: new Date(),
      },
    });
    await prisma.businessMember.create({ data: { businessId: business.id, userId: user.id, role: member.role } });
  }

  const periodEnd = new Date();
  periodEnd.setMonth(periodEnd.getMonth() + 1);
  const subscription = await prisma.subscription.create({
    data: {
      businessId: business.id,
      planId: input.plans[input.planCode].id,
      status: "ACTIVE",
      billingCycle: "MONTHLY",
      currentPeriodStart: new Date(Date.now() - 12 * 86400000),
      currentPeriodEnd: periodEnd,
      quotaStartedAt: new Date(Date.now() - 12 * 86400000),
    },
  });

  if (input.planCode !== "FREE") {
    await prisma.payment.create({
      data: {
        invoiceNumber: `INV-${new Date().getFullYear()}-${input.slug.toUpperCase().slice(0, 4)}-0001`,
        businessId: business.id,
        subscriptionId: subscription.id,
        amount: input.planCode === "PRO" ? 14900 : 29900,
        status: "PAID",
        provider: "TEST",
        description: `Mode test — abonnement ${input.planCode}`,
        paidAt: new Date(Date.now() - 12 * 86400000),
      },
    });
  }

  const demoConfig = await prisma.deliveryConfiguration.create({
    data: {
      businessId: business.id,
      providerId: input.providers[input.providerKey].id,
      label: input.providerKey === "DEMO" ? "Demo Express (démo)" : "Livraison locale",
      isDefault: true,
      isActive: true,
      // The demo carrier cashes the COD and pays it back later; local delivery is paid in person.
      remitsCod: input.providerKey === "DEMO",
      deliveryCost: input.providerKey === "DEMO" ? 3500 : 2000,
      returnCost: input.providerKey === "DEMO" ? 1000 : 500,
    },
  });

  const category = await prisma.category.create({ data: { businessId: business.id, name: "Général" } });
  const products = [];
  for (const p of input.products) {
    products.push(
      await prisma.product.create({
        data: {
          businessId: business.id,
          categoryId: category.id,
          name: p.name,
          sku: p.sku,
          price: p.price,
          cost: p.cost,
          stock: p.stock,
          lowStockThreshold: 5,
          description: "Produit de démonstration.",
        },
      }),
    );
  }

  const customers = [];
  const seen = new Set<string>();
  for (let i = 0; i < Math.min(40, input.orderCount); i++) {
    let phone = `06${randInt(10000000, 99999999)}`;
    while (seen.has(phone)) phone = `06${randInt(10000000, 99999999)}`;
    seen.add(phone);
    customers.push(
      await prisma.customer.create({
        data: {
          businessId: business.id,
          name: `${pick(FIRST)} ${pick(LAST)}`,
          phone,
          city: pick(CITIES),
          address: `Rue ${randInt(1, 120)}, quartier ${pick(["Maârif", "Hay Riad", "Agdal", "Gauthier", "Sidi Maarouf", "Guéliz", "Hivernage"])}`,
          tags: rand() > 0.85 ? ["VIP"] : [],
        },
      }),
    );
  }

  const statusPlan: OrderStatus[] = [
    "DELIVERED", "DELIVERED", "DELIVERED", "DELIVERED", "RETURNED", "CANCELLED",
    "IN_TRANSIT", "OUT_FOR_DELIVERY", "SHIPPED", "PENDING_CONFIRMATION", "NEW", "READY_FOR_SHIPMENT", "FAILED_DELIVERY",
  ];

  let seq = 0;
  for (let i = 0; i < input.orderCount; i++) {
    seq += 1;
    const customer = pick(customers);
    const status = pick(statusPlan);
    // A finished order is at least a week old; one still moving, at most ten days.
    const finished = status === "DELIVERED" || status === "RETURNED";
    const age = finished ? randInt(7, 60) : status === "CANCELLED" ? randInt(1, 60) : status === "NEW" ? randInt(0, 2) : randInt(1, 10);
    const placedAt = new Date(Date.now() - age * 86400000 - randInt(0, 20) * 3600000);
    const deliveredAt = new Date(placedAt.getTime() + 3 * 86400000);
    const product = pick(products);
    const quantity = rand() > 0.82 ? 2 : 1;
    const shippingFee = 2500;
    const subtotal = product.price * quantity;
    const total = subtotal + shippingFee;
    const year = placedAt.getFullYear();

    const isDelivered = status === "DELIVERED";
    const isReturned = status === "RETURNED";
    // Payouts arrive a week or two after delivery: recent parcels are still owed by the carrier.
    const isCollected = isDelivered && (input.providerKey !== "DEMO" || age > 12);

    const order = await prisma.order.create({
      data: {
        businessId: business.id,
        reference: `WS-${year}-${String(seq).padStart(5, "0")}`,
        customerId: customer.id,
        status,
        confirmationStatus:
          status === "NEW" ? "UNCONFIRMED" : status === "PENDING_CONFIRMATION" ? "UNCONFIRMED" : status === "CANCELLED" ? "CANCELLED_BY_CUSTOMER" : "CONFIRMED",
        source: pick(["INSTAGRAM", "FACEBOOK", "WHATSAPP", "MANUAL", "STORE"]),
        city: customer.city,
        address: customer.address,
        subtotal,
        shippingFee,
        total,
        codAmount: total,
        currency: "MAD",
        deliveryConfigId: demoConfig.id,
        placedAt,
        createdAt: placedAt,
        confirmedAt: status !== "NEW" && status !== "PENDING_CONFIRMATION" ? placedAt : null,
        shippedAt: ["SHIPPED", "IN_TRANSIT", "OUT_FOR_DELIVERY", "DELIVERED", "RETURNED", "FAILED_DELIVERY"].includes(status) ? placedAt : null,
        deliveredAt: isDelivered ? deliveredAt : null,
        returnedAt: isReturned ? new Date(placedAt.getTime() + 5 * 86400000) : null,
        cancelledAt: status === "CANCELLED" ? placedAt : null,
        codCollectedAt: isCollected ? deliveredAt : null,
        codCollectedAmount: isCollected ? total : 0,
        deliveryCost: isDelivered ? demoConfig.deliveryCost : isReturned ? demoConfig.returnCost : null,
        createdById: owner.id,
        items: {
          create: [
            {
              productId: product.id,
              name: product.name,
              sku: product.sku,
              quantity,
              unitPrice: product.price,
              unitCost: product.cost,
              lineTotal: subtotal,
              stockTaken: isReturned || status === "CANCELLED" ? 0 : quantity,
            },
          ],
        },
      },
    });

    await prisma.orderEvent.create({
      data: {
        orderId: order.id,
        businessId: business.id,
        type: "STATUS_CHANGE",
        toStatus: "NEW",
        message: "Commande créée (données de démonstration)",
        actorId: owner.id,
        actorName: input.ownerName,
        createdAt: placedAt,
      },
    });

    if (isDelivered || isReturned) {
      await prisma.orderEvent.create({
        data: {
          orderId: order.id,
          businessId: business.id,
          type: "STATUS_CHANGE",
          toStatus: status,
          message: isDelivered ? "Colis livré" : "Colis retourné au vendeur",
          actorName: "Demo Express (démo)",
          createdAt: deliveredAt,
        },
      });
    }

    // Shipments for orders that left the warehouse.
    if (["SHIPPED", "IN_TRANSIT", "OUT_FOR_DELIVERY", "DELIVERED", "RETURNED", "FAILED_DELIVERY"].includes(status)) {
      const shipment = await prisma.shipment.create({
        data: {
          businessId: business.id,
          orderId: order.id,
          configId: demoConfig.id,
          providerKey: input.providerKey,
          providerName: input.providerKey === "DEMO" ? "WaselOps Demo Express" : "Livraison manuelle",
          trackingNumber: input.providerKey === "DEMO" ? `DEMO-${randInt(100000, 999999)}` : `MAN-${randInt(1000, 9999)}`,
          status: isDelivered ? "DELIVERED" : isReturned ? "RETURNED" : status === "FAILED_DELIVERY" ? "FAILED" : "IN_TRANSIT",
          isDemo: input.providerKey === "DEMO",
          lastEventAt: placedAt,
          createdAt: placedAt,
        },
      });
      await prisma.shipmentEvent.create({
        data: {
          shipmentId: shipment.id,
          status: "CREATED",
          message: "Colis enregistré chez le transporteur",
          location: customer.city,
          occurredAt: placedAt,
        },
      });
      await prisma.order.update({ where: { id: order.id }, data: { trackingNumber: shipment.trackingNumber } });
    }

    // Confirmation attempts for confirmed orders.
    if (order.confirmationStatus === "CONFIRMED") {
      await prisma.confirmationAttempt.create({
        data: {
          orderId: order.id,
          businessId: business.id,
          userId: owner.id,
          channel: "MANUAL",
          outcome: "CONFIRMED",
          notes: "Client confirmé par téléphone (données de démonstration)",
          createdAt: placedAt,
        },
      });
    }
  }

  await prisma.business.update({ where: { id: business.id }, data: { orderSeq: seq } });

  // The payouts that settled the older parcels, one per fortnight.
  if (demoConfig.remitsCod) {
    const settled = await prisma.order.findMany({
      where: { businessId: business.id, codCollectedAt: { not: null } },
      orderBy: { deliveredAt: "asc" },
      select: { id: true, codAmount: true, deliveredAt: true },
    });
    const batches = new Map<number, typeof settled>();
    for (const o of settled) {
      const fortnight = Math.floor((Date.now() - o.deliveredAt!.getTime()) / (14 * 86400000));
      batches.set(fortnight, [...(batches.get(fortnight) ?? []), o]);
    }
    let n = 0;
    for (const [, orders] of [...batches].sort((x, y) => y[0] - x[0])) {
      n += 1;
      const expectedAmount = orders.reduce((sum, o) => sum + o.codAmount, 0);
      const receivedAt = new Date(Math.min(Date.now() - 86400000, orders[orders.length - 1].deliveredAt!.getTime() + 5 * 86400000));
      const remittance = await prisma.codRemittance.create({
        data: {
          businessId: business.id,
          deliveryConfigId: demoConfig.id,
          carrierName: demoConfig.label,
          reference: `VRS-${String(n).padStart(3, "0")}`,
          expectedAmount,
          receivedAmount: expectedAmount - orders.length * 3500,
          note: "Frais de livraison déduits (données de démonstration)",
          receivedAt,
          createdById: owner.id,
          createdByName: input.ownerName,
        },
      });
      await prisma.order.updateMany({ where: { id: { in: orders.map((o) => o.id) } }, data: { codRemittanceId: remittance.id, codCollectedAt: receivedAt } });
    }
  }

  // Expenses: advertising every week plus packaging.
  for (let w = 0; w < 8; w++) {
    await prisma.expense.create({
      data: {
        businessId: business.id,
        category: "ADVERTISING",
        amount: randInt(15000, 32000),
        note: `Campagne Facebook — semaine ${w + 1}`,
        incurredAt: new Date(Date.now() - w * 7 * 86400000 - 86400000),
      },
    });
  }
  for (let w = 0; w < 4; w++) {
    await prisma.expense.create({
      data: {
        businessId: business.id,
        category: "PACKAGING",
        amount: randInt(4000, 9000),
        note: "Sacs et étiquettes",
        incurredAt: new Date(Date.now() - w * 14 * 86400000),
      },
    });
  }

  await prisma.notification.create({
    data: {
      userId: owner.id,
      businessId: business.id,
      type: "welcome",
      title: "Données de démonstration chargées",
      body: `${input.orderCount} commandes d'exemple ont été créées pour ${input.name}.`,
      link: "/dashboard",
    },
  });

  console.log(`  ✓ ${input.name} — ${input.orderCount} commandes, ${customers.length} clients, ${products.length} produits`);
}

main()
  .catch((error) => {
    console.error(error);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
