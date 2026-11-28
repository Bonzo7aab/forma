import { Suspense } from "react";
import { GroupHome } from "@/components/group-home";
import { pageMetadata } from "@/lib/site";

export const metadata = pageMetadata("/");

export default function Home() {
  return (
    <Suspense fallback={<div className="min-h-screen bg-paper" />}>
      <GroupHome />
    </Suspense>
  );
}
