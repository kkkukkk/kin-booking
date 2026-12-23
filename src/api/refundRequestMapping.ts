import { supabase } from '@/lib/supabaseClient';
import { 
  RefundRequestMapping, 
  CreateRefundRequestMappingRequest 
} from '@/types/model/refundRequestMapping';
import { toCamelCaseKeys } from '@/util/case/case';

// 환불 요청 매핑 생성 (묶음별 1건: reservation_id + user_id + event_id + is_transferred 유니크)
// 같은 묶음을 다시 신청하면(예: 관리자가 되돌린 뒤 재신청) 409 대신 환불계좌만 갱신한다
export const createRefundRequestMapping = async (request: CreateRefundRequestMappingRequest): Promise<RefundRequestMapping> => {
  const { data, error } = await supabase
    .from('refund_request_mapping')
    .upsert([{
      user_id: request.userId,
      refund_account_id: request.refundAccountId,
      reservation_id: request.reservationId,
      event_id: request.eventId,
      is_transferred: request.isTransferred
    }], { onConflict: 'reservation_id,user_id,event_id,is_transferred' })
    .select()
    .single();

  if (error) throw error;
  return toCamelCaseKeys<RefundRequestMapping>(data);
};

// 예매 ID + 묶음(일반/양도받은)으로 환불 요청 매핑 조회
export const getRefundRequestMappingByReservation = async (
  reservationId: string,
  userId: string,
  eventId: string,
  isTransferred: boolean
): Promise<RefundRequestMapping | null> => {
  const { data, error } = await supabase
    .from('refund_request_mapping')
    .select('*')
    .eq('reservation_id', reservationId)
    .eq('user_id', userId)
    .eq('event_id', eventId)
    .eq('is_transferred', isTransferred)
    .order('created_at', { ascending: false })
    .limit(1)
    .maybeSingle(); // 매핑이 없는 묶음은 null (single()은 0건이면 406이 콘솔에 남음)

  if (error) throw error;
  return data ? toCamelCaseKeys<RefundRequestMapping>(data) : null;
};

// 사용자 ID로 환불 요청 매핑 목록 조회
export const getRefundRequestMappingsByUserId = async (userId: string): Promise<RefundRequestMapping[]> => {
  const { data, error } = await supabase
    .from('refund_request_mapping')
    .select('*')
    .eq('user_id', userId)
    .order('created_at', { ascending: false });

  if (error) throw error;
  return toCamelCaseKeys<RefundRequestMapping[]>(data ?? []);
};
