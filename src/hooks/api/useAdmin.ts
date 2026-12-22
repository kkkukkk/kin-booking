import { useQuery } from '@tanstack/react-query';
import { getDashboardStats, getEventStats, getUserStats } from '@/api/admin';

// 전체 대시보드 통계 조회
export const useDashboardStats = () => {
  return useQuery({
    queryKey: ['dashboard_stats'],
    queryFn: getDashboardStats,
    staleTime: 1 * 60 * 1000, // 1분
  });
};

// 공연별 통계 조회
export const useEventStats = () => {
  return useQuery({
    queryKey: ['event_stats'],
    queryFn: getEventStats,
    staleTime: 1 * 60 * 1000, // 1분
  });
};

// 사용자 통계 조회
export const useUserStats = () => {
  return useQuery({
    queryKey: ['user_stats'],
    queryFn: getUserStats,
    staleTime: 1 * 60 * 1000, // 1분
  });
};
