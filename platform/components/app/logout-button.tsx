"use client";

import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";

export function LogoutButton() {
  const router = useRouter();

  return (
    <form
      action="/api/auth/signout"
      method="post"
      onSubmit={() => {
        router.refresh();
      }}
    >
      <Button variant="ghost" size="sm" type="submit">
        Đăng xuất
      </Button>
    </form>
  );
}
