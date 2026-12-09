import type { Metadata } from "next";
import "./globals.css";
export const metadata: Metadata = { title: "GTECH Creative Media | Stories, Made Timeless", description: "Photography, film, creative production and visual storytelling by GTECH Creative Media." };
export default function RootLayout({children}:{children:React.ReactNode}) { return <html lang="en"><body>{children}</body></html>; }
