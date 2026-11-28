import { Link, Navigate, useParams } from "react-router-dom";
import { Footer } from "@/components/home/Footer";
import { Navbar } from "@/components/home/Navbar";
import { contactContent, legalFooterContent } from "@/data/contact";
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

const supportWechat = contactContent.wechat;
const supportEmail = contactContent.email;

const ZH_DOCUMENTS: Record<string, LegalDocument> = {
  privacy: {
    title: "隐私政策",
    summary: "说明 OwnAI 在提供账号、内容、交易、社区和辅助制作服务时如何处理个人信息。",
    sections: [
      {
        title: "一、个人信息处理者",
        paragraphs: [
          `个人信息处理者：${legalFooterContent.operatorName["zh-CN"]}。负责人：${legalFooterContent.principalName["zh-CN"]}。客服邮箱：${supportEmail}；官方微信：${supportWechat}。`,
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
          `你可以申请查询、更正、删除个人信息或注销账号。请发送邮件至 ${supportEmail} 或添加官方微信 ${supportWechat}，注明账号邮箱和具体请求，我们原则上在 15 个工作日内完成核验并回复。`,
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
          `本协议由用户与${legalFooterContent.operatorName["zh-CN"]}（OwnAI 运营方）共同订立。用户注册、登录、购买会员或使用本站服务，即表示已阅读并同意本协议。`,
        ],
      },
      {
        title: "二、账号与安全",
        items: [
          "用户应提供真实有效的注册邮箱并妥善保管账号凭证，会员账号仅供本人使用，禁止共享、出租、转售或批量抓取全站资源。",
          `如发现异常登录或支付问题，请及时联系 ${supportEmail} 或官方微信 ${supportWechat}。`,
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
          `如对内容处理或账号限制有异议，请发送邮件至 ${supportEmail} 或添加官方微信 ${supportWechat} 提交说明，我们将在 7 个工作日内核实回复。`,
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
          "付款确认后会员权限即时自动激活，可在个人中心及订单页查看生效状态。",
          "会员激活后下载源码包、复制会员专享提示词或调用会员专享 MCP 接口，即视为数字商品已开始实质履行。",
        ],
      },
      {
        title: "三、退款政策",
        items: [
          "重复扣款、支付成功但系统未开通权益或账单金额错误的订单，核实后 100% 全额原路退回。",
          "付款后 7 天内且尚未下载任何会员源码包、未复制任何受限提示词、未调用会员 MCP 密钥的未使用订单，可联系客服申请无理由全额取消并原路退款。",
          "鉴于可复制源码与提示词属于即时交付的数字化商品，订单一旦产生实质性源码下载或受保护提示词提取记录，除平台重大功能故障外原则上不支持全额退费。",
        ],
      },
      {
        title: "四、退款与发票申请方式",
        paragraphs: [
          `请发送邮件至 ${supportEmail}（或添加微信 ${supportWechat}），提供订单号、注册邮箱及付款截图，我们将在 3–7 个工作日内处理并原路退回对应支付渠道。`,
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
          `OwnAI is operated by ${legalFooterContent.operatorName["en-US"]}. For privacy inquiries, data access, or account deletion requests, contact us at ${supportEmail} (or WeChat: ${supportWechat}).`,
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
          `These Terms of Service constitute a binding agreement between you and ${legalFooterContent.operatorName["en-US"]} ("OwnAI", "we", "us"). By creating an account, purchasing a pass, or using OwnAI, you agree to these Terms.`,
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
          "Membership access is activated automatically upon payment confirmation.",
          "Downloading any member-only source code archive, copying gated prompt content, or authenticating member-only MCP endpoints constitutes active fulfillment of the digital product.",
        ],
      },
      {
        title: "3. Refund Policy",
        items: [
          "100% Full Refund for Unused Passes: If you purchase a pass and have NOT downloaded any member source archives, copied gated prompts, or used member MCP endpoints, you may request a full refund within 7 days of purchase.",
          "Billing Errors & Duplicate Charges: Duplicate payments, unfulfilled orders, or technical billing errors are eligible for a 100% full refund upon verification.",
          "Used Digital Assets: Because downloadable source code and full prompts are non-returnable digital goods once accessed, orders with recorded downloads or gated prompt extractions are generally non-refundable except where required by applicable consumer protection law or in cases of unresolved technical defects.",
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
  const dict: Record<AppLocale, Record<string, LegalDocument>> = {
    "zh-CN": ZH_DOCUMENTS,
    "en-US": EN_DOCUMENTS,
  };
  const legalDocument = dict[locale][document];

  useDocumentMeta(
    legalDocument ? `${legalDocument.title} | OwnAI` : isEn ? "Legal & Policies | OwnAI" : "法律与服务规则｜OwnAI",
    legalDocument?.summary ?? (isEn ? "OwnAI privacy policy, terms of service, and refund policy." : "OwnAI 隐私政策、用户协议、服务规范与退款规则。"),
    {
      canonical: legalDocument ? `https://ownai.icu/legal/${document}` : "https://ownai.icu/legal/privacy",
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
            {isEn ? "Effective Date: October 6, 2026 · Last Updated: November 28, 2026" : "生效日期：2026年10月6日 · 更新日期：2026年11月28日"}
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
              </a>{" "}
              (or WeChat: <strong className="font-medium text-[var(--hero-ink)]">{supportWechat}</strong>).
            </>
          ) : (
            <>
              如需咨询、投诉、退款或申请注销账号，请发送邮件至{" "}
              <a className="font-medium text-[var(--hero-ink)] underline underline-offset-2" href={`mailto:${supportEmail}`}>
                {supportEmail}
              </a>{" "}
              或添加官方微信：<strong className="font-medium text-[var(--hero-ink)]">{supportWechat}</strong>。
            </>
          )}
        </aside>
      </main>
      <Footer />
    </div>
  );
}
