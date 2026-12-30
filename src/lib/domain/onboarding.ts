import "server-only";
import { prisma } from "@/lib/db";

/**
 * Starter catalogue created for a brand-new business so the product is immediately usable.
 * The rows are ordinary records the owner can edit or delete — nothing is faked at read time.
 */
export async function seedStarterCatalog(businessId: string, userId: string, actorName: string) {
  // Registration already does this; onboarding calls it again as a safety net only.
  const [products, categories, carriers] = await Promise.all([
    prisma.product.count({ where: { businessId } }),
    prisma.category.count({ where: { businessId } }),
    prisma.deliveryConfiguration.count({ where: { businessId } }),
  ]);
  if (products + categories + carriers > 0) return;

  const category = await prisma.category.create({
    data: { businessId, name: "Général" },
    select: { id: true },
  });

  const samples = [
    { name: "Montre connectée Série 8", sku: "MONTRE-S8", price: 34900, cost: 14500, stock: 40 },
    { name: "Sac à main cuir urbain", sku: "SAC-CUIR", price: 29900, cost: 12000, stock: 25 },
    { name: "Kit soin visage 5 pièces", sku: "KIT-SOIN", price: 19900, cost: 6500, stock: 60 },
  ];

  await prisma.product.createMany({
    data: samples.map((s) => ({
      businessId,
      categoryId: category.id,
      name: s.name,
      sku: s.sku,
      description: "Produit de démarrage — modifiez ou supprimez-le librement.",
      price: s.price,
      cost: s.cost,
      stock: s.stock,
      isActive: true,
    })),
  });

  await prisma.deliveryProvider.upsert({
    where: { key: "DEMO" },
    update: {},
    create: {
      key: "DEMO",
      name: "WaselOps Demo Express",
      description: "Transporteur simulé (mode démo).",
      isDemo: true,
      isAvailable: true,
      supportsApi: false,
      capabilities: ["createShipment", "tracking", "cancel"],
    },
  });
  await prisma.deliveryProvider.upsert({
    where: { key: "MANUAL" },
    update: {},
    create: {
      key: "MANUAL",
      name: "Livraison manuelle",
      description: "Suivi manuel, sans API.",
      isDemo: false,
      isAvailable: true,
      supportsApi: false,
      capabilities: ["createShipment"],
    },
  });

  const demoProvider = await prisma.deliveryProvider.findUnique({ where: { key: "DEMO" } });
  if (demoProvider) {
    await prisma.deliveryConfiguration.create({
      data: {
        businessId,
        providerId: demoProvider.id,
        label: "Demo Express (démo)",
        isActive: true,
        isDefault: true,
        settings: {},
      },
    });
  }

  await prisma.activityLog.create({
    data: {
      businessId,
      actorId: userId,
      actorName,
      action: "catalog.seeded",
      entityType: "Business",
      entityId: businessId,
      metadata: { products: samples.length },
    },
  });
}
