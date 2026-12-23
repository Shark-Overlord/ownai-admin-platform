import { useEffect, useState } from "react";
import { getJson, postJson, RequestError } from "@/lib/request";
import type { SiteItem } from "@/lib/types";

const STYLE_BOARD_STORAGE_KEY = "ownai-style-board-v1";
const STYLE_BOARD_EVENT = "ownai:style-board-change";
export const MAX_STYLE_BOARD_ITEMS = 4;

export interface StyleBoardItem {
  id: string;
  title: string;
  titleEn?: string;
  image: string;
  videoUrl?: string;
  category?: string;
  categoryEn?: string;
}

export interface VisualReferenceSpecVO {
  artworkId: string;
  title: string;
  titleEn?: string;
  device: string;
  coverUrl?: string;
  videoUrl?: string;
  designMd: string;
  colorTokens: Record<string, string>;
  typography: string;
  layout: string;
  motionTokens: string[];
  isFullAccess: boolean;
  usedTrial?: boolean;
  trialRemaining?: number;
  trialLimit?: number;
  includedArtworkIds?: string[];
}

function readBoard(): StyleBoardItem[] {
  if (typeof window === "undefined") {
    return [];
  }
  try {
    const raw = localStorage.getItem(STYLE_BOARD_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter((item): item is StyleBoardItem => Boolean(item && item.id && item.title))
      .slice(0, MAX_STYLE_BOARD_ITEMS);
  } catch {
    return [];
  }
}

function writeBoard(items: StyleBoardItem[]) {
  if (typeof window === "undefined") {
    return;
  }
  try {
    localStorage.setItem(
      STYLE_BOARD_STORAGE_KEY,
      JSON.stringify(items.slice(0, MAX_STYLE_BOARD_ITEMS)),
    );
    window.dispatchEvent(new CustomEvent(STYLE_BOARD_EVENT));
  } catch {
    // Ignore quota errors
  }
}

export function getStyleBoardItems(): StyleBoardItem[] {
  return readBoard();
}

export function isInStyleBoard(id: string): boolean {
  return readBoard().some((item) => String(item.id) === String(id));
}

export function toggleStyleBoardItem(site: Pick<SiteItem, "id" | "title" | "titleEn" | "image" | "videoUrl" | "category" | "categoryEn">): {
  added: boolean;
  limitReached: boolean;
  items: StyleBoardItem[];
} {
  const current = readBoard();
  const exists = current.some((item) => String(item.id) === String(site.id));
  if (exists) {
    const next = current.filter((item) => String(item.id) !== String(site.id));
    writeBoard(next);
    return { added: false, limitReached: false, items: next };
  }
  if (current.length >= MAX_STYLE_BOARD_ITEMS) {
    return { added: false, limitReached: true, items: current };
  }
  const next: StyleBoardItem[] = [
    ...current,
    {
      id: String(site.id),
      title: site.title,
      titleEn: site.titleEn,
      image: site.image,
      videoUrl: site.videoUrl,
      category: site.category,
      categoryEn: site.categoryEn,
    },
  ];
  writeBoard(next);
  return { added: true, limitReached: false, items: next };
}

export function removeStyleBoardItem(id: string): StyleBoardItem[] {
  const next = readBoard().filter((item) => String(item.id) !== String(id));
  writeBoard(next);
  return next;
}

export function clearStyleBoard(): StyleBoardItem[] {
  writeBoard([]);
  return [];
}

export function useStyleBoard() {
  const [items, setItems] = useState<StyleBoardItem[]>(() => readBoard());

  useEffect(() => {
    const sync = () => setItems(readBoard());
    window.addEventListener(STYLE_BOARD_EVENT, sync);
    window.addEventListener("storage", sync);
    return () => {
      window.removeEventListener(STYLE_BOARD_EVENT, sync);
      window.removeEventListener("storage", sync);
    };
  }, []);

  return {
    items,
    hasItem: (id: string) => items.some((item) => String(item.id) === String(id)),
    toggleItem: toggleStyleBoardItem,
    removeItem: removeStyleBoardItem,
    clear: clearStyleBoard,
  };
}

export async function fetchVisualReferenceSpec(
  artworkId: string | number,
  locale: string,
  options?: { signal?: AbortSignal },
): Promise<VisualReferenceSpecVO> {
  const result = await getJson<VisualReferenceSpecVO>("/artwork/design-spec", {
    query: { id: artworkId, locale },
    signal: options?.signal,
  });
  if (result.code !== 0 || !result.data) {
    throw new RequestError(result.message || "Failed to load DESIGN.md", {
      code: result.code,
    });
  }
  return result.data;
}

export async function exportStyleBoardSpec(
  artworkIds: string[],
  locale: string,
  projectGoal?: string,
  options?: { signal?: AbortSignal },
): Promise<VisualReferenceSpecVO> {
  // Keep 19-digit Snowflake IDs as strings in JSON so JS Number (IEEE 754) never loses precision;
  // Jackson deserializes numeric JSON strings into exact 64-bit java.lang.Long.
  const safeIds = artworkIds
    .map((id) => String(id).trim())
    .filter((id) => /^\d+$/.test(id));
  const result = await postJson<VisualReferenceSpecVO>(
    "/artwork/style-board/export",
    {
      artworkIds: safeIds,
      locale,
      projectGoal: projectGoal?.trim() || undefined,
    },
    { signal: options?.signal },
  );
  if (result.code !== 0 || !result.data) {
    throw new RequestError(result.message || "Failed to export Style Board", {
      code: result.code,
    });
  }
  return result.data;
}

export function buildLocalFallbackStyleBoardMd(
  items: StyleBoardItem[],
  locale: string,
  projectGoal?: string,
): string {
  const isEn = locale === "en-US";
  const lines: string[] = [
    `# DESIGN.md — OwnAI Style Board (${items.length} Visual References)`,
    "",
  ];
  if (projectGoal?.trim()) {
    lines.push(`- **Project Goal**: ${projectGoal.trim()}`);
  }
  lines.push(
    isEn
      ? "- **Composition Strategy**: Anchor palette and typography on Reference #1; adopt layout structure and motion cues from subsequent references without mixing clashing accents."
      : "- **融合策略**：以参考 #1 作为主色板与字号层级锚点，从后续参考中吸收版式或动效质感，避免混用冲突配色。",
    "",
    "## Visual Reference Board",
  );
  items.forEach((item, index) => {
    const title = isEn ? item.titleEn || item.title : item.title;
    lines.push(`### ${index + 1}. ${title}`);
    if (item.image) lines.push(`![Ref ${index + 1}](${item.image})`);
    if (item.videoUrl) lines.push(`- Motion Preview: ${item.videoUrl}`);
    lines.push(`- Source: https://ownai.icu/prompts/${item.id}`, "");
  });
  lines.push(
    "## Guardrails (Strict Anti-Patterns)",
    isEn
      ? "- Keep ONE cohesive monochrome/neutral palette; never add unsolicited neon gradients, glowing borders, filler pills, or mouse-follow shader sway."
      : "- 保持统一克制的中性配色与清晰字号层级；严禁擅自加荧光蓝紫渐变、霓虹边框、无意义胶囊标签或鼠标跟随 Shader 摆动。",
  );
  return lines.join("\n");
}
