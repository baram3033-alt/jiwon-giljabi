// 공고명에서 지역 이름을 찾는다 (검토 2번)
// 공고명은 "경남창조경제혁신센터"처럼 붙여 쓴 말이 많아서, 낱말이 지역 이름으로 "시작하는지"로 본다.
// (질문은 lib/question.ts에서 더 엄격하게 "지역 이름 + 조사" 모양만 찾는다)
// 예: "[강원] 삼척시", "경남창조경제혁신센터", "서울시에서" → 지역으로 본다
//     "디지털 대전환", "경기 침체", "부산물", "세종학당" → 지역으로 보지 않는다

import { REGIONS, type Region } from "./conditions";

// 글에 나오는 지역 이름 → 앱의 지역 (예전 이름·긴 이름 포함)
const REGION_WORDS: Record<string, Region> = {
  ...Object.fromEntries(REGIONS.map((region) => [region, region])),
  광주: "전남광주",
  전남: "전남광주",
  전라남도: "전남광주",
  전라북도: "전북",
  충청남도: "충남",
  충청북도: "충북",
  경상남도: "경남",
  경상북도: "경북",
};

// 긴 이름부터 본다 (예: "전남광주"를 "전남"보다 먼저)
const NAMES = Object.keys(REGION_WORDS).sort((a, b) => b.length - a.length);

// 지역 이름으로 시작하지만 지역이 아닌 낱말
const NOT_REGION_WORDS = ["대전환", "대전략", "부산물", "세종학당", "세종대왕", "경기침체", "경기회복", "경기부양", "경기변동", "경기둔화"];

// "경기"가 경제 상황을 뜻할 때 뒤에 오는 말 (예: 경기 침체, 경기 회복)
const ECONOMY_WORDS = ["침체", "회복", "불황", "둔화", "악화", "부진", "활성화", "변동", "위축", "호황", "부양"];

function tokens(text: string): string[] {
  return text.split(/[^\p{L}\p{N}]+/u).filter(Boolean);
}

export function findRegions(text: string): Region[] {
  const words = tokens(text);
  const found = new Set<Region>();
  let previous: Region | null = null;

  words.forEach((word, index) => {
    const name = NAMES.find((n) => word.startsWith(n));
    let region: Region | null = name ? REGION_WORDS[name] : null;

    if (NOT_REGION_WORDS.some((w) => word.startsWith(w))) region = null;
    // "경기 침체"처럼 경제 상황을 뜻하는 "경기"
    if (name === "경기" && word === "경기" && ECONOMY_WORDS.some((w) => (words[index + 1] ?? "").startsWith(w))) {
      region = null;
    }
    // "경기도 광주시"의 광주는 경기도에 있는 도시다
    if (name === "광주" && previous === "경기") region = null;

    if (region) found.add(region);
    previous = region;
  });
  return [...found];
}
