import bcrypt from "bcryptjs";
import { createPrismaClient } from "./client";

const prisma = createPrismaClient();

async function main() {
  const slug = process.env.SEED_TENANT_SLUG ?? "acme";
  const name = process.env.SEED_TENANT_NAME ?? "Acme Inc";
  const ownerEmail = process.env.SEED_OWNER_EMAIL ?? "owner@acme.test";
  const ownerPassword = process.env.SEED_OWNER_PASSWORD ?? "changeme123";

  const tenant = await prisma.tenant.upsert({
    where: { slug },
    update: {},
    create: { slug, name },
  });

  const passwordHash = await bcrypt.hash(ownerPassword, 12);

  const owner = await prisma.user.upsert({
    where: { email: ownerEmail },
    update: {},
    create: {
      tenantId: tenant.id,
      email: ownerEmail,
      passwordHash,
      role: "OWNER",
    },
  });

  console.log(`Seeded tenant "${tenant.slug}" (${tenant.id}) with owner ${owner.email}`);
}

main()
  .catch((err) => {
    console.error(err);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
