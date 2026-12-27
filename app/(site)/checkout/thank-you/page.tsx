import type { Metadata } from "next";
import { headers } from "next/headers";

import { Button } from "@/components/site/Button";
import { SHELL } from "@/components/site/Shell";
import { isLang, langFromAcceptLanguage, type Lang } from "@/lib/lang";
import { stripe } from "@/lib/stripe";
import { ClearCart } from "./ClearCart";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Your order",
  robots: { index: false, follow: false },
};

/**
 * Stripe の Checkout Session の ID の形。形の違う値では Stripe を呼ばない —— この画面は
 * 誰でも開けるので、でたらめな値ごとに店の鍵で Stripe の API を叩かせない（監査 16）。
 */
const SESSION_ID = /^cs_(test|live)_[A-Za-z0-9]{10,200}$/;

/**
 * 決済のあと。
 *
 * ここで注文を作らない —— 作るのは Webhook。客がこの画面まで戻ってこなくても
 * 注文は立っているし、この URL を後からもう一度開かれても二重にはならない。
 *
 * 注文を承ったと言い、カートを空にするのは、**支払い済みだと Stripe で確かめられたときだけ**
 * （Webhook と同じ `payment_status === "paid"`）。ID が無い・形が違う・未払い・取得に失敗、の
 * どれでも `Unconfirmed` を出す —— 払えていないかもしれないし、払えているかもしれない。
 *
 * 言語は決済を始めたときに決めたもの（決済の metadata.lang、`lib/lang.ts`）。確認メールと
 * 同じ言葉で書いてある（`lib/order-mail.ts` の `orderConfirmationMail`）。
 * 決済を読めなかったときだけ、決済を始めるときと同じ決まりでブラウザの言語から決める。
 */
export default async function ThankYouPage({
  searchParams,
}: {
  searchParams: Promise<{ session_id?: string }>;
}) {
  const { session_id: sessionId } = await searchParams;

  let name: string | null = null;
  let email: string | null = null;
  let lang: Lang | null = null;
  let paid = false;

  const client = stripe();
  if (client && sessionId && SESSION_ID.test(sessionId)) {
    try {
      const session = await client.checkout.sessions.retrieve(sessionId);
      paid = session.payment_status === "paid";
      name = session.customer_details?.name ?? null;
      email = session.customer_details?.email ?? null;
      if (isLang(session.metadata?.lang)) lang = session.metadata.lang;
    } catch (error) {
      console.error("[stripe] session の取得に失敗", error);
    }
  }

  if (!paid || !sessionId) {
    return <Unconfirmed lang={lang ?? langFromAcceptLanguage((await headers()).get("accept-language"))} />;
  }

  if (lang === "ja") {
    return (
      <div className={`${SHELL} flex min-h-[78vh] items-center`}>
        <ClearCart sessionId={sessionId} />
        {/* 和文は ch で測らない（DESIGN.md の Measure）。一行およそ 34 字 */}
        <section lang="ja" className="max-w-[560px] py-24">
          <p className="eyebrow font-jp">ご注文を承りました</p>
          <h1 className="mt-6 font-jp text-display font-light leading-[1.35] text-ivory">
            {name ? (
              <>
                {name} 様、
                <br />
                ありがとうございます。
              </>
            ) : (
              "ありがとうございます。"
            )}
          </h1>
          <p lang="en" className="mt-5 font-display text-[15px] font-light tracking-[0.04em] text-mist">
            Thank you.
          </p>

          <p className="mt-10 font-jp text-body leading-[2] text-bone">
            作品は数日のうちに、本妙寺から手で包んでお送りします。発送しましたら、追跡番号をメールでお知らせします。
            {email ? `ご注文の内容は ${email} にメールでお知らせします。` : ""}
          </p>

          <p className="mt-5 font-jp text-small leading-[2] text-mist">
            バッグはどれも、ひと巻きの畳縁から一つずつ作っています。お選びいただいたものと同じ作品は、二度と作られません。ご注文について変えたいことがあれば、お気軽にご連絡ください。寺の者が読んでお返事します。
          </p>

          <div className="mt-12 flex flex-wrap items-center gap-x-10 gap-y-4">
            <Button href="/collection">作品一覧へ</Button>
            <Button href="/contact">お問い合わせ</Button>
          </div>
        </section>
      </div>
    );
  }

  return (
    <div className={`${SHELL} flex min-h-[78vh] items-center`}>
      <ClearCart sessionId={sessionId} />
      <section className="max-w-[54ch] py-24">
        <p className="eyebrow">Order received</p>
        <h1 className="mt-6 font-display text-display font-light text-ivory">
          {name ? `Thank you, ${name}.` : "Thank you."}
        </h1>
        <p lang="ja" className="mt-5 font-jp text-[15px] tracking-[0.06em] text-mist">ありがとうございます</p>

        <p className="mt-10 font-sans text-body text-bone">
          The piece is yours. It leaves Honmyoji within a few days, wrapped by hand, and we write
          to you with the tracking number as soon as it is on its way.
          {email ? ` We will write to you at ${email} with the details of your order.` : ""}
        </p>

        <p className="mt-5 max-w-[48ch] font-sans text-small text-mist">
          Each bag is made from the edging of a single roll, so the one you chose will not be made
          again. If anything about the order needs changing, write back to us — a person reads it.
        </p>

        <div className="mt-12 flex flex-wrap items-center gap-x-10 gap-y-4">
          <Button href="/collection">The collection</Button>
          <Button href="/contact">Write to us</Button>
        </div>
      </section>
    </div>
  );
}

/**
 * 支払いを確かめられなかったとき。払えたとも払えていないとも言い切らない。
 * いちばん困るのは二度払うことなので、もう一度払わないことを先に書く。カートには触らない。
 */
function Unconfirmed({ lang }: { lang: Lang }) {
  if (lang === "ja") {
    return (
      <div className={`${SHELL} flex min-h-[78vh] items-center`}>
        <section lang="ja" className="max-w-[560px] py-24">
          <h1 className="font-jp text-section font-light leading-[1.5] text-ivory">
            お支払いを確認
            <br />
            できませんでした。
          </h1>
          <p className="mt-10 font-jp text-body leading-[2] text-bone">
            お支払いの手続きをされた方は、もう一度お支払いにならないでください。お支払いが済んでいれば、ご注文の確認をメールでお送りします。メールが届かないときは、お問い合わせからお知らせください。こちらでお調べします。
          </p>
          <div className="mt-12">
            <Button href="/contact">お問い合わせ</Button>
          </div>
        </section>
      </div>
    );
  }

  return (
    <div className={`${SHELL} flex min-h-[78vh] items-center`}>
      <section className="max-w-[54ch] py-24">
        <h1 className="font-display text-section font-light text-ivory">We could not confirm your payment.</h1>
        <p className="mt-10 font-sans text-body text-bone">
          If you have been through checkout, please do not pay again. If your payment went through, we
          will send the details of your order by email. If nothing arrives, write to us and we will look
          into it.
        </p>
        <div className="mt-12">
          <Button href="/contact">Write to us</Button>
        </div>
      </section>
    </div>
  );
}
