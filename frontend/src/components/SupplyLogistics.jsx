import { useState, useEffect, useCallback } from 'react';
import {
  RefreshCw,
  AlertCircle,
} from 'lucide-react';
import { apiGet } from '../lib/api';

function formatUnitTotals(unitMap, fallback = '0 units') {
  const entries = Object.entries(unitMap || {}).filter(([, qty]) => qty > 0);
  if (entries.length === 0) return fallback;
  return entries.map(([unit, qty]) => `${qty} ${unit}`).join(' & ');
}

export default function SupplyLogistics() {
  const [inventory, setInventory] = useState([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');

  const fetchLiveLogistics = useCallback(async (signal) => {
    setLoading(true);
    setLoadError('');
    try {
      const res = await apiGet('/inventory/', { signal });
      if (res.aborted) return;
      if (res.ok) {
        setInventory(Array.isArray(res.data) ? res.data : []);
      } else {
        setLoadError(res.error || 'Unable to load supply inventory.');
      }
    } finally {
      if (!signal?.aborted) setLoading(false);
    }
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    apiGet('/inventory/', { signal: controller.signal }).then((res) => {
      if (res.aborted) return;
      if (res.ok) {
        setInventory(Array.isArray(res.data) ? res.data : []);
        setLoadError('');
      } else {
        setLoadError(res.error || 'Unable to load supply inventory.');
      }
      setLoading(false);
    });
    return () => controller.abort();
  }, []);

  const lowStockAlertsCount = inventory.filter(
    (item) => (item.quantity ?? 0) <= (item.min_threshold ?? 10)
  ).length;

  const expiringSoonCount = inventory.filter((item) => {
    if (!item.expiration_date) return false;
    const expDate = new Date(item.expiration_date);
    if (Number.isNaN(expDate.getTime())) return false;
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    const gapDays = (expDate.getTime() - today.getTime()) / (1000 * 60 * 60 * 24);
    return gapDays >= 0 && gapDays <= 90;
  }).length;

  const foodBreakdown = inventory.reduce(
    (acc, item) => {
      const nameLower = (item.item_name || '').toLowerCase();
      const unitNormal = item.unit ? item.unit.toLowerCase().trim() : 'pcs';
      const qty = Number(item.quantity) || 0;

      if (item.category === 'Food' && (nameLower.includes('cat') || nameLower.includes('kitten'))) {
        acc.cat[unitNormal] = (acc.cat[unitNormal] || 0) + qty;
      } else if (item.category === 'Food' && (nameLower.includes('dog') || nameLower.includes('puppy'))) {
        acc.dog[unitNormal] = (acc.dog[unitNormal] || 0) + qty;
      }
      return acc;
    },
    { cat: {}, dog: {} }
  );

  const medicalUnits = inventory.reduce((acc, item) => {
    if (item.category === 'Medical') {
      const unitNormal = item.unit ? item.unit.toLowerCase().trim() : 'units';
      acc[unitNormal] = (acc[unitNormal] || 0) + (Number(item.quantity) || 0);
    }
    return acc;
  }, {});

  const suppliesUnits = inventory.reduce((acc, item) => {
    if (item.category === 'Supplies') {
      const unitNormal = item.unit ? item.unit.toLowerCase().trim() : 'pcs';
      acc[unitNormal] = (acc[unitNormal] || 0) + (Number(item.quantity) || 0);
    }
    return acc;
  }, {});

  const categoryMetrics = {
    'Cat Food': {
      skus: inventory.filter(
        (i) =>
          i.category === 'Food' &&
          ((i.item_name || '').toLowerCase().includes('cat') ||
            (i.item_name || '').toLowerCase().includes('kitten'))
      ).length,
      summary: formatUnitTotals(foodBreakdown.cat, '0 kg'),
    },
    'Dog Food': {
      skus: inventory.filter(
        (i) =>
          i.category === 'Food' &&
          ((i.item_name || '').toLowerCase().includes('dog') ||
            (i.item_name || '').toLowerCase().includes('puppy'))
      ).length,
      summary: formatUnitTotals(foodBreakdown.dog, '0 kg'),
    },
    Medical: {
      skus: inventory.filter((i) => i.category === 'Medical').length,
      summary: formatUnitTotals(medicalUnits, '0 units'),
    },
    Supplies: {
      skus: inventory.filter((i) => i.category === 'Supplies').length,
      summary: formatUnitTotals(suppliesUnits, '0 items'),
    },
  };

  const activeCategoryCount = Object.values(categoryMetrics).filter((c) => c.skus > 0).length;
  const totalCatalogSkus = Math.max(1, inventory.length);
  const maxChartScale = Math.max(...inventory.map((i) => Number(i.quantity) || 0), 100);

  if (loading) {
    return (
      <div className="w-full max-w-sm bg-white border border-slate-200 rounded-2xl p-14 text-center shadow-sm mx-auto flex flex-col items-center justify-center">
        <div className="w-8 h-8 border-4 border-slate-100 border-t-[#5C0612] rounded-full animate-spin mb-4" />
        <p className="text-xs text-slate-500 font-medium">Loading campus supply inventory...</p>
      </div>
    );
  }

  return (
    <div className="w-full bg-white dark:bg-[#16161B] border border-[#E5E1D8] dark:border-[#272730] rounded-xl p-4 sm:p-6 space-y-6 animate-fade-in text-zinc-700 dark:text-zinc-300">
      {/* Clean Header */}
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center border-b border-[#ECE8E1] dark:border-[#24242C] pb-4 gap-3">
        <div>
          <h2 className="text-lg sm:text-xl font-semibold tracking-tight text-zinc-900 dark:text-zinc-100">
            Campus Supplies &amp; Rations
          </h2>
          <p className="text-xs sm:text-sm text-zinc-500 mt-0.5 leading-relaxed">
            Current inventory balances, low-stock alerts, and food reserves supporting CIT-U campus animal care.
          </p>
        </div>

        <button
          type="button"
          onClick={() => fetchLiveLogistics()}
          className="inline-flex items-center gap-1.5 h-9 px-3.5 border border-[#E5E1D8] dark:border-[#2C2C36] text-xs font-medium text-zinc-700 dark:text-zinc-200 hover:bg-[#F1EFEA] dark:hover:bg-[#1E1E25] bg-white dark:bg-[#1B1B21] rounded-lg transition-colors shrink-0 whitespace-nowrap"
        >
          <RefreshCw className="w-3.5 h-3.5 text-zinc-500" strokeWidth={1.75} aria-hidden="true" />
          <span>Refresh Stock</span>
        </button>
      </div>

      {loadError && (
        <div className="p-3.5 bg-rose-50 border border-rose-200 rounded-xl flex items-center justify-between gap-3 text-xs text-rose-800">
          <div className="flex items-center gap-2 font-medium">
            <AlertCircle className="w-4 h-4 shrink-0" />
            <span>{loadError}</span>
          </div>
          <button
            type="button"
            onClick={() => fetchLiveLogistics()}
            className="px-3 py-1 bg-white border border-rose-200 rounded-lg font-semibold hover:bg-rose-100 shrink-0"
          >
            Retry
          </button>
        </div>
      )}

      {/* Architectural KPI Summary Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 divide-x divide-y lg:divide-y-0 divide-[#E5E1D8] dark:divide-[#272730] bg-[#FAF9F6] dark:bg-[#121216] border border-[#E5E1D8] dark:border-[#272730] rounded-xl overflow-hidden">
        <div className="p-4 text-left">
          <span className="text-xs text-zinc-500 dark:text-zinc-400 block">Total Items</span>
          <p className="text-2xl font-semibold text-zinc-900 dark:text-zinc-100 mt-1 tabular-nums">
            {inventory.length}
          </p>
        </div>

        <div className="p-4 text-left">
          <span className="text-xs text-zinc-500 dark:text-zinc-400 flex items-center gap-1.5">
            <span
              className={`w-1.5 h-1.5 rounded-full shrink-0 ${
                lowStockAlertsCount > 0 ? 'bg-rose-500' : 'bg-emerald-500'
              }`}
              aria-hidden="true"
            />
            Low Stock
          </span>
          <p
            className={`text-2xl font-semibold mt-1 tabular-nums ${
              lowStockAlertsCount > 0
                ? 'text-rose-600 dark:text-rose-400'
                : 'text-zinc-900 dark:text-zinc-100'
            }`}
          >
            {lowStockAlertsCount}
          </p>
        </div>

        <div className="p-4 text-left">
          <span className="text-xs text-zinc-500 dark:text-zinc-400 flex items-center gap-1.5">
            <span
              className={`w-1.5 h-1.5 rounded-full shrink-0 ${
                expiringSoonCount > 0 ? 'bg-amber-500' : 'bg-zinc-400 dark:bg-zinc-600'
              }`}
              aria-hidden="true"
            />
            Expiring (&le;90d)
          </span>
          <p
            className={`text-2xl font-semibold mt-1 tabular-nums ${
              expiringSoonCount > 0
                ? 'text-amber-600 dark:text-amber-400'
                : 'text-zinc-900 dark:text-zinc-100'
            }`}
          >
            {expiringSoonCount}
          </p>
        </div>

        <div className="p-4 text-left">
          <span className="text-xs text-zinc-500 dark:text-zinc-400 block">Categories</span>
          <p className="text-2xl font-semibold text-zinc-900 dark:text-zinc-100 mt-1 tabular-nums">
            {activeCategoryCount}
          </p>
        </div>
      </div>

      {/* Food Reserves */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <div className="bg-[#FAF9F6] dark:bg-[#121216] p-4 rounded-xl border border-[#E5E1D8] dark:border-[#272730] space-y-2.5">
          <div className="flex items-center justify-between">
            <span className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">Cat Food Reserves</span>
            <span className="text-xs text-zinc-500">In Stock</span>
          </div>
          <div className="flex flex-wrap gap-2 pt-0.5">
            {Object.keys(foodBreakdown.cat).length === 0 ? (
              <p className="text-zinc-500 text-xs">No active cat food stock logged.</p>
            ) : (
              Object.entries(foodBreakdown.cat).map(([unit, qty]) => (
                <div
                  key={unit}
                  className="bg-white dark:bg-[#16161B] border border-[#E5E1D8] dark:border-[#272730] rounded-lg px-3.5 py-2 text-zinc-900 dark:text-zinc-100 font-semibold text-sm tabular-nums"
                >
                  {qty} <span className="text-xs text-zinc-500 font-normal">{unit}</span>
                </div>
              ))
            )}
          </div>
        </div>

        <div className="bg-[#FAF9F6] dark:bg-[#121216] p-4 rounded-xl border border-[#E5E1D8] dark:border-[#272730] space-y-2.5">
          <div className="flex items-center justify-between">
            <span className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">Dog Food Reserves</span>
            <span className="text-xs text-zinc-500">In Stock</span>
          </div>
          <div className="flex flex-wrap gap-2 pt-0.5">
            {Object.keys(foodBreakdown.dog).length === 0 ? (
              <p className="text-zinc-500 text-xs">No active dog food stock logged.</p>
            ) : (
              Object.entries(foodBreakdown.dog).map(([unit, qty]) => (
                <div
                  key={unit}
                  className="bg-white dark:bg-[#16161B] border border-[#E5E1D8] dark:border-[#272730] rounded-lg px-3.5 py-2 text-zinc-900 dark:text-zinc-100 font-semibold text-sm tabular-nums"
                >
                  {qty} <span className="text-xs text-zinc-500 font-normal">{unit}</span>
                </div>
              ))
            )}
          </div>
        </div>
      </div>

      {/* Charts */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 pt-1">
        <div className="lg:col-span-7 border border-[#E5E1D8] dark:border-[#272730] rounded-xl p-5 bg-white dark:bg-[#16161B] flex flex-col justify-between">
          <div className="mb-4 border-b border-[#ECE8E1] dark:border-[#24242C] pb-3">
            <h3 className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">Stock Levels vs. Alert Limits</h3>
            <p className="text-xs text-zinc-500 mt-0.5">
              Current quantities compared with minimum restock thresholds.
            </p>
          </div>

          {inventory.length === 0 ? (
            <div className="text-center text-zinc-500 text-xs my-auto py-12">
              No inventory entries logged yet.
            </div>
          ) : (
            <div className="space-y-3 max-h-[290px] overflow-y-auto overscroll-contain pr-1">
              {inventory.map((item) => {
                const qty = Number(item.quantity) || 0;
                const threshold = Number(item.min_threshold ?? 10);
                const widthPct = Math.min(100, Math.max(4, (qty / maxChartScale) * 100));
                const isDeficit = qty <= threshold;

                return (
                  <div key={item.item_id} className="space-y-1">
                    <div className="flex items-center justify-between gap-2 text-xs">
                      <span className="font-medium text-zinc-800 dark:text-zinc-200 truncate" title={item.item_name}>
                        {item.item_name}
                      </span>
                      <div className="flex items-center gap-2 shrink-0 tabular-nums">
                        <span className={`font-semibold ${isDeficit ? 'text-rose-600 dark:text-rose-400' : 'text-zinc-900 dark:text-zinc-100'}`}>
                          {qty} {item.unit || 'units'}
                        </span>
                        <span className="text-[11px] text-zinc-500">Min {threshold}</span>
                      </div>
                    </div>
                    <div className="w-full bg-[#F1EFEA] dark:bg-[#24242C] h-1.5 rounded-full overflow-hidden">
                      <div
                        style={{ width: `${widthPct}%` }}
                        className={`h-full rounded-full transition-colors duration-500 ${
                          isDeficit ? 'bg-rose-500' : 'bg-[#6B0F1A] dark:bg-[#DFBE6F]'
                        }`}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        <div className="lg:col-span-5 border border-[#E5E1D8] dark:border-[#272730] rounded-xl p-5 bg-white dark:bg-[#16161B] flex flex-col justify-between">
          <div className="border-b border-[#ECE8E1] dark:border-[#24242C] pb-3">
            <h3 className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">Category Distribution</h3>
            <p className="text-xs text-zinc-500 mt-0.5">Active catalog share and unit totals.</p>
          </div>

          <div className="space-y-4 my-auto py-4">
            {[
              {
                name: 'Cat Food Rations',
                key: 'Cat Food',
                color: 'bg-[#6B0F1A] dark:bg-[#991B2E]',
                summary: categoryMetrics['Cat Food'].summary,
                skus: categoryMetrics['Cat Food'].skus,
              },
              {
                name: 'Dog Food Rations',
                key: 'Dog Food',
                color: 'bg-[#B48723] dark:bg-[#DFBE6F]',
                summary: categoryMetrics['Dog Food'].summary,
                skus: categoryMetrics['Dog Food'].skus,
              },
              {
                name: 'Medical & Clinical',
                key: 'Medical',
                color: 'bg-sky-600',
                summary: categoryMetrics.Medical.summary,
                skus: categoryMetrics.Medical.skus,
              },
              {
                name: 'General Supplies',
                key: 'Supplies',
                color: 'bg-zinc-600 dark:bg-zinc-400',
                summary: categoryMetrics.Supplies.summary,
                skus: categoryMetrics.Supplies.skus,
              },
            ].map((cat) => {
              const skuPercent = Math.min(100, (cat.skus / totalCatalogSkus) * 100);
              return (
                <div key={cat.key} className="space-y-1.5">
                  <div className="flex justify-between text-xs">
                    <span className="font-medium text-zinc-700 dark:text-zinc-300">
                      {cat.name} ({cat.skus})
                    </span>
                    <span className="font-semibold text-zinc-900 dark:text-zinc-100 tabular-nums">{cat.summary}</span>
                  </div>
                  <div className="w-full bg-[#F1EFEA] dark:bg-[#24242C] h-1.5 rounded-full overflow-hidden">
                    <div
                      style={{ width: `${skuPercent}%` }}
                      className={`h-full rounded-full transition-colors duration-500 ${cat.color}`}
                    />
                  </div>
                </div>
              );
            })}
          </div>

          <div className="border-t border-[#ECE8E1] dark:border-[#24242C] pt-3 text-xs text-zinc-500">
            Low-stock warnings update automatically from the campus clinic ledger.
          </div>
        </div>
      </div>

      {/* Complete Supply Catalog (Mobile Cards + Desktop Table) */}
      <div className="border border-[#E5E1D8] dark:border-[#272730] rounded-xl overflow-hidden">
        <div className="p-4 bg-[#FAF9F6] dark:bg-[#121216] border-b border-[#E5E1D8] dark:border-[#272730] flex justify-between items-center gap-2">
          <div>
            <h3 className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">Complete Supply Catalog</h3>
            <p className="text-xs text-zinc-500 mt-0.5">
              Current balances for food stock, medical supplies, and equipment.
            </p>
          </div>
          <span className="text-xs font-mono font-medium text-zinc-600 dark:text-zinc-300 bg-white dark:bg-[#1E1E25] border border-[#E5E1D8] dark:border-[#2C2C36] px-2.5 py-1 rounded-md shrink-0 tabular-nums">
            {inventory.length} items
          </span>
        </div>

        {inventory.length === 0 ? (
          <div className="text-center py-10 text-zinc-500 text-xs">No inventory records found.</div>
        ) : (
          <>
            {/* Mobile Cards */}
            <div className="md:hidden divide-y divide-[#ECE8E1] dark:divide-[#24242C]">
              {inventory.map((item) => {
                const isLow = (item.quantity ?? 0) <= (item.min_threshold ?? 10);
                return (
                  <div key={item.item_id} className="p-4 space-y-2">
                    <div className="flex items-start justify-between gap-2">
                      <span className="font-semibold text-zinc-900 dark:text-zinc-100 text-xs">{item.item_name}</span>
                      <span
                        className={`inline-flex items-center gap-1.5 text-xs font-medium shrink-0 ${
                          isLow
                            ? 'text-rose-600 dark:text-rose-400'
                            : 'text-zinc-700 dark:text-zinc-300'
                        }`}
                      >
                        <span
                          className={`w-1.5 h-1.5 rounded-full shrink-0 ${
                            isLow ? 'bg-rose-500' : 'bg-emerald-500'
                          }`}
                          aria-hidden="true"
                        />
                        {isLow ? 'Low Stock' : 'In Stock'}
                      </span>
                    </div>
                    <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-zinc-500">
                      <span className="font-medium text-zinc-600 dark:text-zinc-400">
                        {item.category}
                      </span>
                      <span className="font-semibold text-zinc-900 dark:text-zinc-100 tabular-nums">
                        {item.quantity} {item.unit || 'units'}{' '}
                        <span className="font-normal text-zinc-500">(Min {item.min_threshold})</span>
                      </span>
                    </div>
                    <div className="text-[11px] text-zinc-500 tabular-nums">
                      Exp:{' '}
                      {item.expiration_date
                        ? new Date(item.expiration_date).toLocaleDateString()
                        : 'Non-perishable'}
                    </div>
                  </div>
                );
              })}
            </div>

            {/* Desktop Table */}
            <div className="hidden md:block overflow-x-auto">
              <table className="w-full text-left text-xs text-zinc-600 dark:text-zinc-300">
                <thead className="bg-[#FAF9F6] dark:bg-[#121216] border-b border-[#E5E1D8] dark:border-[#272730] text-xs text-zinc-500 dark:text-zinc-400 font-medium">
                  <tr>
                    <th className="py-3 px-4 pl-5 font-medium">Item Name</th>
                    <th className="py-3 px-4 font-medium">Category</th>
                    <th className="py-3 px-4 font-medium">Stock Quantity</th>
                    <th className="py-3 px-4 font-medium">Min Threshold</th>
                    <th className="py-3 px-4 font-medium">Status</th>
                    <th className="py-3 px-4 pr-5 font-medium">Expiration Date</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#ECE8E1] dark:divide-[#24242C]">
                  {inventory.map((item) => {
                    const isLow = (item.quantity ?? 0) <= (item.min_threshold ?? 10);
                    return (
                      <tr key={item.item_id} className="hover:bg-[#FAF9F6] dark:hover:bg-[#1B1B22] transition-colors">
                        <td className="py-3.5 px-4 pl-5 font-medium text-zinc-900 dark:text-zinc-100">{item.item_name}</td>
                        <td className="py-3.5 px-4 text-zinc-600 dark:text-zinc-400 font-medium">
                          {item.category}
                        </td>
                        <td className="py-3.5 px-4 font-semibold text-zinc-900 dark:text-zinc-100 tabular-nums">
                          {item.quantity}{' '}
                          <span className="font-normal text-zinc-500 text-xs">
                            {item.unit || 'units'}
                          </span>
                        </td>
                        <td className="py-3.5 px-4 text-zinc-500 tabular-nums">
                          {item.min_threshold} {item.unit || 'units'}
                        </td>
                        <td className="py-3.5 px-4">
                          <span
                            className={`inline-flex items-center gap-2 text-xs font-medium ${
                              isLow
                                ? 'text-rose-600 dark:text-rose-400'
                                : 'text-zinc-700 dark:text-zinc-200'
                            }`}
                          >
                            <span
                              className={`w-1.5 h-1.5 rounded-full shrink-0 ${
                                isLow ? 'bg-rose-500' : 'bg-emerald-500'
                              }`}
                              aria-hidden="true"
                            />
                            <span>{isLow ? 'Low Stock' : 'In Stock'}</span>
                          </span>
                        </td>
                        <td className="py-3.5 px-4 pr-5 text-xs text-zinc-500 tabular-nums">
                          {item.expiration_date
                            ? new Date(item.expiration_date).toLocaleDateString()
                            : 'Non-perishable'}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </>
        )}
      </div>
    </div>
  );
}
