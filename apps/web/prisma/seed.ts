import {
  PrismaClient,
  Role,
  BookingStatus,
  BookingEventType,
  PackageType,
  PaymentStatus,
  PointReason,
  Prisma,
  RecommendationStatus,
  RedemptionStatus,
  ValidationStatus,
  CleanlinessStatus,
  type User,
  type WorkerShift,
} from "@prisma/client";
import { hash } from "bcryptjs";
import fs from "node:fs";
import path from "node:path";

const IMAGE_EXT_RE = /\.(png|jpe?g|webp|avif)$/i;

function getMeetingRoomImages(categoryFolder: string): string[] {
  const candidates = [
    path.resolve(
      __dirname,
      "..",
      "public",
      "images",
      "meeting-rooms",
      categoryFolder,
    ),
    path.resolve(
      process.cwd(),
      "public",
      "images",
      "meeting-rooms",
      categoryFolder,
    ),
  ];
  const dir = candidates.find((p) => fs.existsSync(p));
  if (!dir) return [];

  return fs
    .readdirSync(dir)
    .filter((file) => IMAGE_EXT_RE.test(file))
    .sort((a, b) => a.localeCompare(b))
    .map((file) => `/images/meeting-rooms/${categoryFolder}/${file}`);
}

const prisma = new PrismaClient();

async function main() {
  if (
    process.env.NODE_ENV === "production" &&
    !process.env.FORCE_SEED_PRODUCTION
  ) {
    throw new Error(
      "Seed script blocked in production. Use FORCE_SEED_PRODUCTION=true only if you understand the risks.",
    );
  }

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
      value: "6287703637788",
      description: "Nomor WhatsApp kasir/admin untuk handoff reservasi",
    },
    {
      key: "points_multiplier_idr",
      value: "1000",
      description:
        "Rasio perolehan poin per kelipatan nominal rupiah (Rp 1.000 = 1 Poin). Berlaku untuk booking COMPLETED dan pembelian F&B member.",
    },
    {
      key: "auto_cancel_expired_holds",
      value: "true",
      description: "Pelepasan otomatis slot ruangan saat masa hold berakhir",
    },
    {
      key: "monitoring_interval_minutes",
      value: "60",
      description:
        "Interval pengecekan ruangan per slot dalam menit (default 60 menit)",
    },
    {
      key: "monitoring_tolerance_minutes",
      value: "10",
      description:
        "Batas toleransi keterlambatan pengecekan ruangan dari jadwal slot dalam menit (default ±10 menit)",
    },
    {
      key: "monitoring_shift_grace_minutes",
      value: "15",
      description:
        "Batas toleransi jendela shift sebelum dianggap di luar jam shift dalam menit (default 15 menit)",
    },
  ];

  for (const s of settings) {
    await prisma.systemSetting.upsert({
      where: { key: s.key },
      update: { value: s.value, description: s.description },
      create: { key: s.key, value: s.value, description: s.description },
    });
  }
  // Setting lama yang tidak terpakai (digantikan aturan Rp 1.000 = 1 poin)
  await prisma.systemSetting.deleteMany({
    where: { key: "points_earn_percentage" },
  });
  console.log(`⚙️ Seeded ${settings.length} system settings`);

  // Aturan poin: dibulatkan ke bawah, sumber angka = SystemSetting points_multiplier_idr
  const POINT_IDR = Number(
    settings.find((x) => x.key === "points_multiplier_idr")?.value ?? "1000",
  );
  const earnPoints = (amount: number) => Math.floor(amount / POINT_IDR);

  // ---------------------------------------------------------------------------
  // 2. SEED USERS (ADMIN, WORKERS, MEMBERS - DATA DUMMY)
  // ---------------------------------------------------------------------------
  // Password wajib disediakan via environment variables
  if (!process.env.SEED_ADMIN_PASSWORD) {
    throw new Error(
      "SEED_ADMIN_PASSWORD environment variable is required. Set it before running seed.",
    );
  }
  if (!process.env.SEED_WORKER_PASSWORD) {
    throw new Error(
      "SEED_WORKER_PASSWORD environment variable is required. Set it before running seed.",
    );
  }
  if (!process.env.SEED_MEMBER_PASSWORD) {
    throw new Error(
      "SEED_MEMBER_PASSWORD environment variable is required. Set it before running seed.",
    );
  }

  const adminHash = await hash(process.env.SEED_ADMIN_PASSWORD, 10);
  const workerHash = await hash(process.env.SEED_WORKER_PASSWORD, 10);
  const memberHash = await hash(process.env.SEED_MEMBER_PASSWORD, 10);

  // Admin
  const admin = await prisma.user.upsert({
    where: { phone: "081100000001" },
    update: {
      name: "Admin Kaktus",
      email: "admin@kaktuscoffee.com",
      passwordHash: adminHash,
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
      update: {
        name: w.name,
        email: w.email,
        passwordHash: workerHash,
        role: Role.WORKER,
      },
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
      points: 9000,
    },
    {
      name: "Nadia Putri",
      phone: "081987654321",
      email: "nadia.putri@example.com",
      points: 6500,
    },
    {
      name: "Rina Maharani",
      phone: "081200000003",
      email: "rina.maharani@example.com",
      points: 7000,
    },
    {
      name: "Fajar Nugroho",
      phone: "081200000004",
      email: "fajar.nugroho@example.com",
      points: 1200,
    },
    {
      name: "Putri Anjani",
      phone: "081200000005",
      email: "putri.anjani@example.com",
      points: 3400,
    },
    {
      name: "Budi Santoso",
      phone: "081200000006",
      email: "budi.santoso@example.com",
      points: 800,
    },
    {
      name: "Citra Lestari",
      phone: "081200000007",
      email: "citra.lestari@example.com",
      points: 150,
    },
    {
      name: "Dewi Kusuma",
      phone: "081200000008",
      email: "dewi.kusuma@example.com",
      points: 4100,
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
      points: 5600,
    },
    {
      name: "Indra Wijaya",
      phone: "081200000011",
      email: "indra.wijaya@example.com",
      points: 2500,
    },
    {
      name: "Maya Sari",
      phone: "081200000012",
      email: "maya.sari@example.com",
      points: 3000,
    },
  ];

  const members: User[] = [];
  for (const m of membersData) {
    const user = await prisma.user.upsert({
      where: { phone: m.phone },
      update: {
        name: m.name,
        email: m.email,
        passwordHash: memberHash,
        role: Role.MEMBER,
      },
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
  // 3. SEED RUANGAN & AREA PATROLI
  // Sumber: brosur Meeting Room Kaktus (dimensi, kapasitas) + Form Travel Path SERVER KKTS (area patroli)
  // Kapasitas "normal" ruang kecil = 12 orang, GKR = 32 orang (meja) / 50 orang (kursi saja)
  // hourlyRate = tarif Venue Only 4 jam / 4 (tarif acuan; tarif resmi ada di tabel Package)
  // ---------------------------------------------------------------------------
  const SMALL_ROOM_DESC =
    "Small Meeting Room (20 m², 5 x 4 m, plafon 2,85 m). Kapasitas normal hingga 12 orang " +
    "(Boardroom 8, U-Shape 8, Reguler Kaktus 16, Theater 15, Class Room 9, Imperial 13). " +
    "Dilengkapi AC, Wi-Fi Dedicated, whiteboard (by request).";

  const roomImagesByCategory = {
    saguaro: getMeetingRoomImages("saguaro-room"),
    parodia: getMeetingRoomImages("parodia-room"),
    opuntia: getMeetingRoomImages("opuntia-room"),
    medium: getMeetingRoomImages("medium-meeting-room"),
    large: getMeetingRoomImages("large-meeting-room"),
    gkr: getMeetingRoomImages("gkr"),
  };

  const roomsData = [
    {
      slug: "saguaro",
      name: "Saguaro Room (R1 L2)",
      areaFloor: "Lantai 2",
      capacity: 12,
      hourlyRate: 50000,
      description: SMALL_ROOM_DESC + ' Dilengkapi TV LED 65".',
      images: roomImagesByCategory.saguaro,
      qrToken: "QR-SAGUARO-R1L2",
      isBookable: true,
    },
    {
      // CATATAN: brosur tidak memuat halaman khusus Parodia. Spesifikasi & tarif disamakan dengan ruang kecil lain
      // (Saguaro/Opuntia). Jika folder public/images/meeting-rooms/parodia-room ditambahkan, seed akan otomatis memuatnya.
      slug: "parodia",
      name: "Parodia Room (R2 L2)",
      areaFloor: "Lantai 2",
      capacity: 12,
      hourlyRate: 50000,
      description: SMALL_ROOM_DESC,
      images: roomImagesByCategory.parodia,
      qrToken: "QR-PARODIA-R2L2",
      isBookable: true,
    },
    {
      slug: "opuntia",
      name: "Opuntia Room (R3 L2)",
      areaFloor: "Lantai 2",
      capacity: 12,
      hourlyRate: 50000,
      description: SMALL_ROOM_DESC,
      images: roomImagesByCategory.opuntia,
      qrToken: "QR-OPUNTIA-R3L2",
      isBookable: true,
    },
    {
      slug: "gkr",
      name: "Grand Kaktus Room (GKR)",
      areaFloor: "Lantai 1",
      capacity: 32,
      hourlyRate: 150000,
      description:
        "Ruang event multi guna terbesar (45,7 m², 7,85 x 5,83 m, plafon 2,84 m). Kapasitas 32 orang (meja) atau " +
        "hingga 50 orang (kursi saja). Setup: Boardroom 16, U-Shape 16, Reguler Kaktus 24, Theater 50, Class Room 25, " +
        "Imperial 32. Dilengkapi AC, Wi-Fi Dedicated, Proyektor + Screen, whiteboard (by request), Sound System.",
      images: roomImagesByCategory.gkr,
      qrToken: "QR-GKR-MAIN",
      isBookable: true,
    },
    // Area patroli (tidak bisa dibooking) - sesuai Form Travel Path SERVER KKTS
    {
      slug: "main-building",
      name: "Main Building (Indoor Lantai 1)",
      areaFloor: "Lantai 1",
      capacity: 0,
      hourlyRate: 0,
      description: "Area patroli: indoor lantai 1 (area kafe utama).",
      images: [] as string[],
      qrToken: "QR-MAIN-BUILDING",
      isBookable: false,
    },
    {
      slug: "semi-indoor",
      name: "Semi Indoor",
      areaFloor: "Lantai 1",
      capacity: 0,
      hourlyRate: 0,
      description: "Area patroli: semi indoor / sofa luar.",
      images: [] as string[],
      qrToken: "QR-SEMI-INDOOR",
      isBookable: false,
    },
    {
      slug: "smoking-room",
      name: "Smoking Room",
      areaFloor: "Lantai 1",
      capacity: 0,
      hourlyRate: 0,
      description: "Area patroli: smoking room.",
      images: [] as string[],
      qrToken: "QR-SMOKING-ROOM",
      isBookable: false,
    },
    {
      slug: "outdoor-blkg",
      name: "Outdoor Belakang",
      areaFloor: "Outdoor",
      capacity: 0,
      hourlyRate: 0,
      description: "Area patroli: outdoor belakang.",
      images: [] as string[],
      qrToken: "QR-OUTDOOR-BLKG",
      isBookable: false,
    },
  ];

  for (const r of roomsData) {
    const primaryImage = r.images[0] ?? null;
    await prisma.room.upsert({
      where: { slug: r.slug },
      update: {
        name: r.name,
        areaFloor: r.areaFloor,
        capacity: r.capacity,
        hourlyRate: r.hourlyRate,
        description: r.description,
        imageUrl: primaryImage,
        images: r.images,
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
        imageUrl: primaryImage,
        images: r.images,
        qrToken: r.qrToken,
        isBookable: r.isBookable,
        isActive: true,
      },
    });
  }
  console.log(`🏢 Seeded ${roomsData.length} rooms and patrol areas`);

  // ---------------------------------------------------------------------------
  // 4. SEED ADD-ON & PAKET MEETING
  // ---------------------------------------------------------------------------
  // Jenis add-on berdasarkan fasilitas Kaktus (proyektor + screen fullset dengan standing, TV khusus di
  // ruangan tertentu, sound system, whiteboard). HARGA DI BAWAH ADALAH DATA DUMMY karena tarif resmi
  // add-on belum ada. Ganti angka `price` jika tarif resmi sudah tersedia.
  const addonsData = [
    {
      name: "Proyektor + Screen (Fullset dengan Standing)",
      price: 150000,
      description:
        "Proyektor lengkap dengan layar dan standing/tripod proyektor (harga dummy)",
    },
    {
      name: 'TV LED 65"',
      price: 100000,
      description: "TV LED 65 inci, tersedia di ruangan tertentu (harga dummy)",
    },
    {
      name: "Sound System",
      price: 100000,
      description: "Sound system untuk presentasi atau event (harga dummy)",
    },
    {
      name: "Whiteboard",
      price: 25000,
      description: "Whiteboard by request (harga dummy)",
    },
  ];

  for (const a of addonsData) {
    const existing = await prisma.addon.findFirst({ where: { name: a.name } });
    if (existing) {
      await prisma.addon.update({
        where: { id: existing.id },
        data: { ...a, isActive: true },
      });
    } else {
      await prisma.addon.create({ data: a });
    }
  }
  // Nonaktifkan add-on lama yang tidak ada dalam daftar (hasil seed sebelumnya)
  await prisma.addon.updateMany({
    where: { name: { notIn: addonsData.map((x) => x.name) } },
    data: { isActive: false },
  });

  // ---------------------------------------------------------------------------
  // PAKET F&B PER ORANG (Diinput admin berdasarkan obrolan dengan customer)
  // CATATAN: Harga di bawah adalah harga flat usulan berdasarkan MenuItem di DB
  // sampai dikonfirmasi final oleh pihak Kaktus. Ubah angka pricePerPerson di sini
  // atau langsung di tabel FnbPackage lalu re-seed.
  // ---------------------------------------------------------------------------
  const fnbPackagesData = [
    {
      name: "Paket Snack & Tea/Coffee",
      description: "1 Snack pilihan + 1 Minum Reguler per orang",
      menuNotes:
        "Pilihan Snack: French Fries / Banana Crisp Delight / Rolled Choco French Toast. Pilihan Minum: Lemon Tea / Earl Grey / Camomile / Black Coffee.",
      pricePerPerson: 48000,
    },
    {
      name: "Paket Snack & Signature",
      description: "1 Snack premium + 1 Minum Signature/Non-Coffee per orang",
      menuNotes:
        "Pilihan Snack: Mix Dimsum / Gohyong / Mozzarella Stick. Pilihan Minum: Matcha Latte / Oasis Coco / Sahara Breezy / Chocolate Dark.",
      pricePerPerson: 55000,
    },
    {
      name: "Paket Makan Berat & Tea/Coffee",
      description: "1 Makan Berat pilihan + 1 Minum Reguler per orang",
      menuNotes:
        "Pilihan Makan Berat: Ayam Suwir Sambal Matah / Ayam Mentega / Chicken Shio Ramen. Pilihan Minum: Kopi Susu Kaktus / White / Kaktus Milk Tea.",
      pricePerPerson: 60000,
    },
    {
      name: "Paket Makan Berat & Signature",
      description:
        "1 Makan Berat premium + 1 Minum Signature/Refresher per orang",
      menuNotes:
        "Pilihan Makan Berat: Nasi Bakar Tuna / Chicken Curry Rice / Spaghetti Creamy Beef. Pilihan Minum: Kaktus Creamy Latte / Lychee Tea / Yakult Matcha Bliss.",
      pricePerPerson: 70000,
    },
    {
      name: "Paket Lengkap (Meal + Snack + Drink)",
      description: "1 Makan Berat + 1 Snack + 1 Minum per orang",
      menuNotes:
        "Pilihan Makan Berat: Oriental Fried Rice / Sweet n' Spicy Rice Bowl. Pilihan Snack: French Fries / Mushroom Soup. Pilihan Minum: Kopi Susu Kaktus / White / Kaktus Milk Tea.",
      pricePerPerson: 88000,
    },
  ];

  for (const fp of fnbPackagesData) {
    await prisma.fnbPackage.upsert({
      where: { name: fp.name },
      update: {
        description: fp.description,
        menuNotes: fp.menuNotes,
        pricePerPerson: fp.pricePerPerson,
        isActive: true,
      },
      create: {
        ...fp,
        isActive: true,
      },
    });
  }

  // Tarif paket per ruangan [4 jam, 8 jam]. Sumber: "Informasi Paket Meeting" di brosur.
  // Medium = Saguaro + Parodia; Large = Saguaro + Parodia + Opuntia.
  const spaces = [
    {
      label: "Saguaro Room",
      rooms: ["saguaro"],
      venue: [200000, 400000],
      fnb: [350000, 650000],
      info: "Small Meeting Room, kapasitas normal 12 orang.",
    },
    {
      label: "Parodia Room",
      rooms: ["parodia"],
      venue: [200000, 400000],
      fnb: [350000, 650000],
      info: "Small Meeting Room, kapasitas normal 12 orang.",
    },
    {
      label: "Opuntia Room",
      rooms: ["opuntia"],
      venue: [200000, 400000],
      fnb: [350000, 650000],
      info: "Small Meeting Room, kapasitas normal 12 orang.",
    },
    {
      label: "Medium Meeting Room",
      rooms: ["saguaro", "parodia"],
      venue: [400000, 750000],
      fnb: [650000, 1250000],
      info: "Gabungan Saguaro + Parodia (40 m²). Setup: Boardroom 16, U-Shape 20, Reguler Kaktus 32, Theater 30, Class Room 17, Imperial 25.",
    },
    {
      label: "Large Meeting Room",
      rooms: ["saguaro", "parodia", "opuntia"],
      venue: [600000, 1050000],
      fnb: [900000, 1750000],
      info: "Gabungan Saguaro + Parodia + Opuntia (60 m²). Setup: Boardroom 24, U-Shape 36, Theater 50, Class Room 24, Imperial 37.",
    },
    {
      label: "Grand Kaktus Room (GKR)",
      rooms: ["gkr"],
      venue: [600000, 1050000],
      fnb: [900000, 1750000],
      info: "Ruang event multi guna, kapasitas 32 orang (meja) / 50 orang (kursi saja).",
    },
  ];
  const durations = [4, 8];

  // ---------------------------------------------------------------------------
  // 4a. CREATE ROOM CONFIGURATIONS (Dynamic Room Combinations)
  // ---------------------------------------------------------------------------
  const roomConfigsData = [
    {
      name: "Saguaro Room",
      rooms: ["saguaro"],
      capacity: 12,
      description: "Small Meeting Room, kapasitas 12 orang",
      images: roomImagesByCategory.saguaro,
    },
    {
      name: "Parodia Room",
      rooms: ["parodia"],
      capacity: 12,
      description: "Small Meeting Room, kapasitas 12 orang",
      images: roomImagesByCategory.parodia,
    },
    {
      name: "Opuntia Room",
      rooms: ["opuntia"],
      capacity: 12,
      description: "Small Meeting Room, kapasitas 12 orang",
      images: roomImagesByCategory.opuntia,
    },
    {
      name: "Medium Meeting Room",
      rooms: ["saguaro", "parodia"],
      capacity: 24,
      description: "Gabungan Saguaro + Parodia (40 m²)",
      images: roomImagesByCategory.medium,
    },
    {
      name: "Large Meeting Room",
      rooms: ["saguaro", "parodia", "opuntia"],
      capacity: 36,
      description: "Gabungan Saguaro + Parodia + Opuntia (60 m²)",
      images: roomImagesByCategory.large,
    },
    {
      name: "Grand Kaktus Room",
      rooms: ["gkr"],
      capacity: 32,
      description: "Ruang event multi guna, kapasitas 32 orang",
      images: roomImagesByCategory.gkr,
    },
  ];

  // Ambil referensi ruangan (dipakai konfigurasi ruangan dan seed berikutnya)
  const roomBySlug = new Map(
    (await prisma.room.findMany()).map((r) => [r.slug, r] as const),
  );

  // Migrasi nama konfigurasi lama ("* Configuration") agar re-seed tidak menduplikasi ruangan
  const legacyConfigRenames: [string, string][] = [
    ["Medium Meeting Configuration", "Medium Meeting Room"],
    ["Large Meeting Configuration", "Large Meeting Room"],
    ["Grand Kaktus Room Configuration", "Grand Kaktus Room"],
  ];
  for (const [oldName, newName] of legacyConfigRenames) {
    const [legacy, target] = await Promise.all([
      prisma.roomConfiguration.findUnique({
        where: { name: oldName },
        select: { id: true },
      }),
      prisma.roomConfiguration.findUnique({
        where: { name: newName },
        select: { id: true },
      }),
    ]);
    if (legacy && !target) {
      await prisma.roomConfiguration.update({
        where: { id: legacy.id },
        data: { name: newName },
      });
    } else if (legacy && target) {
      await prisma.roomConfiguration.update({
        where: { id: legacy.id },
        data: { isActive: false },
      });
    }
  }

  const configByName = new Map<string, { id: string }>();
  for (const cfg of roomConfigsData) {
    const roomIds = cfg.rooms.map((slug) => roomBySlug.get(slug)!.id);
    const primaryImage = cfg.images[0] ?? null;
    const config = await prisma.roomConfiguration.upsert({
      where: { name: cfg.name },
      update: {
        totalCapacity: cfg.capacity,
        description: cfg.description,
        imageUrl: primaryImage,
        images: cfg.images,
        isActive: true,
      },
      create: {
        name: cfg.name,
        totalCapacity: cfg.capacity,
        description: cfg.description,
        imageUrl: primaryImage,
        images: cfg.images,
        isActive: true,
        items: {
          create: roomIds.map((roomId) => ({ roomId })),
        },
      },
    });
    configByName.set(cfg.name, config);
  }
  console.log(`🏗️  Seeded ${roomConfigsData.length} room configurations`);

  // Map space labels to config names
  const spaceToConfig = new Map<string, string>([
    ["Saguaro Room", "Saguaro Room"],
    ["Parodia Room", "Parodia Room"],
    ["Opuntia Room", "Opuntia Room"],
    ["Medium Meeting Room", "Medium Meeting Room"],
    ["Large Meeting Room", "Large Meeting Room"],
    ["Grand Kaktus Room (GKR)", "Grand Kaktus Room"],
  ]);

  const packagesData: {
    name: string;
    type: PackageType;
    price: number;
    durationHours: number;
    serviceChargePercent: number;
    description: string;
    rooms: string[];
    configName?: string;
  }[] = [];

  for (const sp of spaces) {
    const configName = spaceToConfig.get(sp.label);
    durations.forEach((hours, i) => {
      packagesData.push({
        name: `${sp.label} - Venue Only ${hours} Jam`,
        type: PackageType.VENUE_ONLY,
        price: sp.venue[i],
        durationHours: hours,
        serviceChargePercent: 0,
        description:
          `${sp.info} Hanya sewa ruangan (tanpa wajib beli F&B), boleh membawa konsumsi dari luar ` +
          `(bukan coffeeshop lain). Bonus: free voucher 10% (sejumlah audience), free mineral/infused water (opsi), free candies.`,
        rooms: sp.rooms,
        configName,
      });
      packagesData.push({
        name: `${sp.label} - F&B Inclusive ${hours} Jam`,
        type: PackageType.FNB_INCLUSIVE,
        price: sp.fnb[i],
        durationHours: hours,
        serviceChargePercent: 0,
        description:
          `${sp.info} Tanpa biaya sewa ruangan, cukup minimal belanja F&B Rp ${sp.fnb[i].toLocaleString("id-ID")}. ` +
          `Order via kasir (minuman self pick up, makanan diantar ke ruangan). Tidak boleh membawa F&B dari luar. Free candies. ` +
          `Order F&B via WA dan minta pengantaran: minimal +5% service.`,
        rooms: sp.rooms,
        configName,
      });
      packagesData.push({
        name: `${sp.label} - Meeting+ ${hours} Jam`,
        type: PackageType.MEETING_PLUS,
        price: sp.fnb[i],
        durationHours: hours,
        serviceChargePercent: 10,
        description:
          `${sp.info} Layanan full service (pencatatan pesanan, pengantaran F&B, layanan tambahan selama meeting). ` +
          `Minimal belanja F&B Rp ${sp.fnb[i].toLocaleString("id-ID")} + service 10%, tanpa biaya sewa ruangan. ` +
          `Free mineral/infused water (opsi) dan free candies. Tidak boleh membawa F&B dari luar.`,
        rooms: sp.rooms,
        configName,
      });
    });
  }

  for (const p of packagesData) {
    const { rooms: roomSlugs, configName, ...data } = p;
    const configId = configName ? configByName.get(configName)?.id : undefined;
    await prisma.package.upsert({
      where: { name: p.name },
      update: {
        ...data,
        isActive: true,
        roomConfigurationId: configId,
        rooms: { set: roomSlugs.map((slug) => ({ slug })) },
      },
      create: {
        ...data,
        isActive: true,
        roomConfigurationId: configId,
        rooms: { connect: roomSlugs.map((slug) => ({ slug })) },
      },
    });
  }
  console.log(
    `📦 Seeded ${addonsData.length} add-on and ${packagesData.length} meeting packages`,
  );

  // ---------------------------------------------------------------------------
  // 5. SEED VOUCHER TIERS
  // (Tidak ada di data Kaktus yang dikirim; konfigurasi loyalty bawaan tim)
  // ---------------------------------------------------------------------------
  const voucherTiers = [
    {
      id: "tier-free-latte",
      name: "Free Kaktus Creamy Latte",
      value: 29000,
      pointCost: 1000,
    },
    {
      id: "tier-voucher-25k",
      name: "Voucher Diskon Rp 25.000",
      value: 25000,
      pointCost: 2000,
    },
    {
      id: "tier-voucher-50k",
      name: "Voucher Diskon Rp 50.000",
      value: 50000,
      pointCost: 4000,
    },
    {
      id: "tier-voucher-100k",
      name: "Voucher Diskon Rp 100.000",
      value: 100000,
      pointCost: 7500,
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
  // Tier lama yang sudah tidak dipakai (Free V60 tidak ada di menu Kaktus)
  await prisma.voucherTier.updateMany({
    where: { id: "tier-free-v60" },
    data: { isActive: false },
  });

  // ---------------------------------------------------------------------------
  // 6. SEED MENU (Sumber: foto menu Kaktus Coffee Place; harga dalam rupiah, "42K" = 42000)
  // Minuman Flavoured Latte punya dua ukuran harga di menu -> dibuat dua baris (Reguler / Large).
  // ---------------------------------------------------------------------------
  type MenuSeed = {
    name: string;
    category: string;
    price: number;
    description?: string;
  };
  const k = (n: number) => n * 1000;

  const menuItems: MenuSeed[] = [
    // STARTER
    {
      name: "Mushroom Soup",
      category: "STARTER",
      price: k(25),
      description:
        "Creamy soup with sliced mushroom. A great soup before having main course.",
    },
    {
      name: "Kaktus Summer Salad (Tuna)",
      category: "STARTER",
      price: k(38),
      description:
        "Lettuce, tomato-cherry, carrot, coleslaw, onion and eggs with tuna topping.",
    },
    {
      name: "Kaktus Summer Salad (Chicken)",
      category: "STARTER",
      price: k(36),
      description:
        "Lettuce, tomato-cherry, carrot, coleslaw, onion and eggs with chicken topping.",
    },

    // APPETIZER
    {
      name: "Banana Crisp Delight",
      category: "APPETIZER",
      price: k(26),
      description:
        "Ripe bananas with a crispy crust, paired with chocolate sauce and sprinkled with grated cheese.",
    },
    {
      name: "Chicken Wings",
      category: "APPETIZER",
      price: k(35),
      description: "Deep-fried chicken wings and special mayo dipping sauce.",
    },
    {
      name: "Rolled Choco French Toast",
      category: "APPETIZER",
      price: k(27),
      description:
        "4 pieces of toasted bread with palm sugar topped with chocolate sauce and vanilla ice cream.",
    },
    {
      name: "Gohyong",
      category: "APPETIZER",
      price: k(28),
      description:
        "Aromatic minced chicken seasoned with spice, wrapped in a crunchy spring roll skin.",
    },
    {
      name: "Gyoza",
      category: "APPETIZER",
      price: k(34),
      description:
        "Minced chicken wrapped in dumplings, dipped in our signature sauce. (Best seller)",
    },
    {
      name: "Mix Dimsum",
      category: "APPETIZER",
      price: k(29),
      description: "Bite-sized dumplings filled with finely minced chicken.",
    },
    {
      name: "Mozzarella Stick",
      category: "APPETIZER",
      price: k(28),
      description: "Melted mozzarella cheese coated in a crunchy breadcrumb.",
    },
    {
      name: "French Fries",
      category: "APPETIZER",
      price: k(25),
      description:
        "Crispy, deep-fried golden potato strips with special seasoning.",
    },
    {
      name: "Snack Platter",
      category: "APPETIZER",
      price: k(42),
      description:
        "Assortment of bite-sized delights (French fries, sausages, and mozzarella sticks). (Best seller)",
    },

    // MAIN COURSE
    {
      name: "Spaghetti Creamy Beef",
      category: "MAIN_COURSE",
      price: k(42),
      description:
        "Spaghetti cooked with a special creamy sauce (Carbonara), topped with smoked beef.",
    },
    {
      name: "Nasi Bakar Tuna",
      category: "MAIN_COURSE",
      price: k(41),
      description:
        "Baked rice filled with seasoned tuna fish, wrapped in banana leaf.",
    },
    {
      name: "Ayam Suwir Sambal Matah",
      category: "MAIN_COURSE",
      price: k(35),
      description:
        "Shredded chicken rice with our special sambal matah. (Best seller)",
    },
    {
      name: "Ayam Mentega",
      category: "MAIN_COURSE",
      price: k(35),
      description:
        "Pan-fried chicken leg with margarine and soybean sauce, served with steamed rice.",
    },
    {
      name: "Oriental Fried Rice",
      category: "MAIN_COURSE",
      price: k(38),
      description:
        "Kaktus fried rice with shrimp, fish meatballs, sliced chili, and pickles.",
    },
    {
      name: "Beef Curry Fried Rice",
      category: "MAIN_COURSE",
      price: k(42),
      description:
        "Kaktus fried rice with sliced beef in curry sauce and pickles.",
    },
    {
      name: "Chicken Curry Rice",
      category: "MAIN_COURSE",
      price: k(42),
      description:
        "Deep-fried breaded chicken rice with our signature Japanese curry sauce.",
    },

    // RAMEN SERIES
    {
      name: "Beef Miso Ramen",
      category: "RAMEN",
      price: k(43),
      description:
        "Sliced beef, egg, narutomaki, mushroom, nori, and spicy miso ramen.",
    },
    {
      name: "Chicken Shio Ramen",
      category: "RAMEN",
      price: k(34),
      description:
        "Salt-flavored ramen with a clear chicken broth base, topped with sliced chicken.",
    },
    {
      name: "Chicken Katsu Miso Ramen",
      category: "RAMEN",
      price: k(39),
      description:
        "Chicken katsu, egg, narutomaki, mushroom, nori, spicy miso ramen.",
    },
    {
      name: "Mushroom Shio Ramen",
      category: "RAMEN",
      price: k(30),
      description:
        "Salt-flavored ramen with a clear chicken broth base, topped with narutomaki and pokchoy.",
    },
    {
      name: "Ginza Beef Creamy Ramen",
      category: "RAMEN",
      price: k(43),
      description:
        "Authentic Korean ramen served with fresh sliced beef. (Best seller)",
    },
    {
      name: "Ginza Chicken Creamy Ramen",
      category: "RAMEN",
      price: k(39),
      description:
        "Authentic Korean ramen served with fresh sliced chicken. (Best seller)",
    },

    // RICE BOWL
    {
      name: "Sweet n' Spicy",
      category: "RICE_BOWL",
      price: k(39),
      description:
        "Black pepper-marinated chicken, coleslaw salad, scrambled eggs, and rice.",
    },
    {
      name: "Chicken Teriyaki",
      category: "RICE_BOWL",
      price: k(37),
      description:
        "Teriyaki-marinated chicken, coleslaw salad, scrambled eggs, and rice.",
    },
    {
      name: "Original Gyudon",
      category: "RICE_BOWL",
      price: k(43),
      description: "Sliced selected beef, Japanese sauce, and rice.",
    },
    {
      name: "Mercon Gyudon",
      category: "RICE_BOWL",
      price: k(46),
      description: 'Sliced selected beef marinated with "Mercon Sauce".',
    },

    // EXTRAS
    { name: "Sunny Side Up (Egg)", category: "EXTRAS", price: k(10) },
    { name: "Rice", category: "EXTRAS", price: k(8) },
    { name: "Mayonaise Sauce", category: "EXTRAS", price: k(5) },
    { name: "Sambal Matah", category: "EXTRAS", price: k(7) },

    // CLASSIC (opsi Full Arabica +4K)
    {
      name: "Espresso",
      category: "CLASSIC",
      price: k(16),
      description: "Full Arabica option +Rp 4.000.",
    },
    {
      name: "Black",
      category: "CLASSIC",
      price: k(23),
      description: "Full Arabica option +Rp 4.000.",
    },
    {
      name: "White",
      category: "CLASSIC",
      price: k(25),
      description: "Full Arabica option +Rp 4.000.",
    },
    {
      name: "Mocha",
      category: "CLASSIC",
      price: k(28),
      description: "Full Arabica option +Rp 4.000.",
    },

    // SIGNATURE
    { name: "Kaktus Creamy Latte", category: "SIGNATURE", price: k(29) },

    // NON COFFEE
    { name: "Charcoal Latte", category: "NON_COFFEE", price: k(32) },
    { name: "Matcha Latte", category: "NON_COFFEE", price: k(26) },
    { name: "Red Velvet Latte", category: "NON_COFFEE", price: k(28) },
    { name: "Chocolate Dark", category: "NON_COFFEE", price: k(26) },
    { name: "Chocolate Berry", category: "NON_COFFEE", price: k(28) },
    { name: "Chocolate Banana", category: "NON_COFFEE", price: k(28) },
    { name: "Chocolate Hazelnut", category: "NON_COFFEE", price: k(28) },
    { name: "Chocolate Mint", category: "NON_COFFEE", price: k(28) },
    { name: "Chocolate Pistacio", category: "NON_COFFEE", price: k(28) },

    // REFRESHER
    { name: "Yakult Matcha Bliss", category: "REFRESHER", price: k(29) },
    { name: "Sahara Breezy", category: "REFRESHER", price: k(26) },
    { name: "Oasis Coco", category: "REFRESHER", price: k(26) },
    { name: "Lychee Tea", category: "REFRESHER", price: k(29) },
    { name: "Berry Frizz", category: "REFRESHER", price: k(25) },
    { name: "Peach Mojito", category: "REFRESHER", price: k(25) },
    { name: "Black Flavored (Coffee)", category: "REFRESHER", price: k(29) },

    // TEA BASED
    { name: "Earl Grey", category: "TEA_BASED", price: k(21) },
    { name: "Camomile", category: "TEA_BASED", price: k(21) },
    { name: "English Breakfast", category: "TEA_BASED", price: k(21) },
    { name: "Thai Tea", category: "TEA_BASED", price: k(24) },
    { name: "Lemon Tea", category: "TEA_BASED", price: k(23) },
    { name: "Kaktus Milk Tea", category: "TEA_BASED", price: k(25) },
    { name: "Chamomile Honey Tea", category: "TEA_BASED", price: k(25) },
  ];

  // FLAVOURED LATTE: [nama, harga ukuran 1 (Reguler), harga ukuran 2 (Large) atau null]
  const flavouredLatte: [string, number, number | null][] = [
    ["Kopi Susu Kaktus", 25, null],
    ["Opuntia", 27, 32],
    ["Spezia", 32, null],
    ["Caramel Macchiato", 31, 36],
    ["Creamy Caramel Macchiato", 36, null],
    ["Banana Caramel Latte", 31, null],
    ["Toffee Nut Macchiato", 33, null],
    ["Peppermint Mocha", 33, null],
    ["Vanilla Latte", 27, 32],
    ["Caramel Latte", 27, 32],
    ["Salted Caramel Latte", 29, 34],
    ["French Latte", 31, 36],
    ["Pandan Latte", 27, 32],
    ["Hazelnut Latte", 28, 33],
    ["Butterscotch Latte", 28, 33],
    ["Pistachio Latte", 28, 33],
  ];
  for (const [name, regular, large] of flavouredLatte) {
    if (large === null) {
      menuItems.push({ name, category: "FLAVOURED_LATTE", price: k(regular) });
    } else {
      menuItems.push({
        name: `${name} (Reguler)`,
        category: "FLAVOURED_LATTE",
        price: k(regular),
      });
      menuItems.push({
        name: `${name} (Large)`,
        category: "FLAVOURED_LATTE",
        price: k(large),
      });
    }
  }

  for (const m of menuItems) {
    const data = {
      name: m.name,
      category: m.category,
      price: m.price,
      description: m.description ?? null,
      imageUrl: null,
      isAvailable: true,
    };
    const existing = await prisma.menuItem.findFirst({
      where: { name: m.name },
    });
    if (existing) {
      await prisma.menuItem.update({ where: { id: existing.id }, data });
    } else {
      await prisma.menuItem.create({ data });
    }
  }
  // Nonaktifkan menu lama yang tidak ada di menu resmi Kaktus
  await prisma.menuItem.updateMany({
    where: { name: { notIn: menuItems.map((m) => m.name) } },
    data: { isAvailable: false },
  });
  console.log(`☕ Seeded ${menuItems.length} menu items`);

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

  const oldSaleIds = (
    await prisma.sale.findMany({
      where: { receiptNumber: { startsWith: "DEMO-" } },
      select: { id: true },
    })
  ).map((x) => x.id);
  // Rekomendasi harus dihapus sebelum redemption karena memegang FK redemptionId
  await prisma.voucherRecommendation.deleteMany({
    where: { id: { startsWith: "demo-rec-" } },
  });

  await prisma.monitoringReport.deleteMany({
    where: { notes: { startsWith: "[DEMO]" } },
  });
  await prisma.workerShift.deleteMany({
    where: { notes: { startsWith: "[DEMO]" } },
  });
  await prisma.workerPerformanceSnapshot.deleteMany({});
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
        { saleId: { in: oldSaleIds } },
        { id: { startsWith: "demo-pl-" } },
      ],
    },
  });
  // SaleItem ikut terhapus (onDelete: Cascade)
  await prisma.sale.deleteMany({ where: { id: { in: oldSaleIds } } });
  await prisma.booking.deleteMany({ where: { id: { in: oldBookingIds } } });
  await prisma.voucherRedemption.deleteMany({
    where: { id: { in: oldRedemptionIds } },
  });

  // 7b. Ambil referensi master data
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
    tv: addonsData[1].name,
    sound: addonsData[2].name,
    whiteboard: addonsData[3].name,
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
      tierId: "tier-free-latte",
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

  // 7d. Booking demo (memakai paket & tarif resmi Kaktus)
  // PENTING: booking aktif (HOLD/CONFIRMED/COMPLETED) pada ruangan yang sama TIDAK boleh bentrok
  // jamnya (ditolak exclusion constraint di database). Medium/Large membuat BookingRoom untuk tiap
  // ruangan fisik penyusunnya. EXPIRED/CANCELLED tidak aktif.
  type BookingSeed = {
    code: string;
    memberIdx: number | null; // null = tamu tanpa akun
    guest?: { name: string; phone: string; email?: string };
    space: string; // label ruangan/paket, mis. "Saguaro Room"
    type?: PackageType; // default VENUE_ONLY
    hours: 4 | 8;
    dayOffset: number;
    startHour: number;
    status: BookingStatus;
    addons?: string[];
    voucherCode?: string;
    notes?: string;
  };

  const bookingSeeds: BookingSeed[] = [
    {
      code: "KKT-DEMO-001",
      memberIdx: 0,
      space: "Saguaro Room",
      hours: 4,
      dayOffset: -14,
      startHour: 9,
      status: BookingStatus.COMPLETED,
    },
    {
      code: "KKT-DEMO-002",
      memberIdx: 1,
      space: "Opuntia Room",
      hours: 4,
      dayOffset: -12,
      startHour: 13,
      status: BookingStatus.COMPLETED,
      addons: [ADDON.whiteboard],
    },
    {
      code: "KKT-DEMO-003",
      memberIdx: 2,
      space: "Medium Meeting Room",
      hours: 8,
      dayOffset: -10,
      startHour: 9,
      status: BookingStatus.COMPLETED,
      addons: [ADDON.tv],
    },
    {
      code: "KKT-DEMO-004",
      memberIdx: 1,
      space: "Parodia Room",
      hours: 4,
      dayOffset: -9,
      startHour: 13,
      status: BookingStatus.COMPLETED,
      voucherCode: "VCR-DEMO-0001",
    },
    {
      code: "KKT-DEMO-005",
      memberIdx: 3,
      space: "Grand Kaktus Room (GKR)",
      hours: 8,
      dayOffset: -7,
      startHour: 9,
      status: BookingStatus.COMPLETED,
      addons: [ADDON.projector, ADDON.sound],
    },
    {
      code: "KKT-DEMO-006",
      memberIdx: 4,
      space: "Large Meeting Room",
      hours: 4,
      dayOffset: -5,
      startHour: 10,
      status: BookingStatus.COMPLETED,
      addons: [ADDON.projector, ADDON.sound],
    },
    {
      code: "KKT-DEMO-007",
      memberIdx: null,
      guest: {
        name: "Tamu Walk-in (Komunitas Dummy)",
        phone: "081300000001",
        email: "walkin@example.com",
      },
      space: "Grand Kaktus Room (GKR)",
      hours: 4,
      dayOffset: -4,
      startHour: 13,
      status: BookingStatus.COMPLETED,
      notes: "Booking tamu tanpa akun, dibuat oleh kasir.",
    },
    {
      code: "KKT-DEMO-008",
      memberIdx: 5,
      space: "Saguaro Room",
      hours: 4,
      dayOffset: -3,
      startHour: 13,
      status: BookingStatus.CANCELLED,
      notes: "Dibatalkan pelanggan, dana dikembalikan.",
    },
    {
      code: "KKT-DEMO-009",
      memberIdx: 6,
      space: "Opuntia Room",
      hours: 4,
      dayOffset: -2,
      startHour: 9,
      status: BookingStatus.EXPIRED,
      notes: "Pembayaran tidak masuk, slot dilepas otomatis.",
    },
    {
      code: "KKT-DEMO-010",
      memberIdx: 0,
      space: "Saguaro Room",
      hours: 4,
      dayOffset: 0,
      startHour: 13,
      status: BookingStatus.CONFIRMED,
    },
    {
      code: "KKT-DEMO-011",
      memberIdx: 7,
      space: "Grand Kaktus Room (GKR)",
      hours: 4,
      dayOffset: 1,
      startHour: 9,
      status: BookingStatus.CONFIRMED,
      addons: [ADDON.sound],
    },
    {
      code: "KKT-DEMO-012",
      memberIdx: 8,
      space: "Medium Meeting Room",
      hours: 4,
      dayOffset: 2,
      startHour: 13,
      status: BookingStatus.HOLD,
    },
    {
      code: "KKT-DEMO-013",
      memberIdx: 2,
      space: "Large Meeting Room",
      hours: 8,
      dayOffset: 3,
      startHour: 9,
      status: BookingStatus.CONFIRMED,
      voucherCode: "VCR-DEMO-0002",
      addons: [ADDON.projector, ADDON.whiteboard],
    },
    {
      code: "KKT-DEMO-014",
      memberIdx: 9,
      space: "Saguaro Room",
      type: PackageType.FNB_INCLUSIVE,
      hours: 4,
      dayOffset: 5,
      startHour: 9,
      status: BookingStatus.CONFIRMED,
    },
    {
      code: "KKT-DEMO-015",
      memberIdx: 10,
      space: "Opuntia Room",
      type: PackageType.MEETING_PLUS,
      hours: 4,
      dayOffset: 6,
      startHour: 13,
      status: BookingStatus.CONFIRMED,
    },
  ];

  const typeLabel: Record<PackageType, string> = {
    [PackageType.VENUE_ONLY]: "Venue Only",
    [PackageType.FNB_INCLUSIVE]: "F&B Inclusive",
    [PackageType.MEETING_PLUS]: "Meeting+",
  };
  const spaceByLabel = new Map(spaces.map((s) => [s.label, s] as const));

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

    const pkgType = b.type ?? PackageType.VENUE_ONLY;
    const pkgName = `${b.space} - ${typeLabel[pkgType]} ${b.hours} Jam`;
    const pkg = must(packageByName.get(pkgName), `package ${pkgName}`);
    const space = must(spaceByLabel.get(b.space), `space ${b.space}`);
    const roomRows = space.rooms.map((slug) =>
      must(roomBySlug.get(slug), `room ${slug}`),
    );
    const addonRows = (b.addons ?? []).map((name) =>
      must(addonByName.get(name), `addon ${name}`),
    );
    const redemption = b.voucherCode
      ? must(redemptionByCode.get(b.voucherCode), `redemption ${b.voucherCode}`)
      : null;

    const startsAt = wib(b.dayOffset, b.startHour);
    const endsAt = wib(b.dayOffset, b.startHour + pkg.durationHours);

    // Venue Only = bayar sewa ruangan. F&B Inclusive / Meeting+ = tanpa biaya sewa (minimal belanja F&B dibayar di kasir).
    const isVenueOnly = pkg.type === PackageType.VENUE_ONLY;
    const roomSubtotal = isVenueOnly ? pkg.price : 0;
    const addonSubtotal = addonRows.reduce((sum, a) => sum + a.price, 0);
    const discount = isVenueOnly ? (redemption?.value ?? 0) : 0;
    const total = Math.max(0, roomSubtotal + addonSubtotal - discount);
    const hasPayment = total > 0;

    const noteParts: string[] = [];
    if (b.notes) noteParts.push(b.notes);
    if (!isVenueOnly) {
      const service =
        pkg.serviceChargePercent > 0
          ? ` + service ${pkg.serviceChargePercent}%`
          : "";
      noteParts.push(
        `Tanpa biaya sewa ruangan. Minimal belanja F&B Rp ${pkg.price.toLocaleString("id-ID")}${service}, dibayar di kasir.`,
      );
    }
    const bookingNotes = noteParts.length > 0 ? noteParts.join(" ") : null;

    const isHold = b.status === BookingStatus.HOLD;
    const isActive =
      b.status === BookingStatus.HOLD ||
      b.status === BookingStatus.CONFIRMED ||
      b.status === BookingStatus.COMPLETED;
    const wasConfirmed =
      b.status === BookingStatus.CONFIRMED ||
      b.status === BookingStatus.COMPLETED ||
      b.status === BookingStatus.CANCELLED;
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
    ];
    if (hasPayment) {
      events.push({
        type: BookingEventType.PAYMENT_REQUESTED,
        note: "Invoice dikirim via WhatsApp",
        actorId: null,
        createdAt: addMinutes(createdAt, 2),
      });
    }
    if (b.status === BookingStatus.EXPIRED) {
      events.push({
        type: BookingEventType.EXPIRED,
        note: "Masa hold habis, slot dilepas otomatis",
        actorId: null,
        createdAt: addMinutes(createdAt, 45),
      });
    } else if (wasConfirmed) {
      if (hasPayment) {
        events.push({
          type: BookingEventType.PAYMENT_CONFIRMED,
          note: "Transfer diverifikasi kasir",
          actorId: admin.id,
          createdAt: addMinutes(createdAt, 30),
        });
      }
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
    if (bookingNotes) {
      events.push({
        type: BookingEventType.NOTE,
        note: bookingNotes,
        actorId: admin.id,
        createdAt: addMinutes(createdAt, 5),
      });
    }

    // Status pembayaran (hanya untuk booking yang punya tagihan)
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

    // Poin dari booking selesai (Rp 1.000 = 1 poin, dari total setelah diskon), hanya untuk member
    const earnedPoints = earnPoints(total);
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
        packageId: pkg.id,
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
        waTemplate: `Halo Kaktus, saya ${guestName}. Mohon konfirmasi booking ${b.code} (${pkg.name}).`,
        notes: bookingNotes,
        confirmedById: wasConfirmed ? admin.id : null,
        createdAt,
        rooms: {
          create: roomRows.map((room) => ({
            roomId: room.id,
            hourlyRate: room.hourlyRate,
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
        payments: hasPayment
          ? {
              create: {
                invoiceNumber: `INV-${yyyymm}-9${String(i + 1).padStart(3, "0")}`, // 9xxx = khusus data demo
                amount: total,
                method: "WHATSAPP_TRANSFER",
                status: paymentStatus,
                paidAt: hasPaid ? addMinutes(createdAt, 30) : null,
                confirmedById: hasPaid ? admin.id : null,
                createdAt,
              },
            }
          : undefined,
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
      comment:
        "Saguaro Room nyaman dan TV-nya jernih untuk presentasi. Pasti booking lagi!",
      menuName: "Kaktus Creamy Latte",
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
      comment:
        "Medium Meeting Room full-day pas banget untuk workshop tim kami.",
      menuName: "Chicken Curry Rice",
      isPublished: true,
    },
    {
      bookingCode: "KKT-DEMO-004",
      memberIdx: 1,
      rating: 5,
      comment: "Ruangannya cozy, cocok untuk coaching session kecil.",
      menuName: "Gyoza",
      isPublished: true,
    },
    {
      bookingCode: "KKT-DEMO-005",
      memberIdx: 3,
      rating: 4,
      comment: "GKR luas dan lancar sampai sore, staf ramah.",
      menuName: "Snack Platter",
      isPublished: true,
    },
    {
      bookingCode: "KKT-DEMO-006",
      memberIdx: 4,
      rating: 3,
      comment: "Overall oke, tapi sound system sempat berdengung di awal sesi.",
      menuName: null,
      isPublished: false,
    },
    // Review menu tanpa booking
    {
      bookingCode: null,
      memberIdx: 7,
      rating: 5,
      comment: "Kopi Susu Kaktus-nya mantap, manisnya pas.",
      menuName: "Kopi Susu Kaktus",
      isPublished: true,
    },
    {
      bookingCode: null,
      memberIdx: 8,
      rating: 4,
      comment: "Peach Mojito segar, cocok untuk siang hari.",
      menuName: "Peach Mojito",
      isPublished: true,
    },
    {
      bookingCode: null,
      memberIdx: 10,
      rating: 5,
      comment: "Ginza Beef Creamy Ramen porsinya pas dan gurih.",
      menuName: "Ginza Beef Creamy Ramen",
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
  const dummyReviewSeeds = [
    [
      "menu",
      "Kopi Susu Kaktus",
      5,
      "Kopinya lembut, manisnya pas, dan cocok diminum kapan saja.",
    ],
    [
      "menu",
      "Matcha Latte",
      4,
      "Matchanya terasa, tidak terlalu manis. Akan pesan lagi.",
    ],
    [
      "menu",
      "Gyoza",
      3,
      "Rasanya enak, hanya menunggu sedikit lebih lama saat ramai.",
    ],
    [
      "menu",
      "Peach Mojito",
      5,
      "Segar dan pas untuk menemani siang yang panas.",
    ],
    [
      "menu",
      "Chicken Curry Rice",
      4,
      "Porsinya mengenyangkan dan bumbunya terasa.",
    ],
    [
      "menu",
      "Espresso",
      3,
      "Kopi cukup kuat, suasana tempatnya nyaman untuk santai.",
    ],
    [
      "ruangan",
      "Saguaro Room",
      5,
      "Ruangan nyaman, layar presentasi membantu diskusi tim.",
    ],
    [
      "ruangan",
      "Parodia Room",
      4,
      "Ruangannya rapi dan suasananya mendukung untuk kerja.",
    ],
    [
      "ruangan",
      "Opuntia Room",
      3,
      "Cukup nyaman untuk rapat kecil, suara dari luar kadang terdengar.",
    ],
    [
      "ruangan",
      "GKR",
      5,
      "Tempat luas untuk diskusi bersama dan stafnya ramah.",
    ],
    [
      "ruangan",
      "Medium Meeting Room",
      4,
      "Fasilitas memadai dan proses reservasinya mudah.",
    ],
    [
      "ruangan",
      "Saguaro Room",
      5,
      "Cocok untuk brainstorming, tersedia colokan dan meja yang lega.",
    ],
  ] as const;

  for (const [category, menuName, rating, comment] of dummyReviewSeeds) {
    await prisma.review.create({
      data: {
        reviewerName: `DUMMY — ${category === "menu" ? "Pelanggan Menu" : "Pelanggan Ruangan"}`,
        category,
        menuName,
        rating,
        comment: `[DUMMY] ${comment}`,
        isPublished: true,
        createdAt: wib(-1, 12),
      },
    });
  }
  console.log(
    `⭐ Seeded ${reviewSeeds.length} demo reviews and ${dummyReviewSeeds.length} dummy reviews`,
  );

  // 7f. Shift worker demo
  const shiftPlan = [
    {
      dayOffset: -2,
      worker: 0,
      room: "saguaro",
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
      room: "parodia",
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
      room: "opuntia",
      name: "Shift 1",
      start: 8,
      end: 15,
    },
    {
      dayOffset: 0,
      worker: 1,
      room: "main-building",
      name: "Shift 2",
      start: 15,
      end: 22,
    },
    {
      dayOffset: 1,
      worker: 2,
      room: "saguaro",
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
      room: "saguaro",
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
      aiStatus: CleanlinessStatus.CLEAN,
      aiProbMessy: 0.04,
      aiModelName: "kaktus_efficientnetv2b0",
      verified: true,
      adminNotes: "Sudah dicek, aman.",
    },
    {
      worker: 1,
      shift: 1,
      room: "gkr",
      createdAt: wib(-2, 20),
      cleanlinessStatus: "perlu_dibersihkan",
      furnitureStatus: "rapi",
      outletsStatus: "rusak",
      acStatus: "tidak_dingin",
      plantsStatus: "segar",
      isCompliant: false,
      validationStatus: ValidationStatus.VALID,
      validationScore: 0.88,
      validationReason: "Foto valid, ditemukan temuan teknis",
      notes: "[DEMO] Dua colokan di meja barat mati, AC kurang dingin.",
      aiStatus: CleanlinessStatus.MERAGUKAN,
      aiProbMessy: 0.47,
      aiModelName: "kaktus_efficientnetv2b0",
      verified: false,
      adminNotes: null,
    },
    {
      worker: 2,
      shift: 2,
      room: "parodia",
      createdAt: wib(-1, 13),
      cleanlinessStatus: "bersih",
      furnitureStatus: "rapi",
      outletsStatus: "normal",
      acStatus: "dingin",
      plantsStatus: "perlu_perawatan",
      isCompliant: false,
      validationStatus: ValidationStatus.VALID,
      validationScore: 0.91,
      validationReason: "Foto valid",
      notes: "[DEMO] Tanaman di sudut jendela mulai layu, perlu disiram.",
      aiStatus: CleanlinessStatus.CLEAN,
      aiProbMessy: 0.09,
      aiModelName: "kaktus_efficientnetv2b0",
      verified: true,
      adminNotes: "Sudah dijadwalkan penyiraman.",
    },
    {
      worker: 3,
      shift: 3,
      room: "outdoor-blkg",
      createdAt: wib(-1, 18),
      cleanlinessStatus: "perlu_dibersihkan",
      furnitureStatus: "perlu_dirapikan",
      outletsStatus: "normal",
      acStatus: "dingin",
      plantsStatus: "segar",
      isCompliant: false,
      validationStatus: ValidationStatus.MERAGUKAN,
      validationScore: 0.52,
      validationReason: "Foto buram, area taman tidak terlihat jelas",
      notes: "[DEMO] Foto kurang jelas, meja belum dirapikan.",
      aiStatus: CleanlinessStatus.MESSY,
      aiProbMessy: 0.83,
      aiModelName: "kaktus_efficientnetv2b0",
      verified: false,
      adminNotes: null,
    },
    {
      worker: 3,
      shift: null,
      room: "saguaro",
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
      aiStatus: CleanlinessStatus.CLEAN,
      aiProbMessy: 0.12,
      aiModelName: "kaktus_efficientnetv2b0",
      verified: false,
      adminNotes: null,
    },
    {
      worker: 0,
      shift: null,
      room: "parodia",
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
      aiStatus: null, // contoh: tanpa foto / layanan CV error
      aiProbMessy: null,
      aiModelName: null,
      verified: false,
      adminNotes: null,
    },
    {
      worker: 2,
      shift: 2,
      room: "parodia",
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
      aiStatus: CleanlinessStatus.CLEAN,
      aiProbMessy: 0.07,
      aiModelName: "kaktus_efficientnetv2b0",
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
        // Hasil AI hanya ada bila foto dikirim ke /room-cleanliness/predict.
        // Jadi foto placeholder hanya dibuat untuk laporan yang punya aiStatus.
        photoUrl:
          r.aiStatus !== null
            ? `/demo/patrol/${r.room}-${r.aiStatus.toLowerCase()}.jpg`
            : null,
        notes: r.notes,
        aiStatus: r.aiStatus,
        aiProbMessy: r.aiProbMessy,
        aiModelName: r.aiModelName,
        verifiedById: r.verified ? admin.id : null,
        adminNotes: r.adminNotes,
        verifiedAt: r.verified ? addMinutes(r.createdAt, 90) : null,
        createdAt: r.createdAt,
      },
    });
  }
  console.log(
    `🧹 Seeded ${shifts.length} recent worker shifts and ${reportSeeds.length} recent patrol reports`,
  );

  // 7h. Data historis 3 bulan ke belakang (dayOffset -88 s.d. -4) untuk analitik multi-bulan
  const patrolRooms = [
    "saguaro",
    "parodia",
    "opuntia",
    "gkr",
    "main-building",
    "outdoor-blkg",
  ];
  let histShiftCount = 0;
  const histReportsData: Prisma.MonitoringReportCreateManyInput[] = [];

  for (let dayOffset = -88; dayOffset <= -4; dayOffset += 1) {
    const dayShiftTemplates = [
      {
        workerIdx: Math.abs(dayOffset) % workers.length,
        roomSlug: patrolRooms[Math.abs(dayOffset) % patrolRooms.length],
        shiftName: "Shift 1",
        startHour: 8,
        endHour: 15,
      },
      {
        workerIdx: (Math.abs(dayOffset) + 1) % workers.length,
        roomSlug: patrolRooms[(Math.abs(dayOffset) + 2) % patrolRooms.length],
        shiftName: "Shift 2",
        startHour: 15,
        endHour: 22,
      },
    ];

    for (const tpl of dayShiftTemplates) {
      const worker = must(workers[tpl.workerIdx], `worker ${tpl.workerIdx}`);
      const room = must(roomBySlug.get(tpl.roomSlug), `room ${tpl.roomSlug}`);
      const isExcused =
        Math.abs(dayOffset) % 29 === 0 && tpl.shiftName === "Shift 2";
      const shift = await prisma.workerShift.create({
        data: {
          workerId: worker.id,
          roomId: room.id,
          shiftName: tpl.shiftName,
          dayOfWeek: isoDow(dayOffset),
          startsAt: wib(dayOffset, tpl.startHour),
          endsAt: wib(dayOffset, tpl.endHour),
          notes: isExcused
            ? `[DEMO] Patroli ${room.name} (izin)`
            : `[DEMO] Patroli ${room.name}`,
        },
      });
      histShiftCount += 1;

      if (isExcused) continue;

      for (let h = tpl.startHour; h < tpl.endHour; h += 1) {
        const seedVal = Math.abs(dayOffset * 31 + h * 17 + tpl.workerIdx * 7);
        // ~15% slot terlewat untuk variasi grafik jam terlewat
        if (seedVal % 7 === 0) continue;

        let minuteOffset = 0;
        if (seedVal % 11 === 0)
          minuteOffset = 18; // late
        else if (seedVal % 13 === 0)
          minuteOffset = -15; // early
        else minuteOffset = (seedVal % 7) - 3; // on-time (-3..+3 menit)

        const createdAt = addMinutes(wib(dayOffset, h), minuteOffset);
        const isMessy = seedVal % 19 === 0;
        const isMeragukan = !isMessy && seedVal % 9 === 0;

        histReportsData.push({
          workerId: worker.id,
          shiftId: shift.id,
          roomId: room.id,
          cleanlinessStatus: isMessy ? "perlu_dibersihkan" : "bersih",
          furnitureStatus: isMessy ? "perlu_dirapikan" : "rapi",
          outletsStatus: "normal",
          acStatus: "dingin",
          plantsStatus: "segar",
          isCompliant: !isMessy,
          validationStatus: isMeragukan
            ? ValidationStatus.MERAGUKAN
            : ValidationStatus.VALID,
          validationScore: isMeragukan ? 0.58 : 0.94,
          validationReason: isMeragukan
            ? "Foto perlu tinjauan ulang"
            : "Foto sesuai area dan jam shift",
          photoUrl: isMessy
            ? `/demo/patrol/${tpl.roomSlug}-messy.jpg`
            : isMeragukan
              ? `/demo/patrol/${tpl.roomSlug}-meragukan.jpg`
              : `/demo/patrol/${tpl.roomSlug}-clean.jpg`,
          notes: `[DEMO] Patroli historis ${room.name}`,
          aiStatus: isMessy
            ? CleanlinessStatus.MESSY
            : isMeragukan
              ? CleanlinessStatus.MERAGUKAN
              : CleanlinessStatus.CLEAN,
          aiProbMessy: isMessy ? 0.81 : isMeragukan ? 0.48 : 0.06,
          aiModelName: "kaktus_efficientnetv2b0",
          verifiedById: admin.id,
          adminNotes: "Terverifikasi (data historis demo).",
          verifiedAt: addMinutes(createdAt, 60),
          createdAt,
        });
      }
    }
  }

  if (histReportsData.length > 0) {
    await prisma.monitoringReport.createMany({ data: histReportsData });
  }
  console.log(
    `📆 Seeded ${histShiftCount} historical shifts and ${histReportsData.length} historical patrol reports (~3 months)`,
  );

  // ---------------------------------------------------------------------------
  // 8. DATASET SEGMENTASI PELANGGAN (100% DUMMY, DETERMINISTIK)
  // 500 member + ribuan Sale/SaleItem untuk melatih model segmentasi perilaku beli.
  // Fitur = 12 kategori menu apa adanya (MenuItem.category). Tidak ada pengelompokan di DB;
  // encoding dilakukan manual oleh tim data.
  // Persona laten HANYA dipakai untuk membangkitkan data dan TIDAK disimpan di DB (mencegah kebocoran label).
  // Data sengaja "kotor": tamu tanpa akun, nama/telepon tamu tidak konsisten, outlier pesanan besar,
  // qty tidak wajar, harga lama, jam transaksi di luar jam wajar, penulisan metode bayar tidak seragam.
  // Idempotent: Sale demo dihapus lewat prefix receiptNumber "DEMO-" (lihat 7a); semua ID memakai prefix "demo-".
  // Generator memakai PRNG dengan seed tetap, jadi struktur datanya sama setiap seed dijalankan
  // (tanggal tetap relatif terhadap hari seed dijalankan).
  // ---------------------------------------------------------------------------
  const BULK_MEMBER_COUNT = 500;
  const HORIZON_DAYS = 180; // 6 bulan ke belakang

  const makeRng = (seed: number) => {
    let a = seed >>> 0;
    return () => {
      a = (a + 0x6d2b79f5) >>> 0;
      let t = a;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  };
  const rng = makeRng(20260101);
  const rint = (lo: number, hi: number) =>
    lo + Math.floor(rng() * (hi - lo + 1));
  const pick = <T>(arr: readonly T[]): T =>
    arr[Math.floor(rng() * arr.length)] as T;
  const pickWeighted = <T>(
    items: readonly T[],
    weights: readonly number[],
  ): T => {
    const sum = weights.reduce((a, b) => a + b, 0);
    let r = rng() * sum;
    for (let i = 0; i < items.length; i++) {
      r -= weights[i] ?? 0;
      if (r <= 0) return items[i] as T;
    }
    return items[items.length - 1] as T;
  };
  const chunk = <T>(arr: T[], size: number) => {
    const out: T[][] = [];
    for (let i = 0; i < arr.length; i += size) out.push(arr.slice(i, i + size));
    return out;
  };

  // 12 kategori menu asli (urutan bobot persona mengikuti urutan ini)
  const CATEGORIES = [
    "STARTER",
    "APPETIZER",
    "MAIN_COURSE",
    "RAMEN",
    "RICE_BOWL",
    "EXTRAS",
    "CLASSIC",
    "SIGNATURE",
    "NON_COFFEE",
    "REFRESHER",
    "TEA_BASED",
    "FLAVOURED_LATTE",
  ] as const;

  type Persona = {
    share: number;
    visits: readonly [number, number]; // jumlah kunjungan dalam 6 bulan
    items: readonly [number, number]; // jumlah baris item per kunjungan
    weights: readonly number[];
  };
  const PERSONAS: Persona[] = [
    // pecinta kopi: sering datang, belanja kecil
    {
      share: 0.24,
      visits: [4, 20],
      items: [1, 2],
      weights: [0.2, 0.5, 0.5, 0.2, 0.2, 0.1, 3, 2.5, 0.3, 0.3, 0.2, 3],
    },
    // pecinta non-kopi
    {
      share: 0.2,
      visits: [2, 12],
      items: [1, 3],
      weights: [0.3, 0.8, 0.6, 0.3, 0.4, 0.2, 0.2, 0.1, 3, 3, 3, 0.3],
    },
    // pemburu snack
    {
      share: 0.16,
      visits: [2, 10],
      items: [2, 4],
      weights: [1.5, 4, 0.5, 0.2, 0.3, 0.3, 1, 0.5, 0.5, 1.5, 0.5, 0.8],
    },
    // pecinta makanan berat: jarang datang, belanja besar
    {
      share: 0.22,
      visits: [1, 7],
      items: [2, 4],
      weights: [0.4, 0.4, 3, 3, 3, 1.5, 0.8, 0.4, 0.4, 0.6, 0.4, 0.4],
    },
    // campuran / sesekali
    {
      share: 0.18,
      visits: [1, 5],
      items: [1, 3],
      weights: [1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1],
    },
  ];

  const dbMenu = await prisma.menuItem.findMany({
    where: { isAvailable: true },
  });
  const menuByCategory = new Map<string, typeof dbMenu>();
  for (const m of dbMenu) {
    const list = menuByCategory.get(m.category) ?? [];
    list.push(m);
    menuByCategory.set(m.category, list);
  }
  for (const c of CATEGORIES) {
    if (!menuByCategory.get(c)?.length) {
      throw new Error(`Seed: menu untuk kategori ${c} tidak ditemukan`);
    }
  }

  type SaleLine = {
    menuItemId: string;
    itemName: string;
    quantity: number;
    unitPrice: number;
    subtotal: number;
  };
  type SaleSeed = {
    memberId: string | null;
    customerName: string | null;
    customerPhone: string | null;
    createdAt: Date;
    paymentMethod: string;
    createdById: string;
    lines: SaleLine[];
    total: number;
    fixedReceipt?: string;
  };

  const buildLines = (
    weights: readonly number[],
    itemRange: readonly [number, number],
    mode: "normal" | "outlier" | "weird",
    old: boolean,
  ): SaleLine[] => {
    const acc = new Map<string, SaleLine>();
    const nLines =
      mode === "outlier" ? rint(6, 12) : rint(itemRange[0], itemRange[1]);
    for (let k = 0; k < nLines; k++) {
      // 12% pilihan acak lintas kategori = noise supaya cluster tidak terlalu rapi
      const cat =
        rng() < 0.12 ? pick(CATEGORIES) : pickWeighted(CATEGORIES, weights);
      const item = pick(menuByCategory.get(cat) ?? []);
      let qty: number;
      if (mode === "outlier")
        qty = rint(2, 5); // traktiran / rombongan
      else if (mode === "weird" && k === 0)
        qty = rint(10, 20); // qty tidak wajar
      else {
        const r = rng();
        qty = r < 0.85 ? 1 : r < 0.98 ? 2 : 3;
      }
      // Penjualan lama: sebagian memakai harga sebelum kenaikan
      const unitPrice =
        old && rng() < 0.08 ? Math.max(5000, item.price - 2000) : item.price;
      const prev = acc.get(item.id);
      if (prev) {
        prev.quantity += qty;
        prev.subtotal = prev.quantity * prev.unitPrice;
      } else {
        acc.set(item.id, {
          menuItemId: item.id,
          itemName: item.name,
          quantity: qty,
          unitPrice,
          subtotal: qty * unitPrice,
        });
      }
    }
    return [...acc.values()];
  };

  const HOURS = [8, 9, 10, 11, 12, 13, 14, 15, 16, 17, 18, 19, 20, 21, 22];
  const HOUR_WEIGHTS = [1, 2, 3, 4, 5, 4, 3, 4, 5, 5, 4, 5, 5, 3, 1]; // jam sibuk: siang, sore, malam
  const saleTime = (dayOffset: number) => {
    const h = rng() < 0.007 ? rint(0, 5) : pickWeighted(HOURS, HOUR_WEIGHTS); // sebagian kecil jam janggal
    return addMinutes(wib(dayOffset, h), rint(0, 59));
  };
  const PAYMENTS = ["CASH", "QRIS", "DEBIT", "TRANSFER"];
  const PAYMENT_W = [0.35, 0.4, 0.18, 0.07];
  const payment = () => {
    const m = pickWeighted(PAYMENTS, PAYMENT_W);
    if (rng() < 0.06) {
      return pick([
        m.toLowerCase(),
        m.charAt(0) + m.slice(1).toLowerCase(),
        `${m} `,
      ]);
    }
    return m;
  };

  const FIRST_NAMES = [
    "Adi",
    "Agus",
    "Ahmad",
    "Aldi",
    "Amel",
    "Andi",
    "Anisa",
    "Bagas",
    "Bayu",
    "Bella",
    "Dani",
    "Dea",
    "Dian",
    "Dika",
    "Eka",
    "Elsa",
    "Erik",
    "Farah",
    "Galih",
    "Hendra",
    "Intan",
    "Ilham",
    "Joko",
    "Kevin",
    "Lina",
    "Lutfi",
    "Mira",
    "Nanda",
    "Novi",
    "Oka",
    "Putra",
    "Rani",
    "Reza",
    "Rizki",
    "Salsa",
    "Tari",
    "Vina",
    "Wulan",
    "Yoga",
    "Zahra",
  ];
  const LAST_NAMES = [
    "Pratama",
    "Saputra",
    "Wijaya",
    "Lestari",
    "Hidayat",
    "Kurniawan",
    "Ramadhan",
    "Setiawan",
    "Nugraha",
    "Permana",
    "Utami",
    "Fauzi",
    "Hakim",
    "Syahputra",
    "Maulana",
    "Firmansyah",
    "Santoso",
    "Wibowo",
    "Purnama",
    "Aditya",
  ];
  const messyName = (name: string) => {
    const r = rng();
    const first = name.split(" ")[0] ?? name;
    if (r < 0.25) return name.toUpperCase();
    if (r < 0.45) return name.toLowerCase();
    if (r < 0.6) return `  ${name} `;
    if (r < 0.72) return first;
    if (r < 0.82) return `Kak ${first}`;
    if (r < 0.9) return name.replace(" ", "  ");
    return name;
  };
  const messyPhone = (digits: string) => {
    const r = rng();
    if (r < 0.4) return digits;
    if (r < 0.6) return `+62${digits.slice(1)}`;
    if (r < 0.75)
      return `${digits.slice(0, 4)}-${digits.slice(4, 8)}-${digits.slice(8)}`;
    if (r < 0.9) return `62${digits.slice(1)}`;
    return "";
  };

  // 8a. Member massal (domain email khusus supaya tidak ikut pembersihan @example.com di 7a)
  const bulkMembersData = Array.from({ length: BULK_MEMBER_COUNT }, (_, i) => ({
    name: `${FIRST_NAMES[i % FIRST_NAMES.length]} ${LAST_NAMES[Math.floor(i / FIRST_NAMES.length) % LAST_NAMES.length]}`,
    phone: `0899${String(i + 1).padStart(7, "0")}`,
    email: `member${String(i + 1).padStart(3, "0")}@seed.kaktus.test`,
  }));
  await prisma.user.createMany({
    data: bulkMembersData.map((m) => ({
      name: m.name,
      phone: m.phone,
      email: m.email,
      passwordHash: memberHash,
      role: Role.MEMBER,
    })),
    skipDuplicates: true,
  });
  const bulkUsers = await prisma.user.findMany({
    where: { phone: { in: bulkMembersData.map((m) => m.phone) } },
  });
  const userByPhone = new Map(bulkUsers.map((u) => [u.phone, u] as const));

  // 8b. Bangkitkan riwayat pembelian per member
  const cashiers = [admin, ...workers];
  const allSales: SaleSeed[] = [];
  const initialPoints: { userId: string; delta: number; idx: number }[] = [];

  // Contoh dari spesifikasi: member beli 2x Kaktus Creamy Latte = Rp 58.000 -> 58 poin
  {
    const latte = must(
      dbMenu.find((m) => m.name === "Kaktus Creamy Latte"),
      "menu Kaktus Creamy Latte",
    );
    const exMember = must(members[0], "member index 0");
    allSales.push({
      memberId: exMember.id,
      customerName: null,
      customerPhone: null,
      createdAt: wib(-1, 10),
      paymentMethod: "QRIS",
      createdById: admin.id,
      lines: [
        {
          menuItemId: latte.id,
          itemName: latte.name,
          quantity: 2,
          unitPrice: latte.price,
          subtotal: latte.price * 2,
        },
      ],
      total: latte.price * 2,
      fixedReceipt: "DEMO-EX-0001",
    });
  }

  for (let i = 0; i < BULK_MEMBER_COUNT; i++) {
    const md = must(bulkMembersData[i], `bulk member ${i}`);
    const user = must(userByPhone.get(md.phone), `bulk user ${md.phone}`);
    const persona = pickWeighted(
      PERSONAS,
      PERSONAS.map((p) => p.share),
    );
    // preferensi pribadi = bobot persona x jitter 0.6-1.6
    const prefs = persona.weights.map((w) => w * (0.6 + rng()));

    const regular = rng() < 0.04; // pelanggan "super sering" (20+ kunjungan)
    let n = rint(persona.visits[0], persona.visits[1]) * (regular ? 2 : 1);
    let from = -HORIZON_DAYS;
    let to = -1;
    const w = rng();
    if (w < 0.22)
      to = -rint(45, 150); // sudah lama tidak datang (churn)
    else if (w < 0.37) from = -rint(20, 70); // member baru
    const span = to - from + 1;
    if (span < HORIZON_DAYS)
      n = Math.max(1, Math.round((n * span) / HORIZON_DAYS));

    if (rng() < 0.25) {
      initialPoints.push({ userId: user.id, delta: rint(3, 60) * 100, idx: i });
    }

    for (let v = 0; v < n; v++) {
      const day = rint(from, to);
      const r = rng();
      const mode = r < 0.02 ? "outlier" : r < 0.032 ? "weird" : "normal";
      const lines = buildLines(prefs, persona.items, mode, day < -90);
      allSales.push({
        memberId: user.id,
        customerName: rng() < 0.08 ? messyName(md.name) : null,
        customerPhone: null,
        createdAt: saleTime(day),
        paymentMethod: payment(),
        createdById: pick(cashiers).id,
        lines,
        total: lines.reduce((s, l) => s + l.subtotal, 0),
      });
    }
  }

  // Tamu tanpa akun (~15% dari seluruh transaksi), identitas berulang tapi penulisannya tidak konsisten
  const guestPool = Array.from({ length: 150 }, () => ({
    name: `${pick(FIRST_NAMES)} ${pick(LAST_NAMES)}`,
    phone: rng() < 0.6 ? `0812${rint(10000000, 99999999)}` : null,
  }));
  const memberSaleCount = allSales.length;
  const guestSaleCount = Math.round((memberSaleCount * 0.15) / 0.85);
  for (let g = 0; g < guestSaleCount; g++) {
    const identity = must(
      guestPool[Math.floor(rng() * rng() * guestPool.length)],
      "guest identity",
    );
    const day = rint(-HORIZON_DAYS, -1);
    const r = rng();
    const mode = r < 0.02 ? "outlier" : r < 0.032 ? "weird" : "normal";
    const lines = buildLines(
      CATEGORIES.map(() => 0.4 + rng() * 1.6),
      [1, 3],
      mode,
      day < -90,
    );
    allSales.push({
      memberId: null,
      customerName: rng() < 0.85 ? messyName(identity.name) : null,
      customerPhone:
        identity.phone && rng() < 0.7 ? messyPhone(identity.phone) : null,
      createdAt: saleTime(day),
      paymentMethod: payment(),
      createdById: pick(cashiers).id,
      lines,
      total: lines.reduce((s, l) => s + l.subtotal, 0),
    });
  }

  // Urutkan kronologis, lalu beri nomor struk & ID deterministik
  allSales.sort((a, b) => a.createdAt.getTime() - b.createdAt.getTime());
  let seq = 0;
  const saleRows: Prisma.SaleCreateManyInput[] = [];
  const itemRows: Prisma.SaleItemCreateManyInput[] = [];
  const pointRows: Prisma.PointLedgerCreateManyInput[] = [];
  const stats = new Map<
    string,
    { visits: number; lastAt: Date; spend: number }
  >();

  for (const s of allSales) {
    const key = s.fixedReceipt ? "ex1" : String(++seq).padStart(5, "0");
    const receiptNumber = s.fixedReceipt ?? `DEMO-${key}`;
    const saleId = `demo-sale-${key}`;
    saleRows.push({
      id: saleId,
      receiptNumber,
      memberId: s.memberId,
      customerName: s.customerName,
      customerPhone: s.customerPhone,
      total: s.total,
      paymentMethod: s.paymentMethod,
      createdById: s.createdById,
      createdAt: s.createdAt,
    });
    s.lines.forEach((l, j) => {
      itemRows.push({
        id: `demo-si-${key}-${j}`,
        saleId,
        menuItemId: l.menuItemId,
        itemName: l.itemName,
        quantity: l.quantity,
        unitPrice: l.unitPrice,
        subtotal: l.subtotal,
      });
    });
    if (s.memberId) {
      const pts = earnPoints(s.total);
      if (pts > 0) {
        pointRows.push({
          id: `demo-pl-sale-${key}`,
          userId: s.memberId,
          delta: pts,
          reason: PointReason.SALE_COMPLETED,
          saleId,
          note: `Poin pembelian ${receiptNumber}`,
          createdAt: s.createdAt,
        });
      }
      if (!s.fixedReceipt) {
        const st = stats.get(s.memberId) ?? {
          visits: 0,
          lastAt: s.createdAt,
          spend: 0,
        };
        st.visits += 1;
        st.spend += s.total;
        if (s.createdAt > st.lastAt) st.lastAt = s.createdAt;
        stats.set(s.memberId, st);
      }
    }
  }
  for (const ip of initialPoints) {
    pointRows.push({
      id: `demo-pl-init-${ip.idx}`,
      userId: ip.userId,
      delta: ip.delta,
      reason: PointReason.MIGRATION_INITIAL_POINTS,
      note: "Saldo awal (data dummy)",
      createdAt: wib(-HORIZON_DAYS - 1, 9),
    });
  }

  for (const c of chunk(saleRows, 1000))
    await prisma.sale.createMany({ data: c });
  for (const c of chunk(itemRows, 1000))
    await prisma.saleItem.createMany({ data: c });
  for (const c of chunk(pointRows, 1000))
    await prisma.pointLedger.createMany({ data: c });
  console.log(
    `🧾 Seeded ${BULK_MEMBER_COUNT} dummy members, ${saleRows.length} sales (${guestSaleCount} tamu), ${itemRows.length} sale items, ${pointRows.length} point ledger rows`,
  );

  // 8c. Rekomendasi voucher contoh (placeholder output model, status bervariasi untuk demo alur admin)
  // Label segmen & perilaku diturunkan dari fitur yang teramati (frekuensi, recency), BUKAN dari persona,
  // dan nama segmen hanyalah placeholder yang nanti diganti output model asli.
  const balances = new Map(
    (
      await prisma.pointLedger.groupBy({
        by: ["userId"],
        _sum: { delta: true },
      })
    ).map((g) => [g.userId, g._sum.delta ?? 0] as const),
  );
  type Behavior = { segment: string; behavior: string; tierId: string };
  const classify = (visits: number, lastDays: number): Behavior | null => {
    if (visits >= 4 && lastDays > 45)
      return {
        segment: "demo_segment_b",
        behavior: "AT_RISK_CHURN",
        tierId: "tier-voucher-25k",
      };
    if (visits >= 12)
      return {
        segment: "demo_segment_a",
        behavior: "HIGH_VALUE_LOYAL",
        tierId: "tier-voucher-50k",
      };
    if (visits >= 3)
      return {
        segment: "demo_segment_c",
        behavior: "LIKELY_REPEAT",
        tierId: "tier-free-latte",
      };
    return null;
  };
  const candidates = [...stats.entries()].map(([userId, st]) => ({
    userId,
    behavior: classify(
      st.visits,
      Math.floor((Date.now() - st.lastAt.getTime()) / 86400000),
    ),
  }));
  for (let i = candidates.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [candidates[i], candidates[j]] = [
      candidates[j] as (typeof candidates)[number],
      candidates[i] as (typeof candidates)[number],
    ];
  }
  const perBehavior = new Map<string, number>();
  const chosen = candidates.filter((c) => {
    if (!c.behavior) return false;
    const count = perBehavior.get(c.behavior.behavior) ?? 0;
    if (count >= 8) return false;
    perBehavior.set(c.behavior.behavior, count + 1);
    return true;
  });

  let approved = 0;
  let rejected = 0;
  let pending = 0;
  for (const [idx, c] of chosen.entries()) {
    const b = must(c.behavior, "behavior");
    const tier = must(tierById.get(b.tierId), `voucher tier ${b.tierId}`);
    const createdAt = wib(-rint(2, 6), 9);
    const confidence = Math.round((0.55 + rng() * 0.4) * 100) / 100;
    const n = String(idx + 1).padStart(3, "0");
    const balance = balances.get(c.userId) ?? 0;

    let status: RecommendationStatus = RecommendationStatus.PENDING;
    if (approved < 4 && balance >= tier.pointCost)
      status = RecommendationStatus.APPROVED;
    else if (rejected < 3 && rng() < 0.3)
      status = RecommendationStatus.REJECTED;

    let redemptionId: string | null = null;
    if (status === RecommendationStatus.APPROVED) {
      approved++;
      balances.set(c.userId, balance - tier.pointCost);
      const reviewedAt = addMinutes(createdAt, 120);
      const redemption = await prisma.voucherRedemption.create({
        data: {
          userId: c.userId,
          tierId: tier.id,
          code: `VCR-DEMO-R${n}`,
          status: RedemptionStatus.ACTIVE,
          expiresAt: wib(30, 23),
          createdAt: reviewedAt,
        },
      });
      await prisma.pointLedger.create({
        data: {
          id: `demo-pl-red-${n}`,
          userId: c.userId,
          delta: -tier.pointCost,
          reason: PointReason.VOUCHER_REDEEMED,
          redemptionId: redemption.id,
          note: `Tukar poin: ${tier.name} (rekomendasi disetujui)`,
          createdAt: reviewedAt,
        },
      });
      redemptionId = redemption.id;
    } else if (status === RecommendationStatus.REJECTED) {
      rejected++;
    } else {
      pending++;
    }

    const reviewed = status !== RecommendationStatus.PENDING;
    await prisma.voucherRecommendation.create({
      data: {
        id: `demo-rec-${n}`,
        userId: c.userId,
        tierId: tier.id,
        segmentLabel: b.segment,
        predictedBehavior: b.behavior,
        confidence,
        modelName: "demo_placeholder_model",
        status,
        reviewedById: reviewed ? admin.id : null,
        reviewedAt: reviewed ? addMinutes(createdAt, 120) : null,
        adminNotes:
          status === RecommendationStatus.REJECTED
            ? "[DEMO] Ditolak admin."
            : null,
        redemptionId,
        createdAt,
      },
    });
  }
  console.log(
    `🎯 Seeded ${chosen.length} voucher recommendations (${pending} pending, ${approved} approved, ${rejected} rejected)`,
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
