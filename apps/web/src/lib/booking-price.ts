export function calculateBookingPrice(params: {
  roomSubtotal: number;
  addonSubtotal: number;
  discount: number;
  serviceChargePercent: number;
}): {
  baseSubtotal: number;
  discountedSubtotal: number;
  serviceChargeAmount: number;
  total: number;
} {
  const baseSubtotal = params.roomSubtotal + params.addonSubtotal;
  const discountedSubtotal = Math.max(0, baseSubtotal - params.discount);
  const serviceChargeAmount = Math.round(
    discountedSubtotal * (params.serviceChargePercent / 100),
  );
  const total = discountedSubtotal + serviceChargeAmount;
  return { baseSubtotal, discountedSubtotal, serviceChargeAmount, total };
}
