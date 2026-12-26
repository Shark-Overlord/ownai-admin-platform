import { useEffect, useState } from "react";
import { ArrowRight, Code2, Layers3, LoaderCircle, Lock, Sparkles, Unlock } from "lucide-react";
import { Link, useParams } from "react-router-dom";
import { Footer } from "@/components/home/Footer";
import { Navbar } from "@/components/home/Navbar";
import {
  getTopicBySlug,
  SEO_TOPICS,
  translateTaxonomyName,
  type SeoTopicDefinition,
  type SeoTopicGroup,
} from "@/data/seoTopics";
import { useDocumentMeta } from "@/hooks/useDocumentMeta";
import { listHomeArtworks } from "@/lib/artwork";
import { usePreferredLocale, type AppLocale } from "@/lib/locale";
import type { SiteItem } from "@/lib/types";

const SITE_ORIGIN = "https://ownai.icu";
const PAGE_SIZE = 20;

const GROUP_LABELS: Record<AppLocale, Record<SeoTopicGroup, { heading: string; desc: string }>> = {
  "en-US": {
    agent: {
      heading: "By AI Coding Agent",
      desc: "Direct prompt & source workflows tuned for today's fastest agentic IDEs and CLIs.",
    },
    category: {
      heading: "By UI Architecture",
      desc: "Top-level UI collections across landing pages, modular blocks, web dashboards, shaders & mobile apps.",
    },
    tag: {
      heading: "By Vertical & Component Pattern",
      desc: "Focused programmatic hubs for Bento grids, SaaS pricing tables, hero headers, dot-matrix shaders & auth flows.",
    },
  },
  "zh-CN": {
    agent: {
      heading: "按 AI 编程工具工作流",
      desc: "针对 Codex、Google Antigravity、Claude Code 与 Cursor 调优的结构化提示词与源码集合。",
    },
    category: {
      heading: "按界面核心分类",
      desc: "覆盖官网落地页、网页功能区块、Web 后台、GLSL 动态背景与移动端界面的六大主库。",
    },
    tag: {
      heading: "按高频场景与组件类型",
      desc: "直达 Bento 功能网格、定价对比表、首屏 Hero、粒子点阵与鉴权登录页等高频检索专题。",
    },
  },
};

function TopicsDirectoryView({ locale }: { locale: AppLocale }) {
  const isEn = locale === "en-US";
  const canonical = `${SITE_ORIGIN}/topics`;
  const title = isEn
    ? "Frontend UI Prompt Topics — Codex, Antigravity, Claude & Cursor | OwnAI"
    : "前端提示词专题词库｜Codex · Antigravity · Claude · Cursor · OwnAI";
  const description = isEn
    ? "Browse 26 curated UI prompt topic hubs across OpenAI Codex, Google Antigravity, Claude Code, Cursor, SaaS landing pages, Bento sections, dashboards & GLSL shaders."
    : "浏览 OwnAI 26 个前端 UI 提示词与源码专题：按 Codex、Google Antigravity、Claude、Cursor 及落地页/Bento/Pricing/Shader 场景分类。";

  const itemListElements = SEO_TOPICS.map((topic, index) => ({
    "@type": "ListItem",
    position: index + 1,
    url: `${SITE_ORIGIN}/topics/${topic.slug}`,
    name: isEn ? topic.titleEn : topic.titleZh,
  }));

  useDocumentMeta(title, description, {
    canonical,
    image: `${SITE_ORIGIN}/images/design-everything-dark-bg.png`,
    ogLocale: isEn ? "en_US" : "zh_CN",
    structuredData: [
      {
        "@context": "https://schema.org",
        "@type": "CollectionPage",
        "@id": canonical,
        name: title,
        url: canonical,
        description,
        inLanguage: isEn ? "en-US" : "zh-CN",
        mainEntity: {
          "@type": "ItemList",
          itemListElement: itemListElements,
        },
      },
      {
        "@context": "https://schema.org",
        "@type": "BreadcrumbList",
        itemListElement: [
          { "@type": "ListItem", position: 1, name: "OwnAI", item: `${SITE_ORIGIN}/` },
          { "@type": "ListItem", position: 2, name: "Topics", item: canonical },
        ],
      },
    ],
  });

  const groups: SeoTopicGroup[] = ["agent", "category", "tag"];

  return (
    <div className="min-h-screen bg-[var(--hero-bg)] text-[var(--hero-ink)]">
      <Navbar />
      <main className="mx-auto max-w-[1120px] px-4 pb-20 pt-28 sm:px-6 lg:px-8">
        <nav aria-label="Breadcrumb" className="mb-6 flex items-center gap-2 text-[13px] text-[var(--hero-muted)]">
          <Link to="/" className="hover:text-[var(--hero-ink)]">OwnAI</Link>
          <span>/</span>
          <span className="text-[var(--hero-ink)]">{isEn ? "Prompt Topics" : "专题词库"}</span>
        </nav>

        <header className="max-w-[780px] space-y-4">
          <div className="inline-flex items-center gap-2 rounded-full border border-white/15 bg-white/5 px-3 py-1 text-[12px] font-medium text-[var(--hero-muted)]">
            <Sparkles className="h-3.5 w-3.5" />
            <span>{isEn ? "26 Programmatic UI Collections · 1,200+ Prompts" : "26 个精选专题词库 · 1,200+ 前端提示词与源码"}</span>
          </div>
          <h1 className="text-[32px] font-semibold leading-[1.15] tracking-[-0.03em] sm:text-[42px]">
            {isEn
              ? "Frontend UI Prompt Topics for AI Coding Agents"
              : "面向 AI 编程工具的前端 UI 提示词专题词库"}
          </h1>
          <p className="text-[15px] leading-7 text-[var(--hero-muted)] sm:text-[16px]">
            {description}
          </p>
        </header>

        <div className="mt-14 space-y-14">
          {groups.map((group) => {
            const groupTopics = SEO_TOPICS.filter((t) => t.group === group);
            const meta = GROUP_LABELS[locale][group];
            return (
              <section key={group}>
                <div className="mb-5">
                  <h2 className="text-[20px] font-semibold tracking-[-0.02em] sm:text-[22px]">{meta.heading}</h2>
                  <p className="mt-1 text-[14px] text-[var(--hero-muted)]">{meta.desc}</p>
                </div>
                <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                  {groupTopics.map((topic) => (
                    <Link
                      key={topic.slug}
                      to={`/topics/${topic.slug}`}
                      className="group flex flex-col justify-between rounded-[16px] border border-black/10 bg-black/[0.02] p-5 transition-all hover:-translate-y-0.5 hover:border-black/25 dark:border-white/10 dark:bg-white/[0.03] dark:hover:border-white/25"
                    >
                      <div>
                        <h3 className="text-[16px] font-semibold leading-6 text-[var(--hero-ink)] group-hover:underline">
                          {isEn ? topic.titleEn : topic.titleZh}
                        </h3>
                        <p className="mt-2 line-clamp-3 text-[13px] leading-6 text-[var(--hero-muted)]">
                          {isEn ? topic.descriptionEn : topic.descriptionZh}
                        </p>
                      </div>
                      <div className="mt-4 flex items-center justify-between pt-3 text-[12px] font-medium text-[var(--hero-ink)]">
                        <span>{isEn ? "Explore prompts" : "浏览专题"}</span>
                        <ArrowRight className="h-3.5 w-3.5 transition-transform group-hover:translate-x-0.5" />
                      </div>
                    </Link>
                  ))}
                </div>
              </section>
            );
          })}
        </div>
      </main>
      <Footer />
    </div>
  );
}

function TopicDetailView({
  topic,
  locale,
}: {
  topic: SeoTopicDefinition;
  locale: AppLocale;
}) {
  const isEn = locale === "en-US";
  const [items, setItems] = useState<SiteItem[]>([]);
  const [currentPage, setCurrentPage] = useState(1);
  const [hasMore, setHasMore] = useState(false);
  const [total, setTotal] = useState<number | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [isLoadingMore, setIsLoadingMore] = useState(false);
  const [error, setError] = useState("");

  const tagIdsKey = topic.tagIds?.join(",") ?? "";

  useEffect(() => {
    const controller = new AbortController();
    setIsLoading(true);
    setError("");
    setItems([]);
    setCurrentPage(1);

    void listHomeArtworks({
      current: 1,
      pageSize: PAGE_SIZE,
      categoryId: topic.categoryId,
      tagIdList: topic.tagIds?.length ? [...topic.tagIds] : undefined,
      signal: controller.signal,
    })
      .then((res) => {
        setItems(res.items);
        setCurrentPage(res.current);
        setHasMore(res.hasMore);
        setTotal(res.total > 0 ? res.total : res.items.length);
      })
      .catch((err: unknown) => {
        if (err instanceof DOMException && err.name === "AbortError") {
          return;
        }
        setError(err instanceof Error ? err.message : "Failed to load prompts");
      })
      .finally(() => {
        if (!controller.signal.aborted) {
          setIsLoading(false);
        }
      });

    return () => controller.abort();
  }, [topic.categoryId, topic.slug, tagIdsKey]);

  const handleLoadMore = async () => {
    if (isLoadingMore || !hasMore) {
      return;
    }
    setIsLoadingMore(true);
    try {
      const res = await listHomeArtworks({
        current: currentPage + 1,
        pageSize: PAGE_SIZE,
        categoryId: topic.categoryId,
        tagIdList: topic.tagIds?.length ? [...topic.tagIds] : undefined,
      });
      setItems((prev) => [...prev, ...res.items]);
      setCurrentPage(res.current);
      setHasMore(res.hasMore);
    } catch {
      // Keep already loaded items intact.
    } finally {
      setIsLoadingMore(false);
    }
  };

  const canonical = `${SITE_ORIGIN}/topics/${topic.slug}`;
  const pageTitle = isEn
    ? `${topic.titleEn} | OwnAI`
    : `${topic.titleZh} · ${topic.shortLabelEn} · OwnAI`;
  const pageDescription = isEn ? topic.descriptionEn : topic.descriptionZh;
  const heroImage = items[0]?.image || `${SITE_ORIGIN}/images/design-everything-dark-bg.png`;
  const itemListElements = items.slice(0, 20).map((item, idx) => ({
    "@type": "ListItem",
    position: idx + 1,
    url: `${SITE_ORIGIN}/prompts/${item.id}`,
    name: isEn ? item.titleEn || item.title : item.title,
  }));

  useDocumentMeta(pageTitle, pageDescription, {
    canonical,
    image: heroImage,
    ogLocale: isEn ? "en_US" : "zh_CN",
    structuredData: [
      {
        "@context": "https://schema.org",
        "@type": "CollectionPage",
        "@id": canonical,
        name: isEn ? topic.titleEn : topic.titleZh,
        url: canonical,
        description: pageDescription,
        inLanguage: isEn ? "en-US" : "zh-CN",
        ...(itemListElements.length
          ? {
              mainEntity: {
                "@type": "ItemList",
                itemListElement: itemListElements,
              },
            }
          : {}),
      },
      {
        "@context": "https://schema.org",
        "@type": "BreadcrumbList",
        itemListElement: [
          { "@type": "ListItem", position: 1, name: "OwnAI", item: `${SITE_ORIGIN}/` },
          { "@type": "ListItem", position: 2, name: "Topics", item: `${SITE_ORIGIN}/topics` },
          { "@type": "ListItem", position: 3, name: isEn ? topic.titleEn : topic.titleZh, item: canonical },
        ],
      },
    ],
  });

  const relatedTopics = topic.relatedSlugs
    .map((slug) => getTopicBySlug(slug))
    .filter((entry): entry is SeoTopicDefinition => Boolean(entry));

  return (
    <div className="min-h-screen bg-[var(--hero-bg)] text-[var(--hero-ink)]">
      <Navbar />
      <main className="mx-auto max-w-[1120px] px-4 pb-20 pt-28 sm:px-6 lg:px-8">
        <nav aria-label="Breadcrumb" className="mb-6 flex flex-wrap items-center gap-2 text-[13px] text-[var(--hero-muted)]">
          <Link to="/" className="hover:text-[var(--hero-ink)]">OwnAI</Link>
          <span>/</span>
          <Link to="/topics" className="hover:text-[var(--hero-ink)]">{isEn ? "Topics" : "专题词库"}</Link>
          <span>/</span>
          <span className="text-[var(--hero-ink)]">{isEn ? topic.shortLabelEn : topic.shortLabelZh}</span>
        </nav>

        <header className="space-y-5">
          <div className="flex flex-wrap items-center gap-2">
            {topic.recommendedEditors.map((editor) => (
              <span
                key={editor}
                className="inline-flex items-center rounded-full border border-black/10 bg-black/[0.03] px-3 py-1 text-[12px] font-medium text-[var(--hero-muted)] dark:border-white/15 dark:bg-white/[0.04]"
              >
                {editor}
              </span>
            ))}
            {total !== null ? (
              <span className="inline-flex items-center rounded-full border border-black/10 px-3 py-1 text-[12px] font-medium text-[var(--hero-ink)] dark:border-white/20">
                {isEn ? `${total} Prompts` : `${total} 条提示词`}
              </span>
            ) : null}
          </div>

          <h1 className="max-w-[820px] text-[30px] font-semibold leading-[1.15] tracking-[-0.03em] sm:text-[40px]">
            {isEn ? topic.titleEn : topic.titleZh}
          </h1>
          <p className="max-w-[780px] text-[15px] leading-7 text-[var(--hero-muted)] sm:text-[16px]">
            {pageDescription}
          </p>

          <section className="rounded-[18px] border border-black/10 bg-black/[0.02] p-5 dark:border-white/10 dark:bg-white/[0.03]">
            <div className="flex flex-col justify-between gap-4 md:flex-row md:items-center">
              <div className="max-w-[740px] space-y-1.5">
                <h2 className="text-[14px] font-semibold text-[var(--hero-ink)]">
                  {isEn ? "Workflow Guide · Codex, Antigravity, Claude & Cursor" : "AI 编程工作流建议（Codex / Antigravity / Claude / Cursor）"}
                </h2>
                <p className="text-[13px] leading-6 text-[var(--hero-muted)]">
                  {isEn ? topic.guideEn : topic.guideZh}
                </p>
              </div>
              <div className="flex shrink-0 flex-wrap items-center gap-2.5">
                <Link
                  to="/frontend-prompts"
                  className="inline-flex h-9 items-center gap-1.5 rounded-full border border-black/15 px-4 text-[13px] font-medium text-[var(--hero-ink)] transition-colors hover:bg-black/5 dark:border-white/20 dark:hover:bg-white/10"
                >
                  <span>{isEn ? "Interactive Library" : "打开完整资源库"}</span>
                </Link>
                <Link
                  to="/pricing"
                  className="inline-flex h-9 items-center gap-1.5 rounded-full bg-[var(--hero-ink)] px-4 text-[13px] font-semibold text-[var(--hero-bg)] transition-opacity hover:opacity-90"
                >
                  <span>{isEn ? "All-Access Pass ($9)" : "开通会员 ($9 / ¥29)"}</span>
                </Link>
              </div>
            </div>
          </section>
        </header>

        <section className="mt-10">
          {isLoading ? (
            <div className="flex min-h-[260px] items-center justify-center gap-2 text-[14px] text-[var(--hero-muted)]">
              <LoaderCircle className="h-4 w-4 animate-spin" />
              <span>{isEn ? "Loading curated prompts..." : "正在加载专题提示词..."}</span>
            </div>
          ) : error ? (
            <div className="rounded-[16px] border border-dashed border-black/15 p-8 text-center text-[14px] text-[var(--hero-muted)] dark:border-white/15">
              {error}
            </div>
          ) : (
            <>
              <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
                {items.map((item) => {
                  const displayTitle = isEn ? item.titleEn || item.title : item.title;
                  const displayDesc = isEn
                    ? item.summaryEn || item.description
                    : item.description || item.summaryEn || "";
                  const displayCategory = isEn
                    ? item.categoryEn || translateTaxonomyName(item.category, "en-US")
                    : item.category;
                  const isFree = item.memberOnly === 0 || item.canAccess === true;
                  return (
                    <Link
                      key={item.id}
                      to={`/prompts/${item.id}`}
                      className="group flex flex-col overflow-hidden rounded-[16px] border border-black/10 bg-black/[0.02] transition-all hover:-translate-y-0.5 hover:border-black/25 dark:border-white/10 dark:bg-white/[0.03] dark:hover:border-white/25"
                    >
                      <div className="aspect-[16/10] w-full overflow-hidden bg-black/10 dark:bg-white/5">
                        {item.image ? (
                          <img
                            src={item.image}
                            alt={displayTitle}
                            loading="lazy"
                            decoding="async"
                            className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-[1.02]"
                          />
                        ) : (
                          <div className="flex h-full w-full items-center justify-center text-[var(--hero-muted)]">
                            <Layers3 className="h-6 w-6" />
                          </div>
                        )}
                      </div>
                      <div className="flex flex-1 flex-col justify-between p-4">
                        <div>
                          <div className="flex items-center justify-between gap-2 text-[11px] font-medium text-[var(--hero-muted)]">
                            <span className="truncate">{displayCategory}</span>
                            <span className="inline-flex shrink-0 items-center gap-1 rounded-full border border-black/10 px-2 py-0.5 dark:border-white/15">
                              {isFree ? <Unlock className="h-3 w-3" /> : <Lock className="h-3 w-3" />}
                              {isFree ? (isEn ? "Free" : "免费") : isEn ? "Pass" : "会员"}
                            </span>
                          </div>
                          <h3 className="mt-2 line-clamp-1 text-[15px] font-semibold text-[var(--hero-ink)] group-hover:underline">
                            {displayTitle}
                          </h3>
                          {displayDesc ? (
                            <p className="mt-1.5 line-clamp-2 text-[12px] leading-5 text-[var(--hero-muted)]">
                              {displayDesc}
                            </p>
                          ) : null}
                        </div>
                        {item.hasSourceCode ? (
                          <div className="mt-3 flex items-center gap-1.5 text-[11px] font-medium text-[var(--hero-muted)]">
                            <Code2 className="h-3.5 w-3.5" />
                            <span>{isEn ? "Includes Source Bundle" : "含完整源码包"}</span>
                          </div>
                        ) : null}
                      </div>
                    </Link>
                  );
                })}
              </div>

              {hasMore ? (
                <div className="mt-8 flex justify-center">
                  <button
                    type="button"
                    onClick={() => void handleLoadMore()}
                    disabled={isLoadingMore}
                    className="inline-flex h-10 items-center gap-2 rounded-full border border-black/15 px-6 text-[13px] font-semibold text-[var(--hero-ink)] transition-colors hover:bg-black/5 disabled:opacity-60 dark:border-white/20 dark:hover:bg-white/10"
                  >
                    {isLoadingMore ? <LoaderCircle className="h-4 w-4 animate-spin" /> : null}
                    <span>{isEn ? "Load More Prompts" : "加载更多提示词"}</span>
                  </button>
                </div>
              ) : null}
            </>
          )}
        </section>

        {relatedTopics.length ? (
          <section className="mt-14 border-t border-black/10 pt-8 dark:border-white/10">
            <h2 className="text-[16px] font-semibold text-[var(--hero-ink)]">
              {isEn ? "Related Topic Hubs" : "相关专题推荐"}
            </h2>
            <div className="mt-4 flex flex-wrap gap-2.5">
              {relatedTopics.map((rel) => (
                <Link
                  key={rel.slug}
                  to={`/topics/${rel.slug}`}
                  className="inline-flex items-center gap-1.5 rounded-full border border-black/10 px-4 py-1.5 text-[13px] text-[var(--hero-muted)] transition-colors hover:border-black/25 hover:text-[var(--hero-ink)] dark:border-white/15 dark:hover:border-white/30"
                >
                  <span>{isEn ? rel.shortLabelEn : rel.shortLabelZh}</span>
                  <ArrowRight className="h-3.5 w-3.5" />
                </Link>
              ))}
            </div>
          </section>
        ) : null}
      </main>
      <Footer />
    </div>
  );
}

function TopicNotFoundView({ locale }: { locale: AppLocale }) {
  const isEn = locale === "en-US";
  useDocumentMeta(
    isEn ? "Topic Not Found | OwnAI" : "专题不存在 · OwnAI",
    isEn ? "The requested UI prompt topic was not found." : "未找到对应的前端提示词专题。",
    {
      robots: "noindex, nofollow",
    },
  );

  return (
    <div className="min-h-screen bg-[var(--hero-bg)] text-[var(--hero-ink)]">
      <Navbar />
      <main className="mx-auto flex min-h-[65vh] max-w-[680px] flex-col items-center justify-center px-4 text-center">
        <h1 className="text-[28px] font-semibold">
          {isEn ? "Topic Not Found" : "未找到该专题"}
        </h1>
        <p className="mt-3 text-[14px] text-[var(--hero-muted)]">
          {isEn
            ? "Browse our 26 curated UI prompt topic hubs or search the full interactive prompt library."
            : "你可以浏览 26 个前端提示词专题词库，或前往完整资源库搜索。"}
        </p>
        <div className="mt-6 flex flex-wrap justify-center gap-3">
          <Link
            to="/topics"
            className="inline-flex h-10 items-center rounded-full bg-[var(--hero-ink)] px-5 text-[13px] font-semibold text-[var(--hero-bg)]"
          >
            {isEn ? "Browse All Topics" : "查看全部专题"}
          </Link>
          <Link
            to="/frontend-prompts"
            className="inline-flex h-10 items-center rounded-full border border-black/15 px-5 text-[13px] font-medium dark:border-white/20"
          >
            {isEn ? "Prompt Library" : "前端提示词库"}
          </Link>
        </div>
      </main>
      <Footer />
    </div>
  );
}

export function TopicHubPage() {
  const { slug } = useParams<{ slug?: string }>();
  const { locale } = usePreferredLocale();

  if (!slug) {
    return <TopicsDirectoryView locale={locale} />;
  }

  const topic = getTopicBySlug(slug);
  if (!topic) {
    return <TopicNotFoundView locale={locale} />;
  }

  return <TopicDetailView topic={topic} locale={locale} />;
}
