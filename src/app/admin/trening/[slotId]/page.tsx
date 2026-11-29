import { TrainingDay } from "@/components/training-day";

export const metadata = { title: "Treningi" };

export default async function TrainingDayPage({ params }: { params: Promise<{ slotId: string }> }) {
  const { slotId } = await params;
  return <TrainingDay slotId={slotId} />;
}
