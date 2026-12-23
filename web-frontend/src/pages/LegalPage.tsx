import { Link, Navigate, useParams } from "react-router-dom";
import { Footer } from "@/components/home/Footer";
import { Navbar } from "@/components/home/Navbar";
import { contactContent } from "@/data/contact";
import { useDocumentMeta } from "@/hooks/useDocumentMeta";
import { usePreferredLocale, type AppLocale } from "@/lib/locale";

type LegalSection = {
  title: string;
  paragraphs?: string[];
  items?: string[];
};

type LegalDocument = {
  title: string;
  summary: string;
  sections: LegalSection[];
};

const supportEmail = contactContent.email;

const ZH_DOCUMENTS: Record<string, LegalDocument> = {
  privacy: {
    title: "隐私政策",
    summary: "说明 OwnAI 在提供账号、内容、交易、社区和辅助制作服务时如何处理个人信息。",
    sections: [
      {
        title: "一、个人信息处理者",
        paragraphs: [
          `个人信息处理者：OwnAI 平台运营方。客服与隐私保护联系邮箱：${supportEmail}。`,
        ],
      },
      {
        title: "二、我们处理的信息",
        items: [
          "账号信息：注册邮箱、昵称、头像、个人简介以及经加密处理的账号凭证。",
          "使用信息：访问页面、访问时间、IP 地址、浏览器与设备基础信息、站内访客标识及来源参数。",
          "内容信息：用户提交的收藏、评论、举报和客服沟通内容。",
          "交易信息：订单号、会员套餐类型、币种、金额、支付状态及必要的支付回调信息；付款结算由支付宝（Alipay）或 Creem（海外卡支付代理商）安全处理，本站不存储银行卡号或完整支付密码。",
        ],
      },
      {
        title: "三、处理目的和方式",
        items: [
          "用于注册登录、身份验证、数字内容交付、会员权益管理、订单核销和客户支持。",
          "用于防止欺诈、盗刷、攻击滥用以及排查服务故障。",
          "我们遵循合法、正当、必要原则，不以用户同意处理非必要信息作为使用基本功能的条件。",
        ],
      },
      {
        title: "四、委托处理与第三方服务",
        items: [
          "支付服务商（Alipay / Creem）：处理会员付款、税务合规、支付结果确认及原路退款。",
          "云存储与 CDN 服务商：存储并分发封面图片、预览视频与源码包资源。",
          "邮件服务商：发送注册验证码等必要的账号通知。",
        ],
      },
      {
        title: "五、保存与保护",
        items: [
          "账号和业务记录在提供服务所需期间保存；订单、支付和税务凭证按适用法律法规要求保存。",
          "我们采用访问控制、HTTPS 加密传输、备份和权限隔离等措施保护信息安全。",
        ],
      },
      {
        title: "六、用户权利与账号注销",
        paragraphs: [
          `你可以申请查询、更正、删除个人信息或注销账号。请发送邮件至 ${supportEmail}，注明账号邮箱和具体请求，我们原则上在 15 个工作日内完成核验并回复。`,
        ],
      },
    ],
  },
  terms: {
    title: "用户协议",
    summary: "规定用户注册、平台服务、数字资产授权许可、账号管理与争议处理的基本规则。",
    sections: [
      {
        title: "一、协议主体与生效",
        paragraphs: [
          "本协议由用户与 OwnAI 运营方共同订立。用户注册、登录、购买会员或使用本站服务，即表示已阅读并同意本协议。",
        ],
      },
      {
        title: "二、账号与安全",
        items: [
          "用户应提供真实有效的注册邮箱并妥善保管账号凭证，会员账号仅供本人使用，禁止共享、出租、转售或批量抓取全站资源。",
          `如发现异常登录或支付问题，请及时联系 ${supportEmail}。`,
        ],
      },
      {
        title: "三、服务内容与授权范围",
        items: [
          "OwnAI 提供前端 UI 提示词、交互着色器（Shader）、可运行组件源码包、高清视频背景及官方 MCP 设计插件接入服务。",
          "有效期内会员下载的源码与提示词可用于个人及商业软件项目开发，但不得将本站原始资产包直接重新打包转售或搭建镜像竞品库。",
        ],
      },
      {
        title: "四、服务处置与争议解决",
        paragraphs: [
          "若发现恶意爬虫、盗刷拒付、账号共享倒卖或违法违规行为，平台有权限制或终止对应账号权限。争议应先友好协商，协商不成的依法向运营方所在地有管辖权的人民法院提起诉讼。",
        ],
      },
    ],
  },
  "service-rules": {
    title: "服务使用规范",
    summary: "适用于本站提示词、源码包、MCP 插件及社区互动功能的使用准则。",
    sections: [
      {
        title: "一、禁止行为",
        items: [
          "使用自动化脚本高频抓取、镜像复制或批量导出全站会员专享提示词与源码包。",
          "共享会员凭证、拆分倒卖账号或将本站资产原样二次分发销售。",
          "发布违法违规、侵权、骚扰、垃圾广告或危害平台安全的脚本与内容。",
        ],
      },
      {
        title: "二、违规反馈与申诉",
        paragraphs: [
          `如对内容处理或账号限制有异议，请发送邮件至 ${supportEmail} 提交说明，我们将在 7 个工作日内核实回复。`,
        ],
      },
    ],
  },
  consumer: {
    title: "会员服务与退款规则",
    summary: "适用于国内外会员套餐购买、数字内容即时交付、退款核查与票据申请。",
    sections: [
      {
        title: "一、计费模式与有效期",
        items: [
          "本站所有会员套餐（月费 30 天、年费 365 天、永久会员）均为一次性预付购买（One-time Payment），不设自动续费或静默扣款。",
          "人民币（CNY）订单通过支付宝结算，美元（USD）订单通过官方合作代理商 Creem（支持国际信用卡、Apple Pay、Google Pay）结算。",
        ],
      },
      {
        title: "二、数字内容交付",
        items: [
          "付款确认后会员权限即时自动开通，账号随即获得全站对应等级资源的完整访问与获取权限，权限开通即视为数字化商品已完成即时交付。",
          "您可以在个人中心及订单页随时查看当前会员生效状态与有效期。",
        ],
      },
      {
        title: "三、退款政策",
        items: [
          "原则上不支持退款：本站为资源型网站，会员权益及所含源码、提示词、MCP 访问能力均属于即时交付、不可回收的数字化商品。一经支付并成功开通权限，一般情况下不支持退款，亦不适用七日无理由退货。",
          "刚购买即后悔 / 误购（付款后 30 分钟内个案评估）：如确属刚下单即后悔或误购，请于付款后 30 分钟内发送邮件至客服邮箱说明情况，我们将结合订单时间与账号情况个案酌情处理，不构成无条件退款承诺。",
          "异常订单 100% 全额退回：重复扣款、支付成功但系统未开通权益、账单金额错误，或因平台重大技术故障导致核心服务长期无法使用的订单，核实后 100% 全额原路退回。",
        ],
      },
      {
        title: "四、退款与发票申请方式",
        paragraphs: [
          `请发送邮件至 ${supportEmail}，提供订单号、注册邮箱及付款截图，我们将在 3–7 个工作日内处理并原路退回对应支付渠道。`,
        ],
      },
    ],
  },
};

const EN_DOCUMENTS: Record<string, LegalDocument> = {
  privacy: {
    title: "Privacy Policy",
    summary: "How OwnAI collects, uses, and safeguards your personal data across account, membership, and checkout services.",
    sections: [
      {
        title: "1. Data Controller & Contact",
        paragraphs: [
          `OwnAI is operated by the OwnAI team. For privacy inquiries, data access, or account deletion requests, contact us at ${supportEmail}.`,
        ],
      },
      {
        title: "2. Information We Collect",
        items: [
          "Account Data: Email address, display name, avatar, and hashed authentication credentials.",
          "Usage & Security Logs: Pages visited, timestamps, IP address, browser/device metadata, and referral parameters used for security and analytics.",
          "Transaction Records: Order number, selected membership plan, currency, amount, and payment status. Card numbers and banking details are processed directly by our PCI-compliant payment partners (Creem / Alipay) and are never stored on OwnAI servers.",
        ],
      },
      {
        title: "3. How We Use Information",
        items: [
          "To authenticate accounts, deliver digital design assets, manage membership entitlements, and provide customer support.",
          "To detect fraud, prevent automated scraping or abuse, and maintain service reliability.",
        ],
      },
      {
        title: "4. Third-Party Processors",
        items: [
          "Payment Providers: Creem (Merchant of Record for international USD transactions, handling global tax compliance and card processing) and Alipay (for CNY transactions).",
          "Cloud Storage & CDN: Tencent Cloud Object Storage for serving preview media and downloadable source archives.",
          "Transactional Email Providers: Used strictly to deliver verification codes and essential account notices.",
        ],
      },
      {
        title: "5. Data Retention & Your Rights",
        paragraphs: [
          `You may request access to, correction of, or deletion of your personal data and account at any time by emailing ${supportEmail}. Required tax and transaction records are retained only as mandated by applicable law.`,
        ],
      },
    ],
  },
  terms: {
    title: "Terms of Service",
    summary: "Terms governing account registration, digital asset licensing, membership access, and acceptable use on OwnAI.",
    sections: [
      {
        title: "1. Agreement & Operator",
        paragraphs: [
          `These Terms of Service constitute a binding agreement between you and OwnAI ("we", "us"). By creating an account, purchasing a pass, or using OwnAI, you agree to these Terms.`,
        ],
      },
      {
        title: "2. Services & Commercial License",
        items: [
          "OwnAI provides curated frontend UI prompts, interactive GLSL shaders, runnable component/landing-page source code bundles, video backgrounds, and MCP design assistant integrations.",
          "License Grant: Active members may use downloaded code components, shaders, and prompts in unlimited personal and commercial client/product projects.",
          "Restrictions: You may not redistribute, resell, sublicense, or republish raw OwnAI source bundles or prompt collections as a competing template library, prompt directory, or shared account service.",
        ],
      },
      {
        title: "3. Account Responsibility",
        items: [
          "Memberships are licensed per individual user. Sharing login credentials, reselling seats, or automated bulk scraping of protected assets is strictly prohibited.",
          "We reserve the right to suspend or terminate accounts engaged in credential sharing, automated scraping, or fraudulent chargebacks.",
        ],
      },
      {
        title: "4. Disclaimer & Support",
        paragraphs: [
          `Digital assets and code references are provided "as is" without warranty of fitness for high-risk regulated systems. For any service or billing questions, contact ${supportEmail}.`,
        ],
      },
    ],
  },
  "service-rules": {
    title: "Acceptable Use Policy",
    summary: "Rules ensuring fair access, platform security, and intellectual property respect across OwnAI.",
    sections: [
      {
        title: "1. Prohibited Activities",
        items: [
          "Automated scraping, crawling, or bulk downloading of member-gated prompts, deconstructions, or source archives.",
          "Sharing account credentials or redistributing OwnAI asset archives on third-party marketplaces.",
          "Attempting to bypass access controls, probe undocumented endpoints, or disrupt platform availability.",
        ],
      },
      {
        title: "2. Reporting & Appeals",
        paragraphs: [
          `To report abuse or appeal an account restriction, email ${supportEmail} with your account email and relevant details. We review all appeals within 5–7 business days.`,
        ],
      },
    ],
  },
  consumer: {
    title: "Membership, Pricing & Refund Policy",
    summary: "Clear terms on one-time pass billing, instant digital delivery, and refund eligibility.",
    sections: [
      {
        title: "1. One-Time Passes & Pricing",
        items: [
          "All OwnAI passes (30-Day Pass, 1-Year Pass, and Lifetime Access) are billed as one-time prepaid purchases. There are NO automatic renewals or recurring surprise charges.",
          "International USD payments are securely processed by Creem (our authorized Merchant of Record, supporting major cards, Apple Pay, and Google Pay), with applicable local digital taxes calculated at checkout. CNY payments are processed via Alipay.",
        ],
      },
      {
        title: "2. Instant Digital Fulfillment",
        items: [
          "Membership access is activated automatically upon payment confirmation, immediately unlocking full access to the corresponding tier of resources. Activation constitutes instant fulfillment of the digital product.",
          "You can check your active membership status and expiration date anytime in your account center and order history.",
        ],
      },
      {
        title: "3. Refund Policy",
        items: [
          "Generally Non-Refundable: OwnAI is a digital resource platform delivering instant, non-returnable digital goods (source code, prompts, and MCP access). Once payment is confirmed and access is activated, orders are generally non-refundable.",
          "Immediate Buyer's Remorse / Accidental Purchase (Within 30 Minutes): If you accidentally purchased or changed your mind immediately after checkout, email support within 30 minutes of payment with your order details. Requests are reviewed case-by-case at our discretion and are not an unconditional refund guarantee.",
          "Billing Errors & Technical Defects (100% Refund): Duplicate charges, paid orders not activated by the system, billing amount errors, or prolonged unresolved core service failures are eligible for a 100% full refund upon verification.",
        ],
      },
      {
        title: "4. How to Request a Refund or Invoice",
        paragraphs: [
          `Email ${supportEmail} with your Order Number (e.g. MEM...), account email, and reason for the request. Approved refunds are returned to your original payment method within 3–7 business days.`,
        ],
      },
    ],
  },
};

export function LegalPage() {
  const { document = "" } = useParams();
  const { locale } = usePreferredLocale();
  const isEn = locale === "en-US";
  const resolvedDocument = document === "refund" ? "consumer" : document;
  const dict: Record<AppLocale, Record<string, LegalDocument>> = {
    "zh-CN": ZH_DOCUMENTS,
    "en-US": EN_DOCUMENTS,
  };
  const legalDocument = dict[locale][resolvedDocument];

  useDocumentMeta(
    legalDocument ? `${legalDocument.title} | OwnAI` : isEn ? "Legal & Policies | OwnAI" : "法律与服务规则｜OwnAI",
    legalDocument?.summary ?? (isEn ? "OwnAI privacy policy, terms of service, and refund policy." : "OwnAI 隐私政策、用户协议、服务规范与退款规则。"),
    {
      canonical: legalDocument ? `https://ownai.icu/legal/${resolvedDocument}` : "https://ownai.icu/legal/privacy",
      ogLocale: isEn ? "en_US" : "zh_CN",
      robots: "index, follow",
    },
  );

  if (!legalDocument) return <Navigate to="/legal/privacy" replace />;

  return (
    <div className="page-surface min-h-screen bg-[var(--hero-bg)] text-[var(--hero-ink)]">
      <Navbar />
      <main className="mx-auto w-full max-w-[920px] px-4 py-10 sm:px-6 sm:py-14 lg:px-8">
        <header className="border-b border-[var(--hero-border)] pb-7">
          <p className="text-[12px] font-medium text-[var(--hero-muted)]">
            {isEn ? "Legal & Policies" : "法律与服务规则"}
          </p>
          <h1 className="mt-2 text-[28px] font-semibold tracking-[-0.04em] sm:text-[34px]">{legalDocument.title}</h1>
          <p className="mt-3 max-w-[720px] text-[14px] leading-7 text-[var(--hero-muted)]">{legalDocument.summary}</p>
          <p className="mt-3 text-[12px] text-[var(--hero-muted)]">
            {isEn ? "Effective Date: October 6, 2026 · Last Updated: December 6, 2026" : "生效日期：2026年10月6日 · 更新日期：2026年12月6日"}
          </p>
        </header>

        <nav className="mt-5 flex flex-wrap gap-x-5 gap-y-2 text-[13px] text-[var(--hero-muted)]" aria-label={isEn ? "Legal documents" : "法律文件"}>
          <Link className="hover:text-[var(--hero-ink)]" to="/legal/privacy">{isEn ? "Privacy Policy" : "隐私政策"}</Link>
          <Link className="hover:text-[var(--hero-ink)]" to="/legal/terms">{isEn ? "Terms of Service" : "用户协议"}</Link>
          <Link className="hover:text-[var(--hero-ink)]" to="/legal/service-rules">{isEn ? "Acceptable Use" : "服务使用规范"}</Link>
          <Link className="hover:text-[var(--hero-ink)]" to="/legal/consumer">{isEn ? "Pricing & Refund Policy" : "会员服务与退款规则"}</Link>
        </nav>

        <article className="mt-8 space-y-9">
          {legalDocument.sections.map((section) => (
            <section key={section.title} className="scroll-mt-24">
              <h2 className="text-[16px] font-semibold tracking-[-0.02em]">{section.title}</h2>
              {section.paragraphs?.map((paragraph) => (
                <p key={paragraph} className="mt-3 text-[14px] leading-7 text-[var(--hero-muted)]">{paragraph}</p>
              ))}
              {section.items ? (
                <ul className="mt-3 list-disc space-y-2 pl-5 text-[14px] leading-7 text-[var(--hero-muted)]">
                  {section.items.map((item) => <li key={item}>{item}</li>)}
                </ul>
              ) : null}
            </section>
          ))}
        </article>

        <aside className="mt-10 rounded-[14px] border border-[var(--hero-border)] bg-[var(--hero-surface)] p-5 text-[13px] leading-6 text-[var(--hero-muted)]">
          {isEn ? (
            <>
              For billing inquiries, refund requests, or account support, email us at{" "}
              <a className="font-medium text-[var(--hero-ink)] underline underline-offset-2" href={`mailto:${supportEmail}`}>
                {supportEmail}
              </a>
              .
            </>
          ) : (
            <>
              如需咨询、投诉、退款或申请注销账号，请发送邮件至{" "}
              <a className="font-medium text-[var(--hero-ink)] underline underline-offset-2" href={`mailto:${supportEmail}`}>
                {supportEmail}
              </a>
              。
            </>
          )}
        </aside>
      </main>
      <Footer />
    </div>
  );
}
