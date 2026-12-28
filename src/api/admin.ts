import { supabase } from '@/lib/supabaseClient';
import { EventStats, UserStats, DashboardStats, TrendData } from '@/types/dto/admin';
import { formatKst, getKstPeriodRange, getKstTrendComparisonRanges, toEpochMs, KstPeriod } from '@/util/kstDateTime';

// 기간별 데이터 분류 함수
const classifyByPeriod = <T extends Record<string, unknown>>(data: T[], dateField: string) => {
  // KST 달력 기준 기간 (실행 환경 TZ와 무관)
  const nowMs = Date.now();
  const periods: Record<KstPeriod, { start: number; end: number }> = {
    today: getKstPeriodRange('today', nowMs),
    yesterday: getKstPeriodRange('yesterday', nowMs),
    currentWeek: getKstPeriodRange('currentWeek', nowMs),
    lastWeek: getKstPeriodRange('lastWeek', nowMs),
    currentMonth: getKstPeriodRange('currentMonth', nowMs),
    lastMonth: getKstPeriodRange('lastMonth', nowMs)
  };

  return Object.entries(periods).reduce((acc, [key, { start, end }]) => {
    acc[key] = data.filter(item => {
      const itemMs = toEpochMs(item[dateField] as string);
      return itemMs > start && itemMs < end;
    });
    return acc;
  }, {} as Record<string, T[]>);
};

/** 기간별 현황의 예매·취소 집계용 티켓 (티켓 수 기준) */
export interface TrendTicketRow {
  status: string;
  created_at: string;
  cancelled_at: string | null;
}

/**
 * 기간별 현황용 티켓 조회 (읽기 전용).
 * 지난달 1일(KST) 이후 생성됐거나 취소된 티켓을 가져온다.
 * ticket.cancelled_at 컬럼이 아직 없으면(42703) cancelled_at 없이 다시 조회하고,
 * 취소 집계는 cancelled_at이 NULL인 경우와 같이 0으로 둔다. 다른 오류는 그대로 던진다.
 */
const fetchTrendTickets = async (sinceIso: string): Promise<TrendTicketRow[]> => {
  const withCancelledAt = await supabase
    .from('ticket')
    .select('status, created_at, cancelled_at')
    .or(`created_at.gte.${sinceIso},cancelled_at.gte.${sinceIso}`);

  if (!withCancelledAt.error) {
    return (withCancelledAt.data ?? []) as TrendTicketRow[];
  }

  const missingColumn = withCancelledAt.error.code === '42703'
    && (withCancelledAt.error.message ?? '').includes('cancelled_at');
  if (!missingColumn) throw withCancelledAt.error;

  const fallback = await supabase
    .from('ticket')
    .select('status, created_at')
    .gte('created_at', sinceIso);
  if (fallback.error) throw fallback.error;
  return (fallback.data ?? []).map(row => ({
    status: row.status as string,
    created_at: row.created_at as string,
    cancelled_at: null,
  }));
};

// 통합 대시보드 데이터 조회 (최적화된 버전)
export const getAllDashboardData = async () => {
  try {
    // 지난달 1일 00:00 KST
    const lastMonthStart = new Date(getKstPeriodRange('lastMonth').start);

    // API 호출로 모든 데이터 조회
    const [usersResult, ticketsResult, transactionsResult, reservationsResult, eventsResult, allTransactionsResult, trendTickets] = await Promise.all([
      // 1. 사용자 데이터
      supabase.from('users').select('id, status'),

      // 2. 티켓 데이터
      supabase.from('ticket').select('status'),

      // 3. 결제 거래 데이터 (최근 1개월 - 트렌드용)
      supabase.from('payment_transactions_safe_view')
        .select('event_id, amount, payment_type, operated_at')
        .gte('operated_at', lastMonthStart.toISOString()),

      // 4. 예매 데이터 (최근 1개월)
      supabase.from('reservations')
        .select('event_id, quantity, status, reserved_at, user_id')
        .gte('reserved_at', lastMonthStart.toISOString().split('T')[0]),

      // 5. 공연 데이터 (통합 뷰)
      supabase.from('event_with_reservation_view')
        .select('*')
        .order('event_date', { ascending: false }),

      // 6. 전체 기간 결제 거래 데이터 (총 수익 계산용)
      supabase.from('payment_transactions_safe_view')
        .select('payment_type, amount'),

      // 7. 기간별 현황용 티켓 (예매: created_at, 취소: cancelled_at)
      fetchTrendTickets(lastMonthStart.toISOString())
    ]);

    // 에러 체크
    if (usersResult.error) throw usersResult.error;
    if (ticketsResult.error) throw ticketsResult.error;
    if (transactionsResult.error) throw transactionsResult.error;
    if (reservationsResult.error) throw reservationsResult.error;
    if (eventsResult.error) throw eventsResult.error;
    if (allTransactionsResult.error) throw allTransactionsResult.error;

    return {
      users: usersResult.data || [],
      tickets: ticketsResult.data || [],
      transactions: transactionsResult.data || [],
      reservations: reservationsResult.data || [],
      events: eventsResult.data || [],
      allTransactions: allTransactionsResult.data || [],
      trendTickets
    };
  } catch (error) {
    console.error('통합 대시보드 데이터 조회 실패:', error);
    throw error;
  }
};

// 프론트엔드에서 사용할 데이터 처리 함수들
export const processUserStats = (users: Array<{ status: string }>): UserStats => {
  const totalUsers = users.length;
  const activeUsers = users.filter(u => u.status === 'active').length;
  const inactiveUsers = totalUsers - activeUsers;

  // 활동 사용자 수는 reservations에서 계산해야 하므로 별도 처리
  const activeUserRate = totalUsers > 0 ? (activeUsers / totalUsers) * 100 : 0;

  return {
    totalUsers,
    activeUsers,
    activityUsers: 0, // reservations 데이터 필요
    inactiveUsers,
    activeUserRate,
    activityUserRate: 0 // reservations 데이터 필요
  };
};

export const processTicketStats = (tickets: Array<{ status: string }>) => {
  const availableTickets = tickets.filter(t => t.status === 'active').length;
  const usedTickets = tickets.filter(t => t.status === 'used').length;
  const cancelledTickets = tickets.filter(t => t.status === 'cancelled').length;
  const cancelRequestedTickets = tickets.filter(t => t.status === 'cancel_requested').length;
  const totalTickets = availableTickets + usedTickets + cancelledTickets + cancelRequestedTickets;

  return {
    totalTickets,
    availableTickets,
    usedTickets,
    cancelledTickets,
    cancelRequestedTickets
  };
};

export const processRevenueStats = (transactions: Array<{ payment_type: string; amount: number }>) => {
  let totalPayment = 0;
  let totalRefund = 0;

  transactions.forEach(transaction => {
    if (transaction.payment_type === 'payment') {
      totalPayment += transaction.amount;
    } else if (transaction.payment_type === 'refund') {
      totalRefund += transaction.amount;
    }
  });

  const totalRevenue = totalPayment - totalRefund;

  return {
    totalPayment,
    totalRefund,
    totalRevenue
  };
};

export const processEventStats = (
  events: Array<{
    event_id: string;
    event_name: string;
    event_date: string;
    seat_capacity: number;
    reserved_quantity: number;
    status: string;
    ticket_price?: number;
  }>,
  transactions: Array<{ event_id: string; payment_type: string; amount: number }>,
  reservations: Array<{ event_id: string; status: string; quantity: number }>
): EventStats[] => {
  return events.map(event => {
    // 해당 공연의 결제 거래 집계
    const eventTransactions = transactions.filter(t => t.event_id === event.event_id);
    let totalPayment = 0;
    let totalRefund = 0;

    eventTransactions.forEach(transaction => {
      if (transaction.payment_type === 'payment') {
        totalPayment += transaction.amount;
      } else if (transaction.payment_type === 'refund') {
        totalRefund += transaction.amount;
      }
    });

    const netRevenue = totalPayment - totalRefund;

    // 해당 공연의 예매 집계
    const eventReservations = reservations.filter(r => r.event_id === event.event_id);
    const confirmedQuantity = eventReservations
      .filter(r => r.status === 'confirmed')
      .reduce((sum, r) => sum + r.quantity, 0);

    const pendingQuantity = eventReservations
      .filter(r => r.status === 'pending')
      .reduce((sum, r) => sum + r.quantity, 0);

    const cancelledQuantity = eventReservations
      .filter(r => r.status === 'cancelled' || r.status === 'voided')
      .reduce((sum, r) => sum + r.quantity, 0);

    const totalReservedQuantity = confirmedQuantity + pendingQuantity + cancelledQuantity;

    // 판매율 계산 (실제 판매된 티켓 수 / 총 좌석 수)
    const salesRate = event.seat_capacity > 0 ? (event.reserved_quantity / event.seat_capacity) * 100 : 0;

    // 취소율 계산
    const cancellationRate = totalReservedQuantity > 0 ? (cancelledQuantity / totalReservedQuantity) * 100 : 0;

    return {
      eventId: event.event_id,
      eventName: event.event_name,
      eventDate: event.event_date,
      seatCapacity: event.seat_capacity,
      reservedQuantity: event.reserved_quantity,
      confirmedQuantity,
      pendingQuantity,
      cancelledQuantity,
      reservationRate: Math.round(salesRate * 100) / 100, // 판매율로 사용
      totalRevenue: netRevenue,
      cancellationRate: Math.round(cancellationRate * 100) / 100,
      status: event.status,
      totalReservations: totalReservedQuantity,
      remainingSeats: event.seat_capacity - event.reserved_quantity,
      ticketPrice: event.ticket_price || 0,
    };
  });
};

export const processTrendStats = (
  transactions: Array<{ payment_type: string; amount: number; operated_at: string }>,
  tickets: TrendTicketRow[],
  nowMs: number = Date.now()
): TrendData[] => {
  const comparison = getKstTrendComparisonRanges(nowMs);

  // 범위 안의 항목 (기존 분류와 같이 시작·끝 경계는 제외)
  const inRange = <T,>(data: T[], field: (item: T) => string | null, start: number, end: number): T[] =>
    data.filter(item => {
      const value = field(item);
      if (!value) return false;
      const ms = toEpochMs(value);
      return ms > start && ms < end;
    });

  const periodRange = (period: KstPeriod) => getKstPeriodRange(period, nowMs);

  // 수익 계산 함수
  const calculatePaymentStats = (transactions: Array<{ payment_type: string; amount: number }>) => {
    let payment = 0;
    let refund = 0;
    transactions.forEach(t => {
      if (t.payment_type === 'payment') {
        payment += t.amount;
      } else if (t.payment_type === 'refund') {
        refund += t.amount;
      }
    });
    return { payment, refund, netRevenue: payment - refund };
  };

  // 예매/취소 티켓 수: 예매는 created_at, 취소는 status = 'cancelled'이고 cancelled_at 기준 (NULL이면 제외)
  const countBookedTickets = (start: number, end: number) =>
    inRange(tickets, t => t.created_at, start, end).length;
  const countCancelledTickets = (start: number, end: number) =>
    inRange(tickets.filter(t => t.status === 'cancelled'), t => t.cancelled_at, start, end).length;

  const ticketStats = (start: number, end: number) => {
    const total = countBookedTickets(start, end);
    const cancelled = countCancelledTickets(start, end);
    return { total, cancelled, net: total - cancelled };
  };

  const paymentStats = (start: number, end: number) =>
    calculatePaymentStats(inRange(transactions, t => t.operated_at, start, end));

  const today = periodRange('today');
  const currentWeek = periodRange('currentWeek');
  const currentMonth = periodRange('currentMonth');

  const todayStats = paymentStats(today.start, today.end);
  const yesterdayStats = paymentStats(comparison.yesterdaySameTime.start, comparison.yesterdaySameTime.end);
  const currentWeekStats = paymentStats(currentWeek.start, currentWeek.end);
  const lastWeekStats = paymentStats(comparison.lastWeekSameTime.start, comparison.lastWeekSameTime.end);
  const currentMonthStats = paymentStats(currentMonth.start, currentMonth.end);
  const lastMonthStats = paymentStats(comparison.lastMonthSameTime.start, comparison.lastMonthSameTime.end);

  const todayTickets = ticketStats(today.start, today.end);
  const currentWeekTickets = ticketStats(currentWeek.start, currentWeek.end);
  const currentMonthTickets = ticketStats(currentMonth.start, currentMonth.end);

  // 증감률: 이전 기간 순수익이 0 이하이면 비교할 수 없어 null
  const calculateChangeRate = (current: number, previous: number): number | null => {
    if (previous <= 0) return null;
    return Math.round(((current - previous) / previous) * 100);
  };

  return [
    {
      period: '오늘',
      payment: todayStats.payment,
      refund: todayStats.refund,
      netRevenue: todayStats.netRevenue,
      reservations: todayTickets.total,
      cancellations: todayTickets.cancelled,
      changeRate: calculateChangeRate(todayStats.netRevenue, yesterdayStats.netRevenue),
      netReservations: todayTickets.net
    },
    {
      period: '이번 주',
      payment: currentWeekStats.payment,
      refund: currentWeekStats.refund,
      netRevenue: currentWeekStats.netRevenue,
      reservations: currentWeekTickets.total,
      cancellations: currentWeekTickets.cancelled,
      changeRate: calculateChangeRate(currentWeekStats.netRevenue, lastWeekStats.netRevenue),
      netReservations: currentWeekTickets.net
    },
    {
      period: '이번 달',
      payment: currentMonthStats.payment,
      refund: currentMonthStats.refund,
      netRevenue: currentMonthStats.netRevenue,
      reservations: currentMonthTickets.total,
      cancellations: currentMonthTickets.cancelled,
      changeRate: calculateChangeRate(currentMonthStats.netRevenue, lastMonthStats.netRevenue),
      netReservations: currentMonthTickets.net
    }
  ];
};

// 활동 사용자 통계 (reservations 데이터 필요)
export const processActivityUserStats = (
  users: Array<{ status: string }>,
  reservations: Array<{ user_id: string | null; reserved_at: string }>
): UserStats => {
  const totalUsers = users.length;
  const activeUsers = users.filter(u => u.status === 'active').length;
  const inactiveUsers = totalUsers - activeUsers;

  // 최근 30일 내 활동이 있는 사용자 수
  // KST 날짜 기준: 오늘(KST)로부터 30일 전 날짜 이상인 예매
  const thirtyDaysAgo = formatKst(new Date(Date.now() - 30 * 24 * 60 * 60 * 1000).toISOString(), 'YYYY-MM-DD');
  const recentReservations = reservations.filter(r => !!r.reserved_at && formatKst(r.reserved_at, 'YYYY-MM-DD') >= thirtyDaysAgo);
  const uniqueActivityUsers = new Set(recentReservations.map(r => r.user_id).filter(id => id !== null)).size;

  const activeUserRate = totalUsers > 0 ? (activeUsers / totalUsers) * 100 : 0;
  const activityUserRate = totalUsers > 0 ? (uniqueActivityUsers / totalUsers) * 100 : 0;

  return {
    totalUsers,
    activeUsers,
    activityUsers: uniqueActivityUsers,
    inactiveUsers,
    activeUserRate,
    activityUserRate
  };
};

// 전체 대시보드 통계 조회 (최적화된 통합 버전)
export const getDashboardStats = async (): Promise<DashboardStats> => {
  try {
    // 통합 데이터 조회
    const rawData = await getAllDashboardData();

    // 프론트엔드에서 데이터 처리
    const userStats = processActivityUserStats(rawData.users, rawData.reservations);
    const ticketStats = processTicketStats(rawData.tickets);
    // 총 수익은 전체 기간 데이터로 계산
    const revenueStats = processRevenueStats(rawData.allTransactions);
    const eventStats = processEventStats(rawData.events, rawData.transactions, rawData.reservations);
    const trends = processTrendStats(rawData.transactions, rawData.trendTickets);

    // 전체 예매 수와 취소 수 계산
    const totalReservations = eventStats.reduce((sum, event) => sum + event.reservedQuantity, 0);
    const totalCancellations = eventStats.reduce((sum, event) => sum + event.cancelledQuantity, 0);

    return {
      events: eventStats,
      users: userStats,
      totalRevenue: revenueStats.totalRevenue,
      totalReservations: totalReservations,
      totalCancellations: totalCancellations,
      totalTickets: ticketStats.totalTickets,
      availableTickets: ticketStats.availableTickets,
      usedTickets: ticketStats.usedTickets,
      cancelledTickets: ticketStats.cancelledTickets,
      cancelRequestedTickets: ticketStats.cancelRequestedTickets,
      trends: trends,
    };
  } catch (error) {
    console.error('대시보드 통계 조회 실패:', error);
    throw error;
  }
};

// 기존 개별 API 함수들 (하위 호환성을 위해 유지)
export const getEventStats = async (): Promise<EventStats[]> => {
  const rawData = await getAllDashboardData();
  return processEventStats(rawData.events, rawData.transactions, rawData.reservations);
};

export const getUserStats = async (): Promise<UserStats> => {
  const rawData = await getAllDashboardData();
  return processActivityUserStats(rawData.users, rawData.reservations);
};

export const getTicketStats = async () => {
  const rawData = await getAllDashboardData();
  return processTicketStats(rawData.tickets);
};

export const getRevenueStats = async () => {
  const rawData = await getAllDashboardData();
  return processRevenueStats(rawData.transactions);
};

export const getTrendStats = async (): Promise<TrendData[]> => {
  const rawData = await getAllDashboardData();
  return processTrendStats(rawData.transactions, rawData.trendTickets);
};
