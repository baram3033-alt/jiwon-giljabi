// 질문 속에 입력 조건과 다른 지역·분야가 있는지 찾는다 (PRD must 1: 질문을 따르고 알린다)

import { FIELDS, MAX_FIELDS, REGIONS, type Conditions, type Field, type Region } from "./conditions";

// 질문에 자주 나오는 다른 이름 → 기업마당 지역 이름
const REGION_WORDS: Record<string, Region> = {
  광주: "전남광주",
  전남: "전남광주",
  전라남도: "전남광주",
  서울시: "서울",
  경기도: "경기",
  강원도: "강원",
  제주도: "제주",
};

function regionsIn(question: string): Region[] {
  const found = new Set<Region>();
  for (const region of REGIONS) if (question.includes(region)) found.add(region);
  for (const [word, region] of Object.entries(REGION_WORDS)) if (question.includes(word)) found.add(region);
  return [...found];
}

function fieldsIn(question: string): Field[] {
  return FIELDS.filter((field) => question.includes(field));
}

// 실제로 검색에 쓸 조건과, 화면 첫 줄에 보여 줄 안내 글을 만든다
export function resolveConditions(
  conditions: Conditions,
  question: string,
): { effective: Conditions; notice: string | null } {
  const notes: string[] = [];
  let effective = conditions;

  // 지역: 질문에 지역이 하나만 나오고 입력 조건과 다르면 질문을 따른다
  const regions = regionsIn(question);
  if (regions.length === 1 && regions[0] !== conditions.region) {
    effective = { ...effective, region: regions[0] };
    notes.push(`입력한 조건(${conditions.region})과 다르게 ${regions[0]} 기준으로 찾았습니다.`);
  }

  // 분야: 질문에 나온 분야가 입력한 관심 분야에 없으면 질문의 분야로 찾는다
  const fields = fieldsIn(question);
  if (fields.length > 0 && fields.some((field) => !conditions.fields.includes(field))) {
    const next = fields.slice(0, MAX_FIELDS);
    effective = { ...effective, fields: next };
    notes.push(
      `입력한 관심 분야(${conditions.fields.join("·")})와 다르게 ${next.join("·")} 분야로 찾았습니다.`,
    );
  }

  return { effective, notice: notes.length ? notes.join(" ") : null };
}
