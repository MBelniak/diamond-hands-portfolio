"use client";
import React, { useEffect } from "react";
import HomePage from "@/app/_components/HomePage";
import { useRouter } from "next/navigation";
import { useAuth } from "@clerk/clerk-react";
import { MainHeader } from "@/app/_components/MainHeader";
import { useStore } from "@/lib/store";

export default function Page() {
  const { isLoaded, isSignedIn } = useAuth();
  const { demoMode } = useStore();
  const router = useRouter();

  // Only hides the UI: user data is protected by the API, which checks the token on every request.
  useEffect(() => {
    if (isLoaded && !isSignedIn && !demoMode) {
      router.replace("/sign-in");
    }
  }, [isLoaded, isSignedIn, demoMode, router]);

  return (
    <div className={"light-gradient dark:dark-gradient min-h-screen"}>
      <MainHeader />
      <section className={"flex-col h-full gap-8 p-8 flex items-center justify-center"}>
        <HomePage />
      </section>
    </div>
  );
}
