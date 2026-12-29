import { SignupMethod } from '@/types/model/signupMethod';
import { getPendingSocialAuthId } from '@/constants/authMapping';

/** 비밀번호 재설정 후 카카오 재로그인 시 연동 패널로 돌아가기 위한 표시. 같은 탭의 sessionStorage에만 저장한다. */
export const LINK_RESUME_KEY = 'kin_link_resume';
const LINK_RESUME_TTL_MS = 30 * 60 * 1000;

export type LinkResumeProvider = Extract<SignupMethod, 'kakao' | 'google'>;

export interface LinkResumeRecord {
	provider: LinkResumeProvider;
	createdAt: number;
	socialAuthId?: string;
}

export const isLinkResumeProvider = (value: string | null): value is LinkResumeProvider =>
	value === 'kakao' || value === 'google';

const parseRecord = (raw: string): LinkResumeRecord | null => {
	try {
		const parsed: unknown = JSON.parse(raw);
		if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return null;
		const record = parsed as Record<string, unknown>;
		const provider = typeof record.provider === 'string' ? record.provider : null;
		if (!isLinkResumeProvider(provider)) return null;
		if (typeof record.createdAt !== 'number' || !Number.isFinite(record.createdAt)) return null;
		const now = Date.now();
		if (record.createdAt > now || now - record.createdAt > LINK_RESUME_TTL_MS) return null;
		if (record.socialAuthId !== undefined) {
			if (typeof record.socialAuthId !== 'string' || !record.socialAuthId) return null;
			return { provider, createdAt: record.createdAt, socialAuthId: record.socialAuthId };
		}
		return { provider, createdAt: record.createdAt };
	} catch {
		return null;
	}
};

export const clearLinkResume = () => {
	if (typeof window === 'undefined') return;
	try {
		sessionStorage.removeItem(LINK_RESUME_KEY);
	} catch {
		// 무시
	}
	// 이전 버전이 localStorage에 남긴 표시도 정리한다.
	try {
		localStorage.removeItem(LINK_RESUME_KEY);
	} catch {
		// 무시
	}
};

/** 소셜 재로그인을 시작하기 전에 저장. 같은 탭에 연동 대기 중인 소셜 인증 ID가 있으면 함께 저장한다. */
export const saveLinkResume = (provider: LinkResumeProvider) => {
	if (typeof window === 'undefined') return;
	let socialAuthId: string | null = null;
	try {
		socialAuthId = getPendingSocialAuthId();
	} catch {
		// 저장소를 읽을 수 없으면 소셜 콜백에서 인증 ID를 연결한다.
	}
	const record: LinkResumeRecord = { provider, createdAt: Date.now() };
	if (socialAuthId) record.socialAuthId = socialAuthId;
	clearLinkResume();
	try {
		sessionStorage.setItem(LINK_RESUME_KEY, JSON.stringify(record));
	} catch {
		// 저장소 사용 불가 시 복귀 안내만 생략된다.
	}
};

/** 유효한 복귀 표시. 만료·잘못된 값은 삭제하고 null을 반환한다. */
export const readLinkResumeRecord = (): LinkResumeRecord | null => {
	if (typeof window === 'undefined') return null;
	try {
		localStorage.removeItem(LINK_RESUME_KEY);
	} catch {
		// 무시
	}
	try {
		const raw = sessionStorage.getItem(LINK_RESUME_KEY);
		if (raw === null) return null;
		const record = parseRecord(raw);
		if (!record) {
			sessionStorage.removeItem(LINK_RESUME_KEY);
			return null;
		}
		return record;
	} catch {
		return null;
	}
};

/** 유효한 복귀 표시의 provider. 없으면 null */
export const readLinkResume = (): LinkResumeProvider | null => readLinkResumeRecord()?.provider ?? null;

/** 소셜 로그인 후 돌아온 계정과 복귀 표시를 연결한다. 제공자나 인증 ID가 다르면 표시를 삭제한다. */
export const bindLinkResume = (provider: SignupMethod, socialAuthId: string) => {
	if (typeof window === 'undefined') return;
	const record = readLinkResumeRecord();
	if (!record) return;
	if (record.provider !== provider || (record.socialAuthId && record.socialAuthId !== socialAuthId)) {
		clearLinkResume();
		return;
	}
	if (record.socialAuthId) return;
	try {
		sessionStorage.setItem(LINK_RESUME_KEY, JSON.stringify({ ...record, socialAuthId }));
	} catch {
		clearLinkResume();
	}
};
