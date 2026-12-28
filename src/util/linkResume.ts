import { SignupMethod } from '@/types/model/signupMethod';

/** 비밀번호 재설정 후 카카오 재로그인 시 연동 패널로 돌아가기 위한 표시 (개인정보 없음) */
export const LINK_RESUME_KEY = 'kin_link_resume';
const LINK_RESUME_TTL_MS = 30 * 60 * 1000;

export type LinkResumeProvider = Extract<SignupMethod, 'kakao' | 'google'>;

interface LinkResumeRecord {
	provider: LinkResumeProvider;
	createdAt: number;
}

export const isLinkResumeProvider = (value: string | null): value is LinkResumeProvider =>
	value === 'kakao' || value === 'google';

const parseRecord = (raw: string | null): LinkResumeRecord | null => {
	if (!raw) return null;
	try {
		const parsed: unknown = JSON.parse(raw);
		if (!parsed || typeof parsed !== 'object') return null;
		const record = parsed as Record<string, unknown>;
		const provider = typeof record.provider === 'string' ? record.provider : null;
		if (!isLinkResumeProvider(provider) || typeof record.createdAt !== 'number') return null;
		if (Date.now() - record.createdAt > LINK_RESUME_TTL_MS) return null;
		return { provider, createdAt: record.createdAt };
	} catch {
		return null;
	}
};

const serialize = (provider: LinkResumeProvider) => JSON.stringify({ provider, createdAt: Date.now() });

/** 카카오 재로그인을 시작하기 전에 저장. sessionStorage는 같은 탭, localStorage는 원래 연동 탭용 보조 표시. */
export const saveLinkResume = (provider: LinkResumeProvider) => {
	if (typeof window === 'undefined') return;
	try {
		sessionStorage.setItem(LINK_RESUME_KEY, serialize(provider));
	} catch {
		// 저장소 사용 불가 시 복귀 안내만 생략된다.
	}
	try {
		localStorage.setItem(LINK_RESUME_KEY, serialize(provider));
	} catch {
		// 무시
	}
};

/** 유효한 복귀 표시의 provider. 없으면 null */
export const readLinkResume = (): LinkResumeProvider | null => {
	if (typeof window === 'undefined') return null;
	try {
		const fromSession = parseRecord(sessionStorage.getItem(LINK_RESUME_KEY));
		if (fromSession) return fromSession.provider;
	} catch {
		// 무시
	}
	try {
		const fromLocal = parseRecord(localStorage.getItem(LINK_RESUME_KEY));
		if (fromLocal) return fromLocal.provider;
	} catch {
		// 무시
	}
	return null;
};

export const clearLinkResume = () => {
	if (typeof window === 'undefined') return;
	try {
		sessionStorage.removeItem(LINK_RESUME_KEY);
	} catch {
		// 무시
	}
	try {
		localStorage.removeItem(LINK_RESUME_KEY);
	} catch {
		// 무시
	}
};
