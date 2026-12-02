import { appVersion } from "@/lib/site";

export const dynamic = "force-dynamic";

export function GET() {
  return Response.json({ id: appVersion() }, { headers: { "Cache-Control": "no-store" } });
}
