/**
 * Database-backed integration tests.
 *
 * These run against the local Postgres instance (npm run db:local) and use an isolated test
 * database so the development data is never touched. Each test file truncates its own state.
 */
import { PrismaClient } from "@prisma/client";
import { TEST_DB_URL } from "../test-db";

/** Explicit address: `resetDatabase` must never be able to reach another database. */
export const testPrisma = new PrismaClient({ datasourceUrl: TEST_DB_URL });

export async function resetDatabase() {
  await testPrisma.$transaction([
    testPrisma.adminAuditLog.deleteMany(),
    testPrisma.activityLog.deleteMany(),
    testPrisma.notification.deleteMany(),
    testPrisma.supportTicket.deleteMany(),
    testPrisma.confirmationAttempt.deleteMany(),
    testPrisma.shipmentEvent.deleteMany(),
    testPrisma.shipment.deleteMany(),
    testPrisma.orderEvent.deleteMany(),
    testPrisma.orderItem.deleteMany(),
    testPrisma.order.deleteMany(),
    testPrisma.expense.deleteMany(),
    testPrisma.customer.deleteMany(),
    testPrisma.product.deleteMany(),
    testPrisma.category.deleteMany(),
    testPrisma.payment.deleteMany(),
    testPrisma.subscription.deleteMany(),
    testPrisma.deliveryConfiguration.deleteMany(),
    testPrisma.authToken.deleteMany(),
    testPrisma.businessMember.deleteMany(),
    testPrisma.session.deleteMany(),
    testPrisma.user.deleteMany(),
    testPrisma.business.deleteMany(),
    testPrisma.subscriptionPlan.deleteMany(),
    testPrisma.deliveryProvider.deleteMany(),
    testPrisma.platformSetting.deleteMany(),
  ]);
}

export async function createTestFixtures() {
  const plan = await testPrisma.subscriptionPlan.create({
    data: {
      code: `TEST-${Date.now()}`,
      name: "Test Plan",
      priceMonthly: 10000,
      priceYearly: 100000,
      orderLimit: 100,
      memberLimit: 3,
      features: [],
    },
  });

  const provider = await testPrisma.deliveryProvider.create({
    data: { key: `DEMO-${Date.now()}`, name: "Test Demo", isDemo: true },
  });

  const mk = async (businessName: string, email: string) => {
    const user = await testPrisma.user.create({
      data: {
        email,
        name: `Owner ${businessName}`,
        passwordHash: "$argon2id$v=19$m=19456,t=2,p=1$test$test",
        emailVerifiedAt: new Date(),
      },
    });
    const business = await testPrisma.business.create({
      data: {
        name: businessName,
        slug: businessName.toLowerCase().replace(/\s+/g, "-"),
        city: "Casablanca",
        currency: "MAD",
        onboardedAt: new Date(),
        onboardingStep: 6,
      },
    });
    await testPrisma.businessMember.create({
      data: { businessId: business.id, userId: user.id, role: "OWNER" },
    });
    const periodEnd = new Date();
    periodEnd.setMonth(periodEnd.getMonth() + 1);
    await testPrisma.subscription.create({
      data: {
        businessId: business.id,
        planId: plan.id,
        status: "ACTIVE",
        billingCycle: "MONTHLY",
        currentPeriodStart: new Date(),
        currentPeriodEnd: periodEnd,
      },
    });
    const config = await testPrisma.deliveryConfiguration.create({
      data: { businessId: business.id, providerId: provider.id, label: "Test carrier", isDefault: true },
    });
    return { user, business, config, plan, provider };
  };

  const a = await mk("Alpha Shop", `owner-a-${Date.now()}@test.example`);
  const b = await mk("Beta Shop", `owner-b-${Date.now()}@test.example`);
  return { a, b };
}


