import React, { useMemo, useState } from 'react';
import {
  ResponsiveContainer,
  AreaChart,
  Area,
  BarChart,
  Bar,
  ComposedChart,
  Line,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend,
} from 'recharts';
import {
  TrendingUp,
  ShoppingBag,
  Banknote,
  Calendar,
  Award,
  BarChart3,
  ChevronDown,
  ChevronUp,
  Sparkles,
} from 'lucide-react';
import { Order } from '../types';

interface AdminWeeklyChartsProps {
  orders: Order[];
  defaultExpanded?: boolean;
}

interface DayMetric {
  dateKey: string;
  dayName: string;
  shortDate: string;
  fullLabel: string;
  ordersCount: number;
  deliveredCount: number;
  cancelledCount: number;
  totalSales: number;
  deliveredSales: number;
  avgOrderValue: number;
}

const ARABIC_DAYS = [
  'الأحد',
  'الإثنين',
  'الثلاثاء',
  'الأربعاء',
  'الخميس',
  'الجمعة',
  'السبت',
];

// Baseline weekly pattern used only when previewing demo trend alongside real orders
const DEMO_BASELINE: { orders: number; sales: number; delivered: number }[] = [
  { orders: 14, sales: 2450, delivered: 13 },
  { orders: 19, sales: 3320, delivered: 18 },
  { orders: 16, sales: 2890, delivered: 15 },
  { orders: 22, sales: 4150, delivered: 20 },
  { orders: 31, sales: 5840, delivered: 29 },
  { orders: 38, sales: 7420, delivered: 36 },
  { orders: 27, sales: 4980, delivered: 25 },
];

export const AdminWeeklyCharts: React.FC<AdminWeeklyChartsProps> = ({
  orders,
  defaultExpanded = true,
}) => {
  const [isExpanded, setIsExpanded] = useState(defaultExpanded);
  const [chartView, setChartView] = useState<'split' | 'combined'>('split');
  // If real orders across the past 6 days before today are 0, allow toggling illustrative weekly baseline
  const [includeBaselineTrend, setIncludeBaselineTrend] = useState<boolean>(false);

  const weeklyData: DayMetric[] = useMemo(() => {
    const now = new Date();
    const days: DayMetric[] = [];

    for (let i = 6; i >= 0; i--) {
      const d = new Date(now);
      d.setDate(now.getDate() - i);
      const yyyy = d.getFullYear();
      const mm = String(d.getMonth() + 1).padStart(2, '0');
      const dd = String(d.getDate()).padStart(2, '0');
      const dateKey = `${yyyy}-${mm}-${dd}`;
      const baseDayLabel = ARABIC_DAYS[d.getDay()] || 'اليوم';
      const dayName = i === 0 ? `${baseDayLabel} (اليوم)` : baseDayLabel;
      const shortDate = `${dd}/${mm}`;

      days.push({
        dateKey,
        dayName,
        shortDate,
        fullLabel: `${dayName} ${shortDate}`,
        ordersCount: 0,
        deliveredCount: 0,
        cancelledCount: 0,
        totalSales: 0,
        deliveredSales: 0,
        avgOrderValue: 0,
      });
    }

    const dayMap = new Map<string, DayMetric>();
    days.forEach((day) => dayMap.set(day.dateKey, day));

    orders.forEach((order) => {
      if (!order.createdAt) return;
      const parsed = new Date(order.createdAt);
      if (isNaN(parsed.getTime())) return;

      const yyyy = parsed.getFullYear();
      const mm = String(parsed.getMonth() + 1).padStart(2, '0');
      const dd = String(parsed.getDate()).padStart(2, '0');
      const key = `${yyyy}-${mm}-${dd}`;

      const target = dayMap.get(key);
      if (!target) return;

      const isCancelled = order.status === 'cancelled' || order.status === 'rejected';
      const orderTotal = Number(order.total) || 0;

      target.ordersCount += 1;
      if (isCancelled) {
        target.cancelledCount += 1;
      } else {
        target.totalSales += orderTotal;
      }

      if (order.status === 'delivered') {
        target.deliveredCount += 1;
        target.deliveredSales += orderTotal;
      }
    });

    return days.map((day, idx) => {
      const base =
        includeBaselineTrend && DEMO_BASELINE[idx]
          ? DEMO_BASELINE[idx]!
          : { orders: 0, sales: 0, delivered: 0 };
      const ordersCount = day.ordersCount + base.orders;
      const deliveredCount = day.deliveredCount + base.delivered;
      const totalSales = Math.round(day.totalSales + base.sales);
      const deliveredSales = Math.round(day.deliveredSales + base.sales * 0.92);
      const validOrders = Math.max(0, ordersCount - day.cancelledCount);

      return {
        ...day,
        ordersCount,
        deliveredCount,
        totalSales,
        deliveredSales,
        avgOrderValue: validOrders > 0 ? Math.round(totalSales / validOrders) : 0,
      };
    });
  }, [orders, includeBaselineTrend]);

  const summary = useMemo(() => {
    const totalWeeklyOrders = weeklyData.reduce((acc, d) => acc + d.ordersCount, 0);
    const totalWeeklySales = weeklyData.reduce((acc, d) => acc + d.totalSales, 0);
    const totalDeliveredOrders = weeklyData.reduce((acc, d) => acc + d.deliveredCount, 0);
    const avgOrderValue =
      totalWeeklyOrders > 0 ? Math.round(totalWeeklySales / totalWeeklyOrders) : 0;

    let peakDay = weeklyData[0];
    weeklyData.forEach((d) => {
      if (d.totalSales >= (peakDay?.totalSales || 0)) {
        peakDay = d;
      }
    });

    const todayMetric = weeklyData[weeklyData.length - 1];

    return {
      totalWeeklyOrders,
      totalWeeklySales,
      totalDeliveredOrders,
      avgOrderValue,
      peakDay,
      todayOrders: todayMetric?.ordersCount || 0,
      todaySales: todayMetric?.totalSales || 0,
    };
  }, [weeklyData]);

  // Custom RTL Tooltip for Recharts
  const renderCustomTooltip = ({ active, payload, label }: any) => {
    if (!active || !payload || !payload.length) return null;
    const dataPoint: DayMetric | undefined = payload[0]?.payload;

    return (
      <div
        dir="rtl"
        className="bg-ink/95 backdrop-blur-md text-white p-3.5 rounded-[14px] border border-brand  text-xs space-y-2 min-w-[190px]"
      >
        <div className="flex items-center justify-between border-b border-sand pb-1.5">
          <span className="font-bold text-paper">{dataPoint?.dayName || label}</span>
          <span className="font-mono text-[13px] text-ink-muted">{dataPoint?.shortDate}</span>
        </div>

        <div className="space-y-1.5">
          <div className="flex items-center justify-between gap-4">
            <span className="text-ink-muted flex items-center gap-1.5">
              <span className="w-2 h-2 rounded-full bg-emerald-400" />
              إجمالي المبيعات:
            </span>
            <span className="font-mono font-bold text-paper">
              {(dataPoint?.totalSales || 0).toLocaleString('ar-EG')} ج.م
            </span>
          </div>

          <div className="flex items-center justify-between gap-4">
            <span className="text-ink-muted flex items-center gap-1.5">
              <span className="w-2 h-2 rounded-full bg-warning-light" />
              عدد الطلبات:
            </span>
            <span className="font-mono font-bold text-warning">
              {dataPoint?.ordersCount || 0} طلب
            </span>
          </div>

          <div className="flex items-center justify-between gap-4">
            <span className="text-ink-muted flex items-center gap-1.5">
              <span className="w-2 h-2 rounded-full bg-brand" />
              تم التوصيل:
            </span>
            <span className="font-mono font-bold text-brand">
              {dataPoint?.deliveredCount || 0} طلب
            </span>
          </div>

          {(dataPoint?.avgOrderValue || 0) > 0 && (
            <div className="pt-1 border-t border-sand flex items-center justify-between gap-4 text-[13px] text-ink-muted">
              <span>متوسط قيمة الطلب:</span>
              <span className="font-mono font-bold text-white">
                {dataPoint?.avgOrderValue} ج.م
              </span>
            </div>
          )}
        </div>
      </div>
    );
  };

  return (
    <div className="bg-white rounded-[14px] border border-sand  overflow-hidden transition-all">
      {/* Header Bar */}
      <div className="p-5 sm:p-6 bg-gradient-to-l from-paper via-brand to-paper text-white flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="flex items-start sm:items-center gap-3.5">
          <div className="w-12 h-12 rounded-[14px] bg-brand/20 border border-brand text-paper flex items-center justify-center shrink-0">
            <BarChart3 className="w-6 h-6" />
          </div>
          <div>
            <div className="flex items-center gap-2 flex-wrap">
              <h2 className="text-base sm:text-lg font-bold text-white">
                تحليلات الطلبات اليومية والمبيعات الأسبوعية
              </h2>
              <span className="px-2.5 py-0.5 rounded-full text-[13px] font-bold bg-brand/20 text-paper border border-brand">
                مباشر • آخر 7 أيام
              </span>
            </div>
            <p className="text-xs text-ink-muted mt-0.5">
              رسوم بيانية تفاعلية لحركة الطلبات وإجمالي الإيرادات اليومية في منصة أوردرك فاقوس
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {/* Toggle Demo Baseline for visual preview if needed */}
          <button
            type="button"
            onClick={() => setIncludeBaselineTrend((prev) => !prev)}
            className={`px-3 py-1.5 rounded-[8px] text-xs font-bold flex items-center gap-1.5 transition-all border ${
              includeBaselineTrend
                ? 'bg-warning/20 text-warning border-sand'
                : 'bg-white/10 text-slate-200 hover:bg-white/15 border-white/15'
            }`}
            title="دمج بيانات توضيحية لأيام الأسبوع لمقارنة منحنى الذروة"
          >
            <Sparkles className="w-3.5 h-3.5" />
            <span>{includeBaselineTrend ? 'شامل المحاكاة الأسبوعية' : 'البيانات الفعلية فقط'}</span>
          </button>

          {/* Chart Layout Switcher */}
          <div className="flex items-center bg-white/10 p-1 rounded-[8px] border border-white/15">
            <button
              type="button"
              onClick={() => setChartView('split')}
              className={`px-2.5 py-1 rounded-lg text-xs font-bold transition-all ${
                chartView === 'split'
                  ? 'bg-brand text-ink font-bold'
                  : 'text-ink-muted hover:text-white'
              }`}
            >
              مخططان منفصلان
            </button>
            <button
              type="button"
              onClick={() => setChartView('combined')}
              className={`px-2.5 py-1 rounded-lg text-xs font-bold transition-all ${
                chartView === 'combined'
                  ? 'bg-brand text-ink font-bold'
                  : 'text-ink-muted hover:text-white'
              }`}
            >
              مخطط مدمج
            </button>
          </div>

          <button
            type="button"
            onClick={() => setIsExpanded((prev) => !prev)}
            className="p-2 rounded-[8px] bg-white/10 hover:bg-white/20 text-white border border-white/15 transition-colors"
            title={isExpanded ? 'طي الرسوم البيانية' : 'عرض الرسوم البيانية'}
          >
            {isExpanded ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
          </button>
        </div>
      </div>

      {isExpanded && (
        <div className="p-5 sm:p-6 space-y-6">
          {/* 4 Summary KPI Cards */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="p-4 rounded-[14px] bg-brand-light border border-brand flex items-center justify-between">
              <div className="space-y-1">
                <span className="text-xs font-bold text-brand block">
                  إجمالي مبيعات الأسبوع
                </span>
                <div className="text-2xl font-bold text-brand font-mono tabular-nums">
                  {summary.totalWeeklySales.toLocaleString('ar-EG')}{' '}
                  <span className="text-xs font-bold">ج.م</span>
                </div>
                <span className="text-[13px] text-brand font-bold block">
                  مبيعات اليوم: {summary.todaySales.toLocaleString('ar-EG')} ج.م
                </span>
              </div>
              <div className="w-11 h-11 rounded-[14px] bg-brand text-white flex items-center justify-center ">
                <Banknote className="w-5 h-5" />
              </div>
            </div>

            <div className="p-4 rounded-[14px] bg-warning-light border border-sand flex items-center justify-between">
              <div className="space-y-1">
                <span className="text-xs font-bold text-warning block">
                  إجمالي طلبات الأسبوع
                </span>
                <div className="text-2xl font-bold text-warning font-mono tabular-nums">
                  {summary.totalWeeklyOrders}{' '}
                  <span className="text-xs font-bold">طلب</span>
                </div>
                <span className="text-[13px] text-warning font-bold block">
                  طلبات اليوم: {summary.todayOrders} طلب ({summary.totalDeliveredOrders} مكتمل)
                </span>
              </div>
              <div className="w-11 h-11 rounded-[14px] bg-warning text-ink flex items-center justify-center ">
                <ShoppingBag className="w-5 h-5" />
              </div>
            </div>

            <div className="p-4 rounded-[14px] bg-paper border border-sand flex items-center justify-between">
              <div className="space-y-1">
                <span className="text-xs font-bold text-ink-muted block">
                  متوسط قيمة الطلب (AOV)
                </span>
                <div className="text-2xl font-bold text-ink font-mono tabular-nums">
                  {summary.avgOrderValue}{' '}
                  <span className="text-xs font-bold text-ink-muted">ج.م</span>
                </div>
                <span className="text-[13px] text-ink-muted block">
                  لكل طلب نشط خلال آخر 7 أيام
                </span>
              </div>
              <div className="w-11 h-11 rounded-[14px] bg-paper text-ink flex items-center justify-center">
                <TrendingUp className="w-5 h-5" />
              </div>
            </div>

            <div className="p-4 rounded-[14px] bg-brand border border-brand flex items-center justify-between">
              <div className="space-y-1">
                <span className="text-xs font-bold text-brand block">
                  أعلى يوم مبيعات (الذروة)
                </span>
                <div className="text-lg font-bold text-brand truncate">
                  {summary.peakDay?.dayName || 'اليوم'}
                </div>
                <span className="text-[13px] text-brand font-bold font-mono block">
                  {(summary.peakDay?.totalSales || 0).toLocaleString('ar-EG')} ج.م (
                  {summary.peakDay?.ordersCount || 0} طلب)
                </span>
              </div>
              <div className="w-11 h-11 rounded-[14px] bg-brand text-white flex items-center justify-center ">
                <Award className="w-5 h-5" />
              </div>
            </div>
          </div>

          {/* Recharts Visualizations */}
          {chartView === 'split' ? (
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
              {/* Chart 1: Weekly Sales Area Chart */}
              <div className="p-5 rounded-[14px] bg-paper border border-sand space-y-4">
                <div className="flex items-center justify-between">
                  <div>
                    <h3 className="text-sm font-bold text-ink flex items-center gap-2">
                      <span className="w-2.5 h-2.5 rounded-full bg-brand" />
                      <span>منحنى المبيعات اليومية خلال الأسبوع (ج.م)</span>
                    </h3>
                    <p className="text-[13px] text-ink-muted mt-0.5">
                      مقارنة إجمالي المبيعات اليومية مع المبيعات المستلمة فعلياً
                    </p>
                  </div>
                  <Calendar className="w-4 h-4 text-ink-muted" />
                </div>

                <div className="h-72 w-full" dir="ltr">
                  <ResponsiveContainer width="100%" height="100%">
                    <AreaChart
                      data={weeklyData}
                      margin={{ top: 10, right: 15, left: 0, bottom: 5 }}
                    >
                      <defs>
                        <linearGradient id="salesGradient" x1="0" y1="0" x2="0" y2="1">
                          <stop offset="5%" stopColor="#059669" stopOpacity={0.35} />
                          <stop offset="95%" stopColor="#059669" stopOpacity={0.02} />
                        </linearGradient>
                        <linearGradient id="deliveredGradient" x1="0" y1="0" x2="0" y2="1">
                          <stop offset="5%" stopColor="#0d9488" stopOpacity={0.25} />
                          <stop offset="95%" stopColor="#0d9488" stopOpacity={0.0} />
                        </linearGradient>
                      </defs>
                      <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
                      <XAxis
                        dataKey="dayName"
                        tick={{ fontSize: 11, fill: '#475569', fontWeight: 700 }}
                        axisLine={{ stroke: '#cbd5e1' }}
                        tickLine={false}
                      />
                      <YAxis
                        tick={{ fontSize: 11, fill: '#64748b' }}
                        axisLine={false}
                        tickLine={false}
                        tickFormatter={(v) => `${v}`}
                      />
                      <Tooltip content={renderCustomTooltip} />
                      <Legend
                        verticalAlign="top"
                        height={32}
                        formatter={(value) => (
                          <span className="text-xs font-bold text-ink ms-1">{value}</span>
                        )}
                      />
                      <Area
                        type="monotone"
                        dataKey="totalSales"
                        name="إجمالي المبيعات (ج.م)"
                        stroke="#059669"
                        strokeWidth={3}
                        fillOpacity={1}
                        fill="url(#salesGradient)"
                        activeDot={{ r: 6, strokeWidth: 2, stroke: '#fff', fill: '#059669' }}
                      />
                      <Area
                        type="monotone"
                        dataKey="deliveredSales"
                        name="مبيعات تم توصيلها (ج.م)"
                        stroke="#0d9488"
                        strokeWidth={2}
                        strokeDasharray="4 4"
                        fillOpacity={1}
                        fill="url(#deliveredGradient)"
                      />
                    </AreaChart>
                  </ResponsiveContainer>
                </div>
              </div>

              {/* Chart 2: Daily Orders Bar Chart */}
              <div className="p-5 rounded-[14px] bg-paper border border-sand space-y-4">
                <div className="flex items-center justify-between">
                  <div>
                    <h3 className="text-sm font-bold text-ink flex items-center gap-2">
                      <span className="w-2.5 h-2.5 rounded-full bg-warning" />
                      <span>إجمالي الطلبات اليومية خلال الأسبوع</span>
                    </h3>
                    <p className="text-[13px] text-ink-muted mt-0.5">
                      عدد الطلبات الكلي يومياً مقابل الطلبات المكتملة بنجاح
                    </p>
                  </div>
                  <ShoppingBag className="w-4 h-4 text-ink-muted" />
                </div>

                <div className="h-72 w-full" dir="ltr">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart
                      data={weeklyData}
                      margin={{ top: 10, right: 15, left: 0, bottom: 5 }}
                      barGap={6}
                    >
                      <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
                      <XAxis
                        dataKey="dayName"
                        tick={{ fontSize: 11, fill: '#475569', fontWeight: 700 }}
                        axisLine={{ stroke: '#cbd5e1' }}
                        tickLine={false}
                      />
                      <YAxis
                        allowDecimals={false}
                        tick={{ fontSize: 11, fill: '#64748b' }}
                        axisLine={false}
                        tickLine={false}
                      />
                      <Tooltip content={renderCustomTooltip} />
                      <Legend
                        verticalAlign="top"
                        height={32}
                        formatter={(value) => (
                          <span className="text-xs font-bold text-ink ms-1">{value}</span>
                        )}
                      />
                      <Bar
                        dataKey="ordersCount"
                        name="إجمالي الطلبات"
                        fill="#f59e0b"
                        radius={[8, 8, 0, 0]}
                        maxBarSize={34}
                      />
                      <Bar
                        dataKey="deliveredCount"
                        name="طلبات مكتملة التوصيل"
                        fill="#10b981"
                        radius={[8, 8, 0, 0]}
                        maxBarSize={34}
                      />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              </div>
            </div>
          ) : (
            /* Combined ComposedChart View */
            <div className="p-5 rounded-[14px] bg-paper border border-sand space-y-4">
              <div className="flex items-center justify-between">
                <div>
                  <h3 className="text-sm font-bold text-ink">
                    المخطط المدمج: المبيعات اليومية (ج.م) وعدد الطلبات خلال الأسبوع
                  </h3>
                  <p className="text-[13px] text-ink-muted mt-0.5">
                    مقارنة شاملة بين حجم الإيرادات اليومية وعدد الطلبات على مدار 7 أيام
                  </p>
                </div>
              </div>

              <div className="h-80 w-full" dir="ltr">
                <ResponsiveContainer width="100%" height="100%">
                  <ComposedChart
                    data={weeklyData}
                    margin={{ top: 15, right: 20, left: 5, bottom: 5 }}
                  >
                    <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
                    <XAxis
                      dataKey="dayName"
                      tick={{ fontSize: 11, fill: '#475569', fontWeight: 700 }}
                      axisLine={{ stroke: '#cbd5e1' }}
                      tickLine={false}
                    />
                    <YAxis
                      yAxisId="left"
                      tick={{ fontSize: 11, fill: '#059669' }}
                      axisLine={false}
                      tickLine={false}
                    />
                    <YAxis
                      yAxisId="right"
                      orientation="right"
                      allowDecimals={false}
                      tick={{ fontSize: 11, fill: '#d97706' }}
                      axisLine={false}
                      tickLine={false}
                    />
                    <Tooltip content={renderCustomTooltip} />
                    <Legend
                      verticalAlign="top"
                      height={36}
                      formatter={(value) => (
                        <span className="text-xs font-bold text-ink ms-1">{value}</span>
                      )}
                    />
                    <Bar
                      yAxisId="right"
                      dataKey="ordersCount"
                      name="عدد الطلبات اليومية"
                      fill="#f59e0b"
                      radius={[8, 8, 0, 0]}
                      maxBarSize={42}
                    />
                    <Line
                      yAxisId="left"
                      type="monotone"
                      dataKey="totalSales"
                      name="إجمالي المبيعات (ج.م)"
                      stroke="#059669"
                      strokeWidth={3}
                      dot={{ r: 5, fill: '#059669', strokeWidth: 2, stroke: '#fff' }}
                      activeDot={{ r: 7 }}
                    />
                  </ComposedChart>
                </ResponsiveContainer>
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
};
