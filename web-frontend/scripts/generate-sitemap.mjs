import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

const projectRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const outputPath = path.join(projectRoot, "dist", "sitemap.xml");
const apiBaseUrl = (process.env.SITEMAP_API_BASE_URL || "https://ownai.icu/api").replace(/\/$/, "");
const siteUrl = "https://ownai.icu";
const topicSlugs = [
  "codex-ui-prompts",
  "antigravity-ui-prompts",
  "claude-code-ui-prompts",
  "cursor-ui-prompts",
  "landing-page-prompts",
  "ui-section-prompts",
  "mobile-app-ui-prompts",
  "interactive-ui-components",
  "web-app-dashboard-prompts",
  "glsl-shader-backgrounds",
  "saas-landing-pages",
  "ai-startup-landing-pages",
  "portfolio-agency-websites",
  "3d-immersive-websites",
  "ecommerce-fashion-websites",
  "bento-grid-sections",
  "mobile-health-dashboards",
  "faq-cta-sections",
  "social-proof-testimonials",
  "navbar-footer-sections",
  "pricing-table-sections",
  "particle-dot-matrix-shaders",
  "micro-interaction-buttons",
  "auth-login-ui",
  "analytics-dashboard-ui",
  "hero-section-prompts",
];

async function request(pathname, init) {
  const response = await fetch(`${apiBaseUrl}${pathname}`, {
    ...init,
    signal: AbortSignal.timeout(15_000),
  });
  if (!response.ok) throw new Error(`${pathname} returned HTTP ${response.status}`);
  const payload = await response.json();
  if (payload.code !== 0 || !payload.data) {
    throw new Error(payload.message || `${pathname} returned an invalid response`);
  }
  return payload.data;
}

async function pageAll(pathname, body = {}) {
  const records = [];
  let current = 1;
  let pages = 1;
  do {
    const page = await request(pathname, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ ...body, current, pageSize: 20 }),
    });
    records.push(...(page.records || []));
    pages = Math.max(1, Number(page.pages) || 1);
    current += 1;
  } while (current <= pages);
  return records;
}

function renderSitemap(urls) {
  const entries = urls.map((url) => `  <url>\n    <loc>${url}</loc>\n  </url>`).join("\n");
  return `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${entries}\n</urlset>\n`;
}

try {
  const [books, posts, artworks] = await Promise.all([
    pageAll("/blog/front/books/page"),
    pageAll("/blog/front/posts/page", { standaloneOnly: false }),
    // Anonymous list only returns published artworks; member ones expose preview only.
    pageAll("/artwork/list/page/vo"),
  ]);
  const publicBookIds = new Set(
    books.filter((book) => Number(book.memberOnly) === 0).map((book) => String(book.id)),
  );
  const urls = [
    `${siteUrl}/`,
    `${siteUrl}/en`,
    `${siteUrl}/frontend-prompts`,
    `${siteUrl}/en/frontend-prompts`,
    `${siteUrl}/playground`,
    `${siteUrl}/en/playground`,
    `${siteUrl}/pricing`,
    `${siteUrl}/en/pricing`,
    `${siteUrl}/topics`,
    `${siteUrl}/en/topics`,
    ...topicSlugs.map((slug) => `${siteUrl}/topics/${slug}`),
    `${siteUrl}/ownai-design`,
    `${siteUrl}/tutorials`,
    `${siteUrl}/video-backgrounds`,
    `${siteUrl}/traffic-tags`,
    `${siteUrl}/contact`,
    `${siteUrl}/codex-reset`,
    `${siteUrl}/legal/privacy`,
    `${siteUrl}/legal/terms`,
    `${siteUrl}/legal/service-rules`,
    `${siteUrl}/legal/consumer`,
    ...books
      .filter((book) => publicBookIds.has(String(book.id)))
      .map((book) => `${siteUrl}/tutorials/books/${book.id}`),
    ...posts
      .filter((post) =>
        Number(post.memberOnly) === 0 &&
        (!post.bookId || publicBookIds.has(String(post.bookId))),
      )
      .map((post) => `${siteUrl}/tutorials/posts/${post.id}`),
    ...artworks.map((artwork) => `${siteUrl}/prompts/${artwork.id}`),
  ];

  await mkdir(path.dirname(outputPath), { recursive: true });
  await writeFile(outputPath, renderSitemap([...new Set(urls)]), "utf8");
  console.log(`Generated sitemap.xml with ${new Set(urls).size} public URLs`);
} catch (error) {
  // Vite has already copied public/sitemap.xml into dist. Keep that checked-in
  // fallback so an unavailable API never makes the frontend build fail.
  console.warn(`Skipped live sitemap refresh: ${error instanceof Error ? error.message : error}`);
}
