"use client";

import { useState } from "react";
import { motion } from "framer-motion";
import { Bot, Loader2, MessageSquareText, Send, Sparkles, User } from "lucide-react";
import type { ComparisonMessageDTO } from "@/lib/types";
import { cn } from "@/lib/utils";

interface ComparisonChatProps {
  comparisonId: string;
  initialMessages: ComparisonMessageDTO[];
  suggestedQuestions: string[];
}

function renderFormattedText(text: string) {
  const lines = text.split("\n");
  return lines.map((line, i) => {
    const trimmed = line.trim();
    if (!trimmed) return <div key={i} className="h-2" />;

    // Bold segments **text**
    const parts = trimmed.split(/(\*\*[^*]+\*\*)/g);
    const content = parts.map((part, pIdx) => {
      if (part.startsWith("**") && part.endsWith("**")) {
        return (
          <strong key={pIdx} className="font-semibold text-[#0E1116]">
            {part.slice(2, -2)}
          </strong>
        );
      }
      return <span key={pIdx}>{part}</span>;
    });

    if (trimmed.startsWith("- ") || trimmed.startsWith("• ")) {
      return (
        <p key={i} className="pl-3 relative before:content-['•'] before:absolute before:left-0 before:text-[#3B49DF]">
          {content}
        </p>
      );
    }
    return <p key={i}>{content}</p>;
  });
}

export function ComparisonChat({
  comparisonId,
  initialMessages,
  suggestedQuestions,
}: ComparisonChatProps) {
  const [messages, setMessages] = useState<ComparisonMessageDTO[]>(initialMessages);
  const [input, setInput] = useState("");
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const sendQuestion = async (questionText: string) => {
    const q = questionText.trim();
    if (!q || sending) return;

    setSending(true);
    setError(null);
    setInput("");

    try {
      const res = await fetch(`/api/comparisons/${comparisonId}/chat`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ question: q }),
      });

      const data = (await res.json()) as {
        userMessage?: ComparisonMessageDTO;
        assistantMessage?: ComparisonMessageDTO;
        error?: string;
      };

      if (!res.ok || !data.userMessage || !data.assistantMessage) {
        throw new Error(data.error || "Errore nella comunicazione con l'AI.");
      }

      setMessages((prev) => [...prev, data.userMessage!, data.assistantMessage!]);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Errore imprevisto.");
      setInput(q);
    } finally {
      setSending(false);
    }
  };

  return (
    <div className="no-print kriteria-surface rounded-[1.5rem] overflow-hidden">
      <div className="p-5 sm:p-6 border-b border-[#0E1116]/[0.06] flex flex-wrap items-center justify-between gap-3 bg-[#FCFBF9]">
        <div className="flex items-center gap-3">
          <span className="inline-flex h-10 w-10 items-center justify-center rounded-2xl bg-[#EEF0FF] text-[#3B49DF]">
            <MessageSquareText className="h-5 w-5" />
          </span>
          <div>
            <h3 className="text-[17px] font-bold tracking-tight text-[#0E1116]">
              Chiedi all&apos;AI su questo confronto
            </h3>
            <p className="text-[12.5px] text-[#78808E]">
              Risposte basate esclusivamente sui dati reali estratti in questa pagina
            </p>
          </div>
        </div>
        <span className="inline-flex items-center gap-1 rounded-full bg-[#E7F7F1] border border-[#A9E5CE] px-2.5 py-1 text-[11px] font-semibold text-[#096E4D]">
          <Sparkles className="h-3 w-3" />
          AI Gratuita · Contesto Verificato
        </span>
      </div>

      <div className="p-5 sm:p-6 space-y-4">
        {/* Suggested questions */}
        {suggestedQuestions.length > 0 && (
          <div className="flex flex-wrap gap-2">
            {suggestedQuestions.map((q) => (
              <button
                key={q}
                type="button"
                disabled={sending}
                onClick={() => sendQuestion(q)}
                className="rounded-full border border-[#0E1116]/[0.09] bg-[#F8F7F4] px-3.5 py-1.5 text-[12.5px] text-[#4B525E] transition-all hover:border-[#3B49DF]/40 hover:bg-[#EEF0FF]/60 hover:text-[#2A36B8] disabled:opacity-50 text-left cursor-pointer"
              >
                {q}
              </button>
            ))}
          </div>
        )}

        {/* Messages thread */}
        {messages.length > 0 && (
          <div className="space-y-3 max-h-[380px] overflow-y-auto pr-1 pt-1">
            {messages.map((m) => {
              const isUser = m.role === "user";
              return (
                <motion.div
                  key={m.id}
                  initial={{ opacity: 0, y: 6 }}
                  animate={{ opacity: 1, y: 0 }}
                  className={cn("flex items-start gap-2.5", isUser ? "justify-end" : "justify-start")}
                >
                  {!isUser && (
                    <span className="mt-0.5 inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-xl bg-[#0E1116] text-white">
                      <Bot className="h-3.5 w-3.5 text-[#7C8BFF]" />
                    </span>
                  )}
                  <div
                    className={cn(
                      "max-w-[85%] rounded-2xl px-4 py-3 text-[13.5px] leading-relaxed",
                      isUser
                        ? "bg-[#0E1116] text-white rounded-tr-md"
                        : "bg-[#F4F2ED] text-[#262B35] border border-[#0E1116]/[0.06] rounded-tl-md space-y-1.5"
                    )}
                  >
                    {isUser ? m.content : renderFormattedText(m.content)}
                  </div>
                  {isUser && (
                    <span className="mt-0.5 inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-xl bg-[#EEF0FF] text-[#2A36B8]">
                      <User className="h-3.5 w-3.5" />
                    </span>
                  )}
                </motion.div>
              );
            })}
          </div>
        )}

        {sending && (
          <div className="flex items-center gap-2.5 text-[13px] text-[#4B525E]">
            <Loader2 className="h-4 w-4 animate-spin text-[#3B49DF]" />
            L&apos;AI sta consultando i dati reali del confronto...
          </div>
        )}

        {error && (
          <p className="text-[12.5px] text-red-700 bg-red-50 border border-red-200 rounded-xl px-3.5 py-2">
            {error}
          </p>
        )}

        {/* Input bar */}
        <form
          onSubmit={(e) => {
            e.preventDefault();
            sendQuestion(input);
          }}
          className="flex items-center gap-2.5 pt-1"
        >
          <input
            type="text"
            value={input}
            disabled={sending}
            onChange={(e) => setInput(e.target.value)}
            placeholder="Fai una domanda specifica (es. 'Qual è il più leggero e compatto?' o 'Spiegami le differenze in 3 punti')..."
            maxLength={500}
            className="flex-1 rounded-full border border-[#0E1116]/[0.12] bg-[#F8F7F4] px-4 py-2.5 text-[13.5px] text-[#0E1116] placeholder:text-[#8E95A2] focus:border-[#3B49DF] focus:bg-white focus:outline-none transition-colors"
          />
          <button
            type="submit"
            disabled={sending || input.trim().length < 2}
            className="inline-flex h-10 items-center gap-1.5 rounded-full bg-[#0E1116] px-4 text-[13px] font-semibold text-white transition-all hover:bg-[#232936] disabled:opacity-40 cursor-pointer"
          >
            <Send className="h-3.5 w-3.5" />
            <span className="hidden sm:inline">Invia</span>
          </button>
        </form>
      </div>
    </div>
  );
}
