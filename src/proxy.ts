import { neonAuth } from "@/lib/neon-auth/server";

export default neonAuth.middleware({ loginUrl: "/login" });

export const config = {
  matcher: ["/account/:path*", "/admin/:path*", "/staff/:path*"],
};
