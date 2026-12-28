/**
 * 로그인 후 원래 페이지로 돌아가기 위한 경로 처리.
 *
 * - 돌아올 경로는 `/login?redirect=...` 쿼리와 sessionStorage에 함께 둔다.
 *   카카오 로그인은 콜백 주소(`/auth/callback?source=kakao`)가 고정이라 쿼리가 이어지지 않으므로
 *   같은 탭에서 유지되는 sessionStorage로 소셜 로그인 뒤에도 경로를 찾을 수 있게 한다.
 * - 외부 주소로 보내는 오픈 리다이렉트를 막기 위해 내부 상대 경로만 허용한다.
 */

export const POST_LOGIN_REDIRECT_PARAM = 'redirect';

const STORAGE_KEY = 'post-login-redirect';

/** 로그인 뒤 돌아갈 곳으로 쓰지 않는 경로 (로그인·인증·가입 흐름 자체) */
const EXCLUDED_PREFIXES = ['/login', '/auth', '/signup', '/register'];

/**
 * 내부 상대 경로인지 검사한다.
 * `/`로 시작하고, `//`·`/\`로 시작하는 프로토콜 상대 주소, 역슬래시, 제어 문자, 스킴이 들어간 값은 거부한다.
 */
export const getSafeInternalPath = (raw: string | null | undefined): string | null => {
	if (!raw) return null;
	const value = raw.trim();
	if (!value.startsWith('/')) return null;
	if (value.startsWith('//') || value.startsWith('/\\')) return null;
	if (value.includes('\\')) return null;
	// 제어 문자와 공백 (브라우저가 탭·줄바꿈을 지우고 `/\t/evil` 같은 값을 `//evil`로 해석할 수 있음)
	if (/[\u0000-\u0020\u007f]/.test(value)) return null;

	let decoded: string;
	try {
		decoded = decodeURIComponent(value);
	} catch {
		return null;
	}
	if (decoded.startsWith('//') || decoded.startsWith('/\\') || decoded.includes('\\')) return null;
	if (/[\u0000-\u0020\u007f]/.test(decoded)) return null;

	const pathname = value.split(/[?#]/)[0];
	if (EXCLUDED_PREFIXES.some((prefix) => pathname === prefix || pathname.startsWith(`${prefix}/`))) {
		return null;
	}
	return value;
};

/** 로그인 페이지로 보낼 주소. 돌아갈 경로가 안전하면 redirect 쿼리로 붙인다. */
export const buildLoginPath = (returnPath: string | null | undefined): string => {
	const safe = getSafeInternalPath(returnPath);
	if (!safe) return '/login';
	return `/login?${POST_LOGIN_REDIRECT_PARAM}=${encodeURIComponent(safe)}`;
};

/** 돌아갈 경로를 sessionStorage에 저장한다. 안전하지 않으면 저장하지 않는다. */
export const rememberPostLoginRedirect = (returnPath: string | null | undefined): void => {
	if (typeof window === 'undefined') return;
	const safe = getSafeInternalPath(returnPath);
	if (!safe) return;
	try {
		window.sessionStorage.setItem(STORAGE_KEY, safe);
	} catch {
		// 저장소를 쓸 수 없으면 쿼리 파라미터만으로 동작한다
	}
};

const readStoredRedirect = (): string | null => {
	if (typeof window === 'undefined') return null;
	try {
		return getSafeInternalPath(window.sessionStorage.getItem(STORAGE_KEY));
	} catch {
		return null;
	}
};

const clearStoredRedirect = (): void => {
	if (typeof window === 'undefined') return;
	try {
		window.sessionStorage.removeItem(STORAGE_KEY);
	} catch {
		// 무시
	}
};

/**
 * 로그인(또는 가입 완료) 뒤 이동할 경로를 정한다.
 * 기본 경로가 `/`(홈)일 때만 저장된 돌아갈 경로로 바꾸고, 온보딩 등 다른 경로면 기본 경로를 유지한다.
 * 사용한 저장값은 지운다.
 */
export const resolveRedirectAfterLogin = (defaultPath: string, queryRedirect?: string | null): string => {
	const stored = readStoredRedirect();
	const fromQuery = getSafeInternalPath(queryRedirect);
	if (defaultPath !== '/') return defaultPath;
	clearStoredRedirect();
	return fromQuery ?? stored ?? defaultPath;
};
