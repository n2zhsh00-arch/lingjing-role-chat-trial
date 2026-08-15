export function routeError(error: unknown) {
  if (error instanceof Response) return error;
  const message = error instanceof Error ? error.message : "服务暂时不可用";
  console.error(error);
  return Response.json({ error: message }, { status: 500 });
}

export function cleanText(value: unknown, max = 4000) {
  return typeof value === "string" ? value.trim().slice(0, max) : "";
}
