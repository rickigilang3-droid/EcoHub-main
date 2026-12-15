"use client";

import { useState, useRef, useEffect } from "react";
import { Bot, X, Send, User, Loader2 } from "lucide-react";
import { usePathname } from "next/navigation";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { safeFetchJson } from "@/lib/api";
import { INITIAL_STATIONS } from "@/lib/rw-stations";

const API = process.env.NEXT_PUBLIC_API_URL || "http://localhost:5000";

interface ChatMessage {
  sender: "user" | "bot";
  text: string;
  time: string;
}

function formatMarkdownText(text: string) {
  const parts = text.split(/(\*\*.*?\*\*|\*.*?\*|\n)/g);
  return parts.map((part, index) => {
    if (part.startsWith("**") && part.endsWith("**")) {
      return <strong key={index} className="font-bold">{part.slice(2, -2)}</strong>;
    }
    if (part.startsWith("*") && part.endsWith("*")) {
      return <em key={index} className="italic opacity-90">{part.slice(1, -1)}</em>;
    }
    if (part === "\n") {
      return <br key={index} />;
    }
    return part;
  });
}

export function ChatWidget() {
  const pathname = usePathname();
  const [isOpen, setIsOpen] = useState(false);
  const [marketplaceResultsVisible, setMarketplaceResultsVisible] = useState(false);
  const [messages, setMessages] = useState<ChatMessage[]>([
    {
      sender: "bot",
      text: "**Halo! Saya Eco-Assistant**\n\nTanyakan lokasi/jadwal Pos RW, cara memilah sampah, nilai dan penukaran Eco-Points, produk Marketplace, kegiatan, badge, atau layanan B2B.",
      time: new Date().toLocaleTimeString("id-ID", { hour: "2-digit", minute: "2-digit" }),
    },
  ]);
  const [input, setInput] = useState("");
  const [loading, setLoading] = useState(false);
  const chatEndRef = useRef<HTMLDivElement>(null);
  const hideFloatingAction =
    pathname.startsWith("/checkout") ||
    (pathname === "/marketplace" && marketplaceResultsVisible);

  useEffect(() => {
    if (pathname !== "/marketplace") return;

    const results = document.getElementById("marketplace-product-results");
    if (!results) return;

    const observer = new IntersectionObserver(([entry]) => {
      const resultsAreVisible = entry.isIntersecting;
      setMarketplaceResultsVisible(resultsAreVisible);
      if (resultsAreVisible) setIsOpen(false);
    });

    observer.observe(results);
    return () => observer.disconnect();
  }, [pathname]);

  const getProfileRw = () => {
    try {
      const storedUser: unknown = JSON.parse(localStorage.getItem("user") || "null");
      if (typeof storedUser === "object" && storedUser !== null && "rw" in storedUser && typeof storedUser.rw === "string") {
        return storedUser.rw;
      }
    } catch (error) {
      console.warn("Could not read the saved RW for Eco-Assistant:", error);
    }

    return undefined;
  };

  useEffect(() => {
    if (isOpen) {
      chatEndRef.current?.scrollIntoView({ behavior: "smooth" });
    }
  }, [messages, isOpen]);

  const handleSend = async (textToSend?: string) => {
    const msg = textToSend || input;
    if (!msg.trim() || loading) return;

    const timeStr = new Date().toLocaleTimeString("id-ID", { hour: "2-digit", minute: "2-digit" });
    const newMsg: ChatMessage = { sender: "user", text: msg, time: timeStr };
    setMessages((prev) => [...prev, newMsg]);
    if (!textToSend) setInput("");
    setLoading(true);

    try {
      const res = await fetch(`${API}/api/chat`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          message: msg,
          userRw: getProfileRw(),
          stations: INITIAL_STATIONS.map(({ rwCode, rw, name, areaLabel, address, status, schedule, pic_name }) => ({
            rwCode,
            rw,
            name,
            areaLabel,
            address,
            status,
            schedule,
            pic_name,
          })),
        }),
      });
      const data = await safeFetchJson(res);

      if (data.success && data.data?.reply) {
        setMessages((prev) => [
          ...prev,
          {
            sender: "bot",
            text: data.data.reply,
            time: new Date().toLocaleTimeString("id-ID", { hour: "2-digit", minute: "2-digit" }),
          },
        ]);
      } else {
        setMessages((prev) => [
          ...prev,
          {
            sender: "bot",
            text: data.message || "Maaf, jawaban belum tersedia. Coba tanyakan dengan kalimat yang lebih singkat.",
            time: timeStr,
          },
        ]);
      }
    } catch {
      setMessages((prev) => [
        ...prev,
        {
          sender: "bot",
          text: "Koneksi ke Eco-Assistant terputus. Periksa jaringan lalu coba kirim pesan lagi.",
          time: timeStr,
        },
      ]);
    } finally {
      setLoading(false);
    }
  };

  const suggestions = [
    "Pos RW 04 buka kapan?",
    "Sampah apa saja yang diterima?",
    "Bagaimana memilah botol PET?",
    "Berapa poin minyak jelantah per kg?",
    "Berapa nilai 1 Eco-Point?",
    "Cara bayar produk pakai poin?",
    "Produk apa yang tersedia?",
    "Ada kegiatan Volunteer Hub?",
    "Poin setoran saya belum masuk",
  ];

  return (
    <>
      {/* Floating Action Button */}
      {!hideFloatingAction && <button
        type="button"
        onClick={() => setIsOpen(!isOpen)}
        className={`fixed bottom-20 right-5 z-[80] h-12 w-12 items-center justify-center rounded-full bg-primary text-primary-foreground shadow-lg transition-all duration-300 hover:bg-primary/90 md:bottom-6 md:right-6 ${
          pathname.startsWith("/b2b") ? "hidden md:flex" : "flex"
        }`}
        aria-label="Tanya AI Eco-Assistant"
        aria-expanded={isOpen}
        aria-controls="eco-assistant-panel"
      >
        {isOpen ? (
          <X className="h-6 w-6" />
        ) : (
          <div className="relative">
            <Bot className="h-7 w-7 text-white" />
            <span className="absolute -top-1 -right-1 w-3 h-3 bg-accent rounded-full animate-ping" />
            <span className="absolute -top-1 -right-1 w-3 h-3 bg-accent rounded-full" />
          </div>
        )}
      </button>}

      {/* Chat Window */}
      {isOpen && !hideFloatingAction && (
        <div id="eco-assistant-panel" role="dialog" aria-label="Eco-Assistant" className="fixed bottom-36 right-4 z-[80] flex h-[480px] max-h-[calc(100dvh-14rem)] w-[calc(100vw-2rem)] max-w-sm flex-col overflow-hidden rounded-2xl border border-border bg-card shadow-2xl transition-all duration-300 sm:max-w-md sm:h-[520px] md:bottom-24 md:right-6">
          {/* Header */}
          <div className="bg-card border-b border-border p-4 flex items-center justify-between">
            <div className="flex items-center gap-3">
              <div className="w-8 h-8 bg-muted rounded-full flex items-center justify-center">
                <Bot className="h-4 w-4 text-muted-foreground" />
              </div>
              <div>
                <h3 className="font-medium text-sm text-foreground flex items-center gap-1.5">
                  Eco-Assistant
                </h3>
              </div>
            </div>
            <button type="button" aria-label="Tutup Eco-Assistant" onClick={() => setIsOpen(false)} className="flex h-10 w-10 items-center justify-center rounded-full text-muted-foreground transition-colors hover:bg-muted hover:text-foreground">
              <X className="h-4 w-4" />
            </button>
          </div>

          {/* Messages Area */}
          <div className="flex-1 p-4 overflow-y-auto space-y-4 text-sm bg-muted/30">
            {messages.map((m, i) => (
              <div
                key={i}
                className={`flex gap-2.5 ${m.sender === "user" ? "justify-end" : "justify-start"}`}
              >
                {m.sender === "bot" && (
                  <div className="w-7 h-7 bg-primary/10 rounded-full flex items-center justify-center flex-shrink-0 mt-1">
                    <Bot className="h-4 w-4 text-primary" />
                  </div>
                )}
                <div
                  className={`max-w-[80%] rounded-md px-4 py-2.5 ${
                    m.sender === "user"
                      ? "bg-primary text-primary-foreground"
                      : "bg-card text-foreground border border-border shadow-sm"
                  }`}
                >
                  <div className="leading-relaxed">{formatMarkdownText(m.text)}</div>
                  <p
                    className={`text-[10px] mt-1 text-right ${
                      m.sender === "user" ? "text-white/70" : "text-muted-foreground"
                    }`}
                  >
                    {m.time}
                  </p>
                </div>
                {m.sender === "user" && (
                  <div className="w-7 h-7 bg-muted rounded-full flex items-center justify-center flex-shrink-0 mt-1">
                    <User className="h-4 w-4 text-muted-foreground" />
                  </div>
                )}
              </div>
            ))}
            {loading && (
              <div className="flex gap-2.5 justify-start">
                <div className="w-7 h-7 bg-primary/10 rounded-full flex items-center justify-center flex-shrink-0">
                  <Bot className="h-4 w-4 text-primary" />
                </div>
                <div className="bg-card rounded-md px-4 py-2.5 border border-border flex items-center gap-2 text-muted-foreground">
                  <Loader2 className="h-4 w-4 animate-spin text-muted-foreground" />
                  <span className="text-xs">Mengetik...</span>
                </div>
              </div>
            )}
            <div ref={chatEndRef} />
          </div>

          {/* Quick Suggestions */}
          <div className="px-3 py-2 bg-white dark:bg-slate-900 border-t border-slate-100 dark:border-slate-800 flex gap-1.5 overflow-x-auto scrollbar-hide">
            {suggestions.map((s, idx) => (
              <button
                key={idx}
                type="button"
                onClick={() => handleSend(s)}
                disabled={loading}
                className="text-xs bg-muted hover:bg-muted/80 text-muted-foreground px-2.5 py-1.5 rounded-md whitespace-nowrap flex-shrink-0 font-medium transition-colors disabled:cursor-not-allowed disabled:opacity-50"
              >
                {s}
              </button>
            ))}
          </div>

          {/* Input Bar */}
          <div className="p-3 bg-card border-t border-border flex gap-2">
            <Input
              placeholder="Tanya tentang pos, sampah, poin, produk, atau kegiatan..."
              value={input}
              onChange={(e) => setInput(e.target.value)}
              onKeyDown={(e) => e.key === "Enter" && handleSend()}
              maxLength={2000}
              className="flex-1 text-sm h-10"
              disabled={loading}
            />
            <Button
              size="icon"
              onClick={() => handleSend()}
              disabled={loading || !input.trim()}
              className="h-10 w-10 rounded-xl"
            >
              <Send className="h-4 w-4" />
            </Button>
          </div>
        </div>
      )}
    </>
  );
}

export default ChatWidget;
