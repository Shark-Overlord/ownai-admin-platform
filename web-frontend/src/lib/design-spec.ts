import { getJson, RequestError } from "@/lib/request";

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
