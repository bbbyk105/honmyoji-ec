import { cleanup, render } from "@testing-library/react";

import { ClearCart } from "@/app/(site)/checkout/thank-you/ClearCart";
import { CartProvider } from "@/components/cart/CartProvider";
import { products, toCartPiece } from "@/data/products";

// 支払い済みの画面は後からもう一度開ける（履歴・ブックマーク・再読み込み）。カートを空にするのは
// 決済ごとに一度だけで、そのあとに入れた品は消さない。

const catalog = products.slice(0, 2).map(toCartPiece);
const FIRST = "cs_test_firstexample0001";
const SECOND = "cs_test_secondexample002";

const fill = () => localStorage.setItem("miroku-held", JSON.stringify([catalog[0].slug]));
const held = () => JSON.parse(localStorage.getItem("miroku-held") ?? "[]") as string[];

function open(sessionId: string) {
  render(
    <CartProvider catalog={catalog}>
      <ClearCart sessionId={sessionId} />
    </CartProvider>,
  );
  cleanup();
}

afterEach(() => {
  jest.restoreAllMocks();
  localStorage.clear();
});

it("初めて開いたときは空にする", () => {
  fill();
  open(FIRST);
  expect(held()).toEqual([]);
});

it("同じ決済の画面を開き直しても、そのあとに入れた品は消さない", () => {
  fill();
  open(FIRST);
  fill();
  open(FIRST);
  expect(held()).toEqual([catalog[0].slug]);
});

it("別の決済なら空にし、前の決済の画面を開き直しても消さない", () => {
  open(FIRST);
  fill();
  open(SECOND);
  expect(held()).toEqual([]);
  fill();
  open(FIRST);
  expect(held()).toEqual([catalog[0].slug]);
});

it("控えが壊れていても、空にする", () => {
  localStorage.setItem("miroku-cleared", "{");
  fill();
  open(FIRST);
  expect(held()).toEqual([]);
});

it("保存領域が使えなくても、画面を壊さない", () => {
  const denied = () => {
    throw new DOMException("denied", "SecurityError");
  };
  jest.spyOn(Storage.prototype, "getItem").mockImplementation(denied);
  jest.spyOn(Storage.prototype, "setItem").mockImplementation(denied);
  expect(() => open(FIRST)).not.toThrow();
});
