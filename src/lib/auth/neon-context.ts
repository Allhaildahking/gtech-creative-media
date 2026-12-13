import "server-only";

import { neonAuth } from "@/lib/neon-auth/server";
import { query } from "@/lib/db/pool";

export type AppRole = "client" | "staff" | "manager" | "finance" | "admin";

type ProfileRow = {
  id: string;
  full_name: string | null;
  phone: string | null;
  role: AppRole;
};

export type NeonAppContext = {
  user: { id: string; email: string; name: string };
  profile: ProfileRow;
};

export async function getNeonAppContext(): Promise<NeonAppContext | null> {
  const { data, error } = await neonAuth.getSession();
  const user = data?.user;
  if (error || !user?.id || !user.email) return null;

  const result = await query<ProfileRow>(
    `select id, full_name, phone, role
       from public.profiles
      where id = $1
      limit 1`,
    [user.id],
  );
  const profile = result.rows[0];
  if (!profile) return null;

  return {
    user: {
      id: user.id,
      email: user.email,
      name: user.name ?? profile.full_name ?? user.email,
    },
    profile,
  };
}

export async function getNeonManagementContext(): Promise<NeonAppContext | null> {
  const context = await getNeonAppContext();
  if (!context || !["manager", "finance", "admin"].includes(context.profile.role)) return null;
  return context;
}

export async function getNeonAdminContext(): Promise<NeonAppContext | null> {
  const context = await getNeonAppContext();
  if (!context || !["manager", "admin"].includes(context.profile.role)) return null;
  return context;
}

export async function getNeonFinanceContext(): Promise<NeonAppContext | null> {
  const context = await getNeonAppContext();
  if (!context || !["manager", "finance", "admin"].includes(context.profile.role)) return null;
  return context;
}
