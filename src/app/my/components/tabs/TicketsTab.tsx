'use client'

import { useAppUserId } from '@/hooks/api/useCanonicalUser';
import { useAppSelector } from '@/redux/hooks';
import { RootState } from '@/redux/store';
import ThemeDiv from '@/components/base/ThemeDiv';
import { useTicketsWithEventByOwnerId } from '@/hooks/api/useTickets';
import { TicketWithEventDto } from '@/types/dto/ticket';
import { TicketStatus } from '@/types/model/ticket';
import TicketStack from '@/app/my/components/tabs/ticket/TicketStack';
import { TicketIcon } from '@/components/icon/TicketIcon';
import TicketsGuide from '@/app/my/components/tabs/ticket/TicketsGuide';
import clsx from 'clsx';
import { getUserTicketStackKey } from '@/util/ticketGroup';

const TicketsTab = () => {
	const { appUserId } = useAppUserId();
	const theme = useAppSelector((state: RootState) => state.theme.current);

	// 개별 티켓 조회 (rare 티켓 정보 포함)
	const { data: tickets, isLoading, error } = useTicketsWithEventByOwnerId(appUserId ?? '');

	// 취소된 티켓 번호는 재판매되므로 마이페이지 티켓 탭에서 제외한다.
	const safeTickets = Array.isArray(tickets) ? tickets.filter(ticket => ticket.status !== TicketStatus.Cancelled) : [];

	if (isLoading) {
		return (
			<ThemeDiv className="p-6 text-center rounded-lg" isChildren>
				<div className="animate-spin rounded-full h-8 w-8 border-b-2 border-blue-500 mx-auto mb-4"></div>
				<p className={clsx(
					"text-sm",
					theme === "normal" ? "text-gray-600" : "text-gray-400"
				)}>티켓 정보를 불러오는 중...</p>
			</ThemeDiv>
		);
	}
	if (error) {
		console.error('TicketsTab error:', error);
	}
	if (safeTickets.length === 0) {
		return (
			<ThemeDiv className="p-8 text-center rounded" isChildren>
				<div className="mb-6">
					<div className="relative mx-auto w-24 h-24 mb-4">
						{/* 티켓 아이콘 배경 */}
						<div className={clsx(
							"absolute inset-0 rounded-full opacity-20",
							theme === "normal" ? "bg-green-100" : "bg-[var(--neon-green)]/20"
						)}></div>
						{/* 티켓 아이콘 */}
						<div className={clsx(
							"absolute inset-2 rounded-full flex items-center justify-center",
							theme === "normal" ? "bg-green-50" : "bg-[var(--neon-green)]/30"
						)}>
							<TicketIcon className="w-8 h-8 opacity-60" />
						</div>
					</div>
				</div>
				<h3 className="text-base md:text-xl font-bold mb-3">보유한 티켓이 없어요</h3>
				<p className="text-sm opacity-70 mb-6 leading-relaxed">
					예매가 승인되면 티켓이 생성 될거에요!
				</p>
			</ThemeDiv>
		);
	}

	// 그룹화: eventId + reservationId + transferred_at 유무 + 티켓 상태로 그룹 키 생성 (관리자 묶음과 같은 기준)
	const groupMap = new Map<string, TicketWithEventDto[]>();

	safeTickets.forEach(ticket => {
		// transferred_at이 있으면 양도받은 티켓, 없으면 일반 티켓. 상태가 다르면 다른 스택
		const groupKey = getUserTicketStackKey(ticket);

		if (!groupMap.has(groupKey)) {
			groupMap.set(groupKey, []);
		}
		groupMap.get(groupKey)!.push(ticket);
	});

	// 그룹을 상태별로 정렬 (Active 우선)
	const sortedGroups = Array.from(groupMap.entries()).sort(([, ticketsA], [, ticketsB]) => {
		// 각 그룹의 주요 상태 결정
		const getGroupStatus = (tickets: TicketWithEventDto[]) => {
			const statusCounts = tickets.reduce((acc, ticket) => {
				acc[ticket.status] = (acc[ticket.status] || 0) + 1;
				return acc;
			}, {} as Record<string, number>);

			// 우선순위: Active > CancelRequested > Used > Transferred > Cancelled
			if (statusCounts['active'] > 0) return 0;
			if (statusCounts['cancel_requested'] > 0) return 1;
			if (statusCounts['used'] > 0) return 2;
			if (statusCounts['transferred'] > 0) return 3;
			if (statusCounts['cancelled'] > 0) return 4;
			return 5;
		};

		return getGroupStatus(ticketsA) - getGroupStatus(ticketsB);
	});

	return (
		<div className="space-y-6">
			{/* 티켓 안내 */}
			<TicketsGuide />

			{/* 이벤트 + 예매별로 그룹화 */}
			{sortedGroups.map(([groupKey, groupTickets]) => {
				const firstTicket = groupTickets[0];

				// 안전성 검사
				if (!firstTicket || !firstTicket.event) {
					return null;
				}

				return (
					<TicketStack
						key={groupKey}
						eventId={firstTicket.eventId}
						eventName={firstTicket.event.eventName || '알 수 없는 공연'}
						tickets={groupTickets}
						latestCreatedAt={firstTicket.createdAt}
						eventInfo={firstTicket.event}
					/>
				);
			})}
		</div>
	);
};

export default TicketsTab; 