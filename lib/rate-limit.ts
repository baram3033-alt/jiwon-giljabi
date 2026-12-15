// 질문 창구 호출 횟수 제한 (검토 9번)
// 누군가 반복해서 부르면 OpenAI 비용이 나가고 기업마당 키 사용 한도가 소진되므로,
// 접속 주소(IP)마다 1분·하루 횟수를 세고, 서버 전체 하루 횟수에도 상한을 둔다.
// 주의: 횟수는 서버 메모리에만 센다(따로 저장하지 않음). Vercel에서는 서버가 여러 개 뜨거나 다시 켜지면
//       횟수가 나뉘거나 처음부터 다시 세지므로, "완전한 차단"이 아니라 "지나친 반복을 줄이는" 장치다.

export const RATE_LIMITS = {
  perMinute: 10, // 한 사람이 1분에 물을 수 있는 횟수
  perDay: 100, // 한 사람이 하루에 물을 수 있는 횟수
  globalPerDay: 3000, // 서버 하나가 하루에 받을 수 있는 전체 횟수
};

export const RATE_LIMIT_MESSAGE = "질문이 너무 많습니다. 잠시 후 다시 시도해 주세요.";

const MINUTE = 60_000;
const DAY = 24 * 60 * MINUTE;

// IP마다 최근 하루 동안 물은 시각들
const hits = new Map<string, number[]>();
let globalHits: number[] = [];

// 접속 주소: Vercel이 붙여 주는 x-forwarded-for의 첫 값
export function clientKey(request: Request): string {
  const forwarded = request.headers.get("x-forwarded-for");
  return forwarded?.split(",")[0].trim() || request.headers.get("x-real-ip") || "unknown";
}

// 이번 요청을 받아도 되면 true를 돌려주고 횟수를 1 늘린다
export function takeToken(key: string, now: number = Date.now()): boolean {
  globalHits = globalHits.filter((t) => now - t < DAY);
  const mine = (hits.get(key) ?? []).filter((t) => now - t < DAY);

  const lastMinute = mine.filter((t) => now - t < MINUTE).length;
  if (
    lastMinute >= RATE_LIMITS.perMinute ||
    mine.length >= RATE_LIMITS.perDay ||
    globalHits.length >= RATE_LIMITS.globalPerDay
  ) {
    hits.set(key, mine);
    return false;
  }

  mine.push(now);
  hits.set(key, mine);
  globalHits.push(now);

  // 오래 안 쓴 주소는 지워 메모리가 계속 늘지 않게 한다
  if (hits.size > 10_000) {
    for (const [k, times] of hits) if (times.every((t) => now - t >= DAY)) hits.delete(k);
  }
  return true;
}

// 시험용: 센 횟수를 모두 지운다
export function resetRateLimit() {
  hits.clear();
  globalHits = [];
}

// 다른 사이트의 화면에서 몰래 부르는 것을 막는다: 보낸 곳(Origin)이 있으면 우리 주소와 같아야 한다
export function isSameOrigin(request: Request): boolean {
  const origin = request.headers.get("origin");
  if (!origin) return true; // 브라우저가 아닌 호출은 Origin이 없을 수 있다 (횟수 제한으로 막는다)
  const host = request.headers.get("x-forwarded-host") ?? request.headers.get("host");
  try {
    return new URL(origin).host === host;
  } catch {
    return false;
  }
}
