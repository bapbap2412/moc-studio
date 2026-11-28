"use client"

import { useEffect, useRef, useState } from "react"
import { MessageCircle, Send, X } from "lucide-react"
import type { Size } from "@/lib/data"

type ChatMessage = { role: "assistant" | "customer"; text: string }

function readSavedMessages(key: string): ChatMessage[] {
  try {
    const raw = window.localStorage.getItem(key)
    if (!raw) return [initialMessage]
    const parsed: unknown = JSON.parse(raw)
    if (!Array.isArray(parsed)) return [initialMessage]
    const saved = parsed.filter((item): item is ChatMessage =>
      item !== null &&
      typeof item === "object" &&
      "role" in item &&
      (item.role === "assistant" || item.role === "customer") &&
      "text" in item &&
      typeof item.text === "string",
    ).slice(-80)
    return saved.length ? saved : [initialMessage]
  } catch {
    return [initialMessage]
  }
}

const initialMessage: ChatMessage = {
  role: "assistant",
  text: "Chào bạn! Mình là trợ lý AI của MỘC Studio. Bạn cần tư vấn size hay muốn hỏi điều gì về sản phẩm này?",
}

export function SizeAssistant({
  productName,
  productSlug,
  colorId,
}: {
  productName: string
  productSlug: string
  colorId: number | null
}) {
  const [open, setOpen] = useState(false)
  const [message, setMessage] = useState("")
  const [messages, setMessages] = useState<ChatMessage[]>([initialMessage])
  const [isSending, setIsSending] = useState(false)
  const [loadedStorageKey, setLoadedStorageKey] = useState("")
  const endOfMessagesRef = useRef<HTMLDivElement>(null)
  const storageKey = `moc_size_assistant:${productSlug}:${colorId ?? "default"}`

  useEffect(() => {
    setLoadedStorageKey("")
    setMessages(readSavedMessages(storageKey))
    setLoadedStorageKey(storageKey)
  }, [storageKey])

  useEffect(() => {
    if (loadedStorageKey !== storageKey) return
    try {
      window.localStorage.setItem(storageKey, JSON.stringify(messages.slice(-80)))
    } catch {
      // The chat remains usable if browser storage is unavailable or full.
    }
  }, [loadedStorageKey, messages, storageKey])

  useEffect(() => {
    endOfMessagesRef.current?.scrollIntoView({ behavior: "smooth", block: "end" })
  }, [messages, open, isSending])

  async function sendMessage(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const text = message.trim()
    if (!text || isSending) return
    const history = messages.slice(-8).map((item) => ({
      role: item.role === "customer" ? "user" : "assistant",
      content: item.text,
    }))
    setMessages((current) => [...current, { role: "customer", text }])
    setMessage("")
    setIsSending(true)
    try {
      const response = await fetch("/api/size-assistant", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ slug: productSlug, colorId, message: text, history }),
      })
      const result = await response.json() as { reply?: string; error?: string }
      if (!response.ok || typeof result.reply !== "string" || !result.reply) {
        throw new Error(result.error || "Trợ lý AI hiện chưa trả lời được. Vui lòng thử lại sau.")
      }
      const reply = result.reply
      setMessages((current) => [...current, { role: "assistant", text: reply }])
    } catch (error) {
      const reply = error instanceof Error
        ? error.message
        : "Không kết nối được trợ lý AI. Vui lòng thử lại sau."
      setMessages((current) => [...current, { role: "assistant", text: reply }])
    } finally {
      setIsSending(false)
    }
  }

  return (
    <div className="fixed bottom-5 right-5 z-50 flex flex-col items-end gap-3">
      {open && (
        <section
          aria-label="Chat tư vấn chọn size"
          className="flex h-[min(32rem,calc(100dvh-7rem))] w-[min(23rem,calc(100vw-2rem))] flex-col overflow-hidden rounded-xl border border-border bg-background shadow-2xl"
        >
          <header className="flex items-center justify-between bg-primary px-4 py-3 text-primary-foreground">
            <div className="min-w-0">
              <p className="text-sm font-medium">Trợ lý chọn size</p>
              <p className="truncate text-xs opacity-80">{productName}</p>
            </div>
            <button type="button" onClick={() => setOpen(false)} aria-label="Đóng chat" className="rounded p-1 hover:bg-white/10">
              <X className="size-5" />
            </button>
          </header>
          <div className="flex-1 space-y-3 overflow-y-auto p-3" aria-live="polite">
            {messages.map((item, index) => (
              <div
                key={`${index}-${item.role}`}
                className={`max-w-[88%] whitespace-pre-wrap rounded-xl px-3 py-2 text-sm leading-relaxed ${
                  item.role === "customer"
                    ? "ml-auto bg-primary text-primary-foreground"
                    : "mr-auto bg-muted text-foreground"
                }`}
              >
                {item.text}
              </div>
            ))}
            {isSending && (
                <p className="mr-auto rounded-xl bg-muted px-3 py-2 text-sm text-muted-foreground" role="status">
                  AI đang suy nghĩ…
                </p>
            )}
            <div ref={endOfMessagesRef} />
          </div>
          <form onSubmit={sendMessage} className="flex items-center gap-2 border-t border-border p-3">
            <label htmlFor="size-assistant-message" className="sr-only">Tin nhắn tư vấn chọn size</label>
            <input
              id="size-assistant-message"
              value={message}
              onChange={(event) => setMessage(event.target.value)}
              maxLength={300}
              autoComplete="off"
              disabled={isSending}
              placeholder="Nhắn tin cho trợ lý AI..."
              className="h-10 min-w-0 flex-1 rounded-full border border-input bg-background px-4 text-sm outline-none focus:ring-2 focus:ring-ring"
            />
            <button
              type="submit"
              disabled={!message.trim() || isSending}
              aria-label="Gửi tin nhắn"
              className="flex size-10 shrink-0 items-center justify-center rounded-full bg-primary text-primary-foreground disabled:opacity-50"
            >
              <Send className="size-4" />
            </button>
          </form>
          <p className="px-4 pb-2 text-center text-[10px] text-muted-foreground">Lịch sử được lưu trên thiết bị này.</p>
        </section>
      )}
      <button
        type="button"
        onClick={() => setOpen((value) => !value)}
        aria-expanded={open}
        aria-label={open ? "Đóng chat tư vấn chọn size" : "Mở chat tư vấn chọn size"}
        className="flex h-14 items-center gap-2 rounded-full bg-primary px-5 text-sm font-medium text-primary-foreground shadow-lg transition hover:scale-[1.02] hover:bg-primary/90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
      >
        {open ? <X className="size-5" /> : <MessageCircle className="size-5" />}
        <span>{open ? "Đóng chat" : "Tư vấn size"}</span>
      </button>
    </div>
  )
}
