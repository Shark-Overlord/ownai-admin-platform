import type {
  ContactContent,
  LegalFooterContent,
  LocalizedText,
} from "@/lib/types";

export const SUPPORT_EMAIL = "xh1092968780@gmail.com";

export const contactContent: ContactContent & { email: string } = {
  wechat: "xh1092968780",
  email: SUPPORT_EMAIL,
  supportNotice: {
    "en-US": "Reach us via email or official WeChat for billing support, refunds, invoices, and account requests. We typically respond within 2 business days.",
    "zh-CN": "咨询、投诉、退款、发票和账号相关申请，请发送邮件或添加官方微信联系。",
  },
};

export const legalFooterContent: LegalFooterContent = {
  icpNumber: {
    "en-US": "Shaan ICP No. 2026025385",
    "zh-CN": "陕ICP备2026025385号",
  },
  icpUrl: "https://beian.miit.gov.cn/",
  legalNotice: {
    "en-US": "Operated in accordance with applicable laws and service rules.",
    "zh-CN": "本站按照适用法律法规及平台规则提供服务。",
  },
  operatorName: {
    "en-US": "Feng County Ciyuan Software Development Studio (Sole Proprietorship)",
    "zh-CN": "凤县词元软件开发工作室（个体工商户）",
  },
  principalName: {
    "en-US": "Xue Hang",
    "zh-CN": "薛航",
  },
};

export const contactPageCopy = {
  "en-US": {
    title: "Contact Support",
    subtitle: "Email us or connect on WeChat for billing, membership, refund, or account inquiries.",
    emailLabel: "Support Email",
    copyEmailLabel: "Copy Email",
    wechatLabel: "Official WeChat (China)",
    copyLabel: "Copy WeChat ID",
    copiedLabel: "Copied",
  },
  "zh-CN": {
    title: "联系我们团队",
    subtitle: "咨询、投诉、退款、发票或账号问题，可通过官方邮箱或微信联系。",
    emailLabel: "官方客服邮箱",
    copyEmailLabel: "复制邮箱地址",
    wechatLabel: "官方微信号",
    copyLabel: "复制微信号",
    copiedLabel: "已复制",
  },
} as const;

export function getLocalizedText(
  text: LocalizedText,
  locale: "en-US" | "zh-CN",
) {
  return text[locale];
}
