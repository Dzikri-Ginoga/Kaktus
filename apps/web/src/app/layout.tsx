import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Kaktus Coffee - Specialty Coffee & Collaboration Space",
  description:
    "Platform reservasi ruang kolaborasi dan specialty coffee Kaktus Coffee",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="id">
      <body className="antialiased min-h-screen bg-background text-foreground">
        {children}
      </body>
    </html>
  );
}
