import { lazy, Suspense, useEffect } from "react";
import { RouteLoadBoundary } from "@/components/RouteLoadBoundary";
import { PromptUnlockProvider } from "@/components/prompt/PromptUnlockProvider";
import { Navigate, Route, Routes, useLocation } from "react-router-dom";
import { ProtectedRoute } from "@/components/auth/ProtectedRoute";
import { SiteAnalyticsTracker } from "@/components/analytics/SiteAnalyticsTracker";
import { getPreferredLocale, setPreferredLocale } from "@/lib/locale";
const ContactPage = lazy(() => import("@/pages/ContactPage").then(module => ({ default: module.ContactPage })));
const FrontendPromptLibraryPage = lazy(() => import("@/pages/FrontendPromptLibraryPage").then(module => ({ default: module.FrontendPromptLibraryPage })));
const ArtworkDeconstructionPage = lazy(() => import("@/pages/ArtworkDeconstruction"));
const HomePage = lazy(() => import("@/pages/HomePage").then(module => ({ default: module.HomePage })));
const OwnAIDesignPage = lazy(() => import("@/pages/OwnAIDesignPage").then(module => ({ default: module.OwnAIDesignPage })));
const ImageStudio2Page = lazy(() => import("@/pages/ImageStudio2Page").then(module => ({ default: module.ImageStudio2Page })));
const LoginPage = lazy(() => import("@/pages/LoginPage").then(module => ({ default: module.LoginPage })));
const OAuthCallbackPage = lazy(() => import("@/pages/OAuthCallbackPage").then(module => ({ default: module.OAuthCallbackPage })));
const LegalPage = lazy(() => import("@/pages/LegalPage").then(module => ({ default: module.LegalPage })));
const ProfilePage = lazy(() => import("@/pages/ProfilePage").then(module => ({ default: module.ProfilePage })));
const PricingPage = lazy(() => import("@/pages/PricingPage").then(module => ({ default: module.PricingPage })));
const PricingPaymentResultPage = lazy(() => import("@/pages/PricingPaymentResultPage").then(module => ({ default: module.PricingPaymentResultPage })));
const RegisterPage = lazy(() => import("@/pages/RegisterPage").then(module => ({ default: module.RegisterPage })));
const TutorialBookPage = lazy(() => import("@/pages/TutorialBookPage").then(module => ({ default: module.TutorialBookPage })));
const TutorialLibraryPage = lazy(() => import("@/pages/TutorialLibraryPage").then(module => ({ default: module.TutorialLibraryPage })));
const TutorialPostPage = lazy(() => import("@/pages/TutorialPostPage").then(module => ({ default: module.TutorialPostPage })));
const VideoBackgroundLibraryPage = lazy(() => import("@/pages/VideoBackgroundLibraryPage").then(module => ({ default: module.VideoBackgroundLibraryPage })));
const McpAuthPage = lazy(() => import("@/pages/McpAuthPage").then(module => ({ default: module.McpAuthPage })));
const CodexResetMonitorPage = lazy(() => import("@/pages/CodexResetMonitorPage").then(module => ({ default: module.CodexResetMonitorPage })));
const TopicHubPage = lazy(() => import("@/pages/TopicHubPage").then(module => ({ default: module.TopicHubPage })));
const TrafficTagsPage = lazy(() => import("@/pages/TrafficTagsPage").then(module => ({ default: module.TrafficTagsPage })));
const PlaygroundPage = lazy(() => import("@/pages/PlaygroundPage").then(module => ({ default: module.PlaygroundPage })));
import { useRobotsMeta } from "@/hooks/useDocumentMeta";
import { isValidTopicSlug } from "@/data/seoTopics";
import { useTheme } from "@/lib/theme";
import { AnnouncementPopup } from "@/components/home/AnnouncementPopup";

function RouteRobotsPolicy() {
  const location = useLocation();
  const normalizedPath =
    location.pathname === "/en"
      ? "/"
      : location.pathname.startsWith("/en/")
        ? location.pathname.slice(3)
        : location.pathname;
  const topicMatch = normalizedPath.match(/^\/topics\/([a-z0-9-]+)$/);
  const isIndexableTopic =
    normalizedPath === "/topics" ||
    Boolean(topicMatch && isValidTopicSlug(topicMatch[1]));
  const potentiallyIndexable =
    normalizedPath === "/" ||
    normalizedPath === "/ownai-design" ||
    normalizedPath === "/codex-reset" ||
    normalizedPath === "/traffic-tags" ||
    normalizedPath === "/tutorials" ||
    normalizedPath === "/frontend-prompts" ||
    normalizedPath === "/playground" ||
    isIndexableTopic ||
    normalizedPath === "/video-backgrounds" ||
    normalizedPath === "/pricing" ||
    /^\/prompts\/\d+$/.test(normalizedPath) ||
    normalizedPath.startsWith("/legal/") ||
    normalizedPath.startsWith("/tutorials/books/") ||
    normalizedPath.startsWith("/tutorials/posts/");

  useRobotsMeta(potentiallyIndexable ? null : "noindex, nofollow");
  return null;
}

function App() {
  useTheme(); // Initialize theme on load
  const location = useLocation();
  useEffect(() => {
    const path = location.pathname || "";
    const langParam = new URLSearchParams(location.search).get("lang")?.trim().toLowerCase();
    if (path === "/en" || path.startsWith("/en/") || langParam === "en" || langParam === "en-us") {
      setPreferredLocale("en-US");
    } else if (langParam === "zh" || langParam === "zh-cn") {
      setPreferredLocale("zh-CN");
    }
  }, [location.pathname, location.search]);
  const isDeconstructionRoute = location.pathname.startsWith(
    "/artwork/deconstruction/",
  );
  // Search / AI-citation landings on a single prompt should see the prompt first.
  const isPromptDetailRoute =
    location.pathname.startsWith("/prompts/") ||
    location.pathname.startsWith("/en/prompts/");
  const isEnFallback = getPreferredLocale() === "en-US";

  return (
    <>
      <SiteAnalyticsTracker />
      <RouteRobotsPolicy />
      {!isDeconstructionRoute && !isPromptDetailRoute && <AnnouncementPopup />}
      <PromptUnlockProvider>
      <RouteLoadBoundary><Suspense fallback={<main className="flex min-h-[60vh] items-center justify-center gap-3 bg-[var(--hero-surface)] text-[14px] text-[var(--hero-muted)]" role="status">{isEnFallback ? "Loading..." : "正在加载页面…"}</main>}><Routes>
      <Route path="/" element={<HomePage />} />
      <Route path="/en" element={<HomePage />} />
      <Route path="/en/" element={<HomePage />} />
      <Route path="/ownai-design" element={<OwnAIDesignPage />} />
      <Route path="/en/ownai-design" element={<OwnAIDesignPage />} />
      <Route path="/codex-reset" element={<CodexResetMonitorPage />} />
      <Route path="/traffic-tags" element={<TrafficTagsPage />} />
      <Route path="/playground" element={<PlaygroundPage />} />
      <Route path="/en/playground" element={<PlaygroundPage />} />
      <Route path="/image-studio" element={<Navigate to="/image-studio-2" replace />} />
      <Route
        path="/image-studio-2"
        element={
          <ProtectedRoute>
            <ImageStudio2Page />
          </ProtectedRoute>
        }
      />
      <Route element={<FrontendPromptLibraryPage />}>
        <Route path="/frontend-prompts" />
        <Route path="/prompts/:promptId" />
        <Route path="/en/frontend-prompts" />
        <Route path="/en/prompts/:promptId" />
      </Route>
      <Route path="/topics" element={<TopicHubPage />} />
      <Route path="/topics/:slug" element={<TopicHubPage />} />
      <Route path="/en/topics" element={<TopicHubPage />} />
      <Route path="/en/topics/:slug" element={<TopicHubPage />} />
      <Route
        path="/artwork/deconstruction/:id"
        element={
          <ProtectedRoute>
            <ArtworkDeconstructionPage />
          </ProtectedRoute>
        }
      />
      <Route path="/video-backgrounds" element={<VideoBackgroundLibraryPage />} />
      <Route
        path="/tutorials"
        element={<TutorialLibraryPage />}
      />
      <Route
        path="/tutorials/books/:bookId"
        element={<TutorialBookPage />}
      />
      <Route
        path="/tutorials/posts/:postId"
        element={<TutorialPostPage />}
      />
      <Route path="/contact" element={<ContactPage />} />
      <Route path="/en/contact" element={<ContactPage />} />
      <Route path="/legal/:document" element={<LegalPage />} />
      <Route path="/en/legal/:document" element={<LegalPage />} />
      <Route
        path="/profile"
        element={
          <ProtectedRoute>
            <ProfilePage />
          </ProtectedRoute>
        }
      />
      <Route path="/projects" element={<Navigate to="/profile" replace />} />
      <Route path="/pricing" element={<PricingPage />} />
      <Route path="/en/pricing" element={<PricingPage />} />
      <Route path="/pricing/payment-result" element={<PricingPaymentResultPage />} />
      <Route path="/en/pricing/payment-result" element={<PricingPaymentResultPage />} />
      <Route path="/auth/login" element={<LoginPage />} />
      <Route path="/en/auth/login" element={<LoginPage />} />
      <Route path="/auth/callback/github" element={<OAuthCallbackPage />} />
      <Route path="/auth/register" element={<RegisterPage />} />
      <Route path="/en/auth/register" element={<RegisterPage />} />
      <Route path="/mcp/auth" element={<McpAuthPage />} />
      <Route path="/en/mcp/auth" element={<McpAuthPage />} />
      <Route path="*" element={<Navigate to="/" replace />} />
      </Routes></Suspense></RouteLoadBoundary>
      </PromptUnlockProvider>
    </>
  );
}

export default App;
