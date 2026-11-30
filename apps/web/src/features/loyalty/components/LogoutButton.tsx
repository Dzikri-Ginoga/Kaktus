"use client";

import React from "react";
import { LogOut } from "lucide-react";
import { Button } from "@/components/ui/button";
import { logoutAction } from "@/features/auth/actions/auth-actions";

export function LogoutButton() {
  return (
    <form action={logoutAction}>
      <Button type="submit" variant="danger" className="w-full">
        <LogOut className="h-4 w-4" />
        Keluar
      </Button>
    </form>
  );
}
