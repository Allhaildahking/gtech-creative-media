import { NextResponse } from "next/server";
import { z } from "zod";

import { query } from "@/lib/db/pool";

const schema = z.object({
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  items: z.array(z.object({
    serviceId: z.string().uuid(),
    packageId: z.string().uuid(),
    quantity: z.number().int().min(1).max(100),
  }).strict()).min(1).max(10),
}).strict();

export async function POST(request: Request) {
  let body: unknown;
  try { body = await request.json(); } catch { return NextResponse.json({ error: "Invalid availability request." }, { status: 400 }); }
  const parsed = schema.safeParse(body);
  if (!parsed.success) return NextResponse.json({ error: "Choose valid services, packages, quantities and a date." }, { status: 400 });

  const serviceIds = [...new Set(parsed.data.items.map((item) => item.serviceId))];
  const packageIds = [...new Set(parsed.data.items.map((item) => item.packageId))];
  const [services, packages] = await Promise.all([
    query<{ id: string; default_duration_minutes: number }>(
      "select id,default_duration_minutes from public.services where id=any($1::uuid[]) and is_published=true",
      [serviceIds],
    ),
    query<{ id: string; service_id: string; duration_minutes: number | null }>(
      "select id,service_id,duration_minutes from public.service_packages where id=any($1::uuid[]) and is_active=true",
      [packageIds],
    ),
  ]);

  const serviceMap = new Map(services.rows.map((service) => [service.id, service]));
  const packageMap = new Map(packages.rows.map((pkg) => [pkg.id, pkg]));
  if (serviceMap.size !== serviceIds.length || packageMap.size !== packageIds.length ||
      parsed.data.items.some((item) => packageMap.get(item.packageId)?.service_id !== item.serviceId)) {
    return NextResponse.json({ error: "One of the selected packages is no longer available. Refresh the catalogue." }, { status: 409 });
  }

  const durationMinutes = Math.max(15, ...parsed.data.items.map((item) => {
    const service = serviceMap.get(item.serviceId)!;
    const pkg = packageMap.get(item.packageId)!;
    return Number(pkg.duration_minutes ?? service.default_duration_minutes ?? 60);
  }));

  try {
    const result = await query<{ result: unknown }>(
      "select public.preview_booking_slots($1::jsonb,$2::date,$3::integer,$4::integer,$5::time,$6::time) as result",
      [JSON.stringify(parsed.data.items.map(({ serviceId, quantity }) => ({ serviceId, quantity }))), parsed.data.date, durationMinutes, 30, "00:00", "23:59"],
    );
    return NextResponse.json(result.rows[0]?.result ?? { slots: [] });
  } catch {
    return NextResponse.json({ error: "Availability could not be checked right now. You can still submit your preferred time for manual review." }, { status: 503 });
  }
}
