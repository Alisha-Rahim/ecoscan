import "server-only";

export function logGeminiCall(params: {
  model: string;
  durationMs: number;
  success: boolean;
  itemCount?: number;
  error?: string;
}) {
  const payload = {
    event: "gemini_call",
    model: params.model,
    durationMs: Math.round(params.durationMs),
    success: params.success,
    itemCount: params.itemCount,
    error: params.error,
    timestamp: new Date().toISOString(),
  };

  if (params.success) {
    console.info(JSON.stringify(payload));
  } else {
    console.error(JSON.stringify(payload));
  }
}

export function logApiError(params: {
  route: string;
  status: number;
  message: string;
  userId?: string | null;
}) {
  console.error(
    JSON.stringify({
      event: "api_error",
      route: params.route,
      status: params.status,
      message: params.message,
      userId: params.userId ?? null,
      timestamp: new Date().toISOString(),
    }),
  );
}
