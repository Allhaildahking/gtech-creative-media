import { NextResponse } from "next/server";

import { getNeonManagementContext } from "@/lib/auth/neon-context";
import { query } from "@/lib/db/pool";
import { assertSafeObjectKey, createPrivateDownloadUrl } from "@/lib/storage/r2";

export async function GET(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  const context = await getNeonManagementContext();
  if (!context) return NextResponse.json({ error: "Management access required." }, { status: 403 });
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) return NextResponse.json({ error: "Invalid payment." }, { status: 400 });

  const result = await query<{ proof_object_key: string | null }>(
    "select proof_object_key from public.payment_transactions where id=$1 limit 1",
    [id],
  );
  const key = result.rows[0]?.proof_object_key;
  if (!key) return NextResponse.json({ error: "No proof file is attached." }, { status: 404 });

  try {
    assertSafeObjectKey(key);
    if (!key.startsWith("payment-proofs/")) return NextResponse.json({ error: "Proof file is not in the private payment-proof area." }, { status: 404 });
    const signed = await createPrivateDownloadUrl({ key, fileName: `payment-proof-${id}` });
    return NextResponse.redirect(signed.url);
  } catch {
    return NextResponse.json({ error: "Could not open proof file." }, { status: 503 });
  }
}
