import { useCallback } from 'react';
import { useUserById } from '@/hooks/api/useUsers';
import { useAppUserId } from '@/hooks/api/useCanonicalUser';
import { getUserHighestRole } from '@/util/userRole';
import { UserRoleStatus } from '@/types/model/userRole';
import { getAdminPageAccess } from '@/util/adminPageAccess';

/**
 * 관리자 권한 체크를 위한 커스텀 훅
 * @returns 관리자 권한 관련 정보와 함수들
 */
export const useAdminAuth = () => {
	const { appUserId, isLoading } = useAppUserId();

	const { data: fetchedUser, isLoading: userLoading } = useUserById(appUserId ?? '');
	const currentUser = appUserId ? (fetchedUser ?? undefined) : undefined;
	const currentUserRole = getUserHighestRole(currentUser ?? null);

	const isMaster = currentUserRole === UserRoleStatus.Master;
	const isManager = currentUserRole === UserRoleStatus.Manager;
	const isMember = currentUserRole === UserRoleStatus.Member;
	const isUser = currentUserRole === UserRoleStatus.User;

	// MM: MASTER/MANAGER 전용 기능(공연, 입금 계좌, 설정, 팀 관리, 역할 변경)
	const isMasterOrManager = isMaster || isManager;
	const canManageUsers = isMaster;
	const canManageEvents = isMasterOrManager;
	const canViewAdmin = isMember || isManager || isMaster;

	// /admin 경로 접근 가능 여부 (페이지별 규칙은 util/adminPageAccess.ts 표). 참조가 안정적이도록 useCallback
	const canAccessAdminPath = useCallback(
		(pathname: string) => {
			if (!canViewAdmin) return false;
			return getAdminPageAccess(pathname) === 'masterManager' ? isMasterOrManager : true;
		},
		[canViewAdmin, isMasterOrManager]
	);

	return {
		currentUser,
		currentUserRole,
		isMaster,
		isManager,
		isMember,
		isUser,
		isMasterOrManager,
		canManageUsers,
		canManageEvents,
		canViewAdmin,
		canAccessAdminPath,
		// 역할 조회가 끝나기 전에는 MM 여부를 판단하지 않도록 사용자 조회 로딩도 포함
		isLoading: isLoading || (!!appUserId && userLoading),
	};
};
