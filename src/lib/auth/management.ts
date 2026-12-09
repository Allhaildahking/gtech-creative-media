import { createClient } from "@/lib/supabase/server";

export async function getManagementContext() {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return null;

  const { data: profile } = await supabase
    .from("profiles")
    .select("role, full_name")
    .eq("id", user.id)
    .maybeSingle();

  if (!profile || !["manager", "finance", "admin"].includes(profile.role)) return null;
  return { user, profile, supabase };
}

export async function getAdminContext() {
  const context = await getManagementContext();
  if (!context || !["manager", "admin"].includes(context.profile.role)) return null;
  return context;
}
