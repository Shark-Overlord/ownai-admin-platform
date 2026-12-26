import { useCallback, useEffect, useState } from "react";
import { CheckCircle2, CircleAlert, Copy, LoaderCircle, Terminal } from "lucide-react";
import { Link, useLocation, useNavigate, useSearchParams } from "react-router-dom";
import { Navbar } from "@/components/home/Navbar";
import { contactContent } from "@/data/contact";
import { getPersistedAuthToken, persistLoginUser, updatePersistedLoginUser } from "@/lib/auth-session";
import { usePreferredLocale, type AppLocale } from "@/lib/locale";
import {
  getAlipayPaymentResultStatus,
  getCreemPaymentResultStatus,
  getMemberAlipayPaymentStatus,
} from "@/lib/member";
import { clearMemberReturnPath, getMemberReturnPath } from "@/lib/member-return";
import type { MemberPaymentStatus } from "@/lib/types";

const STATUS_LABEL: Record<AppLocale, Record<MemberPaymentStatus["orderStatus"], string>> = {
  "zh-CN": {
    pending: "正在确认支付结果",
    completed: "会员已开通",
    cancelled: "订单已取消",
    expired: "订单已超时关闭",
    failed: "订单处理失败",
  },
  "en-US": {
    pending: "Confirming your payment...",
    completed: "Membership Activated!",
    cancelled: "Order Cancelled",
    expired: "Order Expired",
    failed: "Payment Failed",
  },
};

export function PricingPaymentResultPage() {
  const location = useLocation();
  const navigate = useNavigate();
  const { locale } = usePreferredLocale();
  const isEn = locale === "en-US";
  const [searchParams] = useSearchParams();
  const orderNo = searchParams.get("orderNo") ?? "";
  const channel = searchParams.get("channel") ?? "alipay";
  const resultToken = searchParams.get("resultToken") ?? "";
  const returnError = searchParams.get("paymentError") ?? "";
  const [status, setStatus] = useState<MemberPaymentStatus | null>(null);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);
  const [contactCopied, setContactCopied] = useState(false);
  const [autoSignedIn, setAutoSignedIn] = useState(false);

  const refresh = useCallback(async () => {
    if (!orderNo) {
      setError(isEn ? "Missing order number." : "缺少订单号，无法确认支付结果");
      setLoading(false);
      return;
    }
    const authToken = getPersistedAuthToken();
    if (!authToken && !resultToken) {
      navigate(isEn ? "/en/auth/login" : "/auth/login", {
        replace: true,
        state: { redirectTo: `${location.pathname}${location.search}` },
      });
      return;
    }
    try {
      const nextStatus = authToken
        ? await getMemberAlipayPaymentStatus(orderNo)
        : channel === "creem"
          ? await getCreemPaymentResultStatus(orderNo, resultToken)
          : await getAlipayPaymentResultStatus(orderNo, resultToken);
      setStatus(nextStatus);
      setError("");
      if (nextStatus.orderStatus === "completed") {
        if (!authToken && nextStatus.autoLoginUser?.token) {
          persistLoginUser(nextStatus.autoLoginUser);
          setAutoSignedIn(true);
        } else if (authToken) {
          if (nextStatus.orderType === "point_recharge") {
            if (typeof nextStatus.pointBalance === "number") {
              updatePersistedLoginUser({ pointBalance: nextStatus.pointBalance });
            }
          } else {
            updatePersistedLoginUser({
              memberExpireTime: nextStatus.memberExpireTime ?? undefined,
              memberLevel: "member",
              memberPlanType: nextStatus.memberPlanType ?? undefined,
            });
          }
        }
      }
    } catch (statusError) {
      setError(
        returnError === "return_verification_failed"
          ? (isEn ? "Return signature verification failed. Please sign in to check your order." : "支付回跳验证失败，请登录后从个人中心查看订单状态")
          : statusError instanceof Error
            ? statusError.message
            : (isEn ? "Unable to query payment status" : "支付状态查询失败"),
      );
    } finally {
      setLoading(false);
    }
  }, [channel, isEn, location.pathname, location.search, navigate, orderNo, resultToken, returnError]);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  useEffect(() => {
    if (status?.orderStatus !== "pending") {
      return undefined;
    }
    const intervalId = window.setInterval(() => void refresh(), 2500);
    return () => window.clearInterval(intervalId);
  }, [refresh, status?.orderStatus]);

  useEffect(() => {
    if (status?.orderStatus === "completed" || status?.orderStatus === "cancelled" || status?.orderStatus === "expired") {
      const orderKey = `ownai:alipay:order:${status.orderNo}`;
      const requestKey = sessionStorage.getItem(orderKey);
      if (requestKey) {
        sessionStorage.removeItem(requestKey);
      }
      sessionStorage.removeItem(orderKey);
    }
  }, [status]);

  const isComplete = status?.orderStatus === "completed";
  const isRecharge = status?.orderType === "point_recharge";
  const isTerminal = status && status.orderStatus !== "pending";
  const isLoggedIn = Boolean(getPersistedAuthToken()) || autoSignedIn;
  const memberReturnPath = isComplete && isLoggedIn && !isRecharge ? getMemberReturnPath() : null;
  const libraryPath = isEn ? "/en/frontend-prompts" : "/frontend-prompts";
  const pricingPath = isEn ? "/en/pricing" : "/pricing";
  const loginPath = isEn ? "/en/auth/login" : "/auth/login";

  return (
    <div className="pricing-page page-shell min-h-screen text-[var(--hero-ink)]">
      <Navbar />
      <main className="mx-auto flex min-h-[72vh] w-full max-w-[720px] items-center justify-center px-5 py-16">
        <section className="w-full rounded-[16px] bg-[var(--plan-card-bg)] p-8 text-center">
          {loading ? <LoaderCircle className="mx-auto h-8 w-8 animate-spin text-[var(--hero-muted)]" /> : null}
          {!loading && isComplete ? <CheckCircle2 className="mx-auto h-9 w-9 text-emerald-500" /> : null}
          {!loading && !isComplete ? <CircleAlert className="mx-auto h-9 w-9 text-amber-500" /> : null}
          <h1 className="mt-4 text-2xl font-semibold">
            {loading
              ? (isEn ? "Confirming payment..." : "正在确认支付结果")
              : isComplete && isRecharge
                ? (isEn ? "Points Credited" : "积分充值成功")
                : isComplete && autoSignedIn
                  ? (isEn ? "Membership Activated & Signed In!" : "会员已开通并自动登录")
                  : status
                    ? STATUS_LABEL[locale][status.orderStatus]
                    : (isEn ? "Unable to confirm order" : "无法确认订单")}
          </h1>
          <p className="mt-3 text-sm leading-6 text-[var(--hero-muted)]">
            {orderNo
              ? (isEn ? `Order No: ${orderNo}` : `订单号：${orderNo}`)
              : (isEn ? "Missing order number." : "缺少订单号，请从会员套餐页重新发起支付。")}
          </p>
          {status?.orderStatus === "pending" ? (
            <p className="mt-2 text-sm text-[var(--hero-muted)]">
              {isEn
                ? "This page updates automatically once payment settles. Please do not submit a duplicate payment."
                : "支付完成后会自动更新，请勿重复创建订单。"}
            </p>
          ) : null}
          {status?.failureReason ? <p className="mt-2 text-sm text-red-500">{status.failureReason}</p> : null}
          {error ? <p className="mt-2 text-sm text-red-500">{error}</p> : null}

          {isComplete && !isRecharge && autoSignedIn && (
            <div className="mt-6 rounded-[12px] border border-emerald-500/25 bg-emerald-500/10 p-5 text-left">
              <p className="text-[14px] font-semibold text-emerald-300">
                {isEn ? "Instant Pro Account Ready" : "已自动创建并登录 OwnAI Pro 账号"}
              </p>
              <p className="mt-1.5 text-[13px] leading-6 text-[var(--hero-muted)]">
                {isEn
                  ? `You are now signed in${status?.accountEmailMasked ? ` as ${status.accountEmailMasked}` : ""}. Whenever you sign in on another device, use Email Verification Code, Google, or GitHub with this same email.`
                  : `当前已自动登录${status?.accountEmailMasked ? `（${status.accountEmailMasked}）` : ""}。后续在其他设备登录时，使用同一邮箱验证码或 Google/GitHub 登录即可。`}
              </p>
            </div>
          )}

          {isComplete && !isRecharge && !isLoggedIn && status?.existingAccountCredited && (
            <div className="mt-6 rounded-[12px] border border-white/15 bg-white/[0.04] p-5 text-left">
              <p className="text-[14px] font-semibold text-[var(--hero-ink)]">
                {isEn ? "Credited to Your Existing Account" : "会员已充入您原有的账户"}
              </p>
              <p className="mt-1.5 text-[13px] leading-6 text-[var(--hero-muted)]">
                {isEn
                  ? `Your OwnAI Pro pass is active on ${status.accountEmailMasked || "your existing email"}. Sign in with your Email Code, password, Google, or GitHub to access all 1,200+ assets.`
                  : `会员已生效于您原有账号${status.accountEmailMasked ? `（${status.accountEmailMasked}）` : ""}，请登录原账号使用全部 1,200+ 资源。`}
              </p>
            </div>
          )}

          {isComplete && !isRecharge && (
            <div className="mt-5 rounded-[12px] border border-amber-500/30 bg-amber-500/10 p-5 text-left">
              <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                <div>
                  <p className="text-[15px] font-semibold text-amber-300">
                    {isEn ? "Welcome to OwnAI Pro" : "会员专属社群已解锁"}
                  </p>
                  <p className="mt-1 text-[13px] leading-5 text-[var(--hero-muted)]">
                    {isEn
                      ? `All 1,200+ UI prompts, shaders, and source bundles are now unlocked. Need assistance? Email ${contactContent.email}.`
                      : "添加站长微信（备注「已开通会员」），凭订单号进入【OwnAI 核心会员专属微信群】，第一时间获取最新源码与提示词更新。"}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    void navigator.clipboard.writeText(isEn ? contactContent.email : contactContent.wechat);
                    setContactCopied(true);
                    window.setTimeout(() => setContactCopied(false), 2000);
                  }}
                  className="inline-flex h-9 shrink-0 items-center justify-center gap-1.5 rounded-[8px] bg-white px-3.5 text-[13px] font-semibold !text-black transition-colors hover:bg-white/90"
                >
                  {contactCopied ? <CheckCircle2 className="h-4 w-4 text-emerald-600" /> : <Copy className="h-4 w-4" />}
                  {contactCopied
                    ? (isEn ? "Copied" : "已复制微信号")
                    : (isEn ? "Copy Support Email" : "复制站长微信")}
                </button>
              </div>
            </div>
          )}

          <div className="mt-7 flex flex-wrap justify-center gap-3">
            {!isTerminal || error ? (
              <button type="button" onClick={() => void refresh()} className="pricing-success-primary-action rounded-[8px] px-4 py-2 text-sm font-semibold">
                {isEn ? "Refresh Status" : "刷新状态"}
              </button>
            ) : null}
            {memberReturnPath ? (
              <a
                href={memberReturnPath}
                onClick={clearMemberReturnPath}
                className="rounded-[8px] bg-white px-4 py-2 text-sm font-semibold !text-black transition-colors hover:bg-white/90 hover:!text-black"
              >
                {isEn ? "Continue Browsing" : "返回浏览页面"}
              </a>
            ) : (
              <Link
                to={isComplete && isLoggedIn ? libraryPath : isComplete ? loginPath : pricingPath}
                state={isComplete && !isLoggedIn ? { redirectTo: libraryPath } : undefined}
                className={isComplete
                  ? "rounded-[8px] bg-white px-4 py-2 text-sm font-semibold !text-black transition-colors hover:bg-white/90 hover:!text-black"
                  : "rounded-[8px] border border-[var(--plan-border)] px-4 py-2 text-sm font-semibold"}
              >
                {isComplete
                  ? (isLoggedIn ? (isEn ? "Explore UI Library" : "探索提示词库") : (isEn ? "Sign In to Access" : "登录账户"))
                  : (isEn ? "Back to Pricing" : "返回会员套餐")}
              </Link>
            )}
            {isComplete && isLoggedIn && !isRecharge && (
              <Link
                to="/profile?tab=mcp"
                className="inline-flex items-center gap-1.5 rounded-[8px] border border-[var(--plan-border)] px-4 py-2 text-sm font-semibold text-[var(--hero-ink)] transition-colors hover:bg-white/5"
              >
                <Terminal className="h-4 w-4" />
                <span>{isEn ? "Set Up IDE MCP" : "配置 IDE MCP"}</span>
              </Link>
            )}
          </div>
        </section>
      </main>
    </div>
  );
}
