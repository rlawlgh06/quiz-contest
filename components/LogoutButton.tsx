"use client";

import { useRouter } from "next/navigation";
import { supabaseBrowser } from "@/lib/supabase/client";

export default function LogoutButton() {
  const router = useRouter();

  async function signOut() {
    await supabaseBrowser().auth.signOut();
    router.refresh();
    router.push("/");
  }

  return (
    <button data-testid="logout" type="button" onClick={signOut}>
      로그아웃
    </button>
  );
}
