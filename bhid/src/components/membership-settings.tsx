"use client";

import { useEffect, useState, type FormEvent } from "react";

import MembershipTierSeal from "@/components/membership-tier-seal";
import ProfileVerificationBadges from "@/components/profile-verification-badges";
import { PAID_MEMBERSHIP_TIERS, type PaidMembershipTier } from "@/lib/membership";

type PaidTier = PaidMembershipTier;

type MembershipResponse = {
  membership: {
    tier: string;
    expires_at: string | null;
    verification_level: number;
    display_name: string | null;
    username: string | null;
  };
  wallet: { address: string | null; verified: boolean };
  payment: {
    configured: boolean;
    mint: string | null;
    treasury: string | null;
    prices: Record<PaidTier, string>;
    durationDays: number;
  };
};

const tierNames: Record<PaidTier, string> = {
  PREMIUM: "Premium",
  GOLD: "Gold",
  PLATINUM: "Platinum",
  DIAMOND: "Diamond",
};

function getErrorMessage(payload: unknown) {
  if (typeof payload === "object" && payload !== null && "error" in payload) {
    switch (payload.error) {
      case "payment_pending":
        return "The payment is not finalized yet. Wait a little and submit the same signature again.";
      case "payment_not_valid":
        return "BHID could not verify this HBT payment: " +
          ("message" in payload && typeof payload.message === "string"
            ? payload.message
            : "the transaction does not match the selected tier.");
      case "payment_already_used":
        return "This transaction has already been used for a membership.";
      case "verified_payer_wallet_required":
        return "The wallet that sent HBT must be linked and verified on the BHID account that should receive membership.";
      case "invalid_prices":
        return "Enter a whole-number HBT amount greater than zero for every paid tier.";
      case "membership_price_unavailable":
        return "Membership pricing is not configured. Contact BHID support.";
      case "too_many_payment_checks":
        return "Too many payment checks. Wait 15 minutes before submitting another transaction.";
    }
  }
  return "Unable to verify the payment. Please try again.";
}

export default function MembershipSettings({
  isFounder,
}: {
  isFounder: boolean;
}) {
  const [data, setData] = useState<MembershipResponse | null>(null);
  const [tier, setTier] = useState<PaidTier>("PREMIUM");
  const [signature, setSignature] = useState("");
  const [priceDraft, setPriceDraft] = useState<Record<PaidTier, string> | null>(
    null
  );
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [savingPrices, setSavingPrices] = useState(false);

  useEffect(() => {
    const controller = new AbortController();
    void fetch("/api/membership", {
      cache: "no-store",
      signal: controller.signal,
    })
      .then(async (response) => {
        const payload: unknown = await response.json();
        if (!response.ok) throw new Error(getErrorMessage(payload));
        return payload as MembershipResponse;
      })
      .then((membershipData) => {
        if (!controller.signal.aborted) {
          setData(membershipData);
          setPriceDraft(membershipData.payment.prices);
        }
      })
      .catch((loadError: unknown) => {
        if (!controller.signal.aborted) {
          setError(
            loadError instanceof Error
              ? loadError.message
              : "Unable to load membership."
          );
        }
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });

    return () => controller.abort();
  }, []);

  async function saveMembershipPrices(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!priceDraft || savingPrices) return;

    setError("");
    setMessage("");
    setSavingPrices(true);

    try {
      const response = await fetch("/api/founder/membership-prices", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ prices: priceDraft }),
      });
      const payload: unknown = await response.json();

      if (!response.ok) {
        throw new Error(getErrorMessage(payload));
      }

      setMessage("Membership prices saved and now apply to payment verification.");
      setData((current) =>
        current
          ? {
              ...current,
              payment: { ...current.payment, prices: priceDraft },
            }
          : current
      );
    } catch (saveError) {
      setError(
        saveError instanceof Error
          ? saveError.message
          : "Unable to update membership prices."
      );
    } finally {
      setSavingPrices(false);
    }
  }

  async function submitPayment(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    setMessage("");
    setSubmitting(true);

    try {
      const response = await fetch("/api/membership", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ tier, signature: signature.trim() }),
      });
      const payload: unknown = await response.json();

      if (response.status === 202) {
        throw new Error(getErrorMessage(payload));
      }
      if (!response.ok) {
        throw new Error(getErrorMessage(payload));
      }

      const creditedToCurrentUser =
        typeof payload === "object" &&
        payload !== null &&
        "creditedToCurrentUser" in payload &&
        payload.creditedToCurrentUser === true;
      setMessage(
        creditedToCurrentUser
          ? "Payment verified. Your membership has been updated."
          : "Payment verified. Membership was updated for the BHID account linked to the sending wallet."
      );
      setSignature("");
      if (creditedToCurrentUser) {
        const refreshed = await fetch("/api/membership", { cache: "no-store" });
        const refreshedData: unknown = await refreshed.json();
        if (!refreshed.ok) throw new Error(getErrorMessage(refreshedData));
        setData(refreshedData as MembershipResponse);
      }
    } catch (paymentError) {
      setError(
        paymentError instanceof Error
          ? paymentError.message
          : "Unable to verify the payment."
      );
    } finally {
      setSubmitting(false);
    }
  }

  if (loading) {
    return <p className="text-sm text-zinc-400">Loading membership…</p>;
  }

  return (
    <div className="space-y-6">
      {isFounder && data && priceDraft ? (
        <section className="rounded-xl border border-indigo-800 bg-indigo-950/30 p-6">
          <h2 className="text-lg font-semibold">Membership price catalog</h2>
          <p className="mt-2 text-sm text-zinc-300">
            These live HBT amounts appear to members and are used by payment
            verification.
          </p>
          <form className="mt-4" onSubmit={(event) => void saveMembershipPrices(event)}>
            <div className="overflow-x-auto rounded-lg border border-zinc-800">
              <table className="w-full text-left text-sm">
                <thead className="bg-zinc-950 text-xs uppercase text-zinc-500">
                  <tr>
                    <th className="px-3 py-2 font-medium">Verification tier</th>
                    <th className="px-3 py-2 font-medium">Price (HBT / 30 days)</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-zinc-800">
                  {PAID_MEMBERSHIP_TIERS.map((paidTier) => (
                    <tr key={paidTier}>
                      <td className="px-3 py-2">{tierNames[paidTier]}</td>
                      <td className="px-3 py-2">
                        <input
                          aria-label={`${tierNames[paidTier]} price in HBT`}
                          className="w-full max-w-56 rounded-md border border-zinc-700 bg-zinc-950 px-3 py-2"
                          min={1}
                          onChange={(event) =>
                            setPriceDraft((current) =>
                              current
                                ? {
                                    ...current,
                                    [paidTier]: event.target.value,
                                  }
                                : current
                            )
                          }
                          required
                          step={1}
                          type="number"
                          value={priceDraft[paidTier]}
                        />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <button
              className="mt-4 rounded-md bg-indigo-500 px-4 py-2 text-sm font-medium text-white hover:bg-indigo-400 disabled:opacity-50"
              disabled={savingPrices}
              type="submit"
            >
              {savingPrices ? "Saving prices…" : "Save membership prices"}
            </button>
          </form>
        </section>
      ) : null}

      {data ? (
        <section className="rounded-xl border border-zinc-800 bg-zinc-900 p-6">
          <h2 className="text-lg font-semibold">Current membership</h2>
          <div className="mt-2 flex flex-wrap items-center gap-2">
            <span className="font-medium">
              {data.membership.display_name ||
                (data.membership.username
                  ? `@${data.membership.username}`
                  : "Your account")}
            </span>
            <ProfileVerificationBadges
              verificationLevel={data.membership.verification_level}
              membershipTier={data.membership.tier}
            />
          </div>
          <div className="mt-3 flex flex-wrap items-center gap-3">
            {data.membership.expires_at ? (
              <span className="text-sm text-zinc-400">
                Expires {new Date(data.membership.expires_at).toLocaleString()}
              </span>
            ) : (
              <span className="text-sm text-zinc-400">No expiry</span>
            )}
          </div>
          <p className="mt-4 text-sm text-zinc-400">
            Your active paid tier sets your membership verification level and
            OIDC <code>verification_level</code>. If membership expires, your
            underlying identity verification level remains.
          </p>
        </section>
      ) : null}

      <section className="rounded-xl border border-zinc-800 bg-zinc-900 p-6">
        <h2 className="text-lg font-semibold">Pay with HBT</h2>
        {!data?.payment.configured ? (
          <div className="mt-3 rounded-lg border border-amber-800 bg-amber-950/30 p-4 text-sm text-amber-100">
            <p className="font-medium">
              HBT payments are not enabled on this BHID deployment yet.
            </p>
            <p className="mt-2 text-amber-200">
              The BHID deployment administrator must set these server-side
              environment variables and redeploy:
            </p>
            <ul className="mt-2 list-inside list-disc font-mono text-xs">
              <li>SOLANA_RPC_URL</li>
              <li>HBT_TOKEN_MINT</li>
              <li>HBT_TREASURY_ADDRESS</li>
            </ul>
            <p className="mt-2 text-xs text-amber-200">
              Never put RPC credentials in browser-visible variables. You can
              still manage your account and view your current membership while
              payments are disabled.
            </p>
          </div>
        ) : (
          <>
            <p className="mt-2 text-sm text-zinc-400">
              Send exactly the displayed amount using an HBT token transfer to
              the BHID treasury, then submit its transaction signature. BHID
              credits membership to the account with a verified linked wallet
              that owns the sending token account. That can differ from the
              account submitting the signature. Membership renews for 30 days
              from the current expiry or payment time, whichever is later.
            </p>
            <dl className="mt-4 space-y-2 break-all text-xs">
              <div><dt className="text-zinc-500">HBT mint</dt><dd className="font-mono">{data.payment.mint}</dd></div>
              <div><dt className="text-zinc-500">Treasury wallet</dt><dd className="font-mono">{data.payment.treasury}</dd></div>
              <div><dt className="text-zinc-500">Your verified wallet</dt><dd className="font-mono">{data.wallet.address ?? "Not linked"}</dd></div>
            </dl>
            {!data.wallet.verified ? (
              <p className="mt-4 text-sm text-amber-200">
                Your account has no verified wallet. You can still submit a
                signature, but the sending wallet must be verified on the BHID
                account that should receive membership.
              </p>
            ) : null}
            <div className="mt-5 grid gap-3 sm:grid-cols-2">
              {PAID_MEMBERSHIP_TIERS.map((paidTier) => (
                <button
                  aria-pressed={tier === paidTier}
                  className={`rounded-lg border p-4 text-left ${
                    tier === paidTier
                      ? "border-indigo-400 bg-indigo-950/60"
                      : "border-zinc-700 bg-zinc-950"
                  }`}
                  key={paidTier}
                  onClick={() => setTier(paidTier)}
                  type="button"
                >
                  <span className="flex items-center gap-2 font-medium">
                    <MembershipTierSeal tier={paidTier} />
                    {tierNames[paidTier]}
                  </span>
                  <span className="mt-1 block text-sm text-zinc-400">
                    {data.payment.prices[paidTier]} HBT / 30 days
                  </span>
                </button>
              ))}
            </div>
            <form className="mt-5 space-y-3" onSubmit={(event) => void submitPayment(event)}>
              <label className="block text-sm">
                Solana transaction signature
                <input
                  autoComplete="off"
                  className="mt-1 w-full rounded-md border border-zinc-700 bg-zinc-950 px-3 py-2 font-mono text-xs"
                  onChange={(event) => setSignature(event.target.value)}
                  required
                  value={signature}
                />
              </label>
              {signature ? (
                <a
                  className="inline-block text-xs text-indigo-300 underline"
                  href={`https://explorer.solana.com/tx/${encodeURIComponent(signature)}?cluster=mainnet-beta`}
                  rel="noreferrer"
                  target="_blank"
                >
                  View transaction on Solana Explorer
                </a>
              ) : null}
              <button
                className="block rounded-md bg-white px-4 py-2 text-sm font-medium text-zinc-950 disabled:opacity-50"
                disabled={
                  submitting ||
                  !data.payment.configured
                }
                type="submit"
              >
                {submitting ? "Verifying on Solana…" : "Verify payment"}
              </button>
            </form>
          </>
        )}
        {error ? <p className="mt-4 text-sm text-red-300" role="alert">{error}</p> : null}
        {message ? <p className="mt-4 text-sm text-emerald-300" role="status">{message}</p> : null}
      </section>
    </div>
  );
}
