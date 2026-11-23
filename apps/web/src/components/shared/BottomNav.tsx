import React from "react";

export function BottomNav() {
  return (
    <nav className="fixed bottom-0 left-0 right-0 z-50 h-16 border-t bg-background/95 backdrop-blur max-w-[390px] mx-auto flex items-center justify-around px-4">
      {/* TODO: Hubungkan link navigasi Beranda, Reservasi, Riwayat, Profil */}
      <span className="text-xs text-muted-foreground">
        Navigasi Pelanggan (Placeholder)
      </span>
    </nav>
  );
}
