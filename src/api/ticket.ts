import { supabase } from '@/lib/supabaseClient';
import { Ticket } from '@/types/model/ticket';
import { TicketWithEventDto, TicketGroupApiResponse, FetchTicketGroupDto, TransferTicketsRequestDto, TicketListViewDto } from '@/types/dto/ticket';
import { toCamelCaseKeys } from '@/util/case/case';
import dayjs from 'dayjs';

// 티켓 내보내기용 데이터 조회 (뷰테이블 사용)
export const getTicketsForExport = async (params?: {
  eventId?: string;
  status?: string;
}): Promise<Array<{
  userName: string;
  userEmail: string;
  userPhoneNumber: string;
  ticketHolder: string;
  ticketCount: number;
  ticketNumbers: number[];
  eventId: string;
  ticketStatuses: string[];
}>> => {
  let query = supabase
    .from('ticket_list_view')
    .select(`
      name,
      email,
      phone_number,
      ticket_holder,
      ticket_count,
      ticket_numbers,
      event_id,
      ticket_statuses
    `);

  // 이벤트 ID 필터링
  if (params?.eventId) {
    query = query.eq('event_id', params.eventId);
  }

  // 상태 필터링 (ticket_statuses 배열에서 확인)
  if (params?.status) {
    query = query.contains('ticket_statuses', [params.status]);
  }

  const { data, error } = await query;

  if (error) throw error;

  // 데이터 변환
  const result = data?.map((group: TicketListViewDto) => ({
    userName: group.name,
    userEmail: group.email,
    userPhoneNumber: group.phone_number,
    ticketHolder: group.ticket_holder || '',
    ticketCount: group.ticket_count,
    ticketNumbers: group.ticket_numbers || [],
    eventId: group.event_id,
    ticketStatuses: group.ticket_statuses || []
  })) || [];

  return result;
};

// 예약 ID로 티켓 조회
export const getTicketsByReservationId = async (reservationId: string): Promise<Ticket[]> => {
  const { data, error } = await supabase
    .from('ticket')
    .select('*')
    .eq('reservation_id', reservationId)
    .in('status', ['active', 'cancelled', 'used', 'transferred']);

  if (error) throw error;
  return toCamelCaseKeys<Ticket[]>(data ?? []);
};

// 사용자 ID로 티켓 조회
export const getTicketsByOwnerId = async (ownerId: string): Promise<Ticket[]> => {
  const { data, error } = await supabase
    .from('ticket')
    .select('*')
    .eq('owner_id', ownerId)
    .in('status', ['active', 'cancelled', 'used', 'transferred'])
    .order('created_at', { ascending: false });

  if (error) throw error;
  return toCamelCaseKeys<Ticket[]>(data ?? []);
};

// 이벤트 ID로 티켓 조회
export const getTicketsByEventId = async (eventId: string): Promise<Ticket[]> => {
  const { data, error } = await supabase
    .from('ticket')
    .select('*')
    .eq('event_id', eventId)
    .in('status', ['active', 'cancelled', 'used', 'transferred', 'cancel_requested']);

  if (error) throw error;
  return toCamelCaseKeys<Ticket[]>(data ?? []);
};

// 티켓 ID로 티켓 조회
export const getTicketById = async (ticketId: string): Promise<Ticket> => {
  const { data, error } = await supabase
    .from('ticket')
    .select('*')
    .eq('id', ticketId)
    .single();

  if (error) throw error;
  return toCamelCaseKeys<Ticket>(data ?? []);
};

// 티켓 취소 신청 (단일 티켓)
export const requestCancelTicket = async (ticketId: string, userId: string): Promise<{ updated: boolean }> => {
  const { error } = await supabase
    .from('ticket')
    .update({ status: 'cancel_requested' })
    .eq('id', ticketId)
    .eq('owner_id', userId);
  if (error) throw error;
  return { updated: true };
};

// 취소 신청 승인 (관리자용)
// isTransferred: 사용자 화면 스택과 같은 기준으로 묶음을 나눈다 (transferred_at 있음 = 양도받은 묶음)
export const approveCancelRequest = async (
  eventId: string,
  reservationId: string,
  ownerId: string,
  isTransferred: boolean
): Promise<{ updated: number }> => {
  // 취소할 티켓 수 조회 (같은 종류의 묶음만)
  const baseQuery = supabase
    .from('ticket')
    .select('id')
    .eq('event_id', eventId)
    .eq('reservation_id', reservationId)
    .eq('owner_id', ownerId)
    .eq('status', 'cancel_requested');
  const { data: ticketsToCancel, error: countError } = await (isTransferred
    ? baseQuery.not('transferred_at', 'is', null)
    : baseQuery.is('transferred_at', null));

  if (countError) throw countError;
  if (!ticketsToCancel || ticketsToCancel.length === 0) return { updated: 0 };

  const cancelCount = ticketsToCancel.length;
  const ticketIds = ticketsToCancel.map((t: { id: string }) => t.id);

  // 취소 신청된 티켓들을 cancelled 상태로 변경
  const { error: updateError } = await supabase
    .from('ticket')
    .update({ status: 'cancelled' })
    .in('id', ticketIds);

  if (updateError) throw updateError;
  return { updated: cancelCount };
};

// 티켓 묶음 취소 신청 (특정 예매 그룹만)
// isTransferred: 사용자 스택(양도받은 티켓 여부)과 같은 기준으로 대상을 제한한다
export const requestCancelAllTicketsByEvent = async (
  eventId: string,
  userId: string,
  reservationId: string,
  isTransferred: boolean
): Promise<{ updated: number }> => {
  // 공연 id + 사용자 id + 예매 id + 양도 여부로 활성 상태 티켓들 조회 (스택 하나만)
  const baseQuery = supabase
    .from('ticket')
    .select('id')
    .eq('event_id', eventId)
    .eq('owner_id', userId)
    .eq('reservation_id', reservationId)
    .eq('status', 'active');
  const { data: tickets, error } = await (isTransferred
    ? baseQuery.not('transferred_at', 'is', null)
    : baseQuery.is('transferred_at', null));

  if (error) throw error;
  if (!tickets || tickets.length === 0) return { updated: 0 };

  const activeTicketIds = tickets.map((t: { id: string }) => t.id);
  if (activeTicketIds.length === 0) return { updated: 0 };

  // 해당 예매 그룹의 티켓들만 취소 신청 상태로 변경
  const { error: updateError } = await supabase
    .from('ticket')
    .update({ status: 'cancel_requested' })
    .in('id', activeTicketIds)
    .select();

  if (updateError) throw updateError;
  return { updated: activeTicketIds.length };
};

export const getTicketsWithEventByOwnerId = async (ownerId: string): Promise<TicketWithEventDto[]> => {
  const { data, error } = await supabase
    .from('ticket')
    .select(`*, event:event_id(*)`)
    .eq('owner_id', ownerId)
    .in('status', ['active', 'cancelled', 'used', 'transferred', 'cancel_requested'])
    .order('created_at', { ascending: false });

  if (error) throw error;

  return toCamelCaseKeys<TicketWithEventDto[]>(data ?? []);
};

// 티켓 묶음 조회 (event_id + reservation_id + owner_id로 그룹핑)
export const getTicketGroups = async (params?: FetchTicketGroupDto) => {
  let query = supabase
    .from('ticket')
    .select(`
      event_id,
      reservation_id,
      owner_id,
      status,
      created_at,
      transferred_at,
      cancel_requested_at,
      event:event_id(event_name, event_date),
      user:owner_id(name)
    `);

  // 정렬 적용
  if (params?.sortBy) {
    let sortField: string;
    let ascending: boolean;
    
    switch (params.sortBy) {
      case 'createdAt':
        sortField = 'created_at';
        ascending = params.sortDirection === 'asc';
        break;
      case 'userName':
        sortField = 'user.name';
        ascending = params.sortDirection === 'asc';
        break;
      case 'eventName':
        sortField = 'event.event_name';
        ascending = params.sortDirection === 'asc';
        break;
      case 'status':
        sortField = 'status';
        ascending = params.sortDirection === 'asc';
        break;
      default:
        sortField = 'created_at';
        ascending = false;
    }
    
    query = query.order(sortField, { ascending });
  } else {
    // 기본 정렬: 생성일 최신순
    query = query.order('created_at', { ascending: false });
  }

  const { data, error } = await query;
  if (error) throw error;
  return toCamelCaseKeys<TicketGroupApiResponse[]>(data ?? []);
};

// 사용자별 티켓 묶음 조회 (event_id + reservation_id + owner_id로 그룹핑)
export const getTicketGroupsByOwnerId = async (ownerId: string) => {
  const { data, error } = await supabase
    .from('ticket')
    .select(`
      event_id,
      reservation_id,
      owner_id,
      status,
      created_at,
      updated_at,
      transferred_at,
      cancel_requested_at,
      event:event_id(event_name, event_date),
      user:owner_id(name)
    `)
    .eq('owner_id', ownerId)
    .order('created_at', { ascending: false });

  if (error) throw error;
  return toCamelCaseKeys<TicketGroupApiResponse[]>(data ?? []);
}; 

// 티켓 통계 조회 (관리자용) - 단순 데이터 조회로 변경
export const getAllTicketsForStats = async () => {
  const { data, error } = await supabase
    .from('ticket')
    .select(`
      event_id,
      reservation_id,
      owner_id,
      status,
      transferred_at,
      cancel_requested_at,
      events:event_id(event_name),
      users:owner_id(name)
    `);

  if (error) throw error;
  return toCamelCaseKeys<TicketGroupApiResponse[]>(data ?? []);
}; 

// 티켓 양도 (티켓 ID 배열로)
export const transferTickets = async (
  ticketIds: string[],
  toUserId: string,
  fromUserId: string
): Promise<{ transferred: number }> => {
  if (ticketIds.length === 0) {
    throw new Error('양도할 티켓이 선택되지 않았습니다.');
  }

  // 1. 양도할 티켓들이 현재 사용자 소유인지 확인
  const { data: ticketsToTransfer, error: checkError } = await supabase
    .from('ticket')
    .select('id, event_id, reservation_id, owner_id')
    .in('id', ticketIds)
    .eq('owner_id', fromUserId)
    .eq('status', 'active');

  if (checkError) throw checkError;
  if (!ticketsToTransfer || ticketsToTransfer.length === 0) {
    throw new Error('양도할 수 있는 티켓이 없습니다.');
  }

  if (ticketsToTransfer.length !== ticketIds.length) {
    throw new Error('일부 티켓을 양도할 수 없습니다.');
  }

  // 2. 티켓 소유자 변경 (status는 active 유지, transferred_at 설정)
  const { error: updateError } = await supabase
    .from('ticket')
    .update({ 
      owner_id: toUserId,
      transferred_at: dayjs().toISOString()
    })
    .in('id', ticketIds);

  if (updateError) throw updateError;

  // 3. 양도 이력 기록
  const transferHistoryData = ticketsToTransfer.map(ticket => ({
    ticket_id: ticket.id,
    from_user_id: fromUserId,
    to_user_id: toUserId,
    reason: null
  }));

  const { error: historyError } = await supabase
    .from('ticket_transfer_history')
    .insert(transferHistoryData);

  if (historyError) throw historyError;

  return { transferred: ticketsToTransfer.length };
};

// 티켓 양도 (예매 ID로) - RPC 함수 사용
export const transferTicketsByReservation = async (
  request: TransferTicketsRequestDto
): Promise<{ transferred: number }> => {
  const { reservationId, eventId, toUserId, fromUserId, transferCount, reason } = request;
  
  // RPC 함수를 사용하여 티켓 양도 처리 (RLS 정책 우회)
  const { data, error } = await supabase.rpc('transfer_tickets_by_reservation', {
    p_reservation_id: reservationId,
    p_event_id: eventId,
    p_from_user_id: fromUserId,
    p_to_user_id: toUserId,
    p_transfer_count: transferCount,
    p_reason: reason || null
  });

  if (error) {
    console.error('티켓 양도 RPC 에러:', error);
    throw new Error(`티켓 양도 실패: ${error.message}`);
  }

  if (!data || data.transferred === 0) {
    throw new Error('양도할 수 있는 티켓이 없습니다.');
  }
  
  return { transferred: data.transferred };
}; 

// 티켓 상태 업데이트 (입장확정용)
export const updateTicketStatusByReservation = async (
  eventId: string, 
  reservationId: string, 
  ownerId: string, 
  status: string
): Promise<{ updated: number }> => {
  // 티켓 상태 업데이트 (active + transferred 상태 모두)
  const { error } = await supabase
    .from('ticket')
    .update({ status })
    .eq('event_id', eventId)
    .eq('reservation_id', reservationId)
    .eq('owner_id', ownerId)
    .in('status', ['active', 'transferred']); // 활성 + 양도된 티켓 모두

  if (error) throw error;
  
  return { updated: 1 }; // 성공 시 1 반환
}; 