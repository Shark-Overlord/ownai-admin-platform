import { createContext, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import * as Dialog from "@radix-ui/react-dialog";
import { Link, useLocation, useNavigate } from "react-router-dom";
import { Check, Crown, LoaderCircle, RefreshCw, X } from "lucide-react";
import "./PromptUnlockProvider.css";
import { openAlipayCheckoutWindow, submitAlipayPaymentForm } from "@/lib/alipay-checkout";
import { getArtworkDetail } from "@/lib/artwork";
import { getAuthSessionEventName, getPersistedLoginUser } from "@/lib/auth-session";
import {
  createMemberAlipayPayment,
  getMemberAlipayPaymentStatus,
  listMemberPricePlans,
  resumeMemberAlipayPayment,
} from "@/lib/member";
import { getCurrentLoginUser } from "@/lib/profile";
import { notifyPromptAccess } from "@/lib/prompt-unlock";
import { RequestErrorToast } from "@/components/ui/RequestErrorToast";
import type { ArtworkDetailVO, MemberPriceConfigPlan } from "@/lib/types";

const Context = createContext<(id: string) => Promise<boolean>>(async () => false);
export const usePromptUnlock = () => useContext(Context);

const MODAL_PLAN_META: Record<
  MemberPriceConfigPlan["planType"],
  { title: string; subtitle: string; badge?: string; originalPrice?: string }
> = {
  month: {
    title: "月费会员",
    subtitle: "30 天畅享全站源码与提示词，随用随走",
  },
  year: {
    title: "年费会员",
    subtitle: "365 天无限下载 + MCP 插件接入（折合 ¥0.35/天）",
    badge: "推荐",
  },
  lifetime: {
    title: "永久会员",
    subtitle: "一次买断终身有效 + 核心会员专属微信群",
    badge: "早鸟",
    originalPrice: "¥598",
  },
};

function formatPrice(value?: number | null) {
  return Number(value || 0).toFixed(2).replace(/\.00$/, "");
}

export function PromptUnlockProvider({ children }: { children: ReactNode }) {
  const navigate = useNavigate();
  const location = useLocation();
  const [id, setId] = useState<string | null>(null);
  const [detail, setDetail] = useState<ArtworkDetailVO | null>(null);
  const [plans, setPlans] = useState<MemberPriceConfigPlan[]>([]);
  const [selectedPlan, setSelectedPlan] = useState<MemberPriceConfigPlan["planType"]>("year");
  const [agreed, setAgreed] = useState(true);
  const [loading, setLoading] = useState(false);
  const [paying, setPaying] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [success, setSuccess] = useState(false);
  const activeOrderNo = useRef<string | null>(null);
  const pollTimer = useRef<number | null>(null);
  const resolveRef = useRef<((unlocked: boolean) => void) | null>(null);
  const ownerRef = useRef<string | null>(null);
  const triggerRef = useRef<HTMLElement | null>(null);
  const generationRef = useRef(0);

  const stopPolling = () => {
    if (pollTimer.current) {
      window.clearInterval(pollTimer.current);
      pollTimer.current = null;
    }
    setPaying(false);
    activeOrderNo.current = null;
  };

  const finish = (unlocked: boolean) => {
    stopPolling();
    generationRef.current += 1;
    resolveRef.current?.(unlocked);
    resolveRef.current = null;
    setId(null);
  };

  useEffect(() => {
    return () => {
      if (pollTimer.current) {
        window.clearInterval(pollTimer.current);
      }
    };
  }, []);

  const orderedPlans = useMemo(() => {
    const order = { month: 1, year: 2, lifetime: 3 };
    return [...plans].sort((a, b) => order[a.planType] - order[b.planType]);
  }, [plans]);

  const load = async (nextId: string) => {
    setLoading(true);
    const owner = ownerRef.current;
    const generation = generationRef.current;
    try {
      const [next, loadedPlans] = await Promise.all([
        getArtworkDetail(nextId, { signal: AbortSignal.timeout(15_000) }),
        plans.length ? Promise.resolve(plans) : listMemberPricePlans({ signal: AbortSignal.timeout(15_000) }),
      ]);
      if (generation !== generationRef.current || owner !== ownerRef.current || !resolveRef.current) return;
      if (!next) throw new Error("作品详情加载失败");
      setDetail(next);
      if (loadedPlans.length) {
        setPlans(loadedPlans);
      }
      if (next.canAccessPrompt === true) {
        notifyPromptAccess(next);
        finish(true);
        return;
      }
    } catch (error) {
      if (generation !== generationRef.current) return;
      setSuccess(false);
      setMessage(error instanceof Error ? error.message : "会员方案加载失败");
    } finally {
      if (generation === generationRef.current) setLoading(false);
    }
  };

  const requestUnlock = (nextId: string): Promise<boolean> => {
    if (resolveRef.current) return Promise.resolve(false);
    const user = getPersistedLoginUser();
    if (!user) {
      const query = new URLSearchParams(location.search);
      query.set("unlockArtwork", nextId);
      navigate("/auth/login", { state: { redirectTo: `${location.pathname}?${query}` } });
      return Promise.resolve(false);
    }
    ownerRef.current = String(user.id);
    generationRef.current += 1;
    triggerRef.current = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    setId(nextId);
    setDetail(null);
    setSelectedPlan("year");
    setAgreed(true);
    const pending = new Promise<boolean>((resolve) => {
      resolveRef.current = resolve;
    });
    void load(nextId);
    return pending;
  };

  useEffect(() => {
    const checkOwner = () => {
      if (ownerRef.current && String(getPersistedLoginUser()?.id ?? "") !== ownerRef.current) {
        ownerRef.current = null;
        finish(false);
      }
    };
    window.addEventListener(getAuthSessionEventName(), checkOwner);
    window.addEventListener("storage", checkOwner);
    return () => {
      window.removeEventListener(getAuthSessionEventName(), checkOwner);
      window.removeEventListener("storage", checkOwner);
      resolveRef.current?.(false);
    };
  }, []);

  useEffect(() => {
    const query = new URLSearchParams(location.search);
    const requested = query.get("unlockArtwork");
    if (requested && getPersistedLoginUser() && !resolveRef.current) {
      query.delete("unlockArtwork");
      navigate(`${location.pathname}${query.size ? `?${query}` : ""}`, { replace: true });
      void requestUnlock(requested);
    }
  }, [location.pathname, location.search]);

  const verifyOrder = async (orderNo: string) => {
    if (!id) return;
    try {
      const status = await getMemberAlipayPaymentStatus(orderNo);
      if (status.orderStatus === "completed") {
        stopPolling();
        try {
          await getCurrentLoginUser();
        } catch {
          // Keep proceeding to artwork entitlement verification.
        }
        const unlocked = await getArtworkDetail(id, { signal: AbortSignal.timeout(15_000) });
        if (unlocked && unlocked.canAccessPrompt === true) {
          notifyPromptAccess(unlocked);
          finish(true);
          setSuccess(true);
          setMessage("会员已开通生效，已为你解锁全站提示词与源码");
        } else {
          finish(true);
          setSuccess(true);
          setMessage("会员支付成功，请刷新页面获取最新权限");
        }
      } else if (status.orderStatus === "cancelled" || status.orderStatus === "expired" || status.orderStatus === "failed") {
        stopPolling();
        setSuccess(false);
        setMessage(status.failureReason || "支付未完成或订单已关闭");
      }
    } catch {
      // Transient network error while polling; retry on next tick.
    }
  };

  const startPolling = (orderNo: string) => {
    if (pollTimer.current) window.clearInterval(pollTimer.current);
    pollTimer.current = window.setInterval(() => {
      void verifyOrder(orderNo);
    }, 2500);
  };

  const handleSubscribe = async () => {
    if (paying || loading || !id || !agreed) return;
    const checkoutWindow = openAlipayCheckoutWindow();
    if (!checkoutWindow) {
      setSuccess(false);
      setMessage("支付窗口被浏览器拦截，请允许本站弹出窗口后重试");
      return;
    }
    setPaying(true);
    try {
      const requestId = globalThis.crypto?.randomUUID?.()
        ?? `pay_${Date.now()}_${Math.random().toString(36).slice(2)}`;
      let checkout: Awaited<ReturnType<typeof createMemberAlipayPayment>>;
      try {
        checkout = await createMemberAlipayPayment(selectedPlan, requestId);
      } catch (err: unknown) {
        const msg = err instanceof Error ? err.message : "";
        if (/unfinished membership order exists/i.test(msg)) {
          const matchedOrderNo = msg.match(/MEM\d+/)?.[0];
          if (matchedOrderNo) {
            checkout = await resumeMemberAlipayPayment(matchedOrderNo);
          } else {
            throw err;
          }
        } else {
          throw err;
        }
      }
      submitAlipayPaymentForm(checkout.paymentFormHtml, checkoutWindow.name);
      activeOrderNo.current = checkout.orderNo;
      startPolling(checkout.orderNo);
    } catch (err: unknown) {
      checkoutWindow.window.close();
      setPaying(false);
      setSuccess(false);
      setMessage(err instanceof Error ? err.message : "创建会员支付订单失败，请重试");
    }
  };

  const activePlanObj = orderedPlans.find((p) => p.planType === selectedPlan);
  const selectedPriceText = activePlanObj ? formatPrice(activePlanObj.cashPrice) : "";
  const returnPath = `${location.pathname}${location.search}`;

  return (
    <Context.Provider value={requestUnlock}>
      {children}
      <Dialog.Root
        open={id !== null}
        onOpenChange={(open) => {
          if (!open && !paying) finish(false);
        }}
      >
        <Dialog.Portal>
          <Dialog.Overlay className="prompt-unlock-backdrop" />
          <Dialog.Content
            onCloseAutoFocus={(event) => {
              event.preventDefault();
              triggerRef.current?.focus();
            }}
            className="prompt-unlock-dialog"
          >
            <header className="prompt-unlock-header">
              <span className="prompt-unlock-icon">
                <Crown size={18} aria-hidden="true" />
              </span>
              <div>
                <Dialog.Title className="text-[18px] font-semibold">开通会员，解锁全站资源</Dialog.Title>
                <Dialog.Description className="mt-1 text-[13px] text-[var(--hero-muted)]">
                  一次开通，畅享 920+ 商业级组件源码、Shader 与解构提示词
                </Dialog.Description>
              </div>
            </header>
            <Dialog.Close
              disabled={paying}
              aria-label="关闭会员解锁弹窗"
              className="prompt-unlock-close"
            >
              <X size={16} />
            </Dialog.Close>

            <div className="prompt-unlock-body" aria-busy={loading}>
              <p className="text-[12px] text-[var(--hero-muted)]">当前请求解锁作品</p>
              <p className="mt-1.5 break-words text-[15px] font-medium">
                {detail?.title || "正在读取作品信息..."}
              </p>
              <div className="prompt-unlock-benefits">
                {["全站完整提示词", "可运行源码包下载", "MCP 官方插件接入"].map((label) => (
                  <span key={label}>
                    <Check size={13} aria-hidden="true" />
                    {label}
                  </span>
                ))}
              </div>

              {loading && !orderedPlans.length ? (
                <div className="mt-5 flex items-center justify-center py-6 text-[13px] text-[var(--hero-muted)]">
                  <LoaderCircle size={16} className="mr-2 animate-spin" />
                  正在加载会员方案...
                </div>
              ) : (
                <div className="prompt-unlock-plan-list" role="radiogroup" aria-label="选择会员方案">
                  {orderedPlans.map((plan) => {
                    const meta = MODAL_PLAN_META[plan.planType];
                    const selected = selectedPlan === plan.planType;
                    return (
                      <button
                        key={plan.id}
                        type="button"
                        role="radio"
                        aria-checked={selected}
                        disabled={paying}
                        onClick={() => setSelectedPlan(plan.planType)}
                        className={`prompt-unlock-plan-option${selected ? " is-selected" : ""}`}
                      >
                        <div className="min-w-0 text-left">
                          <div className="flex items-center gap-2">
                            <span className="text-[14px] font-semibold text-[var(--hero-ink)]">{meta.title}</span>
                            {meta.badge ? (
                              <span className="prompt-unlock-plan-badge">{meta.badge}</span>
                            ) : null}
                          </div>
                          <p className="mt-0.5 text-[12px] leading-5 text-[var(--hero-muted)]">{meta.subtitle}</p>
                        </div>
                        <div className="shrink-0 text-right">
                          <div className="text-[18px] font-semibold tabular-nums text-[var(--hero-ink)]">
                            ¥{formatPrice(plan.cashPrice)}
                          </div>
                          {meta.originalPrice ? (
                            <div className="text-[11px] text-[var(--hero-muted)] line-through">
                              {meta.originalPrice}
                            </div>
                          ) : null}
                        </div>
                      </button>
                    );
                  })}
                </div>
              )}

              {paying && (
                <div className="prompt-unlock-paying">
                  <div className="flex items-center gap-2 text-[14px] font-medium text-amber-500">
                    <LoaderCircle size={16} className="animate-spin" />
                    <span>已调起支付宝收银台，等待支付确认...</span>
                  </div>
                  <p className="mt-2 text-[12px] leading-5 text-[var(--hero-muted)]">
                    请在打开的窗口扫码完成支付，成功后将自动刷新权限并解锁当前作品。
                  </p>
                  <div className="mt-3 flex items-center gap-3">
                    <button
                      type="button"
                      className="prompt-unlock-verify-link"
                      onClick={() => {
                        if (activeOrderNo.current) void verifyOrder(activeOrderNo.current);
                      }}
                    >
                      <RefreshCw size={12} className="mr-1 inline" />
                      已完成支付？点击立即核验
                    </button>
                    <button
                      type="button"
                      className="text-[12px] text-[var(--hero-muted)] hover:underline"
                      onClick={stopPolling}
                    >
                      取消等待
                    </button>
                  </div>
                </div>
              )}

              <label className="mt-4 flex cursor-pointer items-start gap-2 text-[12px] leading-5 text-[var(--hero-muted)]">
                <input
                  type="checkbox"
                  checked={agreed}
                  disabled={paying}
                  onChange={(e) => setAgreed(e.target.checked)}
                  className="mt-1 h-3.5 w-3.5 shrink-0 rounded accent-[var(--hero-ink)]"
                />
                <span>
                  一次性支付不自动续费，开通即代表同意
                  <Link
                    to="/legal/consumer"
                    target="_blank"
                    className="mx-0.5 font-medium text-[var(--hero-ink)] underline underline-offset-2"
                  >
                    《会员服务与退款规则》
                  </Link>
                  与
                  <Link
                    to="/legal/terms"
                    target="_blank"
                    className="ml-0.5 font-medium text-[var(--hero-ink)] underline underline-offset-2"
                  >
                    《用户协议》
                  </Link>
                </span>
              </label>
            </div>

            <div className="prompt-unlock-footer">
              <button
                type="button"
                className="prompt-unlock-button"
                disabled={paying}
                onClick={() => {
                  finish(false);
                  navigate(`/pricing?returnTo=${encodeURIComponent(returnPath)}`);
                }}
              >
                查看完整权益对比
              </button>
              <button
                type="button"
                className="prompt-unlock-button prompt-unlock-pay-action"
                disabled={loading || paying || !orderedPlans.length || !agreed}
                onClick={() => void handleSubscribe()}
              >
                {paying ? (
                  <>
                    <LoaderCircle size={14} className="mr-1.5 animate-spin" />
                    <span>等待支付确认...</span>
                  </>
                ) : (
                  <span>
                    支付宝 {selectedPriceText ? `¥${selectedPriceText} ` : ""}立即开通解锁
                  </span>
                )}
              </button>
            </div>
          </Dialog.Content>
        </Dialog.Portal>
      </Dialog.Root>
      {message && (
        <RequestErrorToast
          message={message}
          tone={success ? "success" : "error"}
          onClose={() => setMessage(null)}
        />
      )}
    </Context.Provider>
  );
}
