import { useEffect, useMemo, useRef, useState } from 'react';
import { Card, Col, Empty, Row, Segmented, Statistic, Typography } from 'antd';
import * as echarts from 'echarts/core';
import { BarChart, LineChart } from 'echarts/charts';
import { GridComponent, LegendComponent, TooltipComponent } from 'echarts/components';
import { CanvasRenderer } from 'echarts/renderers';
import type { DashboardOverview } from '../../api/dashboard';

echarts.use([LineChart, BarChart, GridComponent, TooltipComponent, LegendComponent, CanvasRenderer]);

type RangeKey = 'all' | '90d' | '30d' | '7d';

interface RevenueCumulativeCardProps {
  commerce: DashboardOverview['commerce'];
}

function formatCny(value?: number) {
  return `¥${Number(value || 0).toLocaleString('zh-CN', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
}

function formatUsd(value?: number) {
  return `$${Number(value || 0).toLocaleString('en-US', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
}

export default function RevenueCumulativeCard({ commerce }: RevenueCumulativeCardProps) {
  const [range, setRange] = useState<RangeKey>('all');
  const chartContainerRef = useRef<HTMLDivElement | null>(null);
  const chartInstanceRef = useRef<echarts.ECharts | null>(null);

  const trend = commerce.revenueTrend || [];
  const hasUsd = Number(commerce.totalRevenueUsd || 0) > 0;

  const visiblePoints = useMemo(() => {
    if (range === 'all' || trend.length === 0) {
      return trend;
    }
    const days = range === '7d' ? 7 : range === '30d' ? 30 : 90;
    return trend.slice(-days);
  }, [trend, range]);

  const rangeSummary = useMemo(() => {
    let revenueCny = 0;
    let revenueUsd = 0;
    let paidOrders = 0;
    for (const item of visiblePoints) {
      revenueCny += Number(item.dailyRevenueCny || 0);
      revenueUsd += Number(item.dailyRevenueUsd || 0);
      paidOrders += Number(item.paidOrders || 0);
    }
    return { revenueCny, revenueUsd, paidOrders };
  }, [visiblePoints]);

  useEffect(() => {
    const el = chartContainerRef.current;
    if (!el || visiblePoints.length === 0) {
      if (chartInstanceRef.current) {
        chartInstanceRef.current.dispose();
        chartInstanceRef.current = null;
      }
      return;
    }

    if (!chartInstanceRef.current) {
      chartInstanceRef.current = echarts.init(el);
    }
    const chart = chartInstanceRef.current;

    const dates = visiblePoints.map((item) => item.date);
    const multiYear = dates.length > 1 && dates[0].slice(0, 4) !== dates[dates.length - 1].slice(0, 4);
    const cumulativeSeries = visiblePoints.map((item) => Number(item.cumulativeRevenueCny || 0));
    const dailySeries = visiblePoints.map((item) => Number(item.dailyRevenueCny || 0));

    chart.setOption({
      animationDuration: 360,
      grid: {
        top: 44,
        left: 16,
        right: 16,
        bottom: 18,
        containLabel: true,
      },
      legend: {
        top: 6,
        left: 0,
        itemWidth: 12,
        itemHeight: 8,
        textStyle: { color: '#52525b', fontSize: 12 },
        data: ['累计实收 (¥)', '当日实收 (¥)'],
      },
      tooltip: {
        trigger: 'axis',
        backgroundColor: '#111113',
        borderColor: 'rgba(255,255,255,0.12)',
        borderWidth: 1,
        padding: [10, 12],
        textStyle: { color: '#f4f4f5', fontSize: 12 },
        axisPointer: {
          type: 'line',
          lineStyle: { color: 'rgba(17,24,39,0.28)', type: 'dashed' },
        },
        formatter: (params: unknown) => {
          const list = Array.isArray(params) ? params : [params];
          const first = list[0] as { dataIndex?: number } | undefined;
          const idx = first?.dataIndex ?? 0;
          const pt = visiblePoints[idx];
          if (!pt) return '';
          const usdCumLine = hasUsd
            ? `<div style="margin-top:2px;color:#a1a1aa">累计海外实收：<strong style="color:#f4f4f5">${formatUsd(pt.cumulativeRevenueUsd)}</strong></div>`
            : '';
          const usdDayLine =
            hasUsd && Number(pt.dailyRevenueUsd || 0) > 0
              ? `<span style="margin-left:6px;color:#d4d4d8">+ ${formatUsd(pt.dailyRevenueUsd)}</span>`
              : '';
          return `
            <div style="min-width:196px;line-height:1.6">
              <div style="font-weight:600;margin-bottom:6px;color:#ffffff">${pt.date}</div>
              <div>截至当日累计实收：<strong style="color:#ffffff">${formatCny(pt.cumulativeRevenueCny)}</strong></div>
              <div style="color:#a1a1aa">累计成交：<strong style="color:#e4e4e7">${pt.cumulativePaidOrders} 笔</strong></div>
              ${usdCumLine}
              <div style="margin-top:6px;padding-top:6px;border-top:1px solid rgba(255,255,255,0.1)">
                当日实收：<strong style="color:#34d399">${formatCny(pt.dailyRevenueCny)}</strong>${usdDayLine}
              </div>
              <div style="color:#a1a1aa">当日成交：<strong style="color:#e4e4e7">${pt.paidOrders} 笔</strong></div>
            </div>
          `;
        },
      },
      xAxis: {
        type: 'category',
        data: dates,
        boundaryGap: true,
        axisLine: { lineStyle: { color: '#e4e4e7' } },
        axisTick: { show: false },
        axisLabel: {
          color: '#71717a',
          fontSize: 11,
          formatter: (val: string) => (multiYear ? val.slice(2) : val.slice(5)),
        },
      },
      yAxis: [
        {
          type: 'value',
          name: '累计实收 (¥)',
          nameTextStyle: { color: '#71717a', fontSize: 11, padding: [0, 0, 0, 8] },
          splitLine: { lineStyle: { color: '#f1f5f9', type: 'dashed' } },
          axisLabel: {
            color: '#71717a',
            fontSize: 11,
            formatter: (v: number) => `¥${v >= 10000 ? `${(v / 10000).toFixed(1)}w` : v}`,
          },
        },
        {
          type: 'value',
          name: '当日实收 (¥)',
          nameTextStyle: { color: '#71717a', fontSize: 11, padding: [0, 8, 0, 0] },
          splitLine: { show: false },
          axisLabel: {
            color: '#a1a1aa',
            fontSize: 11,
            formatter: (v: number) => `¥${v}`,
          },
        },
      ],
      series: [
        {
          name: '当日实收 (¥)',
          type: 'bar',
          yAxisIndex: 1,
          barMaxWidth: 16,
          itemStyle: {
            color: 'rgba(16, 185, 129, 0.28)',
            borderRadius: [3, 3, 0, 0],
          },
          emphasis: {
            itemStyle: {
              color: 'rgba(16, 185, 129, 0.55)',
            },
          },
          data: dailySeries,
        },
        {
          name: '累计实收 (¥)',
          type: 'line',
          yAxisIndex: 0,
          smooth: 0.2,
          showSymbol: visiblePoints.length <= 31,
          symbolSize: 5,
          lineStyle: {
            width: 2.5,
            color: '#111827',
          },
          itemStyle: {
            color: '#111827',
            borderColor: '#ffffff',
            borderWidth: 1.5,
          },
          areaStyle: {
            color: new echarts.graphic.LinearGradient(0, 0, 0, 1, [
              { offset: 0, color: 'rgba(17, 24, 39, 0.14)' },
              { offset: 1, color: 'rgba(17, 24, 39, 0.01)' },
            ]),
          },
          data: cumulativeSeries,
        },
      ],
    });

    const handleResize = () => chart.resize();
    window.addEventListener('resize', handleResize);
    const resizeObserver = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(handleResize) : null;
    resizeObserver?.observe(el);

    return () => {
      window.removeEventListener('resize', handleResize);
      resizeObserver?.disconnect();
    };
  }, [visiblePoints, hasUsd]);

  useEffect(() => {
    return () => {
      if (chartInstanceRef.current) {
        chartInstanceRef.current.dispose();
        chartInstanceRef.current = null;
      }
    };
  }, []);

  const totalCny = Number(commerce.totalRevenueCny || 0);
  const breakdown = commerce.planBreakdown || [];

  return (
    <Card
      title="历史营收统计与累加趋势"
      extra={
        <Segmented
          size="small"
          value={range}
          onChange={(val) => setRange(val as RangeKey)}
          options={[
            { label: '全部历史', value: 'all' },
            { label: '近 90 天', value: '90d' },
            { label: '近 30 天', value: '30d' },
            { label: '近 7 天', value: '7d' },
          ]}
        />
      }
    >
      <Row gutter={[16, 16]}>
        <Col xs={12} md={6}>
          <Statistic
            title="历史累计实收（CNY）"
            value={formatCny(commerce.totalRevenueCny)}
            valueStyle={{ fontWeight: 600, color: '#111827' }}
          />
          <Typography.Text type="secondary" style={{ fontSize: 12 }}>
            累计成功 {commerce.totalPaidOrders || 0} 笔
            {hasUsd ? ` · 海外 ${formatUsd(commerce.totalRevenueUsd)}` : ''}
          </Typography.Text>
        </Col>
        <Col xs={12} md={6}>
          <Statistic title="本月累计实收" value={formatCny(commerce.monthRevenueCny)} />
          <Typography.Text type="secondary" style={{ fontSize: 12 }}>
            本月成功 {commerce.monthPaidOrders || 0} 笔
            {Number(commerce.monthRevenueUsd || 0) > 0 ? ` · ${formatUsd(commerce.monthRevenueUsd)}` : ''}
          </Typography.Text>
        </Col>
        <Col xs={12} md={6}>
          <Statistic title="今日实收金额" value={formatCny(commerce.todayOrderAmount)} />
          <Typography.Text type="secondary" style={{ fontSize: 12 }}>
            今日成功 {commerce.todayPaidOrders ?? (commerce.todayMemberOrders || 0) + (commerce.todayArtworkOrders || 0)} 笔
            {Number(commerce.todayOrderAmountUsd || 0) > 0 ? ` · ${formatUsd(commerce.todayOrderAmountUsd)}` : ''}
          </Typography.Text>
        </Col>
        <Col xs={12} md={6}>
          <Statistic title="平均客单价" value={formatCny(commerce.avgOrderAmountCny)} />
          <Typography.Text type="secondary" style={{ fontSize: 12 }}>
            已自动剔除取消、待支付及免费发放
          </Typography.Text>
        </Col>
      </Row>

      {range !== 'all' && visiblePoints.length > 0 && (
        <div
          style={{
            marginTop: 14,
            padding: '6px 12px',
            borderRadius: 6,
            background: '#fafafa',
            border: '1px solid #f0f0f0',
            fontSize: 12,
            color: '#52525b',
            display: 'flex',
            justifyContent: 'space-between',
            flexWrap: 'wrap',
            gap: 8,
          }}
        >
          <span>
            当前窗口（{visiblePoints[0].date} 至 {visiblePoints[visiblePoints.length - 1].date}）新增实收：
            <strong style={{ color: '#111827', marginLeft: 4 }}>{formatCny(rangeSummary.revenueCny)}</strong>
            {rangeSummary.revenueUsd > 0 ? ` + ${formatUsd(rangeSummary.revenueUsd)}` : ''}（{rangeSummary.paidOrders} 笔）
          </span>
          <span>折线仍展示历史真实累计总营收</span>
        </div>
      )}

      <div style={{ marginTop: 16 }}>
        {visiblePoints.length > 0 ? (
          <div ref={chartContainerRef} style={{ width: '100%', height: 320 }} />
        ) : (
          <div style={{ padding: '40px 0' }}>
            <Empty description="暂无已支付成功订单记录" />
          </div>
        )}
      </div>

      {breakdown.length > 0 && (
        <div
          style={{
            marginTop: 16,
            paddingTop: 14,
            borderTop: '1px solid #f0f0f0',
            display: 'flex',
            flexWrap: 'wrap',
            gap: 12,
          }}
        >
          {breakdown.map((item) => {
            const share = totalCny > 0 ? Math.round((Number(item.revenueCny || 0) / totalCny) * 100) : 0;
            return (
              <div
                key={item.key}
                style={{
                  flex: '1 1 160px',
                  maxWidth: 260,
                  padding: '8px 12px',
                  borderRadius: 8,
                  border: '1px solid #f0f0f0',
                  background: '#fafafa',
                }}
              >
                <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 12, color: '#71717a' }}>
                  <span>{item.label}</span>
                  <span>{item.paidOrders} 笔{totalCny > 0 ? ` · ${share}%` : ''}</span>
                </div>
                <div style={{ marginTop: 4, fontSize: 15, fontWeight: 600, color: '#111827' }}>
                  {formatCny(item.revenueCny)}
                  {Number(item.revenueUsd || 0) > 0 && (
                    <span style={{ marginLeft: 6, fontSize: 12, fontWeight: 500, color: '#52525b' }}>
                      + {formatUsd(item.revenueUsd)}
                    </span>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </Card>
  );
}
