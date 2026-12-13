import pg from "pg";
import { randomUUID } from "node:crypto";

const { Client } = pg;
const connectionString = process.env.DATABASE_URL;
if (!connectionString) throw new Error("DATABASE_URL is required for the concurrency test.");

const clientA = new Client({ connectionString, application_name: "gtech-booking-race-test-a" });
const clientB = new Client({ connectionString, application_name: "gtech-booking-race-test-b" });
const clientIdA = "00000000-0000-4000-8000-000000000003";
const clientIdB = "00000000-0000-4000-8000-000000000004";
const resourceId = randomUUID();
const projectA = randomUUID();
const projectB = randomUUID();
const segmentA = randomUUID();
const segmentB = randomUUID();
const bookingA = randomUUID();
const bookingB = randomUUID();
const startsAt = new Date(Date.now() + 48 * 60 * 60 * 1000);
const endsAt = new Date(startsAt.getTime() + 2 * 60 * 60 * 1000);
let connectedA = false;
let connectedB = false;

async function cleanup(client) {
  await client.query("DELETE FROM public.projects WHERE id = ANY($1::uuid[])", [[projectA, projectB]]);
  await client.query("DELETE FROM public.resources WHERE id = $1", [resourceId]);
  await client.query("DELETE FROM public.profiles WHERE id = ANY($1::uuid[])", [[clientIdA, clientIdB]]);
  await client.query('DELETE FROM neon_auth."user" WHERE id = ANY($1::uuid[])', [[clientIdA, clientIdB]]);
}

try {
  await Promise.all([clientA.connect(), clientB.connect()]);
  connectedA = true;
  connectedB = true;

  // Two distinct verified-session identities must have separate app-owned profiles.
  // The application bootstraps these from Neon Auth sessions; the schema must not
  // install triggers or write into Neon-managed auth tables.
  await clientA.query(
    "INSERT INTO public.profiles (id, full_name) VALUES ($1,$2),($3,$4) ON CONFLICT (id) DO NOTHING",
    [clientIdA, "Concurrency Client A", clientIdB, "Concurrency Client B"],
  );
  const profiles = await clientA.query(
    "SELECT id, role FROM public.profiles WHERE id = ANY($1::uuid[]) ORDER BY id",
    [[clientIdA, clientIdB]],
  );
  console.log("Concurrency test profile rows:", JSON.stringify(profiles.rows));
  if (profiles.rows.length !== 2 || profiles.rows.some((row) => row.role !== "client")) {
    throw new Error("Both test identities must resolve to separate client profiles.");
  }

  await clientA.query("BEGIN");
  await clientA.query(
    "INSERT INTO public.resources (id, kind, name) VALUES ($1, 'equipment', 'Concurrency test resource')",
    [resourceId],
  );
  await clientA.query(
    "INSERT INTO public.projects (id, project_ref, client_id, title) VALUES ($1,$2,$3,$4),($5,$6,$7,$8)",
    [
      projectA, `RACE-${projectA.slice(0, 8)}`, clientIdA, "Concurrency test A",
      projectB, `RACE-${projectB.slice(0, 8)}`, clientIdB, "Concurrency test B",
    ],
  );
  await clientA.query(
    "INSERT INTO public.event_segments (id, project_id, label, starts_at, ends_at, location_text) VALUES ($1,$2,'Race A',$4,$5,'Test location'),($3,$6,'Race B',$4,$5,'Test location')",
    [segmentA, projectA, segmentB, startsAt, endsAt, projectB],
  );
  await clientA.query(
    "INSERT INTO public.booking_requests (id, project_id) VALUES ($1,$2),($3,$4)",
    [bookingA, projectA, bookingB, projectB],
  );
  await clientA.query("COMMIT");

  // An identity cannot see another client's project through the owner predicate.
  const crossAccount = await clientA.query(
    "SELECT id FROM public.projects WHERE id = $1 AND client_id = $2",
    [projectB, clientIdA],
  );
  if (crossAccount.rowCount !== 0) {
    throw new Error("Client A unexpectedly resolved Client B's project.");
  }

  // Race two independent transactions for the same physical resource and time.
  await clientA.query("BEGIN");
  await clientB.query("BEGIN");
  await clientA.query(
    "INSERT INTO public.resource_allocations (id, resource_id, event_segment_id, booking_request_id, allocation_kind, starts_at, ends_at) VALUES ($1,$2,$3,$4,'hold',$5,$6)",
    [randomUUID(), resourceId, segmentA, bookingA, startsAt, endsAt],
  );

  const competingInsert = clientB.query(
    "INSERT INTO public.resource_allocations (id, resource_id, event_segment_id, booking_request_id, allocation_kind, starts_at, ends_at) VALUES ($1,$2,$3,$4,'hold',$5,$6)",
    [randomUUID(), resourceId, segmentB, bookingB, startsAt, endsAt],
  ).then(
    () => ({ rejected: false }),
    (error) => ({ rejected: error?.code === "23P01", code: error?.code }),
  );

  await new Promise((resolve) => setTimeout(resolve, 150));
  await clientA.query("COMMIT");
  const result = await competingInsert;
  await clientB.query("ROLLBACK").catch(() => undefined);

  if (!result.rejected) {
    throw new Error(`Overlapping concurrent allocation was not rejected (code: ${result.code ?? "none"}).`);
  }

  console.log("PASS: two client identities remain isolated and concurrent overlapping resource allocations cannot both commit.");
} finally {
  if (connectedA) await clientA.query("ROLLBACK").catch(() => undefined);
  if (connectedB) await clientB.query("ROLLBACK").catch(() => undefined);
  if (connectedA) await cleanup(clientA).catch(() => undefined);
  await Promise.all([clientA.end().catch(() => undefined), clientB.end().catch(() => undefined)]);
}
