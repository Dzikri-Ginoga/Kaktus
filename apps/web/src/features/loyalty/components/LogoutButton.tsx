"use client";

import React, { useTransition } from "react";
import { LogOut } from "lucide-react";
import { Button } from "@/components/ui/button";
import { logoutAction } from "@/features/auth/actions/auth-actions";

export function LogoutButton({ redirectTo = "/" }: { redirectTo?: string }) {
  const [isPending, startTransition] = useTransition();

  return (
    <Button
      type="button"
      variant="danger"
      className="w-full"
      disabled={isPending}
      onClick={() => {
        startTransition(async () => {
          await logoutAction(redirectTo);
        });
      }}
    >
      <LogOut className="h-4 w-4" />
      {isPending ? "Keluar..." : "Keluar"}
    </Button>
  );
}
