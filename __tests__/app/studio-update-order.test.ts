/**
 * @jest-environment node
 */

// 注文の保存（updateOrder）。発送日は「発送済み」を選んだときに一度だけ入れ、あとから追跡番号や
// 覚え書きを直しても動かさない。

export {};

jest.mock("server-only", () => ({}));
jest.mock("next/cache", () => ({ revalidatePath: jest.fn() }));
jest.mock("@/lib/studio-session", () => ({ requireSession: jest.fn(async () => {}) }));
jest.mock("@/lib/studio-notify", () => ({ notifyStudio: jest.fn() }));

type Actions = typeof import("@/app/studio/actions");

function load(): Actions {
  const saved = { ...process.env };
  process.env.SUPABASE_URL = "https://abc.supabase.co";
  process.env.SUPABASE_SERVICE_ROLE_KEY = "service-key";
  let mod!: Actions;
  jest.isolateModules(() => {
    mod = jest.requireActual<Actions>("@/app/studio/actions");
  });
  process.env = saved;
  return mod;
}

const SHIPPED_AT = "2026-10-01T03:00:00.000Z";

// ---- 偽物の orders（id = 7 の一行） ----------------
let order: Record<string, unknown>;

beforeEach(() => {
  order = { id: 7, status: "paid", tracking: null, memo: null, shipped_at: null };
  global.fetch = jest.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = new URL(String(input));
    const hit =
      url.searchParams.get("id") === "eq.7" &&
      (url.searchParams.get("shipped_at") !== "is.null" || order.shipped_at === null);
    if (init?.method === "PATCH" && hit) Object.assign(order, JSON.parse(String(init.body)));
    return new Response(null, { status: 204 });
  }) as unknown as typeof fetch;
});

function form(fields: Record<string, string>): FormData {
  const fd = new FormData();
  fd.set("id", "7");
  for (const [k, v] of Object.entries(fields)) fd.set(k, v);
  return fd;
}

describe("updateOrder の発送日", () => {
  it("「発送済み」を選んで保存した時刻が入る", async () => {
    const before = Date.now();
    const result = await load().updateOrder({}, form({ status: "shipped", tracking: "EE1" }));

    expect(result.error).toBeUndefined();
    expect(order).toMatchObject({ status: "shipped", tracking: "EE1" });
    expect(Date.parse(String(order.shipped_at))).toBeGreaterThanOrEqual(before);
  });

  it("発送済みの注文の追跡番号や覚え書きを直しても、発送日は変わらない", async () => {
    Object.assign(order, { status: "shipped", shipped_at: SHIPPED_AT });

    const result = await load().updateOrder({}, form({ status: "shipped", tracking: "EE2", memo: "再送" }));

    expect(result.error).toBeUndefined();
    expect(order).toMatchObject({ tracking: "EE2", memo: "再送", shipped_at: SHIPPED_AT });
  });

  it("「発送済み」以外に戻すと、発送日は空になる", async () => {
    Object.assign(order, { status: "shipped", shipped_at: SHIPPED_AT });

    await load().updateOrder({}, form({ status: "paid" }));

    expect(order).toMatchObject({ status: "paid", shipped_at: null });
  });
});
