import { db } from "@/lib/db";

export async function getValidationLabels() {
  const configs = await db.validationConfig.findMany({
    orderBy: { order: "asc" },
  });
  return configs.reduce(
    (acc, c) => ({ ...acc, [c.key]: c.label }),
    {} as Record<string, string>,
  );
}

export async function getMonitoringStatusOptions() {
  const options = await db.monitoringStatusOption.findMany({
    orderBy: { category: "asc" },
  });
  const result: Record<string, Array<[string, string]>> = {};
  options.forEach((o) => {
    if (!result[o.category]) {
      result[o.category] = [];
    }
    result[o.category].push([o.value, o.label]);
  });
  return result;
}
