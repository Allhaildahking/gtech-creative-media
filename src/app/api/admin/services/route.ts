import { NextResponse } from "next/server";
import { z } from "zod";
import { getAdminContext } from "@/lib/auth/management";
import { createAdminClient } from "@/lib/supabase/admin";

const schema = z.object({
  packageId: z.string().uuid(),
  price: z.number().finite().min(0).max(100000000),
  isStartingPrice: z.boolean(),
  inclusions: z.array(z.string().trim().min(1).max(120)).max(30).optional(),
  isActive: z.boolean().optional(),
}).strict();

export async function PATCH(request: Request) {
  const context = await getAdminContext();
  if (!context) return NextResponse.json({ error: "Management access required." }, { status: 403 });

  let body: unknown;
  try { body = await request.json(); }
  catch { return NextResponse.json({ error: "Invalid request body." }, { status: 400 }); }
  const parsed = schema.safeParse(body);
  if (!parsed.success) return NextResponse.json({ error: "Invalid package or price." }, { status: 400 });

  const admin = createAdminClient();
  const { data: current, error: readError } = await admin
    .from("service_packages").select("id,service_id,price_ngn").eq("id", parsed.data.packageId).maybeSingle();
  if (readError || !current) return NextResponse.json({ error: "Package not found." }, { status: 404 });

  const oldPrice = Number(current.price_ngn);
  const { error: updateError } = await admin.from("service_packages")
    .update({
      price_ngn: parsed.data.price,
      is_starting_price: parsed.data.isStartingPrice,
      ...(parsed.data.inclusions ? { inclusions: parsed.data.inclusions } : {}),
      ...(typeof parsed.data.isActive === "boolean" ? { is_active: parsed.data.isActive } : {}),
    })
    .eq("id", parsed.data.packageId);
  if (updateError) return NextResponse.json({ error: "Could not update package price." }, { status: 500 });

  const { data: activePackages } = await admin.from("service_packages")
    .select("price_ngn").eq("service_id", current.service_id).eq("is_active", true);
  if (activePackages?.length) {
    const startingPrice = Math.min(...activePackages.map(item => Number(item.price_ngn)));
    await admin.from("services").update({ starting_price_ngn: startingPrice }).eq("id", current.service_id);
  }

  await admin.from("service_price_history").insert({
    service_id: current.service_id,
    package_id: current.id,
    old_price_ngn: oldPrice,
    new_price_ngn: parsed.data.price,
    changed_by: context.user.id,
    reason: "Management price update",
  });
  await admin.from("audit_log").insert({
    actor_id: context.user.id,
    action: "service_package.price_updated",
    entity_type: "service_package",
    entity_id: current.id,
    before_data: { price_ngn: oldPrice },
    after_data: { price_ngn: parsed.data.price, is_starting_price: parsed.data.isStartingPrice },
  });

  return NextResponse.json({ ok: true });
}
