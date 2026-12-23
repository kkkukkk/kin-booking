/**
 * 공연 일시(KST 벽시계) ↔ DB timestamptz(UTC ISO) 변환 순수 함수.
 *
 * - 관리자 폼의 datetime-local 값은 시간대 정보가 없는 "YYYY-MM-DDTHH:mm" 이다.
 *   이 값을 그대로 보내면 DB(세션 TimeZone = UTC)가 UTC로 해석해 +9시간 밀린다.
 *   반대로 toISOString()은 브라우저 시간대에 따라 결과가 달라진다.
 * - 그래서 입력값은 항상 KST(+09:00, 서머타임 없음)로 해석하고,
 *   표시값도 실행 환경 시간대와 무관하게 항상 KST로 만든다.
 */

const KST_OFFSET_MINUTES = 9 * 60;
const KST_OFFSET_MS = KST_OFFSET_MINUTES * 60 * 1000;

const LOCAL_RE = /^(\d{4})-(\d{2})-(\d{2})[T ](\d{2}):(\d{2})(?::(\d{2})(?:\.\d+)?)?$/;
const HAS_ZONE_RE = /(Z|[+-]\d{2}(?::?\d{2})?)$/i;

const pad = (n: number) => String(n).padStart(2, '0');

/** KST 벽시계 구성요소 → epoch ms */
const kstPartsToMs = (y: number, mo: number, d: number, h: number, mi: number, s: number) =>
	Date.UTC(y, mo - 1, d, h, mi, s) - KST_OFFSET_MS;

/**
 * 폼 입력값(datetime-local, KST 기준)을 DB 저장용 UTC ISO 문자열로 변환.
 * 이미 시간대(Z, +09:00 등)가 붙어 있으면 그 시각을 그대로 UTC ISO로 정규화한다.
 */
export const kstInputToUtcIso = (input: string): string => {
	const value = (input ?? '').trim();
	if (!value) return value;

	const m = LOCAL_RE.exec(value);
	if (m) {
		const [, y, mo, d, h, mi, s] = m;
		return new Date(kstPartsToMs(+y, +mo, +d, +h, +mi, +(s ?? 0))).toISOString();
	}

	const parsed = new Date(value);
	return Number.isNaN(parsed.getTime()) ? value : parsed.toISOString();
};

/** DB timestamptz 문자열 → KST 벽시계 구성요소 */
const toKstParts = (value: string) => {
	const v = (value ?? '').trim();
	let ms: number;

	if (!HAS_ZONE_RE.test(v)) {
		// 시간대 없는 값: DB가 UTC로 저장한 것으로 보고 UTC로 해석
		const m = LOCAL_RE.exec(v);
		if (m) {
			const [, y, mo, d, h, mi, s] = m;
			ms = Date.UTC(+y, +mo - 1, +d, +h, +mi, +(s ?? 0));
		} else {
			ms = new Date(v).getTime();
		}
	} else {
		ms = new Date(v).getTime();
	}

	if (Number.isNaN(ms)) return null;
	const k = new Date(ms + KST_OFFSET_MS);
	return {
		ms,
		y: k.getUTCFullYear(),
		mo: k.getUTCMonth() + 1,
		d: k.getUTCDate(),
		h: k.getUTCHours(),
		mi: k.getUTCMinutes(),
		s: k.getUTCSeconds(),
		dow: k.getUTCDay(),
	};
};

/** DB timestamptz → datetime-local 입력값 "YYYY-MM-DDTHH:mm" (KST) */
export const utcIsoToKstInput = (value: string): string => {
	const p = toKstParts(value);
	if (!p) return '';
	return `${p.y}-${pad(p.mo)}-${pad(p.d)}T${pad(p.h)}:${pad(p.mi)}`;
};

export type KstFormat =
	| 'YYYY-MM-DD HH:mm'
	| 'YYYY-MM-DD'
	| 'HH:mm'
	| 'HHmmss'
	| 'MM/DD HH:mm'
	| 'YYYY년 MM월 DD일 HH:mm'
	| 'YYYY년 MM월 DD일'
	| 'YYYY년 MM월 DD일 (ddd) HH:mm'
	| 'YYYY년 M월 D일'
	| 'YYYY년 M월 D일 HH:mm'
	| 'YYYY년 M월 D일 dddd'
	| 'M월 D일'
	| 'ddd'
	| 'YYYY. M. D.'
	| 'YYYY.MM.DD'
	| 'YYYY.MM.DD.'
	| 'YYYY. M. D. A h:mm:ss';

const WEEKDAY_SHORT = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const WEEKDAY_LONG = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];

/**
 * DB timestamptz → KST 표시 문자열.
 * 토큰: YYYY, MM, DD, HH, mm, ss(0 채움) / M, D(0 없음) / ddd(Sun), dddd(Sunday) — dayjs 기본(영문) 요일과 동일
 */
export const formatKst = (value: string, format: KstFormat = 'YYYY-MM-DD HH:mm'): string => {
	const p = toKstParts(value);
	if (!p) return '';
	const tokens: Record<string, string> = {
		YYYY: String(p.y),
		MM: pad(p.mo),
		DD: pad(p.d),
		HH: pad(p.h),
		mm: pad(p.mi),
		ss: pad(p.s),
		M: String(p.mo),
		D: String(p.d),
		dddd: WEEKDAY_LONG[p.dow],
		ddd: WEEKDAY_SHORT[p.dow],
	};
	const hour12 = p.h % 12 === 0 ? 12 : p.h % 12;
	tokens.A = p.h < 12 ? '오전' : '오후';
	tokens.h = String(hour12);
	return format.replace(/YYYY|dddd|ddd|MM|DD|HH|mm|ss|M|D|A|h/g, token => tokens[token]);
};

/** epoch ms → KST 기준 연·월·일 */
const kstYmd = (ms: number) => {
	const k = new Date(ms + KST_OFFSET_MS);
	return { y: k.getUTCFullYear(), mo: k.getUTCMonth(), d: k.getUTCDate(), dow: k.getUTCDay() };
};

export type KstPeriod = 'today' | 'yesterday' | 'currentWeek' | 'lastWeek' | 'currentMonth' | 'lastMonth';

/**
 * KST 달력 기준 기간의 시작·끝(epoch ms). 실행 환경 TZ와 무관.
 * 주는 일요일 시작(dayjs 기본과 동일). 끝은 다음 기간 시작 1ms 전.
 */
export const getKstPeriodRange = (period: KstPeriod, nowMs: number = Date.now()): { start: number; end: number } => {
	const { y, mo, d, dow } = kstYmd(nowMs);
	const kstMidnight = (yy: number, mm: number, dd: number) => Date.UTC(yy, mm, dd) - KST_OFFSET_MS;
	const dayStart = kstMidnight(y, mo, d);
	const DAY = 24 * 60 * 60 * 1000;
	const weekStart = kstMidnight(y, mo, d - dow);

	switch (period) {
		case 'today':
			return { start: dayStart, end: dayStart + DAY - 1 };
		case 'yesterday':
			return { start: dayStart - DAY, end: dayStart - 1 };
		case 'currentWeek':
			return { start: weekStart, end: weekStart + 7 * DAY - 1 };
		case 'lastWeek':
			return { start: weekStart - 7 * DAY, end: weekStart - 1 };
		case 'currentMonth':
			return { start: kstMidnight(y, mo, 1), end: kstMidnight(y, mo + 1, 1) - 1 };
		case 'lastMonth':
			return { start: kstMidnight(y, mo - 1, 1), end: kstMidnight(y, mo, 1) - 1 };
	}
};

export interface KstRange {
	start: number;
	end: number;
}

export interface KstTrendComparisonRanges {
	/** 어제 00:00 KST ~ 어제 같은 시각 */
	yesterdaySameTime: KstRange;
	/** 지난주 일요일 00:00 KST ~ 지난주 같은 요일의 같은 시각 */
	lastWeekSameTime: KstRange;
	/** 지난달 1일 00:00 KST ~ 지난달 같은 날짜의 같은 시각 (같은 날짜가 없으면 지난달 마지막 날 끝) */
	lastMonthSameTime: KstRange;
}

/**
 * 기간별 현황 증감률의 비교 범위(KST 기준, epoch ms). 실행 환경 TZ와 무관.
 * 주는 일요일 시작(getKstPeriodRange와 동일).
 */
export const getKstTrendComparisonRanges = (nowMs: number = Date.now()): KstTrendComparisonRanges => {
	const { y, mo, d, dow } = kstYmd(nowMs);
	const kstMidnight = (yy: number, mm: number, dd: number) => Date.UTC(yy, mm, dd) - KST_OFFSET_MS;
	const DAY = 24 * 60 * 60 * 1000;
	const dayStart = kstMidnight(y, mo, d);
	const elapsedToday = nowMs - dayStart;
	const weekStart = kstMidnight(y, mo, d - dow);

	// 지난달 일수 (mo는 0부터라 Date.UTC(y, mo, 0)은 지난달 마지막 날)
	const lastMonthDays = new Date(Date.UTC(y, mo, 0)).getUTCDate();
	const lastMonthStart = kstMidnight(y, mo - 1, 1);
	const lastMonthEnd = kstMidnight(y, mo, 1) - 1;
	const lastMonthSameTimeEnd = d > lastMonthDays
		? lastMonthEnd
		: kstMidnight(y, mo - 1, d) + elapsedToday;

	return {
		yesterdaySameTime: { start: dayStart - DAY, end: dayStart - DAY + elapsedToday },
		lastWeekSameTime: { start: weekStart - 7 * DAY, end: weekStart - 7 * DAY + dow * DAY + elapsedToday },
		lastMonthSameTime: { start: lastMonthStart, end: lastMonthSameTimeEnd },
	};
};

/** DB timestamptz 문자열 → epoch ms (시간대 없으면 UTC로 해석). 실패 시 NaN */
export const toEpochMs = (value: string): number => {
	const p = toKstParts(value);
	return p ? p.ms : NaN;
};

/** DB timestamptz → KST 달력 날짜의 일련번호 (1970-01-01 KST = 0). 실패 시 null */
const kstDayNumber = (value: string): number | null => {
	const p = toKstParts(value);
	if (!p) return null;
	return Math.floor((p.ms + KST_OFFSET_MS) / (24 * 60 * 60 * 1000));
};

/**
 * KST 달력 날짜 차이(정수 일수) = (toValue의 KST 날짜) − (fromValue의 KST 날짜).
 * 경과 시간이 아니라 날짜만 비교하므로 실행 환경 TZ와 무관. 실패 시 null.
 */
export const kstCalendarDayDiff = (fromValue: string, toValue: string): number | null => {
	const from = kstDayNumber(fromValue);
	const to = kstDayNumber(toValue);
	if (from === null || to === null) return null;
	return to - from;
};
