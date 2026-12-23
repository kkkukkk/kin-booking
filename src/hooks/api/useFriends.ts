import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import {
  getFriendRequests,
  sendFriendRequest,
  respondToFriendRequest,
  deleteFriendRelation,
  checkFriendStatus, getFriends
} from '@/api/friends';
import { Friends, FriendStatus } from '@/types/model/friends';
import { CreateFriendRequest, FriendResponse, FriendWithUser } from "@/types/dto/friends";
import useToast from '@/hooks/useToast';
import { useAppUserId } from '@/hooks/api/useCanonicalUser';

// 친구 목록 조회
export const useFriends = () => {
  const { appUserId } = useAppUserId();

  return useQuery<FriendWithUser[]>({
    queryKey: ['friends', appUserId],
    queryFn: () => getFriends(),
    enabled: !!appUserId,
    retry: 1,
    retryDelay: 1000,
    staleTime: 0,
  });
};

// 요청(보낸/받은) 목록 조회
export const useFriendRequests = () => {
  const { appUserId } = useAppUserId();

  return useQuery<FriendWithUser[], Error, FriendResponse>({
    queryKey: ['friendRequests', appUserId],
    queryFn: () => getFriendRequests(),
    enabled: !!appUserId,
    staleTime: 0,
    gcTime: 1000 * 60,
    retry: 1,
    select: (raw: FriendWithUser[]): FriendResponse => {
      if (!raw || !Array.isArray(raw)) {
        return { sent: [], received: [] };
      }
      const sent = raw.filter(req => req.isMyRequest);
      const received = raw.filter(
        req => !req.isMyRequest && req.status === 'pending'
      );
      return { sent, received };
    }
  });
};

// 친구 요청 보내기
export const useSendFriendRequest = () => {
  const queryClient = useQueryClient();
  const { showToast } = useToast();
  const { appUserId } = useAppUserId();

  return useMutation<Friends, Error, CreateFriendRequest>({
    mutationFn: (request) => {
      if (!appUserId) throw new Error('로그인이 필요합니다.');
      if (!request.friendId) throw new Error('친구 ID가 필요합니다.');
      return sendFriendRequest(request, appUserId);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['friendRequests', appUserId] });
      queryClient.invalidateQueries({ queryKey: ['searchUsers'] });
      showToast({ message: '친구 요청을 보냈어요.', iconType: 'success', autoCloseTime: 3000 });
    },
    onError: () => {
      showToast({ message: '친구 요청에 실패했어요. 잠시 후 다시 시도해주세요.', iconType: 'error', autoCloseTime: 3000 });
    },
  });
};

// 친구 요청 응답 (수락/거절)
export const useRespondToFriendRequest = () => {
  const queryClient = useQueryClient();
  const { showToast } = useToast();
  const { appUserId } = useAppUserId();

  return useMutation<Friends, Error, { friendId: string; status: FriendStatus }>({
    mutationFn: ({ friendId, status }) => {
      if (!appUserId) throw new Error('로그인이 필요합니다.');
      return respondToFriendRequest(friendId, status, appUserId);
    },
    onSuccess: (_, { status }) => {
      queryClient.invalidateQueries({ queryKey: ['friendRequests', appUserId] });
      queryClient.invalidateQueries({ queryKey: ['friends', appUserId] });

      const message = status === FriendStatus.Accepted
        ? '친구 요청을 수락했어요!'
        : '친구 요청을 거절했어요.';
      showToast({ message, iconType: 'success', autoCloseTime: 3000 });
    },
    onError: () => {
      showToast({ message: '친구 요청 처리에 실패했어요. 잠시 후 다시 시도해주세요.', iconType: 'error', autoCloseTime: 3000 });
    },
  });
};

// 친구 관계 삭제 (친구 삭제, 요청 취소, 거절된 요청 삭제)
export const useDeleteFriendRelation = () => {
  const queryClient = useQueryClient();
  const { showToast } = useToast();
  const { appUserId } = useAppUserId();

  return useMutation<unknown, Error, { targetId?: string; status?: FriendStatus; requestId?: string }>({
    mutationFn: ({ targetId, status, requestId }) =>
      deleteFriendRelation(appUserId || '', targetId, status, requestId),
    onSuccess: (_, { targetId, status }) => {
      if (targetId) {
        queryClient.invalidateQueries({ queryKey: ['friends', appUserId] });
        showToast({ message: '친구를 삭제했어요.', iconType: 'success', autoCloseTime: 3000 });
      } else {
        queryClient.invalidateQueries({ queryKey: ['friendRequests', appUserId] });
        const message = status === FriendStatus.Pending ? '요청을 취소했어요.' : '요청을 삭제했어요.';
        showToast({ message, iconType: 'success', autoCloseTime: 3000 });
      }
    },
    onError: () => {
      showToast({ message: '작업에 실패했어요. 잠시 후 다시 시도해주세요.', iconType: 'error', autoCloseTime: 3000 });
    },
  });
};

// 친구 관계 확인
export const useCheckFriendStatus = (friendId: string) => {
  const { appUserId } = useAppUserId();

  return useQuery({
    queryKey: ['friendStatus', friendId, appUserId],
    queryFn: () => checkFriendStatus(friendId, appUserId || ''),
    enabled: !!friendId && !!appUserId,
    staleTime: 30000,
    retry: 1,
  });
};
