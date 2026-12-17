const {
  PrismaClient,
  UserRole,
  UserStatus,
  AuditEntityType,
} = require("@prisma/client");
const argon2 = require("argon2");

const categories = [
  "Development",
  "Design",
  "Marketing",
  "Operations",
  "Bug Fix",
];

async function main() {
  const email = process.env.SEED_ADMIN_EMAIL?.trim().toLowerCase();
  const name = process.env.SEED_ADMIN_NAME?.trim();
  const password = process.env.SEED_ADMIN_PASSWORD;

  if (
    !email ||
    !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) ||
    email.length > 320
  ) {
    throw new Error("Set SEED_ADMIN_EMAIL to a valid work email.");
  }
  if (!name || name.length > 150) {
    throw new Error("Set SEED_ADMIN_NAME to a name of 1–150 characters.");
  }
  if (!password || password.length < 15) {
    throw new Error(
      "Set SEED_ADMIN_PASSWORD to a passphrase of at least 15 characters.",
    );
  }

  const prisma = new PrismaClient();
  try {
    const existing = await prisma.user.findUnique({ where: { email } });
    if (
      existing &&
      (existing.role !== UserRole.ADMIN ||
        existing.status !== UserStatus.ACTIVE)
    ) {
      throw new Error(
        "The seed email belongs to a non-active admin account; choose another email.",
      );
    }

    const passwordHash = existing
      ? undefined
      : await argon2.hash(password, {
          type: argon2.argon2id,
          memoryCost: 19456,
          timeCost: 2,
          parallelism: 1,
        });

    await prisma.$transaction(async (tx) => {
      if (!existing) {
        const admin = await tx.user.create({
          data: {
            name,
            email,
            passwordHash,
            role: UserRole.ADMIN,
            status: UserStatus.ACTIVE,
          },
        });
        await tx.auditLog.create({
          data: {
            entityType: AuditEntityType.USER,
            entityId: admin.id,
            action: "SEEDED",
            after: {
              name: admin.name,
              email: admin.email,
              role: admin.role,
              status: admin.status,
            },
          },
        });
      }

      for (const categoryName of categories) {
        const found = await tx.category.findFirst({
          where: { name: { equals: categoryName, mode: "insensitive" } },
        });
        if (!found) {
          const category = await tx.category.create({
            data: { name: categoryName },
          });
          await tx.auditLog.create({
            data: {
              entityType: AuditEntityType.CATEGORY,
              entityId: category.id,
              action: "SEEDED",
              after: { name: category.name },
            },
          });
        }
      }
    });

    console.log(
      `Seed complete: ${existing ? "existing" : "new"} admin and five default categories.`,
    );
  } finally {
    await prisma.$disconnect();
  }
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
