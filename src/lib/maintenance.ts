import { fetchSiteMaintenanceValueRest } from '@/api/siteMaintenance';

const CACHE_TTL_MS = 30_000;

let maintenanceCache: { value: boolean; expiresAt: number } | null = null;

/** 비상 차단: Vercel env MAINTENANCE_FORCE=true */
export const isMaintenanceForceEnabled = () => process.env.MAINTENANCE_FORCE === 'true';

export const isSiteMaintenanceEnabled = async (): Promise<boolean> => {
	if (isMaintenanceForceEnabled()) return true;

	// 로컬 개발(next dev)에서는 DB 점검 설정 무시
	if (process.env.NODE_ENV === 'development') return false;

	const now = Date.now();
	if (maintenanceCache && maintenanceCache.expiresAt > now) {
		return maintenanceCache.value;
	}

	try {
		const value = await fetchSiteMaintenanceValueRest();
		maintenanceCache = { value, expiresAt: now + CACHE_TTL_MS };
		return value;
	} catch (error) {
		console.error('[maintenance] fetch failed:', error);
		return false;
	}
};

/** 점검 모드 우회 쿠키 이름 */
export const MAINTENANCE_BYPASS_COOKIE = 'kin_maintenance_bypass';

const MAINTENANCE_BYPASS_COOKIE_MAX_AGE = 60 * 60 * 24 * 7; // 7일

/** 우회 토큰. 미설정이거나 공백뿐이면 null (우회 기능 비활성화) */
export const getMaintenanceBypassToken = (): string | null => {
	const token = process.env.MAINTENANCE_BYPASS_TOKEN?.trim();
	return token ? token : null;
};

/**
 * 상수 시간 문자열 비교.
 * 길이가 달라도 더 긴 쪽 길이만큼 루프를 돌고, 길이 차이도 결과에 반영한다.
 */
export const timingSafeEqualString = (a: string, b: string): boolean => {
	const length = Math.max(a.length, b.length);
	let diff = a.length ^ b.length;
	for (let i = 0; i < length; i += 1) {
		const charA = i < a.length ? a.charCodeAt(i) : 0;
		const charB = i < b.length ? b.charCodeAt(i) : 0;
		diff |= charA ^ charB;
	}
	return diff === 0;
};

/** 쿠키에 저장할 값: SHA-256(`kin-bypass:${token}`) hex. 평문 토큰은 저장하지 않는다. */
export const createMaintenanceBypassDigest = async (token: string): Promise<string> => {
	const data = new TextEncoder().encode(`kin-bypass:${token}`);
	const hashBuffer = await crypto.subtle.digest('SHA-256', data);
	return Array.from(new Uint8Array(hashBuffer))
		.map((byte) => byte.toString(16).padStart(2, '0'))
		.join('');
};

/**
 * 요청의 bypass 값이 설정된 토큰과 일치하면 쿠키에 저장할 토큰 다이제스트를,
 * 불일치하거나 토큰 미설정이면 null을 반환한다. (일치 검증과 쿠키 값 생성에 다이제스트를 한 번만 계산)
 */
export const resolveMaintenanceBypassDigest = async (value: string | null): Promise<string | null> => {
	const token = getMaintenanceBypassToken();
	if (!token || value === null) return null;
	// 길이 노출을 줄이기 위해 다이제스트끼리 비교한다.
	const [valueDigest, tokenDigest] = await Promise.all([
		createMaintenanceBypassDigest(value),
		createMaintenanceBypassDigest(token),
	]);
	return timingSafeEqualString(valueDigest, tokenDigest) ? tokenDigest : null;
};

/** 쿠키 값이 현재 토큰의 다이제스트와 일치하는지 (토큰 교체 시 기존 쿠키 무효) */
export const isMaintenanceBypassCookieValid = async (cookieValue: string | undefined): Promise<boolean> => {
	const token = getMaintenanceBypassToken();
	if (!token || !cookieValue) return false;
	const expected = await createMaintenanceBypassDigest(token);
	return timingSafeEqualString(cookieValue, expected);
};

export const getMaintenanceBypassCookieOptions = () => ({
	httpOnly: true,
	sameSite: 'lax' as const,
	secure: process.env.NODE_ENV === 'production',
	path: '/',
	maxAge: MAINTENANCE_BYPASS_COOKIE_MAX_AGE,
});

export const getMaintenanceBypassCookieClearOptions = () => ({
	...getMaintenanceBypassCookieOptions(),
	maxAge: 0,
});
