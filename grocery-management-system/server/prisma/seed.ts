import { PrismaClient } from "@prisma/client";
import { DEFAULT_ROLES } from "@grocery/shared";

const prisma = new PrismaClient();

async function main() {
  for (const [name, role] of Object.entries(DEFAULT_ROLES)) {
    await prisma.role.upsert({
      where: { name },
      update: { description: role.description, permissions: role.permissions },
      create: { name, description: role.description, permissions: role.permissions },
    });
  }

  for (const unit of [
    { name: "Each", shortName: "ea", allowsDecimal: false },
    { name: "Pack", shortName: "pk", allowsDecimal: false },
    { name: "Kilogram", shortName: "kg", allowsDecimal: true },
    { name: "Gram", shortName: "g", allowsDecimal: true },
    { name: "Liter", shortName: "L", allowsDecimal: true },
  ]) {
    await prisma.unit.upsert({
      where: { shortName: unit.shortName },
      update: { name: unit.name, allowsDecimal: unit.allowsDecimal },
      create: unit,
    });
  }

  for (const [name, description] of [
    ["Produce", "Fresh fruit and vegetables"],
    ["Dairy", "Milk, cheese, eggs, and yogurt"],
    ["Bakery", "Bread and baked goods"],
    ["Pantry", "Dry and canned goods"],
    ["Beverages", "Drinks and juices"],
    ["Frozen", "Frozen foods"],
  ] as const) {
    await prisma.category.upsert({
      where: { name },
      update: {},
      create: { name, description },
    });
  }

  console.info("Seed complete: roles, units, and categories are in place.");
}

main()
  .catch((error: unknown) => {
    console.error("Database seed failed", error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
