import { supabase } from '@/lib/supabaseClient';
import {
	AnonymizeWithdrawnUserCode,
	AnonymizeWithdrawnUserResult,
	UserAuthMappingInfo,
	UserManagementInfo,
	UserManagementInfoResult,
} from '@/types/model/userManagement';

const MANAGEMENT_INFO_CHUNK_SIZE = 500;

const isRecord = (value: unknown): value is Record<string, unknown> =>
	typeof value === 'object' && value !== null && !Array.isArray(value);

const toNullableString = (value: unknown): string | null => (typeof value === 'string' && value ? value : null);

const toCount = (value: unknown): number => {
	const num = typeof value === 'number' ? value : typeof value === 'string' ? Number(value) : 0;
	return Number.isFinite(num) && num > 0 ? num : 0;
};

const parseAuthMappings = (value: unknown): UserAuthMappingInfo[] => {
	if (!Array.isArray(value)) return [];
	const mappings: UserAuthMappingInfo[] = [];
	for (const item of value) {
		if (!isRecord(item)) continue;
		const authUserId = toNullableString(item.auth_user_id);
		const provider = toNullableString(item.provider);
		if (!authUserId || !provider) continue;
		mappings.push({
			id: toNullableString(item.id) ?? authUserId,
			provider,
			authUserId,
			linkedAt: toNullableString(item.linked_at) ?? toNullableString(item.created_at),
		});
	}
	return mappings;
};

const parseManagementInfoRow = (value: unknown): UserManagementInfo | null => {
	if (!isRecord(value)) return null;
	const userId = toNullableString(value.user_id);
	if (!userId) return null;
	return {
		userId,
		status: toNullableString(value.status),
		deletedAt: toNullableString(value.deleted_at),
		anonymizedAt: toNullableString(value.anonymized_at),
		authMappings: parseAuthMappings(value.auth_mappings),
		unusedTicketCount: toCount(value.unused_ticket_count),
		pendingRefundCount: toCount(value.pending_refund_count),
		pendingReservationCount: toCount(value.pending_reservation_count),
	};
};

/**
 * 관리자 회원 관리 정보(탈퇴·익명화 시각, 로그인 매핑, 미사용 티켓·미완료 환불·대기 예매 수) 조회.
 * RPC 미배포·권한 오류 등으로 실패하면 available=false로 돌려주고, 호출한 목록은 기본 정보만으로 표시한다.
 */
export const fetchUserManagementInfo = async (userIds: string[]): Promise<UserManagementInfoResult> => {
	if (userIds.length === 0) return { available: true, items: [] };

	const items: UserManagementInfo[] = [];
	try {
		for (let start = 0; start < userIds.length; start += MANAGEMENT_INFO_CHUNK_SIZE) {
			const chunk = userIds.slice(start, start + MANAGEMENT_INFO_CHUNK_SIZE);
			const { data, error } = await supabase.rpc('admin_get_user_management_info', { p_user_ids: chunk });
			if (error) {
				console.error('[userManagement] admin_get_user_management_info failed:', error.code ?? '', error.message);
				return { available: false, items: [] };
			}
			if (!Array.isArray(data)) {
				console.error('[userManagement] admin_get_user_management_info returned unexpected shape');
				return { available: false, items: [] };
			}
			for (const row of data) {
				const parsed = parseManagementInfoRow(row);
				if (parsed) items.push(parsed);
			}
		}
		return { available: true, items };
	} catch (error) {
		console.error('[userManagement] admin_get_user_management_info error:', error);
		return { available: false, items: [] };
	}
};

const ANONYMIZE_CODES: AnonymizeWithdrawnUserCode[] = [
	'ANONYMIZED',
	'ALREADY_ANONYMIZED',
	'NOT_DELETED',
	'NOT_FOUND',
	'HAS_PENDING_REFUNDS',
	'SHARED_REFUND_ACCOUNT',
	'ERROR',
];

const toAnonymizeCode = (value: unknown): AnonymizeWithdrawnUserCode =>
	ANONYMIZE_CODES.find((code) => code === value) ?? 'UNKNOWN';

/** MASTER 전용 탈퇴 회원 단건 개인정보 파기 */
export const anonymizeWithdrawnUser = async (userId: string): Promise<AnonymizeWithdrawnUserResult> => {
	const { data, error } = await supabase.rpc('anonymize_withdrawn_user', { p_user_id: userId });
	if (error) throw error;

	const row: Record<string, unknown> = isRecord(data) ? data : {};
	return {
		success: row.success === true,
		code: toAnonymizeCode(row.code),
		anonymizedAt: toNullableString(row.anonymized_at),
		unusedTicketCount: toCount(row.unused_ticket_count),
		pendingRefundCount: toCount(row.pending_refund_count),
		pendingReservationCount: toCount(row.pending_reservation_count),
		count: typeof row.count === 'number' ? row.count : null,
	};
};

export type AdminConfirmUserEmailReason = 'CONFIRMED' | 'ALREADY_VERIFIED' | 'UNKNOWN';

export interface AdminConfirmUserEmailResult {
	success: boolean;
	changed: boolean;
	reason: AdminConfirmUserEmailReason;
}

/** MASTER 전용 수동 이메일 인증 완료. p_user_id는 public.users.id */
export const adminConfirmUserEmail = async (userId: string): Promise<AdminConfirmUserEmailResult> => {
	const { data, error } = await supabase.rpc('admin_confirm_user_email', { p_user_id: userId });
	if (error) throw error;

	const row: Record<string, unknown> = isRecord(data) ? data : {};
	const reason: AdminConfirmUserEmailReason =
		row.reason === 'CONFIRMED' || row.reason === 'ALREADY_VERIFIED' ? row.reason : 'UNKNOWN';
	return {
		success: row.success === true,
		changed: row.changed === true,
		reason,
	};
};

const ADMIN_CONFIRM_EMAIL_ERROR_MESSAGES: Record<string, string> = {
	FORBIDDEN: '이메일 인증을 완료할 권한이 없어요.',
	INVALID_USER_ID: '회원 정보가 올바르지 않아요.',
	USER_NOT_FOUND: '회원을 찾을 수 없어요.',
	USER_NOT_ACTIVE: '활성 상태인 회원만 이메일 인증을 완료할 수 있어요.',
	AUTH_USER_NOT_FOUND: '로그인 계정 정보를 찾을 수 없어요.',
	AUTH_USER_BANNED: '차단된 로그인 계정이라 이메일 인증을 완료할 수 없어요.',
	NOT_EMAIL_ACCOUNT: '이메일로 가입한 계정만 수동으로 인증할 수 있어요.',
	EMAIL_MISMATCH: '회원 정보와 로그인 계정의 이메일이 달라 인증을 완료할 수 없어요.',
	EMAIL_CHANGE_PENDING: '이메일 변경이 진행 중이라 인증을 완료할 수 없어요.',
	EMAIL_VERIFICATION_SYNC_FAILED: '이메일 인증을 완료하지 못했어요. 잠시 후 다시 시도해 주세요.',
};

/** 수동 인증 실패 오류를 사용자용 문구로 바꾼다. 서버 원문은 보여 주지 않는다. */
export const getAdminConfirmUserEmailErrorMessage = (error: unknown): string => {
	const fallback = '이메일 인증을 완료하지 못했어요. 잠시 후 다시 시도해 주세요.';
	if (!error || typeof error !== 'object') return fallback;
	const record = error as { code?: unknown; message?: unknown };
	if (record.code === '42501') return ADMIN_CONFIRM_EMAIL_ERROR_MESSAGES.FORBIDDEN;
	const message = typeof record.message === 'string' ? record.message : '';
	const matched = Object.keys(ADMIN_CONFIRM_EMAIL_ERROR_MESSAGES).find((code) => message.includes(code));
	return matched ? ADMIN_CONFIRM_EMAIL_ERROR_MESSAGES[matched] : fallback;
};
