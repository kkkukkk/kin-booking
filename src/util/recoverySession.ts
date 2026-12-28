/**
 * 비밀번호 재설정(recovery) 세션 표시 관리.
 * recovery 링크로 만들어진 세션을 일반 로그인과 구분하기 위해 localStorage에 표시를 남긴다.
 * localStorage라서 같은 브라우저의 다른 탭·창에서도 같은 표시를 본다.
 */

export const RECOVERY_SESSION_KEY = 'kin_recovery_session';
const RECOVERY_SESSION_VALUE = '1';
export const RECOVERY_SESSION_EVENT = 'kin-recovery-session-change';

const canUseStorage = () => typeof window !== 'undefined';

/** URL hash(`#access_token=...&type=recovery`)에 type=recovery가 있는지 확인 */
export const isRecoveryHash = (hash: string | null | undefined): boolean => {
	if (!hash) return false;
	const raw = hash.startsWith('#') ? hash.slice(1) : hash;
	if (!raw) return false;
	try {
		return new URLSearchParams(raw).get('type') === 'recovery';
	} catch {
		return false;
	}
};

export const isRecoveryHashInUrl = (): boolean => {
	if (!canUseStorage()) return false;
	try {
		return isRecoveryHash(window.location.hash);
	} catch {
		return false;
	}
};

export const isRecoverySessionActive = (): boolean => {
	if (!canUseStorage()) return false;
	try {
		return window.localStorage.getItem(RECOVERY_SESSION_KEY) === RECOVERY_SESSION_VALUE;
	} catch {
		return false;
	}
};

const notifyChange = () => {
	try {
		window.dispatchEvent(new Event(RECOVERY_SESSION_EVENT));
	} catch {
		// 알림 실패는 무시 (표시 자체는 저장됨)
	}
};

export const markRecoverySession = (): void => {
	if (!canUseStorage()) return;
	try {
		if (window.localStorage.getItem(RECOVERY_SESSION_KEY) === RECOVERY_SESSION_VALUE) return;
		window.localStorage.setItem(RECOVERY_SESSION_KEY, RECOVERY_SESSION_VALUE);
		notifyChange();
	} catch {
		// 저장소를 쓸 수 없으면 표시하지 않음
	}
};

export const clearRecoverySession = (): void => {
	if (!canUseStorage()) return;
	try {
		if (window.localStorage.getItem(RECOVERY_SESSION_KEY) === null) return;
		window.localStorage.removeItem(RECOVERY_SESSION_KEY);
		notifyChange();
	} catch {
		// 저장소를 쓸 수 없으면 무시
	}
};

/**
 * Supabase 클라이언트가 URL hash를 읽고 지우기 전에 호출해야 한다.
 * (supabaseClient.ts에서 createClient 직전에 호출)
 */
export const captureRecoveryHashAtStartup = (): void => {
	if (isRecoveryHashInUrl()) {
		markRecoverySession();
	}
};

/**
 * 같은 탭의 표시 변경(RECOVERY_SESSION_EVENT)과 다른 탭의 변경(storage 이벤트)을 함께 구독한다.
 * 반환값은 구독 해제 함수.
 */
export const subscribeRecoverySession = (listener: () => void): (() => void) => {
	if (!canUseStorage()) return () => {};
	const handleStorage = (event: StorageEvent) => {
		if (event.key === null || event.key === RECOVERY_SESSION_KEY) listener();
	};
	window.addEventListener('storage', handleStorage);
	window.addEventListener(RECOVERY_SESSION_EVENT, listener);
	return () => {
		window.removeEventListener('storage', handleStorage);
		window.removeEventListener(RECOVERY_SESSION_EVENT, listener);
	};
};

/**
 * recovery 세션 로그아웃: 실패하면 1회 재시도한다.
 * 성공했을 때만 표시를 지운다. 실패하면 표시를 남겨 다음 접근 때 다시 로그아웃을 시도하게 한다.
 */
export const signOutRecoverySession = async (
	signOut: () => Promise<{ error: unknown }>,
): Promise<boolean> => {
	for (let attempt = 0; attempt < 2; attempt += 1) {
		try {
			const { error } = await signOut();
			if (!error) {
				clearRecoverySession();
				return true;
			}
		} catch {
			// 재시도
		}
	}
	return false;
};
