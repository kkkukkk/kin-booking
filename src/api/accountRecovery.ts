import { supabase } from '@/lib/supabaseClient';

export type AccountRecoveryProvider = 'email' | 'kakao' | 'google';

/** find_user_email_by_name_and_phone 반환 행. masked_email은 서버에서 이미 마스킹된 값이다. */
export interface FoundAccountEmail {
	maskedEmail: string;
	providers: AccountRecoveryProvider[];
	hasEmailLogin: boolean;
}

const isProvider = (value: unknown): value is AccountRecoveryProvider =>
	value === 'email' || value === 'kakao' || value === 'google';

/** 이름: 앞뒤 공백 제거 + 내부 연속 공백 한 칸 (서버도 같은 규칙으로 비교) */
export const normalizeRecoveryName = (name: string): string => name.trim().replace(/\s+/g, ' ');

/** 전화번호: 숫자만 */
export const normalizeRecoveryPhone = (phone: string): string => phone.replace(/[^0-9]/g, '');

const FIND_CLIENT_KEY = 'kb_find_client_key';
let memoryFindClientKey: string | null = null;
let findClientKeyUnpersisted = false;

const isValidFindClientKey = (value: string | null): value is string =>
	value !== null &&
	value.length >= 8 &&
	value.length <= 128 &&
	/^[A-Za-z0-9_-]+$/.test(value);

const getFindClientKey = (): string => {
	let storage: Storage | null = null;
	try {
		storage = window.sessionStorage;
		const stored = storage.getItem(FIND_CLIENT_KEY);
		if (isValidFindClientKey(stored)) {
			memoryFindClientKey = stored;
			findClientKeyUnpersisted = false;
			return stored;
		}
	} catch {
		storage = null;
	}

	const key = memoryFindClientKey && (!storage || findClientKeyUnpersisted)
		? memoryFindClientKey
		: crypto.randomUUID();
	memoryFindClientKey = key;
	try {
		if (storage) {
			storage.setItem(FIND_CLIENT_KEY, key);
			findClientKeyUnpersisted = false;
		} else {
			findClientKeyUnpersisted = true;
		}
	} catch {
		findClientKeyUnpersisted = true;
	}
	return key;
};

/** 계정 찾기 요청 제한 오류만 계정 존재 여부와 무관한 안내로 바꾼다. */
export const getAccountRecoveryRateLimitMessage = (error: unknown): string | null => {
	if (!error || typeof error !== 'object') return null;
	const e = error as Record<string, unknown>;
	if (e.code !== 'PT429' && e.message !== 'RATE_LIMITED') return null;
	let retryAfter = Number(e.details) || 60;
	if (!Number.isFinite(retryAfter)) retryAfter = 60;
	const minutes = Math.max(1, Math.ceil(retryAfter / 60));
	return `요청이 많아요. 약 ${minutes}분 후 다시 시도해 주세요.`;
};

/** 이름 + 휴대폰 번호로 마스킹된 이메일과 로그인 수단을 조회한다. 일치하지 않으면 빈 배열. */
export const findUserEmailByNameAndPhone = async (name: string, phone: string): Promise<FoundAccountEmail[]> => {
	const { data, error } = await supabase.rpc('find_user_email_by_name_and_phone', {
		p_name: normalizeRecoveryName(name),
		p_phone: normalizeRecoveryPhone(phone),
		p_client_key: getFindClientKey(),
	});
	if (error) throw error;
	if (!Array.isArray(data)) return [];

	const rows: FoundAccountEmail[] = [];
	for (const item of data) {
		if (!item || typeof item !== 'object') continue;
		const row = item as Record<string, unknown>;
		if (typeof row.masked_email !== 'string' || !row.masked_email) continue;
		rows.push({
			maskedEmail: row.masked_email,
			providers: Array.isArray(row.providers) ? row.providers.filter(isProvider) : [],
			hasEmailLogin: row.has_email_login === true,
		});
	}
	return rows;
};

/** 카카오 단독 가입 계정 (이메일 로그인 없음 + 카카오 사용) */
export const isKakaoOnlyAccount = (account: FoundAccountEmail): boolean =>
	!account.hasEmailLogin && account.providers.includes('kakao');

export const KAKAO_ONLY_ACCOUNT_MESSAGE = '카카오로 가입한 계정이에요. 카카오 로그인을 이용해 주세요.';

/** 이미 마스킹된 이메일을 연동 폼 이메일과 비교하기 위한 클라이언트 측 마스킹 (첫 글자 + *** + @도메인) */
export const maskEmailForComparison = (email: string): string | null => {
	const trimmed = email.trim();
	const at = trimmed.indexOf('@');
	if (at < 1 || at === trimmed.length - 1) return null;
	return `${trimmed[0]}***@${trimmed.slice(at + 1)}`.toLowerCase();
};


/** check_password_reset_by_email_and_phone 반환 행 (항상 1행) */
export interface PasswordResetCheck {
	matched: boolean;
	hasEmailLogin: boolean;
	providers: AccountRecoveryProvider[];
}

/**
 * 이메일 + 휴대폰 번호가 모두 일치하는 활성 계정의 로그인 수단을 확인한다.
 * 불일치·미존재·비활성·탈퇴·익명화·잘못된 입력은 모두 matched=false.
 */
export const checkPasswordResetByEmailAndPhone = async (email: string, phone: string): Promise<PasswordResetCheck> => {
	const { data, error } = await supabase.rpc('check_password_reset_by_email_and_phone', {
		p_email: email.trim().toLowerCase(),
		p_phone: normalizeRecoveryPhone(phone),
		p_client_key: getFindClientKey(),
	});
	if (error) throw error;
	const first: unknown = Array.isArray(data) ? data[0] : data;
	if (!first || typeof first !== 'object') return { matched: false, hasEmailLogin: false, providers: [] };
	const row = first as Record<string, unknown>;
	return {
		matched: row.matched === true,
		hasEmailLogin: row.has_email_login === true,
		providers: Array.isArray(row.providers) ? row.providers.filter(isProvider) : [],
	};
};

export const SOCIAL_ONLY_ACCOUNT_MESSAGE = '소셜 로그인으로 가입한 계정이에요. 가입한 소셜 로그인을 이용해 주세요.';
