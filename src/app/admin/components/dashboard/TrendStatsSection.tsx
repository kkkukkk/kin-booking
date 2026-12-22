'use client';

import React from 'react';
import ThemeDiv from '@/components/base/ThemeDiv';
import { DashboardStats } from '@/types/dto/admin';

interface TrendStatsSectionProps {
  dashboardStats: DashboardStats;
  theme: string;
  getLightTextColor: () => string;
  getLighterTextColor: () => string;
}

const TrendStatsSection = ({ 
  dashboardStats, 
  theme, 
  getLightTextColor,
  getLighterTextColor
}: TrendStatsSectionProps) => {
  const compareLabels = ['어제 대비', '지난주 대비', '지난달 대비'];

  return (
    <div className="space-y-4">
      <h2 className={`text-lg font-semibold`}>
        기간별 현황
      </h2>
      
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        {dashboardStats.trends?.map((trend, index) => (
          <ThemeDiv key={index} className="p-4 rounded-lg" isChildren>
            <div className="text-center mb-4">
              <div className={`text-base font-semibold mb-1 ${theme === 'dark' ? 'text-gray-300' : theme === 'neon' ? 'text-gray-200' : 'text-gray-700'}`}>
                {trend.period}
              </div>
            </div>
            
            {/* 수익과 예매를 하나의 격자에 행 단위로 배치 */}
            <div className="grid grid-cols-2 gap-x-4 gap-y-3">
              {/* 1행: 수익 | 예매 */}
              <div className="text-center">
                <div className={`text-sm font-medium mb-1 ${getLightTextColor()}`}>수익</div>
                <div className="text-base font-bold text-blue-600 break-words">
                  +{trend.payment.toLocaleString()}원
                </div>
              </div>
              <div className="text-center">
                <div className={`text-sm font-medium mb-1 ${getLightTextColor()}`}>예매</div>
                <div className="text-base font-bold text-green-600 break-words">
                  +{trend.reservations}매
                </div>
              </div>

              {/* 2행: 환불 | 취소 */}
              <div className="text-center">
                <div className={`text-sm font-medium mb-1 ${getLightTextColor()}`}>환불</div>
                <div className="text-base font-bold text-red-600 break-words">
                  -{trend.refund.toLocaleString()}원
                </div>
              </div>
              <div className="text-center">
                <div className={`text-sm font-medium mb-1 ${getLightTextColor()}`}>취소</div>
                <div className="text-base font-bold text-orange-600 break-words">
                  -{trend.cancellations}매
                </div>
              </div>

              {/* 3행: 총수익 | (빈 칸) */}
              <div className="text-center">
                <div className={`text-sm font-medium mb-1 ${getLightTextColor()}`}>총수익</div>
                <div className={`text-base font-bold break-words ${trend.netRevenue >= 0 ? 'text-green-600' : 'text-red-600'}`}>
                  {trend.netRevenue >= 0 ? '+' : ''}{trend.netRevenue.toLocaleString()}원
                </div>
              </div>
              <div aria-hidden="true"></div>

              {/* 구분선 */}
              <div className="col-span-2 border-t border-gray-200"></div>

              {/* 4행: 비교 기준 증감률 | 순예매 */}
              <div className="text-center pt-2">
                {trend.changeRate === null ? (
                  <div className={`text-sm font-medium ${getLightTextColor()}`} aria-label="비교할 수 없음">
                    -
                  </div>
                ) : (
                  <div className={`text-sm font-medium ${
                    trend.changeRate > 0 ? 'text-green-600' :
                    trend.changeRate < 0 ? 'text-red-600' : getLightTextColor()
                  }`}>
                    {trend.changeRate > 0 ? '+' : ''}{trend.changeRate}%
                  </div>
                )}
                <div className={`text-xs leading-tight ${getLighterTextColor()}`}>{compareLabels[index] ?? '이전 기간 대비'}</div>
              </div>
              <div className="text-center pt-2">
                <div className={`text-sm font-medium ${
                  trend.netReservations > 0 ? 'text-green-600' :
                  trend.netReservations < 0 ? 'text-red-600' : getLightTextColor()
                }`}>
                  {trend.netReservations > 0 ? '+' : ''}{trend.netReservations}매
                </div>
                <div className={`text-xs leading-tight ${getLighterTextColor()}`}>순예매</div>
              </div>
            </div>
          </ThemeDiv>
        ))}
      </div>
    </div>
  );
};

export const TrendStatsSectionSkeleton = ({
  getSkeletonBgColor, 
  getSkeletonTextColor, 
  getMediumTextColor 
}: {
  theme: string;
  getSkeletonBgColor: () => string;
  getSkeletonTextColor: () => string;
  getMediumTextColor: () => string;
}) => {
  return (
    <div className="space-y-4">
      <h2 className={`text-lg font-semibold ${getMediumTextColor()}`}>
        기간별 현황
      </h2>
      
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        {[...Array(3)].map((_, index) => (
          <ThemeDiv key={index} className="p-4 rounded-lg" isChildren>
            <div className="text-center mb-4">
              <div className={`h-5 rounded w-24 mx-auto mb-1 animate-pulse ${getSkeletonBgColor()}`}></div>
            </div>
            
<div className="grid grid-cols-2 gap-x-4 gap-y-3">
                <div className="text-center">
                  <div className={`h-3 rounded w-12 mx-auto mb-1 animate-pulse ${getSkeletonBgColor()}`}></div>
                  <div className={`h-4 rounded w-16 mx-auto animate-pulse ${getSkeletonBgColor()}`}></div>
                </div>
                <div className="text-center">
                  <div className={`h-3 rounded w-12 mx-auto mb-1 animate-pulse ${getSkeletonBgColor()}`}></div>
                  <div className={`h-4 rounded w-16 mx-auto animate-pulse ${getSkeletonBgColor()}`}></div>
                </div>
                <div className="text-center">
                  <div className={`h-3 rounded w-12 mx-auto mb-1 animate-pulse ${getSkeletonBgColor()}`}></div>
                  <div className={`h-4 rounded w-16 mx-auto animate-pulse ${getSkeletonBgColor()}`}></div>
                </div>
                <div className="text-center">
                  <div className={`h-3 rounded w-12 mx-auto mb-1 animate-pulse ${getSkeletonBgColor()}`}></div>
                  <div className={`h-4 rounded w-16 mx-auto animate-pulse ${getSkeletonBgColor()}`}></div>
                </div>
                <div className="text-center">
                  <div className={`h-3 rounded w-12 mx-auto mb-1 animate-pulse ${getSkeletonBgColor()}`}></div>
                  <div className={`h-4 rounded w-16 mx-auto animate-pulse ${getSkeletonBgColor()}`}></div>
                </div>
                <div aria-hidden="true"></div>
                <div className="col-span-2 border-t border-gray-200"></div>
                <div className="text-center pt-2">
                  <div className={`h-4 rounded w-16 mx-auto mb-1 animate-pulse ${getSkeletonBgColor()}`}></div>
                  <div className={`h-3 rounded w-20 mx-auto animate-pulse ${getSkeletonBgColor()}`}></div>
                </div>
                <div className="text-center pt-2">
                  <div className={`h-4 rounded w-16 mx-auto mb-1 animate-pulse ${getSkeletonBgColor()}`}></div>
                  <div className={`h-3 rounded w-20 mx-auto animate-pulse ${getSkeletonBgColor()}`}></div>
                </div>
              </div>
          </ThemeDiv>
        ))}
      </div>
    </div>
  );
};

export default TrendStatsSection;
