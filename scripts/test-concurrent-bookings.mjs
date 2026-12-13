import pg from "pg";
import { randomUUID } from "node:crypto";

const { Client } = pg;
const connectionString = process.env.DATABASE_URL;
if (!connectionString) throw new Error("DATABASE_URL is required for the concurrency test.");

const clientA = new Client({ connectionString, application_name: "gtech-booking-race-test-a" });
const clientB = new Client({ connectionString, application_name: "gtech-booking-race-test-b" });
const clientId = "00000000-0000-4000-8000-000000000001";
const resourceId = randomUUID();
const projectA = randomUUID();
const projectB = randomUUID();
const segmentA = randomUUID();
const segmentB = randomUUID();
const bookingA = randomUUID();
const bookingB = randomUUID();
const startsAt = new Date(Date.now() + 48 * 60 * 60 * 1000);
const endsAt = new Date(startsAt.getTime() + 2 * 60 * 60 * 1000);

async function cleanup(client) {
  await client.query("DELETE FROM public.projects WHERE id = ANY($1::uuid[])", [[projectA, projectB]]);
  await client.query("DELETE FROM public.resources WHERE id = $1", [resourceId]);
}

try {
  await Promise.all([clientA.connect(), clientB.connect()]);

  await clientA.query("BEGIN");
  await clientA.query(
    "INSERT INTO public.resources (id, kind, name) VALUES ($1, 'equipment', 'Concurrency test resource')",
    [resourceId],
  );
  await clientA.query(
    "INSERT INTO public.projects (id, project_ref, client_id, title) VALUES ($1, $2, $3, $4), ($5, $6, $3, $7)",
    [projectA, `RACE-${projectA.slice(0, 8)}`, clientId, "Concurrency test A", projectB, `RACE-${projectB.slice(0, 8)}`, "Concurrency test B"],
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

  await clientA.query("BEGIN");
  await clientB.query("BEGIN");

  const allocation = (id, segment, booking) => clientA.query(
    "INSERT INTO public.resource_allocations (id, resource_id, event_segment_id, booking_request_id, allocation_kind, starts_at, ends_at) VALUES ($1,$2,$3,$4,'hold',$5,$6)",
    [id, resourceId, segment, booking, startsAt, endsAt],
  );

  await allocation(randomUUID(), segmentA, bookingA);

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

  console.log("PASS: concurrent overlapping resource allocations cannot both commit.");
} finally {
  await clientA.query("ROLLBACK").catch(() => undefined);
  await clientB.query("ROLLBACK").catch(() => undefined);
  if (clientA.connection) await cleanup(clientA).catch(() => undefined);
  await Promise.all([clientA.end().catch(() => undefined), clientB.end().catch(() => undefined)]);
}
