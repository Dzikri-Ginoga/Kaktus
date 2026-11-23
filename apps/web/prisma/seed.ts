import { PrismaClient, Role } from "@prisma/client";
import { hash } from "bcryptjs";

const prisma = new PrismaClient();

async function main() {
  console.log("🌱 Starting idempotent database seed for Kaktus Coffee...");

  // ---------------------------------------------------------------------------
  // 1. SEED USERS (ADMIN, WORKER, MEMBER)
  // Password hash diambil dari environment variables, tidak di-hardcode
  // ---------------------------------------------------------------------------
  const adminPassword =
    process.env.SEED_ADMIN_PASSWORD || "AdminSecurePassword123!";
  const workerPassword =
    process.env.SEED_WORKER_PASSWORD || "WorkerSecurePassword123!";
  const memberPassword =
    process.env.SEED_MEMBER_PASSWORD || "MemberSecurePassword123!";

  const adminPasswordHash = await hash(adminPassword, 10);
  const workerPasswordHash = await hash(workerPassword, 10);
  const memberPasswordHash = await hash(memberPassword, 10);

  const admin = await prisma.user.upsert({
    where: { phone: "081100000001" },
    update: {
      name: "Admin Kaktus",
      email: "admin@kaktuscoffee.com",
      passwordHash: adminPasswordHash,
      role: Role.ADMIN,
      isActive: true,
    },
    create: {
      name: "Admin Kaktus",
      phone: "081100000001",
      email: "admin@kaktuscoffee.com",
      passwordHash: adminPasswordHash,
      role: Role.ADMIN,
      isActive: true,
    },
  });

  const worker = await prisma.user.upsert({
    where: { phone: "081100000002" },
    update: {
      name: "Worker Kaktus",
      email: "worker@kaktuscoffee.com",
      passwordHash: workerPasswordHash,
      role: Role.WORKER,
      isActive: true,
    },
    create: {
      name: "Worker Kaktus",
      phone: "081100000002",
      email: "worker@kaktuscoffee.com",
      passwordHash: workerPasswordHash,
      role: Role.WORKER,
      isActive: true,
    },
  });

  const member = await prisma.user.upsert({
    where: { phone: "081100000003" },
    update: {
      name: "Member Kaktus",
      email: "member@kaktuscoffee.com",
      passwordHash: memberPasswordHash,
      role: Role.MEMBER,
      isActive: true,
    },
    create: {
      name: "Member Kaktus",
      phone: "081100000003",
      email: "member@kaktuscoffee.com",
      passwordHash: memberPasswordHash,
      role: Role.MEMBER,
      isActive: true,
    },
  });

  console.log(
    `👤 Users seeded: ${admin.name} (ADMIN), ${worker.name} (WORKER), ${member.name} (MEMBER)`,
  );

  // ---------------------------------------------------------------------------
  // 2. SEED ROOMS
  // Ruangan kolaborasi fleksibel, bisa digabung untuk kapasitas lebih besar
  // ---------------------------------------------------------------------------
  const rooms = [
    {
      slug: "monstera-a",
      name: "Monstera A",
      // TODO: Ganti kapasitas & tarif per jam sesuai data operasional asli Kaktus Coffee
      capacity: 4,
      hourlyRate: 75000,
      description:
        "Ruang kolaborasi privat ber-AC dengan pencahayaan natural dan colokan meja terdedikasi.",
      imageUrl: "/images/rooms/monstera-a.jpg",
    },
    {
      slug: "cactus-b",
      name: "Cactus B",
      // TODO: Ganti kapasitas & tarif per jam sesuai data operasional asli Kaktus Coffee
      capacity: 4,
      hourlyRate: 75000,
      description:
        "Ruang meeting berdekatan dengan Monstera A, dapat digabung dengan partisi terbuka hingga 8 orang.",
      imageUrl: "/images/rooms/cactus-b.jpg",
    },
    {
      slug: "loft-c",
      name: "Loft C",
      // TODO: Ganti kapasitas & tarif per jam sesuai data operasional asli Kaktus Coffee
      capacity: 10,
      hourlyRate: 150000,
      description:
        "Ruang lantai mezanin untuk workshop, presentasi tim, dan sesi brainstorming intensif.",
      imageUrl: "/images/rooms/loft-c.jpg",
    },
  ];

  for (const r of rooms) {
    await prisma.room.upsert({
      where: { slug: r.slug },
      update: {
        name: r.name,
        capacity: r.capacity,
        hourlyRate: r.hourlyRate,
        description: r.description,
        imageUrl: r.imageUrl,
        isActive: true,
      },
      create: {
        slug: r.slug,
        name: r.name,
        capacity: r.capacity,
        hourlyRate: r.hourlyRate,
        description: r.description,
        imageUrl: r.imageUrl,
        isActive: true,
      },
    });
  }

  console.log(`🏢 Seeded ${rooms.length} rooms (Monstera A, Cactus B, Loft C)`);

  // ---------------------------------------------------------------------------
  // 3. SEED ADD-ONS
  // Add-on fasilitas yang bisa dipilih tamu saat checkout
  // ---------------------------------------------------------------------------
  const addons = [
    {
      id: "addon-proyektor-layar",
      name: "Proyektor & layar",
      price: 50000,
    },
    {
      id: "addon-layar-4k-hdmi",
      name: "Layar 4K & HDMI",
      price: 40000,
    },
    {
      id: "addon-mikrofon-nirkabel",
      name: "Mikrofon nirkabel",
      price: 35000,
    },
  ];

  for (const a of addons) {
    await prisma.addon.upsert({
      where: { id: a.id },
      update: {
        name: a.name,
        price: a.price,
        isActive: true,
      },
      create: {
        id: a.id,
        name: a.name,
        price: a.price,
        isActive: true,
      },
    });
  }

  console.log(`🔌 Seeded ${addons.length} facility addons`);

  // ---------------------------------------------------------------------------
  // 4. SEED VOUCHER TIERS
  // ---------------------------------------------------------------------------
  const voucherTiers = [
    {
      id: "tier-voucher-50k",
      name: "Voucher Diskon Rp 50.000",
      value: 50000,
      // TODO: Sesuaikan pointCost dengan kalkulasi rasio loyalty poin Kaktus Coffee
      pointCost: 500,
    },
    {
      id: "tier-voucher-150k",
      name: "Voucher Diskon Rp 150.000",
      value: 150000,
      // TODO: Sesuaikan pointCost dengan kalkulasi rasio loyalty poin Kaktus Coffee
      pointCost: 1400,
    },
  ];

  for (const v of voucherTiers) {
    await prisma.voucherTier.upsert({
      where: { id: v.id },
      update: {
        name: v.name,
        value: v.value,
        pointCost: v.pointCost,
        isActive: true,
      },
      create: {
        id: v.id,
        name: v.name,
        value: v.value,
        pointCost: v.pointCost,
        isActive: true,
      },
    });
  }

  console.log(`🎟️ Seeded ${voucherTiers.length} loyalty voucher tiers`);

  // ---------------------------------------------------------------------------
  // 5. SEED MENU ITEMS (SPECIALTY COFFEE)
  // Contoh menu kopi spesialti
  // ---------------------------------------------------------------------------
  const menuItems = [
    {
      name: "Espresso Single Origin",
      category: "COFFEE",
      price: 25000,
      description:
        "Ekstraksi double shot biji kopi Gayo washed dengan notes citrus dan brown sugar.",
      imageUrl: "/images/menu/espresso.jpg",
    },
    {
      name: "Kaktus Signature Latte",
      category: "SIGNATURE",
      price: 35000,
      description:
        "Espresso specialty berpadu susu segar dan sentuhan sirup aren rempah khas Kaktus.",
      imageUrl: "/images/menu/signature-latte.jpg",
    },
    {
      name: "V60 Pour Over Seasonal",
      category: "MANUAL_BREW",
      price: 38000,
      description:
        "Seduhan manual biji kopi pilihan musiman roastery lokal dengan body bersih dan aroma floral.",
      imageUrl: "/images/menu/v60.jpg",
    },
    {
      name: "Cold Brew White",
      category: "COLD_BREW",
      price: 32000,
      description:
        "Kopi ekstraksi dingin 12 jam dengan lapisan susu lembut, segar disajikan dingin.",
      imageUrl: "/images/menu/cold-brew.jpg",
    },
  ];

  for (const m of menuItems) {
    const existing = await prisma.menuItem.findFirst({
      where: { name: m.name },
    });

    if (existing) {
      await prisma.menuItem.update({
        where: { id: existing.id },
        data: {
          category: m.category,
          price: m.price,
          description: m.description,
          imageUrl: m.imageUrl,
          isAvailable: true,
        },
      });
    } else {
      await prisma.menuItem.create({
        data: {
          name: m.name,
          category: m.category,
          price: m.price,
          description: m.description,
          imageUrl: m.imageUrl,
          isAvailable: true,
        },
      });
    }
  }

  console.log(`☕ Seeded ${menuItems.length} specialty coffee menu items`);
  console.log("✅ Database seeding completed successfully!");
}

main()
  .catch((e) => {
    console.error("❌ Seeding error:", e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
