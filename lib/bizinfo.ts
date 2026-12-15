// 기업마당 Open API에서 지원사업 공고를 받아오는 서버 전용 코드
// API 안내: https://www.bizinfo.go.kr/apiDetail.do?id=bizinfoApi
// 주의: 이 파일은 BIZINFO_API_KEY를 읽으므로 서버 쪽 코드에서만 불러 써야 한다.

import type { Field } from "./conditions";

const BIZINFO_API_URL = "https://www.bizinfo.go.kr/uss/rss/bizinfoApi.do";

// 기업마당 API의 분야 코드 (searchLclasId)
const FIELD_CODES: Record<Field, string> = {
  금융: "01",
  기술: "02",
  인력: "03",
  수출: "04",
  내수: "05",
  창업: "06",
  경영: "07",
};

// 앱 안에서 쓰기 쉽게 정리한 공고 한 건
export type Notice = {
  id: string; // 공고 ID (예: PBLN_000000000128381)
  title: string; // 공고명
  url: string; // 기업마당 공고 원문 주소
  agency: string; // 소관기관 (예: 중소벤처기업부, 강원특별자치도)
  executor: string; // 수행기관
  field: string; // 지원분야 대분류 (예: 창업)
  target: string; // 지원대상 (예: 중소기업, 창업벤처)
  period: string; // 신청기간 원문 (예: "2026-12-12 ~ 2026-12-21", "상시 접수")
  summary: string; // 사업개요 (HTML 태그를 뺀 글)
  howToApply: string; // 사업신청방법
  contact: string; // 문의처
  hashtags: string[]; // 해시태그 (지역·대상 등)
};

// 기업마당 API 응답의 공고 한 건 (필요한 항목만, 값의 모양은 믿지 않고 하나씩 확인한다)
type RawNotice = {
  pblancId?: unknown;
  pblancNm?: unknown;
  pblancUrl?: unknown;
  jrsdInsttNm?: unknown;
  excInsttNm?: unknown;
  pldirSportRealmLclasCodeNm?: unknown;
  trgetNm?: unknown;
  reqstBeginEndDe?: unknown;
  bsnsSumryCn?: unknown;
  reqstMthPapersCn?: unknown;
  refrncNm?: unknown;
  hashtags?: unknown;
};

// 기업마당 연결 실패를 나타내는 오류 (화면에는 안내 문구만 보여 주기 위해 따로 구분)
export class BizinfoError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "BizinfoError";
  }
}

// HTML 태그와 &nbsp; 같은 기호를 걷어 내고 공백을 정리한다
// 글자가 아닌 값(null, 숫자 등)이 와도 오류 없이 빈 글자로 본다 (검토 11번)
function cleanText(value: unknown): string {
  if (typeof value !== "string" || value === "") return "";
  return value
    .replace(/<[^>]*>/g, " ")
    .replace(/&nbsp;/g, " ")
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/\s+/g, " ")
    .trim();
}

// 원문 주소: 기업마당 주소가 아니거나 비어 있으면 공고 ID로 만든 기업마당 주소를 쓴다 (검토 10번)
function noticeUrl(raw: unknown, id: string): string {
  const fallback = `https://www.bizinfo.go.kr/sii/siia/selectSIIA200Detail.do?pblancId=${encodeURIComponent(id)}`;
  if (typeof raw !== "string") return fallback;
  const url = raw.trim().startsWith("/") ? `https://www.bizinfo.go.kr${raw.trim()}` : raw.trim();
  try {
    const host = new URL(url).hostname;
    return host === "bizinfo.go.kr" || host.endsWith(".bizinfo.go.kr") ? url : fallback;
  } catch {
    return fallback;
  }
}

// API 응답 한 건을 앱에서 쓰는 모양으로 바꾼다
// 모양이 이상한 항목(객체가 아님, ID·공고명 없음)은 건너뛴다 (검토 11번)
function toNotice(item: unknown): Notice | null {
  if (typeof item !== "object" || item === null) return null;
  const raw = item as RawNotice;
  const id = typeof raw.pblancId === "string" ? raw.pblancId.trim() : "";
  const title = cleanText(raw.pblancNm);
  if (!id || !title) return null;
  return {
    id,
    title,
    url: noticeUrl(raw.pblancUrl, id),
    agency: cleanText(raw.jrsdInsttNm),
    executor: cleanText(raw.excInsttNm),
    field: cleanText(raw.pldirSportRealmLclasCodeNm),
    target: cleanText(raw.trgetNm),
    period: cleanText(raw.reqstBeginEndDe),
    summary: cleanText(raw.bsnsSumryCn),
    howToApply: cleanText(raw.reqstMthPapersCn),
    contact: cleanText(raw.refrncNm),
    hashtags: (typeof raw.hashtags === "string" ? raw.hashtags : "")
      .split(",")
      .map((tag) => tag.trim())
      .filter(Boolean),
  };
}

// 분야 하나의 공고를 모두 받아온다
async function fetchByField(field: Field, apiKey: string): Promise<Notice[]> {
  const url = new URL(BIZINFO_API_URL);
  url.searchParams.set("crtfcKey", apiKey);
  url.searchParams.set("dataType", "json");
  url.searchParams.set("searchLclasId", FIELD_CODES[field]);
  url.searchParams.set("searchCnt", "0"); // 0이면 그 분야의 신청 가능한 공고 전체

  let response: Response;
  try {
    response = await fetch(url, {
      cache: "no-store",
      signal: AbortSignal.timeout(15_000), // 15초 안에 답이 없으면 실패로 본다
    });
  } catch {
    throw new BizinfoError(`기업마당 연결 실패 (분야: ${field})`);
  }
  if (!response.ok) {
    throw new BizinfoError(`기업마당 응답 오류 ${response.status} (분야: ${field})`);
  }

  let data: unknown;
  try {
    data = await response.json();
  } catch {
    // 키가 틀리면 JSON이 아닌 안내 글이 올 수 있다
    throw new BizinfoError(`기업마당 응답을 읽을 수 없음 (분야: ${field})`);
  }

  const items = (data as { jsonArray?: unknown }).jsonArray;
  if (!Array.isArray(items)) {
    throw new BizinfoError(`기업마당 응답 형식이 예상과 다름 (분야: ${field})`);
  }
  return items.map(toNotice).filter((notice): notice is Notice => notice !== null);
}

// 고른 관심 분야(최대 3개)의 공고를 받아 하나로 합친다. 같은 공고가 겹치면 한 번만 남긴다.
export async function fetchNotices(fields: Field[]): Promise<Notice[]> {
  const apiKey = process.env.BIZINFO_API_KEY;
  if (!apiKey) {
    throw new BizinfoError("BIZINFO_API_KEY가 .env에 없음");
  }

  const results = await Promise.all(
    fields.map((field) => fetchByField(field, apiKey)),
  );

  const byId = new Map<string, Notice>();
  for (const notice of results.flat()) {
    if (!byId.has(notice.id)) byId.set(notice.id, notice);
  }
  return [...byId.values()];
}
