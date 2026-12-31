import "dotenv/config";
import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "../src/generated/prisma/client";
import { CATEGORY_DIRECTORY } from "../src/lib/catalogue/constants";

const connectionString = process.env.DATABASE_URL;

if (!connectionString) {
  throw new Error("DATABASE_URL is required to seed APIVault.");
}

const prisma = new PrismaClient({
  adapter: new PrismaPg({ connectionString }),
});

async function main() {
  for (const { slug, name, description } of CATEGORY_DIRECTORY) {
    await prisma.category.upsert({
      where: { slug },
      update: { name, description },
      create: { slug, name, description },
    });
  }
  console.info(`Seeded ${CATEGORY_DIRECTORY.length} APIVault categories.`);
}

main()
  .catch((error: unknown) => {
    console.error("APIVault seed failed:", error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
