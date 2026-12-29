export enum UserStatus {
	Active = 'active',     // 활성
	Inactive = 'inactive', // 비활성
	Deleted = 'deleted',   // 삭제됨
}

export const UserStatusKo: Record<UserStatus, string> = {
	[UserStatus.Active]: '활성',
	[UserStatus.Inactive]: '비활성',
	[UserStatus.Deleted]: '탈퇴',
};

export interface User {
	id: string;
	name: string;
	email: string;
	phoneNumber?: string | null;
	registerDate: string;
	marketingConsent: boolean;
	status: UserStatus;
	emailVerified: boolean;
	/** 탈퇴 시각 (마이그레이션 전이면 없을 수 있음) */
	deletedAt?: string | null;
	/** 개인정보 파기 시각 (마이그레이션 전이면 없을 수 있음) */
	anonymizedAt?: string | null;
}