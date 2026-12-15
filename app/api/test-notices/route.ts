// [임시] 기업마당 공고가 잘 받아와지는지 브라우저로 확인하기 위한 시험용 주소
// 예: http://localhost:3000/api/test-notices?fields=창업,금융
// PLAN.md 1번 작업: 확인이 끝나면 이 파일은 지운다 (배포 후 공개 창구가 생기지 않도록).

import { BizinfoError, FIELDS, fetchNotices, type Field } from "@/lib/bizinfo";

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);

  // 분야는 쉼표로 여러 개, 최대 3개까지. 없으면 "창업" 하나로 시험한다.
  const fields = (searchParams.get("fields") ?? "창업")
    .split(",")
    .map((value) => value.trim())
    .filter((value): value is Field => FIELDS.includes(value as Field))
    .slice(0, 3);

  if (fields.length === 0) {
    return Response.json(
      { error: `분야는 ${FIELDS.join(", ")} 중에서 골라 주세요.` },
      { status: 400 },
    );
  }

  try {
    const notices = await fetchNotices(fields);
    return Response.json({
      분야: fields,
      공고수: notices.length,
      // 화면에서 보기 쉽게 앞의 10건만, 주요 항목만 보여 준다
      공고목록: notices.slice(0, 10).map((notice) => ({
        공고명: notice.title,
        분야: notice.field,
        지원대상: notice.target,
        신청기간: notice.period,
        소관기관: notice.agency,
        원문링크: notice.url,
        해시태그: notice.hashtags.join(", "),
        사업개요: notice.summary.slice(0, 150),
      })),
    });
  } catch (error) {
    if (error instanceof BizinfoError) {
      // 서버 기록에는 자세한 이유를, 화면에는 안내 문구만 남긴다
      console.error(error.message);
      return Response.json(
        { error: "공고 정보를 불러오지 못했습니다. 잠시 후 다시 시도해 주세요." },
        { status: 502 },
      );
    }
    throw error;
  }
}
