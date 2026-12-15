"use client";

// 화면 위쪽: 회사 조건 4가지를 고르는 칸 (PLAN 6번 작업)

import {
  BUSINESS_AGES,
  COMPANY_TYPES,
  FIELDS,
  MAX_FIELDS,
  REGIONS,
  type BusinessAge,
  type CompanyType,
  type Field,
  type Region,
} from "@/lib/conditions";

// 아직 다 고르지 않았을 수 있는 조건
export type DraftConditions = {
  region: Region | "";
  fields: Field[];
  companyType: CompanyType | "";
  businessAge: BusinessAge | "";
};

export const EMPTY_CONDITIONS: DraftConditions = {
  region: "",
  fields: [],
  companyType: "",
  businessAge: "",
};

// 아직 고르지 않은 조건 이름 목록
export function missingConditions(draft: DraftConditions): string[] {
  const missing: string[] = [];
  if (!draft.region) missing.push("지역");
  if (draft.fields.length === 0) missing.push("관심 분야");
  if (!draft.companyType) missing.push("기업 형태");
  if (!draft.businessAge) missing.push("업력");
  return missing;
}

// 눌러서 고르는 동그란 버튼
function Chip(props: {
  label: string;
  selected: boolean;
  disabled?: boolean;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      onClick={props.onClick}
      disabled={props.disabled}
      aria-pressed={props.selected}
      className={`rounded-full border px-3 py-1.5 text-sm transition ${
        props.selected
          ? "border-blue-600 bg-blue-600 text-white"
          : "border-gray-300 bg-white text-gray-700 hover:border-blue-400"
      } disabled:cursor-not-allowed disabled:opacity-40`}
    >
      {props.label}
    </button>
  );
}

function Row(props: { title: string; hint?: string; children: React.ReactNode }) {
  return (
    <div className="flex flex-col gap-2">
      <div className="text-sm font-semibold text-gray-800">
        {props.title}
        {props.hint && <span className="ml-2 font-normal text-gray-500">{props.hint}</span>}
      </div>
      <div className="flex flex-wrap gap-2">{props.children}</div>
    </div>
  );
}

export default function ConditionPanel(props: {
  value: DraftConditions;
  onChange: (next: DraftConditions) => void;
}) {
  const { value, onChange } = props;

  function toggleField(field: Field) {
    const fields = value.fields.includes(field)
      ? value.fields.filter((f) => f !== field)
      : [...value.fields, field];
    onChange({ ...value, fields });
  }

  return (
    <section className="flex flex-col gap-5 rounded-2xl border border-gray-200 bg-white p-5 shadow-sm">
      <h2 className="text-lg font-semibold text-gray-900">회사 조건</h2>

      <div className="flex flex-col gap-2">
        <label htmlFor="region" className="text-sm font-semibold text-gray-800">
          지역
        </label>
        <select
          id="region"
          value={value.region}
          onChange={(event) => onChange({ ...value, region: event.target.value as Region | "" })}
          className="w-full max-w-xs rounded-lg border border-gray-300 bg-white px-3 py-2 text-sm"
        >
          <option value="">지역을 골라 주세요</option>
          {REGIONS.map((region) => (
            <option key={region} value={region}>
              {region}
            </option>
          ))}
        </select>
      </div>

      <Row title="관심 분야" hint={`최대 ${MAX_FIELDS}개 (${value.fields.length}/${MAX_FIELDS})`}>
        {FIELDS.map((field) => {
          const selected = value.fields.includes(field);
          return (
            <Chip
              key={field}
              label={field}
              selected={selected}
              disabled={!selected && value.fields.length >= MAX_FIELDS}
              onClick={() => toggleField(field)}
            />
          );
        })}
      </Row>

      <Row title="기업 형태">
        {COMPANY_TYPES.map((type) => (
          <Chip
            key={type}
            label={type}
            selected={value.companyType === type}
            onClick={() => onChange({ ...value, companyType: type })}
          />
        ))}
      </Row>

      <Row title="업력">
        {BUSINESS_AGES.map((age) => (
          <Chip
            key={age}
            label={age}
            selected={value.businessAge === age}
            onClick={() => onChange({ ...value, businessAge: age })}
          />
        ))}
      </Row>
    </section>
  );
}
