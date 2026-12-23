'use client'

import { EventWithCurrentStatus } from "@/types/dto/events";
import EventPosterWrapper from "@/app/events/[eventId]/components/EventPosterWrapper";
import { useEventMedia } from "@/hooks/api/useEventMedia";
import ThemeDiv from "@/components/base/ThemeDiv";
import Button from "@/components/base/Button";
import { useRouter } from "next/navigation";
import { formatKst } from '@/util/kstDateTime';

interface MainEventCardProps {
  event: EventWithCurrentStatus;
  theme: string;
  variant?: "large" | "small" | "hero";
}

const MainEventCard = ({ event, theme, variant = "large" }: MainEventCardProps) => {
  const { data: posterData, isLoading } = useEventMedia(event.eventId);
  const router = useRouter();

  const isLarge = variant === "large";
  const isHero = variant === "hero";
  const isSmall = variant === "small";

  // 포스터 컨테이너 크기
  const posterContainerSize = isHero
    ? "w-full max-w-xs md:max-w-sm aspect-[602/852]"
    : isLarge
      ? "w-36 h-52 md:w-56 md:h-80"
      : "w-32 h-40 md:w-36 md:h-44 relative";

  const titleSize = isHero
    ? "text-xl font-bold"
    : isLarge
      ? "text-base md:text-lg font-semibold"
      : "text-sm font-semibold";

  const dateSize = isHero
    ? "text-base"
    : isLarge
      ? "text-xs md:text-sm"
      : "text-xs";

  const handleDetailClick = () => {
    router.push(`/events/${event.eventId}`);
  };

  return (
    <ThemeDiv
      className={`p-2 flex flex-col items-center shadow-md rounded mb-2 transition-all duration-300 hover:scale-105 ${isHero ? "w-full" : isLarge ? "w-full cursor-pointer touch-manipulation" : "w-fit"}`}
      isChildren
      onClick={isLarge ? handleDetailClick : undefined}
    >
      <div className={`${posterContainerSize} relative flex justify-center overflow-hidden ${isSmall ? '' : 'py-2'}`}>
        <EventPosterWrapper
          eventName={event.eventName}
          posterData={posterData}
          theme={theme}
          isLoading={isLoading}
          priority={false}
          loading="lazy"
          variant={isSmall ? "small" : "hero"}
          smallText={isSmall}
          overlay={
            isSmall
              ? {
                title: event.eventName,
                subtitle: formatKst(event.eventDate, 'MM/DD HH:mm'),
                showOverlay: true,
              }
              : undefined
          }
        />
        {/* 매진 표시: 공연 목록 카드와 같은 기준(event.isSoldOut) */}
        {isLarge && event.isSoldOut && (
          // 컨테이너의 py-2 안쪽, 실제 포스터(EventPosterWrapper) 영역에만 덮음
          <div className="absolute inset-x-0 top-2 bottom-2 z-10 flex items-center justify-center bg-black/50 rounded">
            <span className="text-red-500 font-bold text-base md:text-xl tracking-wide">SOLD OUT</span>
          </div>
        )}
      </div>
      {/* hero일 때는 버튼과 함께 표시 large일 때만 텍스트 표시, small은 overlay */}
      {isHero ? (
        <>
          <div className={`${titleSize} mb-3 truncate w-full text-center text-gray-800 font-bold`}>
            {event.eventName}
          </div>
          <div className={`${dateSize} mb-6 text-center text-gray-600`}>
            {formatKst(event.eventDate, 'YYYY년 MM월 DD일 HH:mm')}
          </div>
          <div className="flex gap-3">
            <Button
              theme="dark"
              padding="px-4 py-2"
              className="text-base font-medium tracking-wide"
              onClick={handleDetailClick}
            >
              상세보기
            </Button>
          </div>
        </>
      ) : (
        isLarge && (
          <>
            <div className={`${titleSize} mt-1 mb-1 truncate w-full text-center text-gray-800`}>
              {event.eventName}
            </div>
            <div className={`${dateSize} text-center text-gray-600`}>
              {formatKst(event.eventDate, 'MM/DD HH:mm')}
            </div>
          </>
        )
      )}
    </ThemeDiv>
  );
};

export default MainEventCard; 