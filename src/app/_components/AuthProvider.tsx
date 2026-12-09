"use client";
import React from "react";
import { ClerkProvider } from "@clerk/clerk-react";
import { useRouter } from "next/navigation";

// The React SDK instead of @clerk/nextjs: its provider calls a Server Action, which a static export can't have.
export function AuthProvider({ children }: { children: React.ReactNode }) {
  const router = useRouter();

  return (
    <ClerkProvider
      publishableKey={process.env.NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY!}
      signInUrl={process.env.NEXT_PUBLIC_CLERK_SIGN_IN_URL}
      signInFallbackRedirectUrl={process.env.NEXT_PUBLIC_CLERK_SIGN_IN_FALLBACK_REDIRECT_URL}
      signUpFallbackRedirectUrl={process.env.NEXT_PUBLIC_CLERK_SIGN_UP_FALLBACK_REDIRECT_URL}
      afterSignOutUrl="/sign-in"
      routerPush={(to) => router.push(to)}
      routerReplace={(to) => router.replace(to)}
    >
      {children}
    </ClerkProvider>
  );
}
