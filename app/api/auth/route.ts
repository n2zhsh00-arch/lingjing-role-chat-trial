import { authCookie, authenticate, clearAuthCookie, createSession, destroySession, getCurrentUser, registerUser } from "../../../lib/auth";
import { cleanText, routeError } from "../../../lib/http";

export async function GET(request: Request) {
  try {
    return Response.json({ user: await getCurrentUser(request) });
  } catch (error) {
    return routeError(error);
  }
}

export async function POST(request: Request) {
  try {
    const payload = await request.json() as Record<string, unknown>;
    const action = cleanText(payload.action, 20);
    if (action === "logout") {
      await destroySession(request);
      const response = Response.json({ ok: true });
      response.headers.set("set-cookie", clearAuthCookie(request));
      return response;
    }

    const email = cleanText(payload.email, 160).toLowerCase();
    const password = cleanText(payload.password, 200);
    if (!/^\S+@\S+\.\S+$/.test(email)) return Response.json({ error: "请输入有效邮箱" }, { status: 400 });
    if (password.length < 6) return Response.json({ error: "密码至少需要 6 位" }, { status: 400 });

    let user;
    if (action === "register") {
      const name = cleanText(payload.name, 30);
      if (name.length < 2) return Response.json({ error: "请填写至少 2 个字的称呼" }, { status: 400 });
      user = await registerUser(name, email, password);
    } else if (action === "login") {
      user = await authenticate(email, password);
      if (!user) return Response.json({ error: "邮箱或密码不正确" }, { status: 401 });
    } else {
      return Response.json({ error: "未知操作" }, { status: 400 });
    }

    const token = await createSession(user.id);
    const response = Response.json({ user });
    response.headers.set("set-cookie", authCookie(token, request));
    return response;
  } catch (error) {
    return routeError(error);
  }
}
