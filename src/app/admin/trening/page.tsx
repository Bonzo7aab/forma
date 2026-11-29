import { TrainingStudio } from "@/components/training-studio";
import { pageMetadata } from "@/lib/site";

export const metadata = pageMetadata("/admin/trening", "Trening");

export default function TrainingPage() {
  return <TrainingStudio />;
}
