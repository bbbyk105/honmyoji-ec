"use client";

import { useEffect } from "react";

import { useCart } from "@/components/cart/CartProvider";

/** カートを空にし終えた決済の控え。値は ID の末尾だけ（見分けるのに足りればよい） */
const STORAGE_KEY = "miroku-cleared";
const KEEP = 20;

function readCleared(): string[] {
  try {
    const value: unknown = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? "[]");
    return Array.isArray(value) ? value.filter((v): v is string => typeof v === "string") : [];
  } catch {
    return [];
  }
}

/**
 * 決済が済んだらカートを空にする。
 *
 * 買った品がカートに残っていると、次に開いたときにまだ買えるように見える。
 * 注文の確定は Webhook がやるので、ここは手元の表示を合わせるだけ。
 *
 * 空にするのは一つの決済につき一度だけ。この画面は後からもう一度開けるので、
 * そのあとにカートへ入れた品まで消さない。
 */
export function ClearCart({ sessionId }: { sessionId: string }) {
  const { clear } = useCart();
  useEffect(() => {
    const mark = sessionId.slice(-16);
    const cleared = readCleared();
    if (cleared.includes(mark)) return;
    try {
      clear();
      localStorage.setItem(STORAGE_KEY, JSON.stringify([...cleared, mark].slice(-KEEP)));
    } catch {
      // 保存領域が使えないブラウザでは、カートも残らない
    }
  }, [clear, sessionId]);
  return null;
}
