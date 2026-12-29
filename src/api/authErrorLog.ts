import { supabase } from '@/lib/supabaseClient';

export type AuthErrorLogProvider = 'email' | 'kakao' | 'google';

/** log_auth_error가 허용하는 p_metadata 키 */
export interface AuthErrorLogMetadata {
	source?: string;
	stage?: string;
	reason?: string;
	status_code?: string;
	http_status?: number;
	retryable?: boolean;
	platform?: string;
	app_version?: string;
	flow?: string;
}

export interface AuthErrorLogParams {
	eventType: string;
	provider?: AuthErrorLogProvider | null;
	errorCode?: string | null;
	metadata?: AuthErrorLogMetadata;
}

const EVENT_TYPE_PATTERN = /^[A-Za-z][A-Za-z0-9_.:-]{0,63}$/;
const ERROR_CODE_PATTERN = /^[A-Za-z0-9][A-Za-z0-9_.:-]{0,99}$/;
// 코드 형태 문자열만 허용한다. '@'가 없어 이메일은 통과하지 못하고, 숫자만 있는 전화번호도 막는다.
const CODE_VALUE_PATTERN = /^[A-Za-z][A-Za-z0-9_.:-]{0,63}$/;

const STRING_METADATA_KEYS = ['source', 'stage', 'reason', 'status_code', 'platform', 'app_version', 'flow'] as const;

const sanitizeMetadata = (metadata: AuthErrorLogMetadata | undefined): Record<string, string | number | boolean> => {
	const safe: Record<string, string | number | boolean> = {};
	if (!metadata) return safe;

	for (const key of STRING_METADATA_KEYS) {
		const value = metadata[key];
		if (typeof value === 'string' && CODE_VALUE_PATTERN.test(value)) safe[key] = value;
	}
	if (typeof metadata.http_status === 'number' && Number.isInteger(metadata.http_status)) {
		safe.http_status = metadata.http_status;
	}
	if (typeof metadata.retryable === 'boolean') safe.retryable = metadata.retryable;
	return safe;
};

/**
 * 인증·연동 오류 로그를 best-effort로 남긴다.
 * 실패해도 절대 throw하지 않으며, 호출한 로그인·연동 흐름을 막지 않는다.
 * 이메일·전화번호·토큰 등 민감정보는 넣지 않는다(코드 형태가 아닌 값은 전송 전에 버린다).
 */
export const logAuthError = async ({ eventType, provider, errorCode, metadata }: AuthErrorLogParams): Promise<void> => {
	try {
		if (!EVENT_TYPE_PATTERN.test(eventType)) return;
		const safeErrorCode = errorCode && ERROR_CODE_PATTERN.test(errorCode) ? errorCode : null;
		const { error } = await supabase.rpc('log_auth_error', {
			p_event_type: eventType,
			p_provider: provider ?? null,
			p_error_code: safeErrorCode,
			p_metadata: sanitizeMetadata(metadata),
		});
		if (error) {
			console.warn('[authErrorLog] log_auth_error failed:', error.code ?? '');
		}
	} catch {
		// 로그 적재 실패는 무시한다.
	}
};

/** 오류 객체에서 로그용 코드만 뽑는다 (원문 메시지는 코드 형태일 때만 사용) */
export const toAuthErrorCode = (error: unknown, fallback = 'UNKNOWN'): string => {
	if (error && typeof error === 'object') {
		const record = error as { code?: unknown; message?: unknown };
		if (typeof record.message === 'string' && ERROR_CODE_PATTERN.test(record.message)) return record.message;
		if (typeof record.code === 'string' && ERROR_CODE_PATTERN.test(record.code)) return record.code;
	}
	return fallback;
};
