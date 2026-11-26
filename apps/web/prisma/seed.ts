import {
  PrismaClient,
  Role,
  BookingStatus,
  BookingEventType,
  PaymentStatus,
  PointReason,
  RedemptionStatus,
  ValidationStatus,
  type User,
  type WorkerShift,
} from "@prisma/client";
import { hash } from "bcryptjs";

const prisma = new PrismaClient();

async function main() {
  console.log("🌱 Starting idempotent master seed for Kaktus Coffee Place...");

  // ---------------------------------------------------------------------------
  // 1. SEED SYSTEM SETTINGS (Menu Pengaturan Alur)
  // ---------------------------------------------------------------------------
  const settings = [
    {
      key: "hold_duration_minutes",
      value: "45",
      description: "Durasi hold reservasi sebelum pembayaran (menit)",
    },
    {
      key: "admin_whatsapp_number",
      value: "6281234567890",
      description: "Nomor WhatsApp kasir/admin untuk handoff reservasi",
    },
    {
      key: "points_multiplier_idr",
      value: "10000",
      description:
        "Rasio perolehan poin per kelipatan nominal rupiah (Rp 10.000 = 1 Poin)",
    },
    {
      key: "points_earn_percentage",
      value: "10",
      description: "Persentase perolehan poin transaksi",
    },
    {
      key: "auto_cancel_expired_holds",
      value: "true",
      description: "Pelepasan otomatis slot ruangan saat masa hold berakhir",
    },
  ];

  for (const s of settings) {
    await prisma.systemSetting.upsert({
      where: { key: s.key },
      update: { value: s.value, description: s.description },
      create: { key: s.key, value: s.value, description: s.description },
    });
  }
  console.log(`⚙️ Seeded ${settings.length} system settings`);

  // ---------------------------------------------------------------------------
  // 2. SEED USERS (ADMIN, WORKERS, MEMBERS - DATA DUMMY)
  // ---------------------------------------------------------------------------
  // Password dibaca dari .env (lihat .env.example); fallback sama dengan nilai di .env.example
  const adminHash = await hash(
    process.env.SEED_ADMIN_PASSWORD || "AdminSecurePassword123!",
    10,
  );
  const workerHash = await hash(
    process.env.SEED_WORKER_PASSWORD || "WorkerSecurePassword123!",
    10,
  );
  const memberHash = await hash(
    process.env.SEED_MEMBER_PASSWORD || "MemberSecurePassword123!",
    10,
  );

  // Admin
  const admin = await prisma.user.upsert({
    where: { phone: "081100000001" },
    update: {
      name: "Admin Kaktus",
      email: "admin@kaktuscoffee.com",
      role: Role.ADMIN,
    },
    create: {
      name: "Admin Kaktus",
      phone: "081100000001",
      email: "admin@kaktuscoffee.com",
      passwordHash: adminHash,
      role: Role.ADMIN,
    },
  });

  // Workers (data dummy)
  const workersData = [
    {
      name: "Bima Satrio",
      phone: "081100000002",
      email: "bima.worker@kaktuscoffee.com",
    },
    {
      name: "Raka Pratama",
      phone: "081100000004",
      email: "raka.worker@kaktuscoffee.com",
    },
    {
      name: "Sari Rahayu",
      phone: "081100000005",
      email: "sari.worker@kaktuscoffee.com",
    },
    {
      name: "Dimas Anggara (Server Duty)",
      phone: "081100000006",
      email: "dimas.worker@kaktuscoffee.com",
    },
  ];

  const workers: User[] = [];
  for (const w of workersData) {
    const user = await prisma.user.upsert({
      where: { phone: w.phone },
      update: { name: w.name, email: w.email, role: Role.WORKER },
      create: {
        name: w.name,
        phone: w.phone,
        email: w.email,
        passwordHash: workerHash,
        role: Role.WORKER,
      },
    });
    workers.push(user);
  }

  // Members (100% data dummy, nomor HP & email fiktif)
  // Urutan array ini dipakai sebagai indeks di bagian transaksi demo di bawah.
  const membersData = [
    {
      name: "Arya Satria",
      phone: "081234567890",
      email: "arya.satria@example.com",
      points: 900,
    },
    {
      name: "Nadia Putri",
      phone: "081987654321",
      email: "nadia.putri@example.com",
      points: 650,
    },
    {
      name: "Rina Maharani",
      phone: "081200000003",
      email: "rina.maharani@example.com",
      points: 700,
    },
    {
      name: "Fajar Nugroho",
      phone: "081200000004",
      email: "fajar.nugroho@example.com",
      points: 120,
    },
    {
      name: "Putri Anjani",
      phone: "081200000005",
      email: "putri.anjani@example.com",
      points: 340,
    },
    {
      name: "Budi Santoso",
      phone: "081200000006",
      email: "budi.santoso@example.com",
      points: 80,
    },
    {
      name: "Citra Lestari",
      phone: "081200000007",
      email: "citra.lestari@example.com",
      points: 15,
    },
    {
      name: "Dewi Kusuma",
      phone: "081200000008",
      email: "dewi.kusuma@example.com",
      points: 410,
    },
    {
      name: "Gilang Ramadhan",
      phone: "081200000009",
      email: "gilang.ramadhan@example.com",
      points: 0,
    },
    {
      name: "Hana Safitra",
      phone: "081200000010",
      email: "hana.safitra@example.com",
      points: 560,
    },
    {
      name: "Indra Wijaya",
      phone: "081200000011",
      email: "indra.wijaya@example.com",
      points: 250,
    },
    {
      name: "Maya Sari",
      phone: "081200000012",
      email: "maya.sari@example.com",
      points: 300,
    },
  ];

  const members: User[] = [];
  for (const m of membersData) {
    const user = await prisma.user.upsert({
      where: { phone: m.phone },
      update: { name: m.name, email: m.email, role: Role.MEMBER },
      create: {
        name: m.name,
        phone: m.phone,
        email: m.email,
        passwordHash: memberHash,
        role: Role.MEMBER,
      },
    });
    members.push(user);

    if (m.points > 0) {
      const existingLedger = await prisma.pointLedger.findFirst({
        where: {
          userId: user.id,
          reason: PointReason.MIGRATION_INITIAL_POINTS,
        },
      });
      if (!existingLedger) {
        await prisma.pointLedger.create({
          data: {
            userId: user.id,
            delta: m.points,
            reason: PointReason.MIGRATION_INITIAL_POINTS,
            note: "Saldo awal (data dummy)",
          },
        });
      }
    }
  }
  console.log(
    `👤 Seeded Admin, ${workers.length} Workers, and ${members.length} Members with Point Ledgers`,
  );

  // ---------------------------------------------------------------------------
  // 3. SEED ROOMS & TRAVEL PATH OPERASIONAL
  // Sesuai Form Patroli Travel Path Server KKTS
  // ---------------------------------------------------------------------------
  const roomsData = [
    {
      slug: "monstera-a",
      name: "Monstera (Ruang 1 Lantai 2 / R1 L2)",
      areaFloor: "Lantai 2",
      capacity: 4,
      hourlyRate: 120000,
      description:
        "Ruang kolaborasi privat ber-AC dengan pencahayaan natural dan colokan meja.",
      imageUrl: "/images/rooms/monstera-a.jpg",
      qrToken: "QR-MONSTERA-A1",
      isBookable: true,
    },
    {
      slug: "cactus-b",
      name: "Cactus (Ruang 2 Lantai 2 / R2 L2)",
      areaFloor: "Lantai 2",
      capacity: 4,
      hourlyRate: 120000,
      description:
        "Ruang meeting berdekatan dengan Monstera A, dapat digabung partisi terbuka hingga 8 orang.",
      imageUrl: "/images/rooms/cactus-b.jpg",
      qrToken: "QR-CACTUS-B2",
      isBookable: true,
    },
    {
      slug: "loft-c",
      name: "Sansevieria Loft (Ruang 3 Lantai 2 / R3 L2)",
      areaFloor: "Lantai 2",
      capacity: 6,
      hourlyRate: 160000,
      description:
        "Ruang mezzanine lantai 2 dengan sofa industrial santai untuk presentasi dan workshop.",
      imageUrl: "/images/rooms/loft-c.jpg",
      qrToken: "QR-SANSEVIERIA-C3",
      isBookable: true,
    },
    {
      slug: "gkr",
      name: "Grand Kaktus Room (GKR)",
      areaFloor: "Lantai 1",
      capacity: 16,
      hourlyRate: 350000,
      description:
        "Ruang pertemuan besar lantai 1 untuk rapat korporat dan gathering tim komunitas.",
      imageUrl: "/images/rooms/gkr.jpg",
      qrToken: "QR-GKR-MAIN",
      isBookable: true,
    },
    {
      slug: "indoor-lt1",
      name: "Main Building (Indoor Lantai 1)",
      areaFloor: "Lantai 1",
      capacity: 30,
      hourlyRate: 0,
      description: "Area kafe utama bar kopi dan meja komunal pelanggan.",
      imageUrl: "/images/rooms/indoor-lt1.jpg",
      qrToken: "QR-INDOOR-LT1",
      isBookable: false,
    },
    {
      slug: "outdoor-blkg",
      name: "Outdoor Belakang (Taman Kaktus)",
      areaFloor: "Outdoor",
      capacity: 25,
      hourlyRate: 0,
      description: "Area terbuka taman hijau dengan meja bangku kayu.",
      imageUrl: "/images/rooms/outdoor-blkg.jpg",
      qrToken: "QR-OUTDOOR-BLKG",
      isBookable: false,
    },
  ];

  for (const r of roomsData) {
    await prisma.room.upsert({
      where: { slug: r.slug },
      update: {
        name: r.name,
        areaFloor: r.areaFloor,
        capacity: r.capacity,
        hourlyRate: r.hourlyRate,
        description: r.description,
        imageUrl: r.imageUrl,
        qrToken: r.qrToken,
        isBookable: r.isBookable,
        isActive: true,
      },
      create: {
        slug: r.slug,
        name: r.name,
        areaFloor: r.areaFloor,
        capacity: r.capacity,
        hourlyRate: r.hourlyRate,
        description: r.description,
        imageUrl: r.imageUrl,
        qrToken: r.qrToken,
        isBookable: r.isBookable,
        isActive: true,
      },
    });
  }
  console.log(`🏢 Seeded ${roomsData.length} rooms and patrol areas`);

  // ---------------------------------------------------------------------------
  // 4. SEED ADD-ONS & PACKAGES
  // ---------------------------------------------------------------------------
  const addonsData = [
    {
      name: "Proyektor Epson & Layar + HDMI/Type-C",
      price: 50000,
      description: "Proyektor Full HD HDMI",
    },
    {
      name: "Papan Tulis Kaca & Spidol",
      price: 25000,
      description: "Papan tulis kaca magnetik & 4 spidol",
    },
    {
      name: "Wireless Microphone & Speaker Portable",
      price: 40000,
      description: "Set audio mic wireless",
    },
  ];

  for (const a of addonsData) {
    const existing = await prisma.addon.findFirst({ where: { name: a.name } });
    if (existing) {
      await prisma.addon.update({ where: { id: existing.id }, data: a });
    } else {
      await prisma.addon.create({ data: a });
    }
  }

  const packagesData = [
    {
      name: "Half-Day Workshop (4 Jam)",
      price: 420000,
      durationHours: 4,
      description: "Sewa 4 jam hemat 15%",
    },
    {
      name: "Full-Day Intensive (8 Jam)",
      price: 780000,
      durationHours: 8,
      description: "Sewa 8 jam seharian",
    },
  ];

  for (const p of packagesData) {
    const existing = await prisma.package.findFirst({
      where: { name: p.name },
    });
    if (existing) {
      await prisma.package.update({ where: { id: existing.id }, data: p });
    } else {
      await prisma.package.create({ data: p });
    }
  }

  // ---------------------------------------------------------------------------
  // 5. SEED VOUCHER TIERS
  // ---------------------------------------------------------------------------
  const voucherTiers = [
    {
      id: "tier-free-v60",
      name: "Free V60 Pour-over Seasonal",
      value: 38000,
      pointCost: 100,
    },
    {
      id: "tier-voucher-25k",
      name: "Voucher Diskon Rp 25.000",
      value: 25000,
      pointCost: 200,
    },
    {
      id: "tier-voucher-50k",
      name: "Voucher Diskon Rp 50.000",
      value: 50000,
      pointCost: 400,
    },
    {
      id: "tier-voucher-100k",
      name: "Voucher Diskon Rp 100.000",
      value: 100000,
      pointCost: 750,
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

  // ---------------------------------------------------------------------------
  // 6. SEED MENU ITEMS (SPECIALTY COFFEE & PASTRY)
  // ---------------------------------------------------------------------------
  const menuItems = [
    {
      name: "Smoked Cardamom Cortado",
      category: "SIGNATURE",
      price: 38000,
      description: "Double espresso + smoked cardamom & steamed milk.",
    },
    {
      name: "Blood Orange Cold Brew",
      category: "SIGNATURE",
      price: 42000,
      description: "Cold brew 16 jam infused sari blood orange & thyme.",
    },
    {
      name: "Rosemary Matcha Float",
      category: "SIGNATURE",
      price: 45000,
      description: "Uji matcha + artisan gelato & fresh rosemary.",
    },
    {
      name: "Espresso Single Origin Gayo",
      category: "COFFEE",
      price: 25000,
      description: "Ekstraksi espresso gayo washed citrus notes.",
    },
    {
      name: "Kaktus Signature Latte",
      category: "COFFEE",
      price: 35000,
      description: "Espresso specialty berpadu gula aren rempah.",
    },
    {
      name: "V60 Pour Over Seasonal Beans",
      category: "MANUAL_BREW",
      price: 38000,
      description: "Seduhan manual filter floral aromatik.",
    },
    {
      name: "Artisan Butter Pastry Bundle",
      category: "FOOD",
      price: 65000,
      description: "Platter almond croissant, scone, & cinnamon roll.",
    },
    {
      name: "Almond Croissant",
      category: "FOOD",
      price: 32000,
      description: "Croissant renyah dengan isian frangipane almond.",
    },
  ];

  for (const m of menuItems) {
    const existing = await prisma.menuItem.findFirst({
      where: { name: m.name },
    });
    if (existing) {
      await prisma.menuItem.update({ where: { id: existing.id }, data: m });
    } else {
      await prisma.menuItem.create({ data: m });
    }
  }

  // ---------------------------------------------------------------------------
  // 7. SEED DATA TRANSAKSI DEMO (100% DUMMY)
  // Booking, pembayaran, poin, voucher, review, shift & laporan patroli.
  // Idempotent: data demo lama dihapus dulu (berdasarkan prefix kode), lalu dibuat ulang
  // dengan tanggal relatif terhadap HARI INI, sehingga demo selalu terlihat "segar".
  // ---------------------------------------------------------------------------
  const WIB_OFFSET_HOURS = 7; // Asia/Jakarta
  const wibNow = new Date(Date.now() + WIB_OFFSET_HOURS * 3600 * 1000);
  const todayY = wibNow.getUTCFullYear();
  const todayM = wibNow.getUTCMonth();
  const todayD = wibNow.getUTCDate();
  // Waktu WIB pada (hari ini + dayOffset) jam `hour` -> Date (UTC)
  const wib = (dayOffset: number, hour: number) =>
    new Date(
      Date.UTC(
        todayY,
        todayM,
        todayD + dayOffset,
        hour - WIB_OFFSET_HOURS,
        0,
        0,
      ),
    );
  const wibDateOnly = (dayOffset: number) =>
    new Date(Date.UTC(todayY, todayM, todayD + dayOffset));
  // Hari dalam seminggu format ISO: 1 = Senin ... 7 = Minggu
  const isoDow = (dayOffset: number) => {
    const d = wibDateOnly(dayOffset).getUTCDay();
    return d === 0 ? 7 : d;
  };
  const addMinutes = (d: Date, m: number) =>
    new Date(d.getTime() + m * 60 * 1000);
  const must = <T>(value: T | undefined | null, label: string): T => {
    if (value === undefined || value === null)
      throw new Error(`Seed: ${label} tidak ditemukan`);
    return value;
  };

  // 7a. Bersihkan data demo lama
  const oldBookingIds = (
    await prisma.booking.findMany({
      where: { code: { startsWith: "KKT-DEMO-" } },
      select: { id: true },
    })
  ).map((b) => b.id);
  const oldRedemptionIds = (
    await prisma.voucherRedemption.findMany({
      where: { code: { startsWith: "VCR-DEMO-" } },
      select: { id: true },
    })
  ).map((r) => r.id);

  await prisma.monitoringReport.deleteMany({
    where: { notes: { startsWith: "[DEMO]" } },
  });
  await prisma.workerShift.deleteMany({
    where: { notes: { startsWith: "[DEMO]" } },
  });
  await prisma.review.deleteMany({
    where: {
      OR: [
        { bookingId: { in: oldBookingIds } },
        { user: { email: { endsWith: "@example.com" } } },
      ],
    },
  });
  await prisma.payment.deleteMany({
    where: { bookingId: { in: oldBookingIds } },
  });
  await prisma.pointLedger.deleteMany({
    where: {
      OR: [
        { bookingId: { in: oldBookingIds } },
        { redemptionId: { in: oldRedemptionIds } },
      ],
    },
  });
  await prisma.booking.deleteMany({ where: { id: { in: oldBookingIds } } });
  await prisma.voucherRedemption.deleteMany({
    where: { id: { in: oldRedemptionIds } },
  });

  // 7b. Ambil referensi master data
  const roomBySlug = new Map(
    (await prisma.room.findMany()).map((r) => [r.slug, r] as const),
  );
  const addonByName = new Map(
    (await prisma.addon.findMany()).map((a) => [a.name, a] as const),
  );
  const packageByName = new Map(
    (await prisma.package.findMany()).map((p) => [p.name, p] as const),
  );
  const tierById = new Map(
    (await prisma.voucherTier.findMany()).map((t) => [t.id, t] as const),
  );

  const ADDON = {
    projector: addonsData[0].name,
    whiteboard: addonsData[1].name,
    mic: addonsData[2].name,
  };
  const PKG = {
    halfDay: packagesData[0].name,
    fullDay: packagesData[1].name,
  };

  // 7c. Voucher redemption demo (+ ledger pengurangan poin)
  const redemptionSeeds = [
    {
      code: "VCR-DEMO-0001",
      memberIdx: 1,
      tierId: "tier-voucher-25k",
      status: RedemptionStatus.USED,
      createdOffset: -10,
    },
    {
      code: "VCR-DEMO-0002",
      memberIdx: 2,
      tierId: "tier-voucher-50k",
      status: RedemptionStatus.USED,
      createdOffset: -1,
    },
    {
      code: "VCR-DEMO-0003",
      memberIdx: 10,
      tierId: "tier-free-v60",
      status: RedemptionStatus.ACTIVE,
      createdOffset: -3,
    },
    {
      code: "VCR-DEMO-0004",
      memberIdx: 11,
      tierId: "tier-voucher-25k",
      status: RedemptionStatus.EXPIRED,
      createdOffset: -40,
    },
  ];

  const redemptionByCode = new Map<string, { id: string; value: number }>();
  for (const r of redemptionSeeds) {
    const tier = must(tierById.get(r.tierId), `voucher tier ${r.tierId}`);
    const user = must(members[r.memberIdx], `member index ${r.memberIdx}`);
    const createdAt = wib(r.createdOffset, 10);
    const redemption = await prisma.voucherRedemption.create({
      data: {
        userId: user.id,
        tierId: tier.id,
        code: r.code,
        status: r.status,
        expiresAt: wib(r.createdOffset + 30, 23),
        usedAt:
          r.status === RedemptionStatus.USED ? addMinutes(createdAt, 60) : null,
        createdAt,
      },
    });
    await prisma.pointLedger.create({
      data: {
        userId: user.id,
        delta: -tier.pointCost,
        reason: PointReason.VOUCHER_REDEEMED,
        redemptionId: redemption.id,
        note: `Tukar poin: ${tier.name}`,
        createdAt,
      },
    });
    redemptionByCode.set(r.code, { id: redemption.id, value: tier.value });
  }

  // 7d. Booking demo
  // PENTING: booking aktif (HOLD/CONFIRMED/COMPLETED) pada ruangan yang sama TIDAK boleh bentrok
  // jamnya (ditolak exclusion constraint di database). EXPIRED/CANCELLED tidak aktif.
  type BookingSeed = {
    code: string;
    memberIdx: number | null; // null = tamu tanpa akun
    guest?: { name: string; phone: string; email?: string };
    rooms: string[];
    dayOffset: number;
    startHour: number;
    hours: number;
    status: BookingStatus;
    addons?: string[];
    packageName?: string;
    voucherCode?: string;
    notes?: string;
  };

  const bookingSeeds: BookingSeed[] = [
    {
      code: "KKT-DEMO-001",
      memberIdx: 0,
      rooms: ["monstera-a"],
      dayOffset: -14,
      startHour: 9,
      hours: 2,
      status: BookingStatus.COMPLETED,
      addons: [ADDON.projector],
    },
    {
      code: "KKT-DEMO-002",
      memberIdx: 1,
      rooms: ["cactus-b"],
      dayOffset: -12,
      startHour: 13,
      hours: 3,
      status: BookingStatus.COMPLETED,
      addons: [ADDON.whiteboard],
    },
    {
      code: "KKT-DEMO-003",
      memberIdx: 2,
      rooms: ["monstera-a"],
      dayOffset: -10,
      startHour: 9,
      hours: 4,
      status: BookingStatus.COMPLETED,
      packageName: PKG.halfDay,
    },
    {
      code: "KKT-DEMO-004",
      memberIdx: 1,
      rooms: ["loft-c"],
      dayOffset: -9,
      startHour: 14,
      hours: 2,
      status: BookingStatus.COMPLETED,
      voucherCode: "VCR-DEMO-0001",
    },
    {
      code: "KKT-DEMO-005",
      memberIdx: 3,
      rooms: ["cactus-b"],
      dayOffset: -7,
      startHour: 9,
      hours: 8,
      status: BookingStatus.COMPLETED,
      packageName: PKG.fullDay,
    },
    {
      code: "KKT-DEMO-006",
      memberIdx: 4,
      rooms: ["loft-c"],
      dayOffset: -5,
      startHour: 15,
      hours: 3,
      status: BookingStatus.COMPLETED,
      addons: [ADDON.mic],
    },
    {
      code: "KKT-DEMO-007",
      memberIdx: null,
      guest: {
        name: "Tamu Walk-in (Komunitas Dummy)",
        phone: "081300000001",
        email: "walkin@example.com",
      },
      rooms: ["gkr"],
      dayOffset: -4,
      startHour: 10,
      hours: 2,
      status: BookingStatus.COMPLETED,
      addons: [ADDON.projector, ADDON.mic],
      notes: "Booking tamu tanpa akun, dibuat oleh kasir.",
    },
    {
      code: "KKT-DEMO-008",
      memberIdx: 5,
      rooms: ["monstera-a"],
      dayOffset: -3,
      startHour: 13,
      hours: 2,
      status: BookingStatus.CANCELLED,
      notes: "Dibatalkan pelanggan, dana dikembalikan.",
    },
    {
      code: "KKT-DEMO-009",
      memberIdx: 6,
      rooms: ["cactus-b"],
      dayOffset: -2,
      startHour: 16,
      hours: 2,
      status: BookingStatus.EXPIRED,
      notes: "Pembayaran tidak masuk, slot dilepas otomatis.",
    },
    {
      code: "KKT-DEMO-010",
      memberIdx: 0,
      rooms: ["cactus-b"],
      dayOffset: 0,
      startHour: 14,
      hours: 3,
      status: BookingStatus.CONFIRMED,
    },
    {
      code: "KKT-DEMO-011",
      memberIdx: 7,
      rooms: ["gkr"],
      dayOffset: 1,
      startHour: 9,
      hours: 4,
      status: BookingStatus.CONFIRMED,
      addons: [ADDON.projector, ADDON.mic],
    },
    {
      code: "KKT-DEMO-012",
      memberIdx: 8,
      rooms: ["monstera-a"],
      dayOffset: 2,
      startHour: 13,
      hours: 2,
      status: BookingStatus.HOLD,
    },
    {
      code: "KKT-DEMO-013",
      memberIdx: 2,
      rooms: ["loft-c"],
      dayOffset: 3,
      startHour: 10,
      hours: 3,
      status: BookingStatus.CONFIRMED,
      voucherCode: "VCR-DEMO-0002",
      addons: [ADDON.whiteboard],
    },
    {
      code: "KKT-DEMO-014",
      memberIdx: 9,
      rooms: ["monstera-a", "cactus-b"],
      dayOffset: 5,
      startHour: 9,
      hours: 4,
      status: BookingStatus.CONFIRMED,
      notes: "Dua ruangan digabung untuk workshop 8 orang.",
    },
  ];

  const bookingIdByCode = new Map<string, string>();
  const nowDate = new Date();

  for (const [i, b] of bookingSeeds.entries()) {
    const member =
      b.memberIdx !== null
        ? must(members[b.memberIdx], `member index ${b.memberIdx}`)
        : null;
    const guestName =
      member?.name ?? must(b.guest?.name, `guest name ${b.code}`);
    const guestPhone =
      member?.phone ?? must(b.guest?.phone, `guest phone ${b.code}`);
    const guestEmail = member?.email ?? b.guest?.email ?? null;

    const roomRows = b.rooms.map((slug) =>
      must(roomBySlug.get(slug), `room ${slug}`),
    );
    const addonRows = (b.addons ?? []).map((name) =>
      must(addonByName.get(name), `addon ${name}`),
    );
    const pkg = b.packageName
      ? must(packageByName.get(b.packageName), `package ${b.packageName}`)
      : null;
    const redemption = b.voucherCode
      ? must(redemptionByCode.get(b.voucherCode), `redemption ${b.voucherCode}`)
      : null;

    const startsAt = wib(b.dayOffset, b.startHour);
    const endsAt = wib(b.dayOffset, b.startHour + b.hours);

    const roomSubtotal = pkg
      ? pkg.price * roomRows.length
      : roomRows.reduce((sum, r) => sum + r.hourlyRate, 0) * b.hours;
    const addonSubtotal = addonRows.reduce((sum, a) => sum + a.price, 0);
    const discount = redemption?.value ?? 0;
    const total = Math.max(0, roomSubtotal + addonSubtotal - discount);

    const isHold = b.status === BookingStatus.HOLD;
    const isActive =
      b.status === BookingStatus.HOLD ||
      b.status === BookingStatus.CONFIRMED ||
      b.status === BookingStatus.COMPLETED;
    const createdAt = isHold ? nowDate : addMinutes(startsAt, -2 * 24 * 60);
    const holdExpiresAt = isHold ? addMinutes(nowDate, 45) : null;

    // Timeline event sesuai status
    const events: {
      type: BookingEventType;
      note: string | null;
      actorId: string | null;
      createdAt: Date;
    }[] = [
      {
        type: BookingEventType.HOLD_CREATED,
        note: "Slot ditahan sementara",
        actorId: member?.id ?? admin.id,
        createdAt,
      },
      {
        type: BookingEventType.PAYMENT_REQUESTED,
        note: "Invoice dikirim via WhatsApp",
        actorId: null,
        createdAt: addMinutes(createdAt, 2),
      },
    ];
    if (b.status === BookingStatus.EXPIRED) {
      events.push({
        type: BookingEventType.EXPIRED,
        note: "Masa hold habis, slot dilepas otomatis",
        actorId: null,
        createdAt: addMinutes(createdAt, 45),
      });
    } else if (!isHold) {
      events.push({
        type: BookingEventType.PAYMENT_CONFIRMED,
        note: "Transfer diverifikasi kasir",
        actorId: admin.id,
        createdAt: addMinutes(createdAt, 30),
      });
      events.push({
        type: BookingEventType.CONFIRMED,
        note: null,
        actorId: admin.id,
        createdAt: addMinutes(createdAt, 31),
      });
      if (b.status === BookingStatus.COMPLETED) {
        events.push({
          type: BookingEventType.COMPLETED,
          note: "Sesi selesai",
          actorId: admin.id,
          createdAt: endsAt,
        });
      }
      if (b.status === BookingStatus.CANCELLED) {
        events.push({
          type: BookingEventType.CANCELLED,
          note: "Dibatalkan pelanggan",
          actorId: admin.id,
          createdAt: addMinutes(startsAt, -6 * 60),
        });
      }
    }
    if (b.notes) {
      events.push({
        type: BookingEventType.NOTE,
        note: b.notes,
        actorId: admin.id,
        createdAt: addMinutes(createdAt, 5),
      });
    }

    // Status pembayaran
    const paymentStatus =
      b.status === BookingStatus.HOLD
        ? PaymentStatus.PENDING
        : b.status === BookingStatus.EXPIRED
          ? PaymentStatus.FAILED
          : b.status === BookingStatus.CANCELLED
            ? PaymentStatus.REFUNDED
            : PaymentStatus.PAID;
    const hasPaid =
      paymentStatus === PaymentStatus.PAID ||
      paymentStatus === PaymentStatus.REFUNDED;
    const yyyymm = `${createdAt.getUTCFullYear()}${String(createdAt.getUTCMonth() + 1).padStart(2, "0")}`;

    // Poin dari booking selesai (Rp 10.000 = 1 poin), hanya untuk member
    const earnedPoints = Math.floor(total / 10000);
    const pointsData =
      b.status === BookingStatus.COMPLETED && member && earnedPoints > 0
        ? [
            {
              userId: member.id,
              delta: earnedPoints,
              reason: PointReason.BOOKING_COMPLETED,
              note: `Poin booking ${b.code}`,
              createdAt: endsAt,
            },
          ]
        : [];

    const booking = await prisma.booking.create({
      data: {
        code: b.code,
        userId: member?.id ?? null,
        packageId: pkg?.id ?? null,
        guestName,
        guestPhone,
        guestEmail,
        date: wibDateOnly(b.dayOffset),
        startsAt,
        endsAt,
        status: b.status,
        holdExpiresAt,
        roomSubtotal,
        addonSubtotal,
        discount,
        total,
        redemptionId: redemption?.id ?? null,
        waTemplate: `Halo Kaktus, saya ${guestName}. Mohon konfirmasi booking ${b.code} sebesar Rp ${total.toLocaleString("id-ID")}.`,
        notes: b.notes ?? null,
        confirmedById: hasPaid ? admin.id : null,
        createdAt,
        rooms: {
          create: roomRows.map((room) => ({
            roomId: room.id,
            startsAt,
            endsAt,
            isActive,
          })),
        },
        addons: {
          create: addonRows.map((a) => ({
            addonId: a.id,
            quantity: 1,
            unitPrice: a.price,
          })),
        },
        events: { create: events },
        payments: {
          create: {
            invoiceNumber: `INV-${yyyymm}-9${String(i + 1).padStart(3, "0")}`, // 9xxx = khusus data demo
            amount: total,
            method: "WHATSAPP_TRANSFER",
            status: paymentStatus,
            paidAt: hasPaid ? addMinutes(createdAt, 30) : null,
            confirmedById: hasPaid ? admin.id : null,
            createdAt,
          },
        },
        points: { create: pointsData },
      },
    });
    bookingIdByCode.set(b.code, booking.id);
  }
  console.log(
    `📅 Seeded ${bookingSeeds.length} demo bookings (+ payments, events, points), ${redemptionSeeds.length} voucher redemptions`,
  );

  // 7e. Review demo
  const reviewSeeds = [
    {
      bookingCode: "KKT-DEMO-001",
      memberIdx: 0,
      rating: 5,
      comment: "Ruangannya nyaman dan proyektornya jernih. Pasti booking lagi!",
      menuName: "Kaktus Signature Latte",
      isPublished: true,
    },
    {
      bookingCode: "KKT-DEMO-002",
      memberIdx: 1,
      rating: 4,
      comment:
        "Tempat enak untuk brainstorming, AC dingin. Colokan agak kurang.",
      menuName: null,
      isPublished: true,
    },
    {
      bookingCode: "KKT-DEMO-003",
      memberIdx: 2,
      rating: 5,
      comment: "Paket half-day worth it banget untuk workshop kecil kami.",
      menuName: "V60 Pour Over Seasonal Beans",
      isPublished: true,
    },
    {
      bookingCode: "KKT-DEMO-004",
      memberIdx: 1,
      rating: 5,
      comment: "Loft-nya cozy, cocok untuk presentasi santai.",
      menuName: "Almond Croissant",
      isPublished: true,
    },
    {
      bookingCode: "KKT-DEMO-005",
      memberIdx: 3,
      rating: 4,
      comment: "Full-day lancar, staf ramah. Makan siangnya enak.",
      menuName: "Artisan Butter Pastry Bundle",
      isPublished: true,
    },
    {
      bookingCode: "KKT-DEMO-006",
      memberIdx: 4,
      rating: 3,
      comment: "Overall oke, tapi mic sempat berdengung di awal sesi.",
      menuName: null,
      isPublished: false,
    },
    // Review menu tanpa booking
    {
      bookingCode: null,
      memberIdx: 7,
      rating: 5,
      comment: "Smoked Cardamom Cortado-nya unik, aroma rempahnya pas.",
      menuName: "Smoked Cardamom Cortado",
      isPublished: true,
    },
    {
      bookingCode: null,
      memberIdx: 8,
      rating: 4,
      comment: "Blood Orange Cold Brew segar, cocok untuk siang hari.",
      menuName: "Blood Orange Cold Brew",
      isPublished: true,
    },
    {
      bookingCode: null,
      memberIdx: 10,
      rating: 5,
      comment: "Rosemary Matcha Float favorit baru saya.",
      menuName: "Rosemary Matcha Float",
      isPublished: false,
    },
  ];

  for (const r of reviewSeeds) {
    const bookingId = r.bookingCode
      ? must(bookingIdByCode.get(r.bookingCode), `booking ${r.bookingCode}`)
      : null;
    const seedBooking = r.bookingCode
      ? bookingSeeds.find((b) => b.code === r.bookingCode)
      : null;
    await prisma.review.create({
      data: {
        userId: must(members[r.memberIdx], `member index ${r.memberIdx}`).id,
        bookingId,
        rating: r.rating,
        comment: r.comment,
        menuName: r.menuName,
        isPublished: r.isPublished,
        createdAt: seedBooking
          ? wib(seedBooking.dayOffset + 1, 10)
          : wib(-2, 12),
      },
    });
  }
  console.log(`⭐ Seeded ${reviewSeeds.length} demo reviews`);

  // 7f. Shift worker demo
  const shiftPlan = [
    {
      dayOffset: -2,
      worker: 0,
      room: "monstera-a",
      name: "Shift 1",
      start: 8,
      end: 15,
    },
    {
      dayOffset: -2,
      worker: 1,
      room: "gkr",
      name: "Shift 2",
      start: 15,
      end: 22,
    },
    {
      dayOffset: -1,
      worker: 2,
      room: "cactus-b",
      name: "Shift 1",
      start: 8,
      end: 15,
    },
    {
      dayOffset: -1,
      worker: 3,
      room: "outdoor-blkg",
      name: "Shift 2",
      start: 15,
      end: 22,
    },
    {
      dayOffset: 0,
      worker: 0,
      room: "loft-c",
      name: "Shift 1",
      start: 8,
      end: 15,
    },
    {
      dayOffset: 0,
      worker: 1,
      room: "indoor-lt1",
      name: "Shift 2",
      start: 15,
      end: 22,
    },
    {
      dayOffset: 1,
      worker: 2,
      room: "monstera-a",
      name: "Shift 1",
      start: 8,
      end: 15,
    },
    {
      dayOffset: 1,
      worker: 3,
      room: "gkr",
      name: "Shift 2",
      start: 15,
      end: 22,
    },
  ];

  const shifts: WorkerShift[] = [];
  for (const s of shiftPlan) {
    const worker = must(workers[s.worker], `worker index ${s.worker}`);
    const room = must(roomBySlug.get(s.room), `room ${s.room}`);
    const shift = await prisma.workerShift.create({
      data: {
        workerId: worker.id,
        roomId: room.id,
        shiftName: s.name,
        dayOfWeek: isoDow(s.dayOffset),
        startsAt: wib(s.dayOffset, s.start),
        endsAt: wib(s.dayOffset, s.end),
        notes: `[DEMO] Patroli ${room.name}`,
      },
    });
    shifts.push(shift);
  }

  // 7g. Laporan patroli demo: mencakup kelima status validasi AI
  const mainRoom = (slug: string) =>
    must(roomBySlug.get(slug), `room ${slug}`).id;
  const reportSeeds = [
    {
      worker: 0,
      shift: 0,
      room: "monstera-a",
      createdAt: wib(-2, 14),
      cleanlinessStatus: "bersih",
      furnitureStatus: "rapi",
      outletsStatus: "normal",
      acStatus: "dingin",
      plantsStatus: "segar",
      isCompliant: true,
      validationStatus: ValidationStatus.VALID,
      validationScore: 0.95,
      validationReason: "Foto sesuai area dan jam shift",
      notes: "[DEMO] Semua kondisi baik.",
      verified: true,
      adminNotes: "Sudah dicek, aman.",
    },
    {
      worker: 1,
      shift: 1,
      room: "gkr",
      createdAt: wib(-2, 20),
      cleanlinessStatus: "cukup",
      furnitureStatus: "rapi",
      outletsStatus: "ada yang mati",
      acStatus: "kurang dingin",
      plantsStatus: "segar",
      isCompliant: false,
      validationStatus: ValidationStatus.VALID,
      validationScore: 0.88,
      validationReason: "Foto valid, ditemukan temuan teknis",
      notes: "[DEMO] Dua colokan di meja barat mati, AC kurang dingin.",
      verified: false,
      adminNotes: null,
    },
    {
      worker: 2,
      shift: 2,
      room: "cactus-b",
      createdAt: wib(-1, 13),
      cleanlinessStatus: "bersih",
      furnitureStatus: "rapi",
      outletsStatus: "normal",
      acStatus: "dingin",
      plantsStatus: "layu",
      isCompliant: false,
      validationStatus: ValidationStatus.VALID,
      validationScore: 0.91,
      validationReason: "Foto valid",
      notes: "[DEMO] Tanaman di sudut jendela mulai layu, perlu disiram.",
      verified: true,
      adminNotes: "Sudah dijadwalkan penyiraman.",
    },
    {
      worker: 3,
      shift: 3,
      room: "outdoor-blkg",
      createdAt: wib(-1, 18),
      cleanlinessStatus: "cukup",
      furnitureStatus: "berantakan",
      outletsStatus: "normal",
      acStatus: "dingin",
      plantsStatus: "segar",
      isCompliant: false,
      validationStatus: ValidationStatus.MERAGUKAN,
      validationScore: 0.52,
      validationReason: "Foto buram, area taman tidak terlihat jelas",
      notes: "[DEMO] Foto kurang jelas, meja belum dirapikan.",
      verified: false,
      adminNotes: null,
    },
    {
      worker: 3,
      shift: null,
      room: "monstera-a",
      createdAt: wib(-3, 11),
      cleanlinessStatus: "bersih",
      furnitureStatus: "rapi",
      outletsStatus: "normal",
      acStatus: "dingin",
      plantsStatus: "segar",
      isCompliant: true,
      validationStatus: ValidationStatus.TANPA_JADWAL,
      validationScore: 0.1,
      validationReason:
        "Tidak ada jadwal shift untuk petugas ini pada hari tersebut",
      notes: "[DEMO] Laporan tanpa shift terdaftar.",
      verified: false,
      adminNotes: null,
    },
    {
      worker: 0,
      shift: null,
      room: "cactus-b",
      createdAt: wib(-1, 14),
      cleanlinessStatus: "bersih",
      furnitureStatus: "rapi",
      outletsStatus: "normal",
      acStatus: "dingin",
      plantsStatus: "segar",
      isCompliant: true,
      validationStatus: ValidationStatus.BUKAN_PETUGAS,
      validationScore: 0.2,
      validationReason:
        "Ruangan ini bukan tugas patroli petugas tersebut (ditugaskan ke petugas lain)",
      notes: "[DEMO] Melapor untuk ruangan di luar penugasan.",
      verified: false,
      adminNotes: null,
    },
    {
      worker: 2,
      shift: 2,
      room: "cactus-b",
      createdAt: addMinutes(wib(-1, 23), 30),
      cleanlinessStatus: "bersih",
      furnitureStatus: "rapi",
      outletsStatus: "normal",
      acStatus: "dingin",
      plantsStatus: "segar",
      isCompliant: true,
      validationStatus: ValidationStatus.DI_LUAR_JAM,
      validationScore: 0.35,
      validationReason:
        "Laporan dikirim pukul 23:30, di luar jam shift 08:00-15:00",
      notes: "[DEMO] Laporan terlambat dikirim.",
      verified: false,
      adminNotes: null,
    },
  ];

  for (const r of reportSeeds) {
    await prisma.monitoringReport.create({
      data: {
        workerId: must(workers[r.worker], `worker index ${r.worker}`).id,
        shiftId:
          r.shift !== null
            ? must(shifts[r.shift], `shift index ${r.shift}`).id
            : null,
        roomId: mainRoom(r.room),
        cleanlinessStatus: r.cleanlinessStatus,
        furnitureStatus: r.furnitureStatus,
        outletsStatus: r.outletsStatus,
        acStatus: r.acStatus,
        plantsStatus: r.plantsStatus,
        isCompliant: r.isCompliant,
        validationStatus: r.validationStatus,
        validationScore: r.validationScore,
        validationReason: r.validationReason,
        photoUrl: null, // foto dummy tidak disertakan
        notes: r.notes,
        verifiedById: r.verified ? admin.id : null,
        adminNotes: r.adminNotes,
        verifiedAt: r.verified ? addMinutes(r.createdAt, 90) : null,
        createdAt: r.createdAt,
      },
    });
  }
  console.log(
    `🧹 Seeded ${shifts.length} worker shifts and ${reportSeeds.length} patrol reports`,
  );

  console.log(
    "✅ Kaktus Coffee master database seeding completed successfully!",
  );
}

main()
  .catch((e) => {
    console.error("❌ Seeding error:", e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
