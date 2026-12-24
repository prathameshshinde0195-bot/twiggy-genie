'use client';

import React, { Suspense, useCallback, useEffect, useRef, useState } from 'react';
import { useSearchParams } from 'next/navigation';
import Link from 'next/link';
import {
  Sparkles,
  Send,
  Plus,
  Trash2,
  ShoppingBag,
  ShieldCheck,
  ShieldAlert,
  Lock,
  MessageSquare,
  CheckCircle2,
  Clock,
  Minus,
} from 'lucide-react';
import { API_URL, apiFetch, formatInr, getStoredToken } from '@/lib/api';
import { useAuth } from '@/lib/auth-context';
import { DishCard } from '@/components/DishCard';
import { ToolTracePanel } from '@/components/ToolTracePanel';
import { VoiceControls } from '@/components/VoiceControls';
import type { AgentCard, ChatMessage, ToolTraceItem } from '@/lib/types';

function renderMarkdownLite(text: string) {
  return text.split('\n').map((line, i) => {
    const parts = line.split(/(\*\*[^*]+\*\*|\*[^*]+\*)/g).map((seg, j) => {
      if (seg.startsWith('**') && seg.endsWith('**')) {
        return <strong key={j} className="font-semibold text-stone-900">{seg.slice(2, -2)}</strong>;
      }
      if (seg.startsWith('*') && seg.endsWith('*') && seg.length > 2) {
        return <em key={j}>{seg.slice(1, -1)}</em>;
      }
      return seg;
    });
    return (
      <div key={i} className={line.trim() === '' ? 'h-2' : 'leading-relaxed'}>
        {parts}
      </div>
    );
  });
}

function ChatWorkspace() {
  const searchParams = useSearchParams();
  const { user, cart, refreshCart, setCart } = useAuth();
  const [conversations, setConversations] = useState<Array<{ id: string; title: string; updatedAt: string }>>([]);
  const [activeConvId, setActiveConvId] = useState<string | null>(null);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [input, setInput] = useState('');
  const [streaming, setStreaming] = useState(false);
  const [agentMode, setAgentMode] = useState<string | null>(null);
  const [ttsEnabled, setTtsEnabled] = useState(false);
  const [showMobileCart, setShowMobileCart] = useState(false);
  const [previewData, setPreviewData] = useState<any>(null);
  const [doubleConfirmChecked, setDoubleConfirmChecked] = useState(false);
  const [orderNotice, setOrderNotice] = useState<string | null>(null);
  const bottomRef = useRef<HTMLDivElement>(null);
  const initialPromptHandled = useRef(false);

  const loadConversations = useCallback(async () => {
    if (!user) return;
    try {
      const data = await apiFetch<{ conversations: Array<{ id: string; title: string; updatedAt: string }> }>(
        '/api/conversations'
      );
      setConversations(data.conversations);
    } catch {
      // ignore
    }
  }, [user]);

  useEffect(() => {
    void loadConversations();
  }, [loadConversations]);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, streaming]);

  const openConversation = async (id: string) => {
    try {
      const data = await apiFetch<{ conversation: { id: string; messages: ChatMessage[] } }>(
        `/api/conversations/${id}`
      );
      setActiveConvId(data.conversation.id);
      setMessages(data.conversation.messages ?? []);
    } catch {
      // ignore
    }
  };

  const deleteConversation = async (id: string, e: React.MouseEvent) => {
    e.stopPropagation();
    await apiFetch(`/api/conversations/${id}`, { method: 'DELETE' });
    if (activeConvId === id) {
      setActiveConvId(null);
      setMessages([]);
    }
    await loadConversations();
  };

  const speak = (text: string) => {
    if (!ttsEnabled || typeof window === 'undefined' || !('speechSynthesis' in window)) return;
    const cleaned = text.replace(/[*_`>#]/g, '').slice(0, 320);
    window.speechSynthesis.cancel();
    const utter = new SpeechSynthesisUtterance(cleaned);
    utter.lang = 'en-IN';
    window.speechSynthesis.speak(utter);
  };

  const sendMessage = useCallback(
    async (textOverride?: string, source: 'text' | 'voice' = 'text') => {
      const msg = (textOverride ?? input).trim();
      if (!msg || streaming || !user) return;
      setInput('');
      setStreaming(true);
      setOrderNotice(null);

      const userMsg: ChatMessage = { id: `u-${Date.now()}`, role: 'user', content: msg };
      const assistantId = `a-${Date.now()}`;
      const assistantPlaceholder: ChatMessage = {
        id: assistantId,
        role: 'assistant',
        content: '',
        toolTraces: [],
        cards: [],
      };
      setMessages((prev) => [...prev, userMsg, assistantPlaceholder]);

      try {
        const token = getStoredToken();
        const res = await fetch(`${API_URL}/api/chat/stream`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            ...(token ? { Authorization: `Bearer ${token}` } : {}),
          },
          body: JSON.stringify({
            message: msg,
            conversationId: activeConvId ?? undefined,
            source,
          }),
        });

        if (!res.ok || !res.body) {
          throw new Error(`Streaming failed (${res.status})`);
        }

        const reader = res.body.getReader();
        const decoder = new TextDecoder();
        let buffer = '';
        let fullText = '';

        while (true) {
          const { done, value } = await reader.read();
          if (done) break;
          buffer += decoder.decode(value, { stream: true });
          const frames = buffer.split('\n\n');
          buffer = frames.pop() ?? '';

          for (const frame of frames) {
            const line = frame.split('\n').find((l) => l.startsWith('data: '));
            if (!line) continue;
            const payload = JSON.parse(line.slice(6));

            if (payload.type === 'meta') {
              setActiveConvId(payload.conversationId);
              setAgentMode(`${payload.mode} · ${payload.model}`);
            } else if (payload.type === 'tool_start') {
              const tr = payload.trace as ToolTraceItem;
              setMessages((prev) =>
                prev.map((m) =>
                  m.id === assistantId
                    ? { ...m, toolTraces: [...(m.toolTraces ?? []), tr] }
                    : m
                )
              );
            } else if (payload.type === 'tool_end') {
              const tr = payload.trace as ToolTraceItem;
              setMessages((prev) =>
                prev.map((m) => {
                  if (m.id !== assistantId) return m;
                  const existing = m.toolTraces ?? [];
                  const idx = existing.findIndex((x) => x.id === tr.id);
                  const next = idx >= 0 ? existing.map((x, i) => (i === idx ? tr : x)) : [...existing, tr];
                  return { ...m, toolTraces: next };
                })
              );
            } else if (payload.type === 'token') {
              fullText += payload.delta;
              setMessages((prev) =>
                prev.map((m) => (m.id === assistantId ? { ...m, content: fullText } : m))
              );
            } else if (payload.type === 'cards') {
              const cards = payload.cards as AgentCard[];
              const previewCard = cards.find((c) => c.type === 'cart_preview');
              if (previewCard) {
                setPreviewData(previewCard.data);
                setDoubleConfirmChecked(false);
              }
              setMessages((prev) =>
                prev.map((m) => (m.id === assistantId ? { ...m, cards } : m))
              );
            } else if (payload.type === 'done') {
              setActiveConvId(payload.conversationId);
              speak(fullText);
            } else if (payload.type === 'error') {
              setMessages((prev) =>
                prev.map((m) =>
                  m.id === assistantId ? { ...m, content: `Error: ${payload.message}` } : m
                )
              );
            }
          }
        }

        await refreshCart();
        await loadConversations();
      } catch (e) {
        setMessages((prev) =>
          prev.map((m) =>
            m.id === assistantId
              ? { ...m, content: e instanceof Error ? e.message : 'Something went wrong.' }
              : m
          )
        );
      } finally {
        setStreaming(false);
      }
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [activeConvId, input, streaming, user, refreshCart, loadConversations, ttsEnabled]
  );

  useEffect(() => {
    const q = searchParams.get('q');
    if (q && user && !initialPromptHandled.current) {
      initialPromptHandled.current = true;
      void sendMessage(q);
    }
  }, [searchParams, user, sendMessage]);

  const handleAddDish = async (dishId: string) => {
    try {
      const updated = await apiFetch<any>('/api/cart/items', {
        method: 'POST',
        body: JSON.stringify({ dishId, quantity: 1 }),
      });
      setCart(updated);
      setPreviewData(null);
    } catch (e: any) {
      if (e?.code === 'CROSS_RESTAURANT_CART') {
        if (confirm('Switch restaurant and clear current cart?')) {
          const updated = await apiFetch<any>('/api/cart/items', {
            method: 'POST',
            body: JSON.stringify({ dishId, quantity: 1, replaceCart: true }),
          });
          setCart(updated);
          setPreviewData(null);
        }
        return;
      }
      throw e;
    }
  };

  const handleQtyChange = async (itemId: string, qty: number) => {
    if (qty <= 0) {
      const updated = await apiFetch<any>(`/api/cart/items/${itemId}`, { method: 'DELETE' });
      setCart(updated);
    } else {
      const updated = await apiFetch<any>(`/api/cart/items/${itemId}`, {
        method: 'PATCH',
        body: JSON.stringify({ quantity: qty }),
      });
      setCart(updated);
    }
    setPreviewData(null);
  };

  const handlePreviewOrder = async () => {
    try {
      const preview = await apiFetch<any>('/api/orders/preview', { method: 'POST', body: JSON.stringify({}) });
      setPreviewData(preview);
      setDoubleConfirmChecked(false);
    } catch (e) {
      setOrderNotice(e instanceof Error ? e.message : 'Preview failed');
    }
  };

  const handleConfirmPlaceOrder = async () => {
    if (!previewData?.confirmationId) return;
    if (previewData.requiresDoubleConfirm && !doubleConfirmChecked) {
      setOrderNotice('Please check the extra confirmation box for orders above ₹2,000.');
      return;
    }
    try {
      const order = await apiFetch<any>('/api/orders/confirm', {
        method: 'POST',
        body: JSON.stringify({
          confirmationId: previewData.confirmationId,
          paymentMethod: 'UPI',
          highValueConfirmed: Boolean(previewData.requiresDoubleConfirm && doubleConfirmChecked),
        }),
      });
      setPreviewData(null);
      setDoubleConfirmChecked(false);
      setOrderNotice(`Order ${order.orderNumber} placed!`);
      await refreshCart();
      setMessages((prev) => [
        ...prev,
        {
          id: `ord-${Date.now()}`,
          role: 'assistant',
          content: `Confirmed! Order **${order.orderNumber}** placed (${formatInr(order.pricing.totalAmount)}, ETA **${order.eta.etaMinutes}m**).`,
          cards: [{ type: 'order', data: order }],
        },
      ]);
    } catch (e) {
      setOrderNotice(e instanceof Error ? e.message : 'Order failed');
    }
  };

  if (!user) {
    return (
      <div className="mx-auto max-w-xl px-4 py-20 text-center">
        <Sparkles className="mx-auto h-10 w-10 text-orange-600" />
        <h1 className="mt-3 text-2xl font-bold text-stone-900">Sign in to chat with Twiggy Genie</h1>
        <p className="mt-2 text-sm text-stone-600">
          Genie binds every MCP tool call to your authenticated dietary &amp; allergen safety profile.
        </p>
        <div className="mt-6 flex justify-center gap-3">
          <Link href="/login" className="rounded-xl bg-orange-600 px-5 py-2.5 text-sm font-bold text-white">Log in</Link>
          <Link href="/signup" className="rounded-xl border border-stone-300 bg-white px-5 py-2.5 text-sm font-semibold">Sign up</Link>
        </div>
      </div>
    );
  }

  const starters = [
    'Order something spicy under ₹300 arriving in 35 minutes',
    'Kuch light Jain lunch suggest karo under ₹350',
    'I want prawn curry',
    'Order from Spice House 7, whatever they recommend',
    'Track my order',
  ];

  const CartPanel = (
    <div className="flex h-full flex-col">
      <div className="flex items-center justify-between border-b border-stone-200 px-4 py-3">
        <div className="flex items-center gap-2 font-bold text-stone-900">
          <ShoppingBag className="h-4 w-4 text-orange-600" />
          Live Cart
        </div>
        <span className="rounded-full bg-emerald-100 px-2 py-0.5 text-[10px] font-bold uppercase text-emerald-800">
          {user.profile.diet}
        </span>
      </div>

      <div className="flex-1 space-y-3 overflow-y-auto p-4">
        {!cart || cart.items.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-stone-300 p-6 text-center text-xs text-stone-500">
            Your cart is empty. Ask Genie for safe recommendations or click <strong>Add</strong> on any dish card.
          </div>
        ) : (
          <>
            {cart.restaurant && (
              <div className="rounded-xl bg-stone-50 px-3 py-2 text-xs">
                <div className="font-bold text-stone-900">{cart.restaurant.name}</div>
                <div className="flex items-center gap-2 text-stone-500">
                  <span>{cart.restaurant.cuisine}</span>
                  {cart.eta && (
                    <span className="flex items-center gap-1">
                      <Clock className="h-3 w-3" /> {cart.eta.etaMinutes}m ETA
                    </span>
                  )}
                </div>
              </div>
            )}

            <div className="space-y-2">
              {cart.items.map((item) => (
                <div key={item.id} className="flex items-center justify-between gap-2 rounded-xl border border-stone-200 bg-white p-2.5 text-xs">
                  <div className="min-w-0 flex-1">
                    <div className="truncate font-semibold text-stone-900">{item.name}</div>
                    <div className="text-stone-500">{formatInr(item.unitPrice)} each</div>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <button onClick={() => handleQtyChange(item.id, item.quantity - 1)} className="rounded border border-stone-200 p-1 hover:bg-stone-100">
                      <Minus className="h-3 w-3" />
                    </button>
                    <span className="w-5 text-center font-bold">{item.quantity}</span>
                    <button onClick={() => handleQtyChange(item.id, item.quantity + 1)} className="rounded border border-stone-200 p-1 hover:bg-stone-100">
                      <Plus className="h-3 w-3" />
                    </button>
                  </div>
                  <div className="w-14 text-right font-bold text-stone-900">{formatInr(item.lineTotal)}</div>
                </div>
              ))}
            </div>

            <div className="space-y-1.5 rounded-xl bg-stone-50 p-3 text-xs">
              <div className="flex justify-between text-stone-600"><span>Subtotal</span><span>{formatInr(cart.pricing.subtotal)}</span></div>
              <div className="flex justify-between text-stone-600"><span>Delivery</span><span>{cart.pricing.deliveryFee === 0 ? 'FREE' : formatInr(cart.pricing.deliveryFee)}</span></div>
              <div className="flex justify-between text-stone-600"><span>Taxes (5%)</span><span>{formatInr(cart.pricing.taxes)}</span></div>
              <div className="flex justify-between border-t border-stone-200 pt-1.5 text-sm font-bold text-stone-900">
                <span>Total Payable</span><span>{formatInr(cart.pricing.totalAmount)}</span>
              </div>
            </div>

            {cart.safetyStatus.exceedsBudget && (
              <div className="flex items-start gap-1.5 rounded-xl bg-amber-50 p-2.5 text-[11px] font-medium text-amber-800">
                <ShieldAlert className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                Exceeds your default budget ({formatInr(user.profile.defaultBudget)}).
              </div>
            )}

            {previewData ? (
              <div className="space-y-2.5 rounded-xl border border-orange-300 bg-orange-50/70 p-3 text-xs">
                <div className="flex items-center gap-1.5 font-bold text-orange-900">
                  <Lock className="h-3.5 w-3.5" /> Confirmation Ready
                </div>
                <div className="font-mono text-[10px] text-stone-600">
                  ID: {String(previewData.confirmationId).slice(0, 18)}…
                </div>
                <div className="text-stone-700">
                  Final total: <strong>{formatInr(previewData.pricing?.totalAmount ?? 0)}</strong> · ETA{' '}
                  <strong>{previewData.eta?.etaMinutes}m</strong>
                </div>
                {previewData.requiresDoubleConfirm && (
                  <label className="flex items-start gap-2 rounded-lg bg-red-50 p-2 text-[11px] font-semibold text-red-800">
                    <input
                      type="checkbox"
                      checked={doubleConfirmChecked}
                      onChange={(e) => setDoubleConfirmChecked(e.target.checked)}
                      className="mt-0.5"
                    />
                    Extra confirmation: I explicitly approve this order exceeding ₹2,000.
                  </label>
                )}
                <button
                  onClick={handleConfirmPlaceOrder}
                  className="w-full rounded-lg bg-emerald-600 py-2 font-bold text-white transition hover:bg-emerald-700"
                >
                  Confirm &amp; Place Order
                </button>
              </div>
            ) : (
              <button
                onClick={handlePreviewOrder}
                className="w-full rounded-xl bg-orange-600 py-2.5 text-xs font-bold text-white transition hover:bg-orange-700"
              >
                Preview Order &amp; Generate Confirmation ID
              </button>
            )}
          </>
        )}

        {orderNotice && (
          <div className="flex items-center gap-1.5 rounded-xl bg-emerald-50 p-2.5 text-xs font-semibold text-emerald-800">
            <CheckCircle2 className="h-4 w-4 shrink-0" />
            <span>{orderNotice}</span>
          </div>
        )}
      </div>

      <div className="border-t border-stone-200 bg-stone-50 px-4 py-2.5 text-[11px] text-stone-500">
        <div className="flex items-center gap-1.5 font-medium text-emerald-700">
          <ShieldCheck className="h-3.5 w-3.5" /> Server-verified MCP guardrails active
        </div>
        {user.profile.allergens.length > 0 && (
          <div className="mt-0.5">Blocked allergens: {user.profile.allergens.join(', ')}</div>
        )}
      </div>
    </div>
  );

  return (
    <div className="flex h-[calc(100vh-4rem)] overflow-hidden bg-[#fafaf9]">
      {/* Left Sidebar: Conversations */}
      <aside className="hidden w-64 shrink-0 flex-col border-r border-stone-200 bg-white lg:flex">
        <div className="p-3">
          <button
            onClick={() => {
              setActiveConvId(null);
              setMessages([]);
              setPreviewData(null);
            }}
            className="flex w-full items-center justify-center gap-2 rounded-xl bg-stone-900 px-3 py-2.5 text-xs font-bold text-white transition hover:bg-stone-800"
          >
            <Plus className="h-4 w-4" /> New Chat
          </button>
        </div>
        <div className="flex-1 space-y-1 overflow-y-auto px-2 pb-4">
          {conversations.map((c) => (
            <button
              key={c.id}
              onClick={() => openConversation(c.id)}
              className={`group flex w-full items-center justify-between rounded-lg px-2.5 py-2 text-left text-xs transition ${
                activeConvId === c.id ? 'bg-orange-50 font-semibold text-orange-800' : 'text-stone-600 hover:bg-stone-100'
              }`}
            >
              <span className="flex min-w-0 items-center gap-2">
                <MessageSquare className="h-3.5 w-3.5 shrink-0 opacity-60" />
                <span className="truncate">{c.title}</span>
              </span>
              <Trash2
                onClick={(e) => deleteConversation(c.id, e)}
                className="h-3.5 w-3.5 shrink-0 opacity-0 transition hover:text-red-600 group-hover:opacity-100"
              />
            </button>
          ))}
        </div>
      </aside>

      {/* Center: Streaming Chat & Tool Trace */}
      <section className="flex min-w-0 flex-1 flex-col">
        <div className="flex items-center justify-between border-b border-stone-200 bg-white px-4 py-2.5">
          <div className="flex items-center gap-2">
            <Sparkles className="h-4 w-4 text-orange-600" />
            <span className="text-sm font-bold text-stone-900">Twiggy Genie</span>
            {agentMode && (
              <span className="hidden rounded-full bg-stone-100 px-2 py-0.5 font-mono text-[10px] text-stone-500 sm:inline">
                {agentMode}
              </span>
            )}
          </div>
          <button
            onClick={() => setShowMobileCart((v) => !v)}
            className="flex items-center gap-1.5 rounded-lg border border-stone-200 px-2.5 py-1 text-xs font-semibold text-stone-700 xl:hidden"
          >
            <ShoppingBag className="h-3.5 w-3.5 text-orange-600" />
            Cart ({cart?.items?.reduce((s, i) => s + i.quantity, 0) ?? 0})
          </button>
        </div>

        <div className="flex-1 space-y-4 overflow-y-auto p-4 sm:p-6">
          {messages.length === 0 ? (
            <div className="mx-auto max-w-xl py-8 text-center">
              <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-gradient-to-br from-orange-500 to-amber-500 text-white shadow-lg shadow-orange-200">
                <Sparkles className="h-7 w-7" />
              </div>
              <h2 className="mt-4 text-xl font-bold text-stone-900">
                What are you craving, {user.name.split(' ')[0]}?
              </h2>
              <p className="mt-1 text-sm text-stone-500">
                Speak, type in English or Hinglish. Every tool call runs through our hardened MCP server.
              </p>
              <div className="mt-6 flex flex-wrap justify-center gap-2">
                {starters.map((s) => (
                  <button
                    key={s}
                    onClick={() => void sendMessage(s)}
                    className="rounded-xl border border-stone-200 bg-white px-3.5 py-2 text-xs font-medium text-stone-700 shadow-sm transition hover:border-orange-300 hover:bg-orange-50"
                  >
                    {s}
                  </button>
                ))}
              </div>
            </div>
          ) : (
            messages.map((m) => (
              <div key={m.id} className={`flex ${m.role === 'user' ? 'justify-end' : 'justify-start'}`}>
                <div className={`max-w-[92%] space-y-2 sm:max-w-[82%] ${m.role === 'user' ? 'items-end' : 'items-start'}`}>
                  {m.role === 'assistant' && m.toolTraces && m.toolTraces.length > 0 && (
                    <ToolTracePanel traces={m.toolTraces} />
                  )}
                  <div
                    className={`rounded-2xl px-4 py-3 text-sm shadow-sm ${
                      m.role === 'user'
                        ? 'rounded-tr-sm bg-orange-600 text-white'
                        : 'rounded-tl-sm border border-stone-200 bg-white text-stone-800'
                    }`}
                  >
                    {m.content ? renderMarkdownLite(m.content) : streaming ? 'Thinking & verifying guardrails…' : ''}
                  </div>

                  {m.cards && m.cards.length > 0 && (
                    <div className="space-y-2 pt-1">
                      {m.cards
                        .filter((c) => c.type === 'safety_alert')
                        .map((c, idx) => (
                          <div key={idx} className="flex items-start gap-2 rounded-xl border border-amber-300 bg-amber-50 p-3 text-xs font-medium text-amber-900">
                            <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0" />
                            <div>
                              <div className="font-bold">{c.data.title}</div>
                              <div>{c.data.message}</div>
                            </div>
                          </div>
                        ))}

                      {m.cards.some((c) => c.type === 'dish') && (
                        <div className="grid gap-2.5 sm:grid-cols-2">
                          {m.cards
                            .filter((c) => c.type === 'dish')
                            .slice(0, 6)
                            .map((c, idx) => (
                              <DishCard key={`${c.data.id}-${idx}`} dish={c.data as any} onAdd={handleAddDish} compact />
                            ))}
                        </div>
                      )}

                      {m.cards
                        .filter((c) => c.type === 'order')
                        .map((c, idx) => (
                          <Link
                            key={idx}
                            href={`/orders/${c.data.id}`}
                            className="flex items-center justify-between rounded-xl border border-emerald-200 bg-emerald-50 p-3 text-xs transition hover:bg-emerald-100"
                          >
                            <div>
                              <div className="font-bold text-emerald-900">
                                Order {c.data.orderNumber} · {c.data.status}
                              </div>
                              <div className="text-emerald-700">
                                {c.data.restaurant?.name} · {formatInr(c.data.pricing?.totalAmount ?? 0)}
                              </div>
                            </div>
                            <span className="font-bold text-emerald-800">Track Live →</span>
                          </Link>
                        ))}
                    </div>
                  )}
                </div>
              </div>
            ))
          )}
          <div ref={bottomRef} />
        </div>

        {/* Input Composer */}
        <form
          onSubmit={(e) => {
            e.preventDefault();
            void sendMessage();
          }}
          className="border-t border-stone-200 bg-white p-3 sm:p-4"
        >
          <div className="mx-auto flex max-w-4xl items-center gap-2 rounded-2xl border border-stone-300 bg-stone-50 p-1.5 pl-3 focus-within:border-orange-500 focus-within:bg-white focus-within:ring-2 focus-within:ring-orange-100">
            <input
              value={input}
              onChange={(e) => setInput(e.target.value)}
              disabled={streaming}
              placeholder='Ask Genie… e.g. "Spicy veg under ₹300, no peanuts" or Hinglish'
              className="flex-1 bg-transparent py-2 text-sm outline-none"
            />
            <VoiceControls
              ttsEnabled={ttsEnabled}
              onToggleTts={() => setTtsEnabled((v) => !v)}
              onTranscript={(text) => {
                setInput(text);
                void sendMessage(text, 'voice');
              }}
            />
            <button
              type="submit"
              disabled={streaming || !input.trim()}
              className="flex h-10 w-10 items-center justify-center rounded-xl bg-orange-600 text-white transition hover:bg-orange-700 disabled:opacity-50"
            >
              <Send className="h-4 w-4" />
            </button>
          </div>
        </form>
      </section>

      {/* Right Sidebar: Live Cart */}
      <aside className="hidden w-80 shrink-0 border-l border-stone-200 bg-white xl:block">
        {CartPanel}
      </aside>

      {/* Mobile Cart Drawer */}
      {showMobileCart && (
        <div className="fixed inset-0 z-50 flex justify-end bg-black/40 xl:hidden" onClick={() => setShowMobileCart(false)}>
          <div className="h-full w-80 bg-white shadow-2xl" onClick={(e) => e.stopPropagation()}>
            {CartPanel}
          </div>
        </div>
      )}
    </div>
  );
}

export default function ChatPage() {
  return (
    <Suspense fallback={<div className="p-8 text-sm text-stone-500">Loading Genie workspace…</div>}>
      <ChatWorkspace />
    </Suspense>
  );
}
