'use client';

import React, { useState } from 'react';
import { useRouter } from 'next/navigation';
import { useEvents, useCompleteEvent, useEventSeatInfo, useUpdateEvent } from '@/hooks/api/useEvents';
import { EventSeatInfo, getRemainingSeats, hasReopenedSeats, canOpenSpareSeats } from '@/util/seatAvailability';
import useDebounce from '@/hooks/useDebounce';
import { EventStatus, EventStatusKo, Events } from '@/types/model/events';
import { useAppSelector } from '@/redux/hooks';
import { RootState } from '@/redux/store';
import ThemeDiv from '@/components/base/ThemeDiv';
import Button from '@/components/base/Button';
import SearchBar from '@/components/search/SearchBar';

import DataTable from '@/components/base/DataTable';
import PaginationButtons from '@/components/pagination/PaginationButtons';
import Select from '@/components/base/Select';
import { StatusBadge } from '@/components/status/StatusBadge';
import { formatKst } from '@/util/kstDateTime';
import { useAlert } from '@/providers/AlertProvider';
import useToast from '@/hooks/useToast';
import { useAdminAuth } from '@/hooks/useAdminAuth';
import { getPermissionErrorMessage } from '@/util/permissionError';

const EventsClient = () => {
  const theme = useAppSelector((state: RootState) => state.theme.current);
  const { showAlert } = useAlert();
  const { showToast } = useToast();
  const router = useRouter();
  const { mutate: completeEventMutate } = useCompleteEvent();
  const { mutate: updateEventMutate, isPending: isOpeningSpareSeats } = useUpdateEvent();
  const { canManageEvents } = useAdminAuth();
  
  // 검색/필터 상태 타입 정의
  interface SearchParams {
    keyword: string;
    status: EventStatus | '';
    startDate: string;
    endDate: string;
  }
  
  // 검색/필터 상태
  const [searchParams, setSearchParams] = useState<SearchParams>({
    keyword: '',
    status: '',
    startDate: '',
    endDate: '',
  });

  // 페이지네이션 상태
  const [currentPage, setCurrentPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);
  const pageSizeOptions = [10, 20, 50];

  // 정렬 상태 타입 정의
  interface SortConfig {
    field: string;
    direction: 'asc' | 'desc';
  }
  
  // 정렬 상태
  const [sortConfig, setSortConfig] = useState<SortConfig>({
    field: 'eventDate',
    direction: 'desc',
  });

  // 디바운스
  const debouncedKeyword = useDebounce(searchParams.keyword, 300);
  const debouncedStartDate = useDebounce(searchParams.startDate, 300);
  const debouncedEndDate = useDebounce(searchParams.endDate, 300);

  // 공연 데이터 조회
  const { data: eventsResponse, isLoading, error, refetch } = useEvents({
    page: currentPage,
    size: pageSize,
    eventName: debouncedKeyword || undefined,
    status: searchParams.status || undefined,
    eventDateFrom: debouncedStartDate || undefined,
    eventDateTo: debouncedEndDate || undefined,
  });

  const events = React.useMemo(() => eventsResponse?.data || [], [eventsResponse?.data]);

  // 좌석 현황 (event_with_reservation_view에서 현재 페이지 공연만 따로 읽어 합침)
  const eventIds = React.useMemo(() => events.map(event => event.id), [events]);
  const { data: seatInfoList } = useEventSeatInfo(eventIds);
  const seatInfoById = React.useMemo(() => {
    const map = new Map<string, EventSeatInfo>();
    (seatInfoList ?? []).forEach(seat => map.set(seat.eventId, seat));
    return map;
  }, [seatInfoList]);

  const renderSeatStatus = (event: Events) => {
    const seat = seatInfoById.get(event.id);
    if (!seat) return <div className="text-sm">-</div>;
    const remaining = getRemainingSeats(seat);
    return (
      <div className="text-sm">
        <div className="font-medium whitespace-nowrap">{seat.reservedQuantity} / {seat.seatCapacity}</div>
        <div className="text-xs opacity-70 whitespace-nowrap">남은 {remaining}석</div>
        {hasReopenedSeats(event.status, remaining) && (
          <div className="text-xs font-semibold whitespace-nowrap">여유 {remaining}석</div>
        )}
      </div>
    );
  };

  const canOpenSpare = (event: Events) => {
    const seat = seatInfoById.get(event.id);
    return canOpenSpareSeats(event.status, seat ? getRemainingSeats(seat) : null, canManageEvents);
  };
  const totalCount = eventsResponse?.totalCount || 0;
  const totalPages = Math.ceil(totalCount / pageSize);

  // 검색 처리 (페이지 초기화)
  const handleSearch = (keyword: string) => {
    setSearchParams(prev => ({ ...prev, keyword }));
    setCurrentPage(1); // 검색 시 1페이지로 이동
  };

  // 상태 필터 처리 (페이지 초기화)
  const handleStatusFilter = (status: string) => {
    // EventStatus 타입인지 확인
    if (status === '' || Object.values(EventStatus).includes(status as EventStatus)) {
      setSearchParams(prev => ({ ...prev, status: status as EventStatus | '' }));
      setCurrentPage(1); // 필터 변경 시 1페이지로 이동
    }
  };

  // 날짜 필터 처리 (페이지 초기화)
  const handleStartDateFilter = (date: string) => {
    setSearchParams(prev => ({ ...prev, startDate: date }));
    setCurrentPage(1); // 날짜 변경 시 1페이지로 이동
  };

  const handleEndDateFilter = (date: string) => {
    setSearchParams(prev => ({ ...prev, endDate: date }));
    setCurrentPage(1); // 날짜 변경 시 1페이지로 이동
  };

  // 페이지 크기 변경
  const handlePageSizeChange = (newPageSize: number) => {
    setPageSize(newPageSize);
    setCurrentPage(1);
  };

  // 정렬 변경
  const handleSortChange = (field: string, direction: 'asc' | 'desc') => {
    setSortConfig({ field, direction });
    setCurrentPage(1);
  };

  // 페이지 변경
  const handlePageChange = (page: number) => {
    setCurrentPage(page);
  };

  // 공연 상세
  const handleEventClick = (event: Events) => {
    router.push(`/admin/events/${event.id}`);
  };

  // 공연 생성
  const handleCreateEvent = () => {
    router.push('/admin/events/create');
  };

  // 공연 완료 처리
  const handleEventCompletion = async (event: React.MouseEvent, eventData: Events) => {
    event.preventDefault();
    event.stopPropagation();
    
    const confirmed = await showAlert({
      title: '공연 종료 확인',
      message: `"${eventData.eventName}" 공연을 종료하시겠습니까?\n\n• 대기중인 예매가 모두 취소됩니다\n• 이 작업은 되돌릴 수 없습니다`,
      type: 'confirm'
    });
    
    if (confirmed) {
      completeEventMutate(eventData.id, {
        onSuccess: () => {
          showToast({
            message: `"${eventData.eventName}" 공연이 종료되었습니다.`,
            iconType: 'success',
            autoCloseTime: 3000,
          });
          refetch();
        },
        onError: (error) => {
          showToast({
            message: getPermissionErrorMessage(error) ?? `공연 종료 중 오류가 발생했습니다: ${error.message}`,
            iconType: 'error',
            autoCloseTime: 3000,
          });
        },
      });
    }
  };

  // 여유분 오픈: 매진 공연을 다시 오픈(ongoing)으로 변경 (상태만 수정)
  const handleOpenSpareSeats = async (e: React.MouseEvent, eventData: Events) => {
    e.preventDefault();
    e.stopPropagation();
    if (!canManageEvents) return;

    const confirmed = await showAlert({
      title: '여유분 오픈 확인',
      message: `"${eventData.eventName}" 공연을 다시 오픈하시겠습니까?\n\n• 공연 상태가 '오픈'으로 변경됩니다`,
      type: 'confirm'
    });

    if (confirmed) {
      updateEventMutate({ id: eventData.id, event: { status: EventStatus.Ongoing } }, {
        onSuccess: () => {
          showToast({
            message: `"${eventData.eventName}" 공연이 다시 오픈되었습니다.`,
            iconType: 'success',
            autoCloseTime: 3000,
          });
          refetch();
        },
        onError: (error) => {
          showToast({
            message: getPermissionErrorMessage(error) ?? `여유분 오픈 중 오류가 발생했습니다: ${error.message}`,
            iconType: 'error',
            autoCloseTime: 3000,
          });
        },
      });
    }
  };

  // API에서 이미 필터링된 결과를 사용하므로 클라이언트 필터링 제거

  // 테이블 컬럼 정의
  const columns = [
    {
      key: 'title',
      header: '공연명',
      render: (event: Events) => (
        <div className="text-sm">
          <div 
            className="font-medium truncate cursor-pointer"
            onClick={() => handleEventClick(event)}
          >
            {event.eventName}
          </div>
        </div>
      ),
      width: '18%',
      sortable: true,
    },
    {
      key: 'eventDate',
      header: '공연일',
      render: (event: Events) => (
        <div className="text-sm">
          <div className="font-medium">{formatKst(event.eventDate, 'YYYY-MM-DD')}</div>
          <div className="text-xs text-gray-500">{formatKst(event.eventDate, 'HH:mm')}</div>
        </div>
      ),
      width: '12%',
      sortable: true,
    },
    {
      key: 'ticketPrice',
      header: '티켓 가격',
      render: (event: Events) => (
        <div className="text-sm font-medium">
          {event.ticketPrice?.toLocaleString() || 0}원
        </div>
      ),
      width: '12%',
      sortable: true,
    },
    {
      key: 'location',
      header: '장소',
      render: (event: Events) => (
        <div className="text-sm truncate">{event.location || '장소 미정'}</div>
      ),
      width: '28%',
    },
    {
      key: 'createdAt',
      header: '생성일',
      render: (event: Events) => (
        <div className="text-sm">
          {formatKst(event.createdAt, 'YYYY-MM-DD')}
        </div>
      ),
      width: '12%',
      sortable: true,
    },
    {
      key: 'seats',
      header: '좌석',
      render: (event: Events) => renderSeatStatus(event),
      width: '10%',
    },
    {
      key: 'status',
      header: '상태',
      render: (event: Events) => (
        <StatusBadge
          status={event.status}
          theme={theme}
          variant="badge"
          size="sm"
          statusType="event"
        />
      ),
      width: '8%',
      sortable: true,
    },
    {
      key: 'actions',
      header: '액션',
      render: (event: Events) => (
        <div>
          {event.status === EventStatus.Ongoing && canManageEvents && (
            <Button
              theme="dark"
              onClick={(e) => handleEventCompletion(e, event)}
              className="bg-green-600 hover:bg-green-700 font-semibold"
              padding="px-2 py-1"
              fontSize='text-xs'
            >
              공연종료
            </Button>
          )}
          {canOpenSpare(event) && (
            <Button
              theme={theme}
              onClick={(e) => handleOpenSpareSeats(e, event)}
              disabled={isOpeningSpareSeats}
              padding="px-2 py-1"
              fontSize='text-xs'
              className="font-semibold whitespace-nowrap"
            >
              여유분 오픈
            </Button>
          )}
        </div>
      ),
      width: '10%',
    },
  ];

  // 모바일 카드 섹션 렌더 함수
  const mobileCardSections = (event: Events) => ({
    firstRow: (
      <>
        <div className="w-full flex justify-between items-center">
          <div className="font-semibold text-sm truncate">
            {event.eventName}
          </div>
                  <StatusBadge
          status={event.status}
          theme={theme}
          variant="badge"
          size="sm"
          statusType="event"
        />
        </div>
      </>
    ),
    secondRow: (
      <>
        <div className="w-full flex flex-col gap-1 text-sm">
          <div className="flex justify-between">
            <span>공연일</span>
            <span>{formatKst(event.eventDate, 'MM/DD HH:mm')}</span>
          </div>
          <div className="flex justify-between">
            <span>티켓 가격</span>
            <span>{event.ticketPrice?.toLocaleString() || 0}원</span>
          </div>
          <div className="flex justify-between">
            <span>장소</span>
            <span className="truncate">{event.location || '장소 미정'}</span>
          </div>
          <div className="flex justify-between">
            <span>좌석</span>
            <span className="text-right">{renderSeatStatus(event)}</span>
          </div>
        </div>
      </>
    ),
    actionButton: canOpenSpare(event) ? (
      <Button
        theme={theme}
        onClick={(e) => handleOpenSpareSeats(e, event)}
        disabled={isOpeningSpareSeats}
        padding="px-2 py-1"
        fontSize='text-xs'
        className="font-semibold whitespace-nowrap"
      >
        여유분 오픈
      </Button>
    ) : undefined,
  });

  // 로딩 상태는 DataTable의 오버레이로 처리 (전체 화면 스피너 제거)

  // 에러 상태도 DataTable 영역에서 처리 (전체 화면 에러 제거)

  return (
    <ThemeDiv className="flex flex-col min-h-full">
      {/* 상단 고정 영역 */}
      <div className="px-6 py-4 space-y-4 md:py-6 md:space-y-6 flex-shrink-0">
        <div className="flex justify-between items-center">
          <div className={`${theme === 'neon' ? 'text-green-400' : ''}`}>
            <h1 className="text-lg md:text-xl font-bold mb-2">공연 관리</h1>
          </div>
          {canManageEvents && (
            <Button
              theme={theme}
              onClick={handleCreateEvent}
              className="px-3 py-1"
            >
              공연 추가
            </Button>
          )}
        </div>

        {/* 검색 및 필터 */}
        <SearchBar
          label="공연 검색 및 필터"
          initialOpen={false}
          filters={{
            keyword: {
              value: searchParams.keyword,
              onChange: handleSearch,
              placeholder: "공연명으로 검색..."
            },
            status: {
              value: searchParams.status,
              onChange: handleStatusFilter,
              options: [
                { value: '', label: '전체' },
                { value: EventStatus.Pending, label: EventStatusKo[EventStatus.Pending] },
                { value: EventStatus.Ongoing, label: EventStatusKo[EventStatus.Ongoing] },
                { value: EventStatus.SoldOut, label: EventStatusKo[EventStatus.SoldOut] },
                { value: EventStatus.Completed, label: EventStatusKo[EventStatus.Completed] },
              ],
            },
            dateRange: {
              from: searchParams.startDate,
              to: searchParams.endDate,
              onChange: (from: string, to: string) => {
                handleStartDateFilter(from);
                handleEndDateFilter(to);
              }
            }
          }}
        />
      </div>

      {/* 테이블 상단 정보 영역 */}
      <div className="flex flex-col md:flex-row items-center justify-between px-6 py-2">
        {/* 총 개수 */}
        <div className="flex-1 md:flex-2/3 flex justify-start mb-2 md:mb-0">
          <span className="text-sm text-gray-400">
            총 {totalCount}건 중 {(currentPage - 1) * pageSize + 1} - {Math.min(currentPage * pageSize, totalCount)}건 표시
          </span>
        </div>

        {/* 페이지 크기 선택 */}
        <div className="flex items-center gap-4 flex-1 justify-end shrink-0">
          <div className="flex items-center gap-2">
            <span className="text-sm text-gray-400 md:w-[80%] whitespace-nowrap">페이지당 표시:</span>
            <Select
              theme={theme}
              value={pageSize.toString()}
              onChange={(value) => handlePageSizeChange(Number(value))}
              className="min-w-20"
              options={pageSizeOptions.map(size => ({
                value: size.toString(),
                label: `${size}건`
              }))}
              fontSize="text-xs md:text-sm"
            />
          </div>
        </div>
      </div>

      {/* 테이블 영역 */}
      <div className="px-6 pb-6 flex-1 flex flex-col min-h-fit md:min-h-0">
        {/* 공연 목록 테이블 */}
        <div className="flex-1 min-h-fit md:min-h-0">
          {error ? (
            <div className="flex flex-col items-center justify-center h-64 text-center">
              <p className="text-red-500 mb-4">공연 목록을 불러오는데 실패했습니다.</p>
              <button 
                onClick={() => refetch()} 
                className="px-4 py-2 bg-blue-500 text-white rounded hover:bg-blue-600 transition-colors"
              >
                다시 시도
              </button>
            </div>
          ) : (
            <DataTable
              data={events}
              columns={columns}
              theme={theme}
              isLoading={isLoading}
              emptyMessage="공연이 없습니다."
              loadingMessage="로딩 중..."
              className="h-full"
              mobileCardSections={mobileCardSections}
              sortConfig={sortConfig}
              onSortChange={handleSortChange}
              onRowClick={(event) => router.push(`/admin/events/${event.id}`)}
            />
          )}
        </div>

        {/* 페이지네이션 */}
        {totalCount > 0 && (
          <div className="mt-6">
            <PaginationButtons
              paginationInfo={{
                page: currentPage,
                totalPages,
                size: pageSize,
                hasPrev: currentPage > 1,
                hasNext: currentPage < totalPages
              }}
              onPageChange={handlePageChange}
              showFirstLast={false}
            />
          </div>
        )}
      </div>

    </ThemeDiv>
  );
};

export default EventsClient;