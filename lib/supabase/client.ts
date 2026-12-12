"use client";

import { createBrowserClient } from "@supabase/ssr";

/** 브라우저에서 쓰는 Supabase 클라이언트. 공개해도 되는 publishable 키만 쓴다. */
export function supabaseBrowser() {
  return createBrowserClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!,
  );
}
