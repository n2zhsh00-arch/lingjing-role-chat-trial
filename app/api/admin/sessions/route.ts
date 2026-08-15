import { clearAuthCookie, requireAdmin } from "../../../../lib/auth";
import { ensureDatabase, getDatabase } from "../../../../lib/database";
import { routeError } from "../../../../lib/http";

export async function DELETE(request: Request) {
  try {
    await ensureDatabase();
    const admin = await requireAdmin(request);
    await getDatabase().prepare("DELETE FROM sessions WHERE user_id = ?").bind(admin.id).run();
    return Response.json(
      { revoked: true },
      { headers: { "set-cookie": clearAuthCookie(request) } },
    );
  } catch (error) {
    return routeError(error);
  }
}
