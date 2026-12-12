import { notFound } from "next/navigation";
import {
  getAdminBookingDetail,
  getAdminResources,
} from "@/features/admin/queries/admin-queries";
import { AdminBookingDetailClient } from "@/features/admin/components/AdminBookingDetailClient";

export default async function AdminBookingDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const [booking, resources] = await Promise.all([
    getAdminBookingDetail(id),
    getAdminResources(),
  ]);

  if (!booking) {
    notFound();
  }

  const bookableRooms = resources.rooms
    .filter((r) => r.isActive && r.isBookable)
    .map((r) => ({
      id: r.id,
      slug: r.slug,
      name: r.name,
      hourlyRate: r.hourlyRate,
      capacity: r.maxGuestCount ?? r.capacity,
    }));

  return (
    <AdminBookingDetailClient
      booking={{
        id: booking.id,
        code: booking.code,
        guestName: booking.guestName,
        guestPhone: booking.guestPhone,
        guestEmail: booking.guestEmail,
        guestCount: booking.guestCount,
        startsAt: booking.startsAt.toISOString(),
        endsAt: booking.endsAt.toISOString(),
        status: booking.status,
        holdExpiresAt: booking.holdExpiresAt
          ? booking.holdExpiresAt.toISOString()
          : null,
        roomSubtotal: booking.roomSubtotal,
        addonSubtotal: booking.addonSubtotal,
        fnbSubtotal: booking.fnbSubtotal,
        serviceCharge: booking.serviceCharge,
        fnbServiceMode: booking.fnbServiceMode,
        discount: booking.discount,
        total: booking.total,
        paidTotal: booking.paidTotal,
        refundedAt: booking.refundedAt
          ? booking.refundedAt.toISOString()
          : null,
        refundAmount: booking.refundAmount,
        refundReason: booking.refundReason,
        notes: booking.notes,
        createdAt: booking.createdAt.toISOString(),
        rooms: booking.rooms.map((r) => ({
          roomId: r.roomId,
          room: {
            id: r.room.id,
            slug: r.room.slug,
            name: r.room.name,
            hourlyRate: r.room.hourlyRate,
          },
        })),
        addons: booking.addons.map((a) => ({
          addonId: a.addonId,
          quantity: a.quantity,
          unitPrice: a.unitPrice,
          addon: { id: a.addon.id, name: a.addon.name },
        })),
        fnbItems: booking.fnbItems.map((f) => ({
          id: f.id,
          fnbPackageId: f.fnbPackageId,
          itemName: f.itemName,
          unitPrice: f.unitPrice,
          quantity: f.quantity,
          notes: f.notes,
        })),
        payments: booking.payments.map((p) => ({
          id: p.id,
          invoiceNumber: p.invoiceNumber,
          amount: p.amount,
          method: p.method,
          status: p.status,
          paidAt: p.paidAt ? p.paidAt.toISOString() : null,
        })),
        events: booking.events.map((e) => ({
          id: e.id,
          type: e.type,
          note: e.note,
          actorId: e.actorId,
          createdAt: e.createdAt.toISOString(),
        })),
      }}
      rooms={bookableRooms}
      addons={resources.addons
        .filter((a) => a.isActive)
        .map((a) => ({ id: a.id, name: a.name, price: a.price }))}
      fnbPackages={resources.fnbPackages.map((p) => ({
        id: p.id,
        name: p.name,
        pricePerPerson: p.pricePerPerson,
        description: p.description,
        menuNotes: p.menuNotes,
      }))}
    />
  );
}
