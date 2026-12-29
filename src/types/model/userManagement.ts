/** admin_get_user_management_info RPC의 auth_mappings 항목 */
export interface UserAuthMappingInfo {
	id: string;
	provider: string;
	authUserId: string;
	linkedAt: string | null;
}

/** admin_get_user_management_info RPC 반환 행 */
export interface UserManagementInfo {
	userId: string;
	status: string | null;
	deletedAt: string | null;
	anonymizedAt: string | null;
	authMappings: UserAuthMappingInfo[];
	unusedTicketCount: number;
	pendingRefundCount: number;
	pendingReservationCount: number;
}

export interface UserManagementInfoResult {
	/** RPC를 정상적으로 읽었는지. false면 목록은 기본 정보만으로 표시한다. */
	available: boolean;
	items: UserManagementInfo[];
}

export type AnonymizeWithdrawnUserCode =
	| 'ANONYMIZED'
	| 'ALREADY_ANONYMIZED'
	| 'NOT_DELETED'
	| 'NOT_FOUND'
	| 'HAS_PENDING_REFUNDS'
	| 'SHARED_REFUND_ACCOUNT'
	| 'ERROR'
	| 'UNKNOWN';

export interface AnonymizeWithdrawnUserResult {
	success: boolean;
	code: AnonymizeWithdrawnUserCode;
	anonymizedAt: string | null;
	unusedTicketCount: number;
	pendingRefundCount: number;
	pendingReservationCount: number;
	/** 차단 사유 등에 함께 오는 건수 */
	count: number | null;
}
