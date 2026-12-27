import type { Metadata } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import "./globals.css";
import { connection } from "next/server";
import { getPublicSupabaseConfig, publicConfigScript } from "./lib/supabase/config";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

export const metadata: Metadata = {
  title: "Church Attendance",
  description: "Church attendance management web app",
};

export default async function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  const desktop = process.env.DESKTOP_BUILD === "1" || process.env.DESKTOP_MODE === "1";
  if (desktop) await connection();
  return (
    <html lang="en">
      <head><script id="church-public-config" dangerouslySetInnerHTML={{ __html: publicConfigScript(getPublicSupabaseConfig()) }} /></head>
      <body
        className={`${geistSans.variable} ${geistMono.variable} antialiased`}
      >
        {desktop && <aside className="border-b border-zinc-300 bg-zinc-100 px-4 py-2 text-center text-xs text-zinc-800">Local workspace · Changes save on this computer · Manage production sync in Settings</aside>}
        {children}
      </body>
    </html>
  );
}
