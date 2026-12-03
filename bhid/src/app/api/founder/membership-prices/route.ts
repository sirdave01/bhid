import { NextRequest, NextResponse } from "next/server";

import { getRequestSession } from "@/lib/account-session";
import { getAppBaseUrl } from "@/lib/app-base-url";
import {
  PAID_MEMBERSHIP_TIERS,
  type PaidMembershipTier,
} from "@/lib/membership";
import { isFounderAccount } from "@/lib/founder-access";
import pool from "@/lib/db";

function isSameOrigin(request: NextRequest) {
  try {
    return request.headers.get("origin") === getAppBaseUrl();
  } catch {
    return false;
  }
}

function isPriceRecord(
  value: unknown
): value is Record<PaidMembershipTier, string> {
  if (typeof value !== "object" || value === null || Array.isArray(value)) {
    return false;
  }

  const record = value as Record<string, unknown>;
  return (
    Object.keys(record).length === PAID_MEMBERSHIP_TIERS.length &&
    PAID_MEMBERSHIP_TIERS.every(
      (tier) => typeof record[tier] === "string"
    )
  );
}

export async function PUT(request: NextRequest) {
  if (!isSameOrigin(request)) {
    return NextResponse.json({ error: "invalid_request" }, { status: 400 });
  }

  let session;
  try {
    session = await getRequestSession(request);
  } catch (error) {
    console.error("Membership price session lookup failed:", error);
    return NextResponse.json({ error: "server_error" }, { status: 503 });
  }

  if (!session) {
    return NextResponse.json({ error: "authentication_required" }, { status: 401 });
  }
  if (!isFounderAccount(session)) {
    return NextResponse.json({ error: "not_found" }, { status: 404 });
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "invalid_request" }, { status: 400 });
  }

  const prices =
    typeof body === "object" && body !== null && "prices" in body
      ? body.prices
      : undefined;
  if (!isPriceRecord(prices)) {
    return NextResponse.json({ error: "invalid_prices" }, { status: 400 });
  }

  for (const tier of PAID_MEMBERSHIP_TIERS) {
    const value = prices[tier];
    if (
      value.length > 19 ||
      !/^[1-9]\d*$/.test(value) ||
      BigInt(value) > BigInt("9223372036854775807")
    ) {
      return NextResponse.json({ error: "invalid_prices" }, { status: 400 });
    }
  }

  const client = await pool.connect();
  try {
    const values = PAID_MEMBERSHIP_TIERS.map(
      (tier, index) =>
        `('${tier}'::public.membership_tier, $${index + 1}::bigint)`
    ).join(", ");
    await client.query("BEGIN");
    const result = await client.query<{
      tier: PaidMembershipTier;
      amount_hbt: string;
    }>(
      `UPDATE public.membership_tier_prices AS prices
       SET amount_hbt = input.amount_hbt,
           updated_at = NOW()
       FROM (VALUES ${values}) AS input(tier, amount_hbt)
       WHERE prices.tier = input.tier
       RETURNING prices.tier::text AS tier, prices.amount_hbt::text AS amount_hbt`,
      PAID_MEMBERSHIP_TIERS.map((tier) => prices[tier])
    );

    if (result.rowCount !== PAID_MEMBERSHIP_TIERS.length) {
      throw new Error("Membership price catalog is incomplete.");
    }

    await client.query("COMMIT");
    return NextResponse.json(
      {
        success: true,
        prices: Object.fromEntries(
          result.rows.map(({ tier, amount_hbt }) => [tier, amount_hbt])
        ),
      },
      { headers: { "Cache-Control": "no-store" } }
    );
  } catch (error) {
    try {
      await client.query("ROLLBACK");
    } catch (rollbackError) {
      console.error("Founder membership price rollback failed:", rollbackError);
    }
    console.error("Founder membership price update failed:", error);
    return NextResponse.json({ error: "server_error" }, { status: 500 });
  } finally {
    client.release();
  }
}
