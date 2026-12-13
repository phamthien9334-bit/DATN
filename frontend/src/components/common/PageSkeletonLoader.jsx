import React from 'react';
import { FaDna } from 'react-icons/fa';

export default function PageSkeletonLoader() {
  return (
    <div className="min-h-screen w-full flex flex-col items-center justify-center bg-gradient-to-br from-green-50/50 via-white to-green-50/30 pt-20 pb-20 px-6">
      <div className="relative flex items-center justify-center mb-8">
        <div className="w-20 h-20 border-4 border-primary/20 border-t-primary rounded-full animate-spin"></div>
        <FaDna className="absolute text-primary text-2xl animate-pulse" />
      </div>
      
      <div className="w-full max-w-4xl space-y-6 animate-pulse">
        {/* Header Skeleton */}
        <div className="flex flex-col items-center gap-3">
          <div className="h-10 bg-gray-200 rounded-2xl w-2/3 max-w-md"></div>
          <div className="h-4 bg-gray-150 rounded-xl w-1/2 max-w-sm"></div>
        </div>

        {/* Search / Filter Bar Skeleton */}
        <div className="h-16 bg-white rounded-3xl border border-gray-100 shadow-sm w-full max-w-2xl mx-auto p-3 flex items-center gap-4">
          <div className="w-10 h-10 bg-gray-200 rounded-full"></div>
          <div className="h-5 bg-gray-200 rounded-xl flex-1"></div>
          <div className="h-10 bg-primary/20 rounded-2xl w-24"></div>
        </div>

        {/* Cards Grid Skeleton */}
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6 pt-6">
          {[...Array(6)].map((_, i) => (
            <div key={i} className="bg-white rounded-3xl p-6 border border-gray-100 shadow-sm space-y-4">
              <div className="h-40 bg-gray-150 rounded-2xl w-full"></div>
              <div className="h-6 bg-gray-200 rounded-xl w-3/4"></div>
              <div className="space-y-2">
                <div className="h-3 bg-gray-150 rounded-lg w-full"></div>
                <div className="h-3 bg-gray-150 rounded-lg w-5/6"></div>
              </div>
              <div className="h-10 bg-gray-100 rounded-xl w-full"></div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
