'use client';

import { useState } from 'react';
import ProtectedRoute from '@/components/ProtectedRoute';
import { StockAsalContent } from '@/app/stock/asal/page';
import { PecahBonContent } from '@/app/stock/pecah-bon/page';

type StockTab = 'asal' | 'pecah';

export default function StockPage() {
    const [activeTab, setActiveTab] = useState<StockTab>('asal');

    return (
        <ProtectedRoute>
            <div className="px-4 py-6 sm:px-6">
                <div className="mx-auto max-w-7xl">
                    <div className="mb-4">
                        <h1 className="text-xl font-semibold text-gray-900">Stock</h1>
                    </div>

                    <div className="border-b border-gray-200">
                        <div className="flex gap-6">
                            <button
                                type="button"
                                onClick={() => setActiveTab('asal')}
                                className={`pb-3 text-sm font-medium transition-colors ${
                                    activeTab === 'asal'
                                        ? 'border-b-2 border-brand-600 text-gray-900'
                                        : 'text-gray-600 hover:text-gray-900'
                                }`}
                            >
                                Stock Asal
                            </button>
                            <button
                                type="button"
                                onClick={() => setActiveTab('pecah')}
                                className={`pb-3 text-sm font-medium transition-colors ${
                                    activeTab === 'pecah'
                                        ? 'border-b-2 border-brand-600 text-gray-900'
                                        : 'text-gray-600 hover:text-gray-900'
                                }`}
                            >
                                Pecah Bon
                            </button>
                        </div>
                    </div>

                    <div>
                        {activeTab === 'asal' ? (
                            <StockAsalContent embedded />
                        ) : (
                            <PecahBonContent embedded />
                        )}
                    </div>
                </div>
            </div>
        </ProtectedRoute>
    );
}
