/**
 * @jest-environment node
 */

import { renderToStaticMarkup } from "react-dom/server";

// 注文完了と言い、カートを空にするのは、支払い済みだと Stripe で確かめられたときだけ。
// 確かめられないときに完了と言うと、払えていないのに払ったと思わせる。逆に「失敗」と言い切ると
// 二度払わせるので、もう一度払わないように書く。

const retrieve = jest.fn();
let hasKey = true;
let acceptLanguage = "en";

jest.mock("server-only", () => ({}));
jest.mock("next/headers", () => ({ headers: async () => new Headers({ "accept-language": acceptLanguage }) }));
jest.mock("@/lib/stripe", () => ({
  stripe: () => (hasKey ? { checkout: { sessions: { retrieve: (...args: unknown[]) => retrieve(...args) } } } : null),
}));
jest.mock("@/app/(site)/checkout/thank-you/ClearCart", () => ({ ClearCart: () => <i data-clear-cart="" /> }));

type Page = typeof import("@/app/(site)/checkout/thank-you/page");
const { default: ThankYouPage } = jest.requireActual<Page>("@/app/(site)/checkout/thank-you/page");

const ID = "cs_test_exampleexample";
const paid = {
  status: "complete",
  payment_status: "paid",
  customer_details: { name: "Alex Example", email: "alex@example.com" },
  metadata: { lang: "en" },
};

async function render(sessionId?: string): Promise<string> {
  return renderToStaticMarkup(await ThankYouPage({ searchParams: Promise.resolve({ session_id: sessionId }) }));
}

function expectUnconfirmed(html: string) {
  expect(html).not.toContain("data-clear-cart");
  expect(html).not.toContain("Order received");
  expect(html).not.toContain("The piece is yours");
  expect(html).toContain("do not pay again");
}

beforeEach(() => {
  retrieve.mockReset();
  hasKey = true;
  acceptLanguage = "en";
  jest.spyOn(console, "error").mockImplementation(() => {});
});
afterEach(() => jest.restoreAllMocks());

describe("支払い済みと確かめられないときは、完了と言わず、カートも空にしない", () => {
  it("session_id が無い", async () => {
    expectUnconfirmed(await render());
    expect(retrieve).not.toHaveBeenCalled();
  });

  it("session_id の形が違う（Stripe を呼ばない）", async () => {
    expectUnconfirmed(await render("example"));
    expect(retrieve).not.toHaveBeenCalled();
  });

  it("Stripe の鍵が無い", async () => {
    hasKey = false;
    expectUnconfirmed(await render(ID));
  });

  it("取得に失敗した", async () => {
    retrieve.mockRejectedValue(new Error("timeout"));
    expectUnconfirmed(await render(ID));
  });

  it.each(["open", "complete"])("未払い（%s）", async (status) => {
    retrieve.mockResolvedValue({ ...paid, status, payment_status: "unpaid" });
    expectUnconfirmed(await render(ID));
  });

  it("日本語の人には日本語で書く（決済の言語、取れなければブラウザの言語）", async () => {
    retrieve.mockResolvedValue({ ...paid, payment_status: "unpaid", metadata: { lang: "ja" } });
    const bySession = await render(ID);
    acceptLanguage = "ja,en;q=0.8";
    const byBrowser = await render();
    for (const html of [bySession, byBrowser]) {
      expect(html).not.toContain("data-clear-cart");
      expect(html).not.toContain("ご注文を承りました");
      expect(html).toContain("もう一度お支払いにならないでください");
    }
  });
});

describe("支払い済みなら、完了と言ってカートを空にする", () => {
  it("英語", async () => {
    retrieve.mockResolvedValue(paid);
    const html = await render(ID);
    expect(html).toContain("Order received");
    expect(html).toContain("Thank you, Alex Example.");
    expect(html).toContain("data-clear-cart");
    expect(html).not.toContain("do not pay again");
  });

  it("日本語", async () => {
    retrieve.mockResolvedValue({ ...paid, metadata: { lang: "ja" } });
    const html = await render(ID);
    expect(html).toContain("ご注文を承りました");
    expect(html).toContain("data-clear-cart");
  });
});
