import { requireUser } from "@/lib/auth";
import { SelectionWorkbench } from "@/components/workbench/selection-workbench";

export const dynamic = "force-dynamic";

export default async function ProductsPage() {
  const user = await requireUser();
  return <SelectionWorkbench username={user.username} />;
}
