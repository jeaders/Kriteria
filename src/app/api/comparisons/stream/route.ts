import { createLiveComparison } from "@/lib/comparison-service";
import type { DomainMode, StreamEventPayload } from "@/lib/types";
import { NextRequest } from "next/server";
import { createComparisonSchema } from "@/lib/validators";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

export async function POST(request: NextRequest) {
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return new Response(JSON.stringify({ error: "Richiesta JSON non valida." }), {
      status: 400,
      headers: { "Content-Type": "application/json" },
    });
  }

  const parsed = createComparisonSchema.safeParse(body);
  if (!parsed.success) {
    return new Response(
      JSON.stringify({ error: parsed.error.issues[0]?.message || "Dati non validi." }),
      {
        status: 400,
        headers: { "Content-Type": "application/json" },
      }
    );
  }

  const encoder = new TextEncoder();
  const stream = new ReadableStream({
    async start(controller) {
      const send = (payload: StreamEventPayload) => {
        try {
          controller.enqueue(encoder.encode(`data: ${JSON.stringify(payload)}\n\n`));
        } catch {
          // Stream already closed
        }
      };

      try {
        await createLiveComparison({
          items: parsed.data.items,
          userGoal: parsed.data.userGoal ?? null,
          domainHint: (parsed.data.domainHint as DomainMode) ?? "general",
          forceRefresh: parsed.data.forceRefresh ?? false,
          onEvent: send,
        });
      } catch (err) {
        const message =
          err instanceof Error
            ? err.message
            : "Errore imprevisto durante il recupero dei dati reali.";
        send({ type: "error", message });
      } finally {
        try {
          controller.close();
        } catch {
          // ignore
        }
      }
    },
  });

  return new Response(stream, {
    headers: {
      "Content-Type": "text/event-stream; charset=utf-8",
      "Cache-Control": "no-cache, no-transform",
      Connection: "keep-alive",
    },
  });
}
