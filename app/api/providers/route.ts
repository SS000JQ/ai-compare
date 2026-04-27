import { ok } from "@/lib/api-response";
import { providerCatalog } from "@/lib/providers/catalog";

export async function GET() {
  return ok(providerCatalog);
}
