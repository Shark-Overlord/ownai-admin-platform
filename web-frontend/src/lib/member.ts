import { getJson, postJson, RequestError } from "@/lib/request";
import type { MemberPaymentCreateResult, MemberPaymentStatus, MemberPriceConfigPlan } from "@/lib/types";

export async function listMemberPricePlans(options?: { signal?: AbortSignal }) {
  const result = await getJson<MemberPriceConfigPlan[]>(
    "/member-price-config/plans",
    { ...options, includeAuthToken: false },
  );
  if (result.code !== 0) {
    throw new RequestError(result.message || "Failed to load member plans", {
      code: result.code,
    });
  }
  return result.data ?? [];
}

export async function createMemberPayment(
  planType: "month" | "year" | "lifetime",
  requestId: string,
  paymentChannel: "alipay" | "creem" = "alipay",
  locale?: string,
) {
  const result = await postJson<MemberPaymentCreateResult>("/member/payment/create", {
    planType,
    requestId,
    paymentChannel,
    locale,
  });
  if (result.code !== 0 || !result.data) {
    throw new RequestError(result.message || "Unable to create checkout session", { code: result.code });
  }
  return result.data;
}

export async function createCreemGuestPayment(
  planType: "month" | "year" | "lifetime",
  customerEmail: string,
  requestId: string,
  locale?: string,
) {
  const result = await postJson<MemberPaymentCreateResult>(
    "/payment/creem/guest/create",
    {
      planType,
      customerEmail,
      requestId,
      locale,
    },
    { includeAuthToken: false },
  );
  if (result.code !== 0 || !result.data) {
    throw new RequestError(result.message || "Unable to create guest checkout session", {
      code: result.code,
    });
  }
  return result.data;
}

export const createMemberAlipayPayment = (
  planType: "month" | "year" | "lifetime",
  requestId: string,
) => createMemberPayment(planType, requestId, "alipay");

export async function resumeMemberAlipayPayment(orderNo: string) {
  const result = await postJson<MemberPaymentCreateResult>("/member/payment/resume", { orderNo });
  if (result.code !== 0 || !result.data) {
    throw new RequestError(result.message || "Unable to resume checkout", { code: result.code });
  }
  return result.data;
}

export const resumeMemberPayment = resumeMemberAlipayPayment;

export async function getMemberAlipayPaymentStatus(orderNo: string, options?: { signal?: AbortSignal }) {
  const result = await getJson<MemberPaymentStatus>("/member/payment/status", {
    ...options,
    query: { orderNo },
  });
  if (result.code !== 0 || !result.data) {
    throw new RequestError(result.message || "Unable to query payment status", { code: result.code });
  }
  return result.data;
}

export async function getAlipayPaymentResultStatus(
  orderNo: string,
  resultToken: string,
  options?: { signal?: AbortSignal },
) {
  const result = await getJson<MemberPaymentStatus>("/payment/alipay/result/status", {
    ...options,
    includeAuthToken: false,
    query: { orderNo, resultToken },
  });
  if (result.code !== 0 || !result.data) {
    throw new RequestError(result.message || "Unable to confirm payment result", { code: result.code });
  }
  return result.data;
}

export async function getCreemPaymentResultStatus(
  orderNo: string,
  resultToken: string,
  options?: { signal?: AbortSignal },
) {
  const result = await getJson<MemberPaymentStatus>("/payment/creem/result/status", {
    ...options,
    includeAuthToken: false,
    query: { orderNo, resultToken },
  });
  if (result.code !== 0 || !result.data) {
    throw new RequestError(result.message || "Unable to confirm payment result", { code: result.code });
  }
  return result.data;
}
