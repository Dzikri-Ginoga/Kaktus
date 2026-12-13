import { headers } from "next/headers";

export async function getClientIp(): Promise<string> {
  const headersList = await headers();
  if (process.env.TRUST_PROXY_HEADERS === "true") {
    const forwarded = headersList.get("x-forwarded-for");
    if (forwarded) {
      const firstIp = forwarded.split(",")[0].trim();
      if (firstIp) return firstIp;
    }
    const cfIp = headersList.get("cf-connecting-ip");
    if (cfIp) return cfIp;
    const realIp = headersList.get("x-real-ip");
    if (realIp) return realIp;
  }

  return "unknown";
}
