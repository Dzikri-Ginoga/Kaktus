import { NextResponse } from "next/server";
import { Role } from "@prisma/client";
import {
  countSaleItems,
  getSegmentSource,
  isEligibleForVoucherBatch,
  selectVoucherBatch,
  resolveVoucherPolicy,
  transactionVoucherConfig,
  type VoucherCategory,
} from "@/features/admin/config/transaction-voucher";

type Prediction = {
  cluster_id: number;
  segment_name: string;
  confidence: number;
  voucher_title: string;
  recommendation: string;
  reason: string;
};

type SaleRecord = {
  id: string;
  memberId: string | null;
  total: number;
  items: {
    itemName: string;
    quantity: number;
    menuItem: { category: string };
  }[];
};

type RecommendationRecord = {
  id: string;
  userId: string;
  saleId: string;
  segmentLabel: string;
  predictedBehavior: string;
  confidence: number;
  modelName: string;
  status: "PENDING" | "CONTROL";
  isControlGroup: boolean;
};

type VoucherStore = {
  findSales: () => Promise<SaleRecord[]>;
  countSales: (memberId: string) => Promise<number>;
  hasActiveRecommendation: (memberId: string) => Promise<boolean>;
  getLastVoucher: (memberId: string) => Promise<{ createdAt: Date } | null>;
  createRecommendation: (record: RecommendationRecord) => Promise<void>;
};

type VoucherSession = { user?: { id?: string; role?: string } } | null;
type HandlerDependencies = {
  getSession: () => Promise<VoucherSession>;
  store: VoucherStore;
  requestPrediction: typeof fetch;
  serviceUrl?: string;
  apiKey?: string;
};

function isPrediction(value: unknown): value is Prediction {
  if (typeof value !== "object" || value === null) return false;
  const prediction = value as Record<string, unknown>;
  return (
    Number.isInteger(prediction.cluster_id) &&
    typeof prediction.segment_name === "string" &&
    typeof prediction.confidence === "number" &&
    Number.isFinite(prediction.confidence) &&
    prediction.confidence >= 0 &&
    prediction.confidence <= 1 &&
    typeof prediction.voucher_title === "string" &&
    typeof prediction.recommendation === "string" &&
    typeof prediction.reason === "string"
  );
}

export function createVoucherPredictionHandler(deps: HandlerDependencies) {
  return async function POST() {
    const session = await deps.getSession();
    if (!session?.user?.id || session.user.role !== Role.ADMIN) {
      return NextResponse.json(
        { error: "Akses admin diperlukan." },
        { status: 403 },
      );
    }
    if (!deps.serviceUrl || !deps.apiKey) {
      return NextResponse.json(
        { error: "Konfigurasi AI belum lengkap." },
        { status: 503 },
      );
    }

    const sales = await deps.store.findSales();
    const latestSaleByMember = new Map<string, SaleRecord>();
    for (const sale of sales)
      if (sale.memberId && !latestSaleByMember.has(sale.memberId))
        latestSaleByMember.set(sale.memberId, sale);
    let processed = 0;
    let skipped = 0;
    let control = 0;
    let manualReview = 0;
    let unknownQuantity = 0;
    let totalQuantity = 0;
    const now = new Date();
    const eligible: {
      memberId: string;
      sale: SaleRecord;
      saleCount: number;
    }[] = [];
    const memberEntries = Array.from(latestSaleByMember.entries());
    const ELIGIBILITY_BATCH_SIZE = 8;
    for (let i = 0; i < memberEntries.length; i += ELIGIBILITY_BATCH_SIZE) {
      const chunk = memberEntries.slice(i, i + ELIGIBILITY_BATCH_SIZE);
      const checked = await Promise.all(
        chunk.map(async ([memberId, sale]) => {
          const [saleCount, activeRecommendation, lastVoucher] =
            await Promise.all([
              deps.store.countSales(memberId),
              deps.store.hasActiveRecommendation(memberId),
              deps.store.getLastVoucher(memberId),
            ]);
          return {
            memberId,
            sale,
            saleCount,
            isEligible: isEligibleForVoucherBatch({
              saleCount,
              hasActiveRecommendation: activeRecommendation,
              lastVoucherAt: lastVoucher?.createdAt ?? null,
              now,
            }),
          };
        }),
      );
      for (const item of checked) {
        if (item.isEligible) {
          eligible.push({
            memberId: item.memberId,
            sale: item.sale,
            saleCount: item.saleCount,
          });
        } else {
          skipped += 1;
        }
      }
    }
    const { selected, controlMembers } = selectVoucherBatch(eligible);

    for (const { memberId, sale, saleCount } of selected) {
      const {
        counts,
        totalQuantity: quantity,
        unclassifiedPercent,
      } = countSaleItems(
        sale.items.map((item) => ({
          ...item,
          category: item.menuItem.category,
        })),
      );
      totalQuantity += quantity;
      unknownQuantity += counts.lain;
      if (!quantity) {
        skipped += 1;
        continue;
      }

      if (controlMembers.has(memberId)) {
        await deps.store.createRecommendation({
          id: `control-${sale.id}`,
          userId: memberId,
          saleId: sale.id,
          segmentLabel: "Kelompok pembanding",
          predictedBehavior: JSON.stringify({
            segmentSource: "Aturan",
            reason: "Kelompok pembanding; tidak menerima voucher.",
            counts,
            totalQuantity: quantity,
            unclassifiedPercent,
          }),
          confidence: 0,
          modelName: transactionVoucherConfig.modelName,
          status: "CONTROL",
          isControlGroup: true,
        });
        control += 1;
        continue;
      }

      const payload: Record<
        | VoucherCategory
        | "total"
        | "jumlah_kelompok_berbeda"
        | "rata2_harga_item",
        number
      > = {
        n_kopi: counts.n_kopi,
        n_non_kopi: counts.n_non_kopi,
        n_makanan_berat: counts.n_makanan_berat,
        n_snack: counts.n_snack,
        total: sale.total,
        jumlah_kelompok_berbeda:
          [
            counts.n_kopi,
            counts.n_non_kopi,
            counts.n_makanan_berat,
            counts.n_snack,
          ].filter((count) => count > 0).length || 1,
        rata2_harga_item: sale.total / quantity,
      };
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 15000);
      try {
        const response = await deps.requestPrediction(
          `${deps.serviceUrl.replace(/\/$/, "")}/transaction-voucher/predict`,
          {
            method: "POST",
            headers: {
              "Content-Type": "application/json",
              "X-Internal-Api-Key": deps.apiKey,
            },
            body: JSON.stringify(payload),
            signal: controller.signal,
            cache: "no-store",
          },
        );
        if (!response.ok) {
          const status = response.status === 503 ? 503 : 502;
          const message =
            status === 503
              ? "Layanan prediksi sedang tidak tersedia. Coba lagi beberapa saat lagi."
              : "Prediksi gagal diproses. Periksa transaksi dan coba lagi.";
          return NextResponse.json({ error: message }, { status });
        }
        const result: unknown = await response.json();
        if (!isPrediction(result))
          return NextResponse.json(
            { error: "Layanan prediksi mengirim respons yang tidak valid." },
            { status: 502 },
          );
        const policy = resolveVoucherPolicy({
          saleCount,
          clusterId: result.cluster_id,
          segmentName: result.segment_name,
        });
        if (!policy) {
          await deps.store.createRecommendation({
            id: `manual-review-${sale.id}`,
            userId: memberId,
            saleId: sale.id,
            segmentLabel: `Perlu tinjauan manual (${result.segment_name}, cluster ${result.cluster_id})`,
            predictedBehavior: JSON.stringify({
              segmentSource: "Aturan",
              modelSegment: result.segment_name,
              modelClusterId: result.cluster_id,
              confidence: result.confidence,
              requiresManualReview: true,
              reason:
                "Label segmen model tidak dikenali konfigurasi; voucher tidak dibuat.",
              counts,
              totalQuantity: quantity,
              unclassifiedPercent,
            }),
            confidence: result.confidence,
            modelName: transactionVoucherConfig.modelName,
            status: "PENDING",
            isControlGroup: false,
          });
          manualReview += 1;
          continue;
        }
        await deps.store.createRecommendation({
          id: `recommendation-${sale.id}`,
          userId: memberId,
          saleId: sale.id,
          segmentLabel: `${policy.name} (Cluster ${result.cluster_id})`,
          predictedBehavior: JSON.stringify({
            segmentSource: getSegmentSource(policy.name),
            modelSegment: result.segment_name,
            modelClusterId: result.cluster_id,
            rawModelLabel: policy.rawModelLabel,
            voucherTitle: result.voucher_title,
            recommendation: result.recommendation,
            reason: result.reason,
            offer: policy.offer,
            counts,
            totalQuantity: quantity,
            unclassifiedPercent,
          }),
          confidence: result.confidence,
          modelName: transactionVoucherConfig.modelName,
          status: "PENDING",
          isControlGroup: false,
        });
        processed += 1;
      } catch {
        return NextResponse.json(
          {
            error:
              "Prediksi gagal; proses dihentikan tanpa menyetujui voucher.",
          },
          { status: 502 },
        );
      } finally {
        clearTimeout(timeout);
      }
    }

    return NextResponse.json({
      processed,
      skipped,
      control,
      manualReview,
      examined: sales.length,
      unclassifiedPercent: totalQuantity
        ? (unknownQuantity / totalQuantity) * 100
        : 0,
    });
  };
}
