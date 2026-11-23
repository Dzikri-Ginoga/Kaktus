import React from "react";

interface AppHeaderProps {
  title?: string;
  showBack?: boolean;
}

export function AppHeader({ title = "Kaktus Coffee" }: AppHeaderProps) {
  return (
    <header className="sticky top-0 z-40 h-14 border-b bg-background/95 backdrop-blur flex items-center px-4">
      <h1 className="font-semibold text-base">{title}</h1>
    </header>
  );
}
