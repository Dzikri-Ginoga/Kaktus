import React from "react";

export default function AdminLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <div className="min-h-screen flex bg-muted/10">
      {/* Sidebar Placeholder for Admin Desktop Viewport (1440px target) */}
      <aside className="w-64 border-r bg-background p-4 hidden md:flex flex-col gap-4">
        <div className="font-bold text-lg">Kaktus Admin</div>
        <nav className="text-sm text-muted-foreground space-y-2">
          {/* TODO: Admin Navigation links */}
          <div className="p-2 rounded bg-muted/50">Menu Administrasi</div>
        </nav>
      </aside>

      {/* Main Content Area */}
      <div className="flex-1 flex flex-col min-w-0 max-w-[1440px]">
        <header className="h-14 border-b bg-background flex items-center px-6">
          <span className="text-sm font-medium">
            Panel Manajemen Kaktus Coffee
          </span>
        </header>
        <main className="p-6 flex-1">{children}</main>
      </div>
    </div>
  );
}
