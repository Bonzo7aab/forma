import { AdminStudio } from "@/components/admin-studio";
import { pageMetadata } from "@/lib/site";

export const metadata = pageMetadata("/admin", "Panel");

export default function AdminPage() {
  return <AdminStudio />;
}
