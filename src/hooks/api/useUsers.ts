import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import {
	fetchUser,
	fetchUserById,
	createUser,
	updateUser,
	deleteUser,
	softDeleteUser,
	searchUsers,
	updateUserRole,
} from '@/api/user';
import { User } from '@/types/model/user';
import { UserWithRoles } from '@/types/dto/user';
import {
	CreateUserDto,
	FetchUserDto,
	UpdateUserDto,
	FetchUserWithRolesResponseDto,
} from "@/types/dto/user";
import { PaginationParams } from "@/util/pagination/type";
import { useSession } from '@/hooks/useSession';
import { useNeedsOnboarding } from '@/hooks/api/useOnboarding';
import { useAppUserId } from '@/hooks/api/useCanonicalUser';
import { adminConfirmUserEmail, anonymizeWithdrawnUser, fetchUserManagementInfo } from '@/api/userManagement';
import { AnonymizeWithdrawnUserResult, UserManagementInfoResult } from '@/types/model/userManagement';
import { AdminConfirmUserEmailResult } from '@/api/userManagement';
import { removeRefundQueries } from '@/hooks/api/refundQueryKeys';

// 유저 검색 hook
export const useUsers = (params?: PaginationParams & FetchUserDto) => {
	return useQuery<FetchUserWithRolesResponseDto, Error>({
		queryKey: ['users', params],
		queryFn: () => fetchUser(params),
		enabled: true,
		retry: 1,
		staleTime: 0, // 정렬 변경 시 즉시 새로고침
	});
};

// 유저 생성 hook
export const useCreateUser = () => {
	const queryClient = useQueryClient();

	return useMutation<User, Error, CreateUserDto>({
		mutationFn: createUser,
		onSuccess: () => {
			queryClient.invalidateQueries({ queryKey: ['users'] });
		},
		onError: (error: Error) => {
			console.error('사용자 생성 실패:', error.message);
		},
	});
};

// 유저 수정 hook
export const useUpdateUser = () => {
	const queryClient = useQueryClient();

	return useMutation<User, Error, { userId: string; update: UpdateUserDto }, { previousUser: User | undefined }>({
		mutationFn: ({ userId, update }) => updateUser(userId, update),
		onMutate: async ({ userId, update }) => {
			// 이전 데이터를 저장하기 위해 쿼리 취소
			await queryClient.cancelQueries({ queryKey: ['user', userId] });

			// 이전 데이터 스냅샷 저장
			const previousUser = queryClient.getQueryData(['user', userId]) as User | undefined;

			// 낙관적 업데이트
			queryClient.setQueryData(['user', userId], (oldData: User) => {
				if (oldData) {
					return { ...oldData, ...update };
				}
				return oldData;
			});

			return { previousUser };
		},
		onSuccess: (updatedUser, variables) => {
			// 기존 데이터와 서버 응답을 병합하여 캐시 업데이트
			queryClient.setQueryData(['user', variables.userId], (oldData: User) => {
				if (oldData) {
					return { ...oldData, ...updatedUser };
				}
				return updatedUser;
			});
			// 사용자 목록 쿼리 무효화 (목록에서도 변경사항 반영)
			queryClient.invalidateQueries({ queryKey: ['users'] });
		},
		onError: (error: Error, variables, context) => {
			console.error('사용자 수정 실패:', error.message);

			// 실패 시 이전 데이터로 롤백
			if (context?.previousUser) {
				queryClient.setQueryData(['user', variables.userId], context.previousUser);
			}
		},
	});
};

// 유저 삭제 hook
export const useDeleteUser = () => {
	const queryClient = useQueryClient();

	return useMutation<void, Error, string>({
		mutationFn: (userId: string) => deleteUser(userId),
		onSuccess: () => {
			queryClient.invalidateQueries({ queryKey: ['users'] });
		},
		onError: (error: Error) => {
			console.error('사용자 삭제 실패:', error.message);
		},
	});
};

// 유저 삭제(상태 변경) hook
export const useSoftDeleteUser = () => {
	const queryClient = useQueryClient();

	return useMutation<User, Error, string>({
		mutationFn: (userId: string) => softDeleteUser(userId),
		onSuccess: () => {
			queryClient.invalidateQueries({ queryKey: ['users'] });
		},
		onError: (error: Error) => {
			console.error('사용자 삭제(상태 변경) 실패:', error.message);
		},
	});
};

// 특정 유저 조회 hook
export const useUserById = (userId: string) => {
	return useQuery<UserWithRoles | null, Error>({
		queryKey: ['user', userId],
		queryFn: () => fetchUserById(userId),
		enabled: !!userId,
		retry: 1,
	});
};

/** public.users 프로필이 있는 경우에만 조회 (OAuth 미가입 세션에서 406 방지) */
export const useCurrentUser = () => {
	const { session, isLoggedIn, loading: sessionLoading } = useSession();
	const { needsOnboarding, isLoading: onboardingLoading, isError: onboardingError } = useNeedsOnboarding(isLoggedIn);
	const { appUserId, isLoading: appUserIdLoading } = useAppUserId();
	const canFetchUser = isLoggedIn && !needsOnboarding && !onboardingLoading && !onboardingError && !!appUserId;
	const userQuery = useUserById(canFetchUser ? (appUserId ?? '') : '');

	return {
		...userQuery,
		session,
		appUserId,
		needsOnboarding,
		isLoading:
			sessionLoading
			|| onboardingLoading
			|| appUserIdLoading
			|| (canFetchUser && userQuery.isLoading),
	};
};

// 사용자 검색 (친구 추가 등)
export const useSearchUsers = (query: string) => {
	const { appUserId } = useAppUserId();

	return useQuery({
		queryKey: ['users', 'search', query, appUserId],
		queryFn: () => searchUsers(query, appUserId || ''),
		enabled: query.length >= 2 && !!appUserId,
		staleTime: 5 * 60 * 1000, // 5분 캐시
		retry: 1,
		retryDelay: 1000,
	});
};

// 사용자 역할 변경 hook
export const useUpdateUserRole = () => {
	const queryClient = useQueryClient();

	return useMutation<void, Error, { userId: string; newRoleId: string; roleCode: string }>({
		mutationFn: ({ userId, newRoleId, roleCode }) => updateUserRole(userId, newRoleId, roleCode),
		onSuccess: () => {
			// 사용자 목록 쿼리 무효화하여 변경사항 반영
			queryClient.invalidateQueries({ queryKey: ['user'] });
			// 팀 멤버 목록도 무효화 (역할 변경으로 인한 팀 멤버 변경사항 반영)
			queryClient.invalidateQueries({ queryKey: ['team-members'] });
		},
		onError: (error: Error) => {
			console.error('사용자 역할 변경 실패:', error.message);
		},
	});
};

export const USER_MANAGEMENT_INFO_QUERY_KEY = 'user-management-info';

/** 관리자 회원 관리 정보. 실패해도 throw하지 않고 available=false를 돌려준다. */
export const useUserManagementInfo = (userIds: string[], enabled = true) => {
	return useQuery<UserManagementInfoResult, Error>({
		queryKey: [USER_MANAGEMENT_INFO_QUERY_KEY, userIds],
		queryFn: () => fetchUserManagementInfo(userIds),
		enabled: enabled && userIds.length > 0,
		retry: false,
		staleTime: 30 * 1000,
	});
};

/** MASTER 전용 탈퇴 회원 단건 개인정보 파기 */
export const useAnonymizeWithdrawnUser = () => {
	const queryClient = useQueryClient();

	return useMutation<AnonymizeWithdrawnUserResult, Error, string>({
		mutationFn: (userId: string) => anonymizeWithdrawnUser(userId),
		onSuccess: (result) => {
			if (result.success) {
				removeRefundQueries(queryClient);
			}
		},
		onSettled: () => {
			queryClient.invalidateQueries({ queryKey: ['users'] });
			queryClient.invalidateQueries({ queryKey: [USER_MANAGEMENT_INFO_QUERY_KEY] });
			queryClient.invalidateQueries({ queryKey: ['user'] });
		},
	});
};

/** MASTER 전용 수동 이메일 인증 완료 */
export const useAdminConfirmUserEmail = () => {
	const queryClient = useQueryClient();

	return useMutation<AdminConfirmUserEmailResult, Error, string>({
		mutationFn: (userId: string) => adminConfirmUserEmail(userId),
		onSettled: () => {
			queryClient.invalidateQueries({ queryKey: ['users'] });
			queryClient.invalidateQueries({ queryKey: [USER_MANAGEMENT_INFO_QUERY_KEY] });
			queryClient.invalidateQueries({ queryKey: ['user'] });
		},
	});
};
