// 질문 속에 입력 조건과 다른 지역·분야가 있는지 찾는다 (PRD must 1: 질문을 따르고 알린다)
// 글자가 "들어 있는지"가 아니라 낱말 단위로 본다.
// 예: "디지털 대전환"의 "대전", "예비창업자"의 "창업", "경기 침체"의 "경기"는 지역·분야로 보지 않는다.

import { FIELDS, MAX_FIELDS, REGIONS, type Conditions, type Field, type Region } from "./conditions";

// 질문에 자주 나오는 다른 이름 → 기업마당 지역 이름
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

// 지역 이름 뒤에 붙어도 지역으로 보는 말 (예: 서울시, 부산에서, 강원도의)
const REGION_SUFFIXES = [
  "", "시", "도", "광역시", "특별시", "특별자치시", "특별자치도", "지역", "권", "쪽", "소재",
  "에서", "에", "의", "은", "는", "이", "가", "을", "를", "로", "으로", "만",
  "이나", "나", "와", "과", "랑", "이랑", "하고",
  "시에서", "시의", "시에", "도에서", "도의", "도에", "지역에서", "지역의", "지역에",
];

// 분야 이름 뒤에 붙어도 분야로 보는 말 (예: 창업을, 수출분야, 금융지원)
const FIELD_SUFFIXES = [
  "", "은", "는", "이", "가", "을", "를", "의", "에", "로", "으로", "만", "도",
  "분야", "분야의", "분야에서", "관련", "쪽", "지원", "지원사업", "사업",
];

// "경기"가 경제 상황을 뜻하는 경우 (예: 경기 침체, 경기 회복)
const ECONOMY_WORDS = ["침체", "회복", "불황", "둔화", "악화", "부진", "활성화", "변동", "위축", "호황"];

// 기업 형태 이름은 분야를 찾기 전에 지운다 (예: "예비창업자"를 "창업" 분야로 보지 않도록)
const COMPANY_TYPE_WORDS = ["예비창업자", "창업기업", "창업자", "소상공인", "중소기업"];

function tokens(question: string): string[] {
  return question.split(/[^\p{L}\p{N}]+/u).filter(Boolean);
}

// 낱말이 "이름 + 허용된 꼬리말"이면 그 이름을 돌려준다
function matchWord(token: string, names: string[], suffixes: string[]): string | null {
  // 긴 이름부터 본다 (예: "전남광주"를 "전남"보다 먼저)
  for (const name of [...names].sort((a, b) => b.length - a.length)) {
    if (token.startsWith(name) && suffixes.includes(token.slice(name.length))) return name;
  }
  return null;
}

export function regionsIn(question: string): Region[] {
  const words = tokens(question);
  const found = new Set<Region>();
  words.forEach((word, index) => {
    const name = matchWord(word, Object.keys(REGION_WORDS), REGION_SUFFIXES);
    if (!name) return;
    const next = words[index + 1] ?? "";
    if (name === "경기" && word === "경기" && ECONOMY_WORDS.some((w) => next.startsWith(w))) return;
    found.add(REGION_WORDS[name]);
  });
  return [...found];
}

export function fieldsIn(question: string): Field[] {
  let text = question;
  for (const word of COMPANY_TYPE_WORDS) text = text.replaceAll(word, " ");
  const found = new Set<Field>();
  for (const word of tokens(text)) {
    const name = matchWord(word, [...FIELDS], FIELD_SUFFIXES);
    if (name) found.add(name as Field);
  }
  return FIELDS.filter((field) => found.has(field));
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
  } else if (regions.length > 1) {
    // 한 번에 한 지역으로만 찾으므로, 어느 지역으로 찾았는지 알린다 (검토 12번)
    notes.push(
      `질문에 지역이 여러 개(${regions.join("·")}) 있어 입력한 조건(${conditions.region}) 기준으로 찾았습니다. 다른 지역은 하나씩 물어봐 주세요.`,
    );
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
