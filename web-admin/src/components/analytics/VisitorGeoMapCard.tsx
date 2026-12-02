import { useEffect, useMemo, useRef, useState } from 'react';
import { ReloadOutlined } from '@ant-design/icons';
import { Alert, Button, Card, Col, Progress, Row, Segmented, Space, Table, Tabs, Tag, Typography } from 'antd';
import type { ColumnsType } from 'antd/es/table';
import * as echarts from 'echarts/core';
import { MapChart, ScatterChart } from 'echarts/charts';
import { GeoComponent, TooltipComponent, VisualMapComponent } from 'echarts/components';
import { CanvasRenderer } from 'echarts/renderers';
import { feature } from 'topojson-client';
import worldAtlas from 'world-atlas/countries-110m.json';
import chinaGeoJson from '../../assets/geo/china.json';
import type { TrafficDimensionMetric } from '../../api/siteAnalytics';

echarts.use([MapChart, ScatterChart, TooltipComponent, VisualMapComponent, GeoComponent, CanvasRenderer]);

type MapScope = 'world' | 'china';
type MetricKey = 'uv' | 'pv';
type RankTabKey = 'country' | 'province' | 'city';

interface VisitorGeoMapCardProps {
  countryDistribution: TrafficDimensionMetric[];
  chinaProvinceDistribution: TrafficDimensionMetric[];
  topCities: TrafficDimensionMetric[];
  loading?: boolean;
}

const COUNTRY_ZH_TO_EN: Record<string, string> = {
  中国: 'China',
  美国: 'United States of America',
  英国: 'United Kingdom',
  日本: 'Japan',
  韩国: 'South Korea',
  朝鲜: 'North Korea',
  俄罗斯: 'Russia',
  德国: 'Germany',
  法国: 'France',
  加拿大: 'Canada',
  澳大利亚: 'Australia',
  新西兰: 'New Zealand',
  新加坡: 'Singapore',
  印度: 'India',
  巴西: 'Brazil',
  墨西哥: 'Mexico',
  阿根廷: 'Argentina',
  智利: 'Chile',
  哥伦比亚: 'Colombia',
  秘鲁: 'Peru',
  荷兰: 'Netherlands',
  瑞士: 'Switzerland',
  瑞典: 'Sweden',
  挪威: 'Norway',
  芬兰: 'Finland',
  丹麦: 'Denmark',
  比利时: 'Belgium',
  奥地利: 'Austria',
  意大利: 'Italy',
  西班牙: 'Spain',
  葡萄牙: 'Portugal',
  爱尔兰: 'Ireland',
  波兰: 'Poland',
  捷克: 'Czechia',
  斯洛伐克: 'Slovakia',
  匈牙利: 'Hungary',
  罗马尼亚: 'Romania',
  保加利亚: 'Bulgaria',
  希腊: 'Greece',
  乌克兰: 'Ukraine',
  白俄罗斯: 'Belarus',
  土耳其: 'Turkey',
  以色列: 'Israel',
  阿联酋: 'United Arab Emirates',
  阿拉伯联合酋长国: 'United Arab Emirates',
  沙特阿拉伯: 'Saudi Arabia',
  卡塔尔: 'Qatar',
  科威特: 'Kuwait',
  阿曼: 'Oman',
  约旦: 'Jordan',
  伊朗: 'Iran',
  伊拉克: 'Iraq',
  埃及: 'Egypt',
  南非: 'South Africa',
  尼日利亚: 'Nigeria',
  肯尼亚: 'Kenya',
  摩洛哥: 'Morocco',
  阿尔及利亚: 'Algeria',
  埃塞俄比亚: 'Ethiopia',
  越南: 'Vietnam',
  泰国: 'Thailand',
  马来西亚: 'Malaysia',
  印度尼西亚: 'Indonesia',
  菲律宾: 'Philippines',
  缅甸: 'Myanmar',
  柬埔寨: 'Cambodia',
  老挝: 'Laos',
  尼泊尔: 'Nepal',
  孟加拉国: 'Bangladesh',
  巴基斯坦: 'Pakistan',
  斯里兰卡: 'Sri Lanka',
  哈萨克斯坦: 'Kazakhstan',
  乌兹别克斯坦: 'Uzbekistan',
  蒙古: 'Mongolia',
  阿富汗: 'Afghanistan',
  卢森堡: 'Luxembourg',
  冰岛: 'Iceland',
  爱沙尼亚: 'Estonia',
  拉脱维亚: 'Latvia',
  立陶宛: 'Lithuania',
  克罗地亚: 'Croatia',
  塞尔维亚: 'Serbia',
  斯洛文尼亚: 'Slovenia',
  格鲁吉亚: 'Georgia',
  亚美尼亚: 'Armenia',
  阿塞拜疆: 'Azerbaijan',
  委内瑞拉: 'Venezuela',
  厄瓜多尔: 'Ecuador',
  乌拉圭: 'Uruguay',
  巴拿马: 'Panama',
  哥斯达黎加: 'Costa Rica',
  古巴: 'Cuba',
  多米尼加: 'Dominican Rep.',
  牙买加: 'Jamaica',
  突尼斯: 'Tunisia',
  加纳: 'Ghana',
  坦桑尼亚: 'Tanzania',
};

const COUNTRY_EN_TO_ZH: Record<string, string> = Object.entries(COUNTRY_ZH_TO_EN).reduce<Record<string, string>>(
  (acc, [zh, en]) => {
    if (!acc[en]) acc[en] = zh;
    return acc;
  },
  {},
);

// 110m Natural Earth 地图不包含新加坡等微小地域多边形，使用坐标点补充标注
const MICRO_REGION_COORDS: Record<string, [number, number]> = {
  新加坡: [103.8198, 1.3521],
  香港: [114.1694, 22.3193],
  澳门: [113.5439, 22.1987],
  马尔代夫: [73.5093, 4.1755],
  马耳他: [14.5146, 35.8989],
};

let mapsRegistered = false;

function ensureMapsRegistered() {
  if (mapsRegistered) return;
  type WorldTopology = Parameters<typeof feature>[0] & {
    objects: {
      countries: Parameters<typeof feature>[1];
    };
  };
  const topology = worldAtlas as unknown as WorldTopology;
  const worldGeoJson = feature(topology, topology.objects.countries);
  echarts.registerMap('world', worldGeoJson as unknown as Parameters<typeof echarts.registerMap>[1]);
  echarts.registerMap('china', chinaGeoJson as unknown as Parameters<typeof echarts.registerMap>[1]);
  mapsRegistered = true;
}

function normalizeCountryForWorldMap(zhName: string): string {
  if (zhName === '香港' || zhName === '澳门' || zhName === '台湾') {
    return 'China';
  }
  return COUNTRY_ZH_TO_EN[zhName] || zhName;
}

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

interface TooltipDatum {
  name: string;
  zhName?: string;
  value?: number | [number, number, number];
  pv?: number;
  uv?: number;
  dau?: number;
  percentage?: number;
}

export default function VisitorGeoMapCard({
  countryDistribution,
  chinaProvinceDistribution,
  topCities,
  loading = false,
}: VisitorGeoMapCardProps) {
  const [scope, setScope] = useState<MapScope>('world');
  const [metric, setMetric] = useState<MetricKey>('uv');
  const [activeTab, setActiveTab] = useState<RankTabKey>('country');
  const [resetTick, setResetTick] = useState(0);

  const chartRef = useRef<HTMLDivElement | null>(null);
  const instanceRef = useRef<echarts.ECharts | null>(null);

  const { specialCountries, resolvedCountries } = useMemo(() => {
    const special: TrafficDimensionMetric[] = [];
    const resolved: TrafficDimensionMetric[] = [];
    for (const item of countryDistribution || []) {
      if (item.name === '未知' || item.name === '内网') {
        special.push(item);
      } else {
        resolved.push(item);
      }
    }
    return { specialCountries: special, resolvedCountries: resolved };
  }, [countryDistribution]);

  const mapData = useMemo(() => {
    if (scope === 'china') {
      return (chinaProvinceDistribution || []).map((item) => ({
        name: item.name,
        zhName: item.name,
        value: metric === 'uv' ? item.uv : item.pv,
        pv: item.pv,
        uv: item.uv,
        dau: item.dau,
        percentage: item.percentage,
      }));
    }

    const merged = new Map<string, {
      name: string;
      zhNames: string[];
      value: number;
      pv: number;
      uv: number;
      dau: number;
      percentage: number;
    }>();

    for (const item of resolvedCountries) {
      const mapName = normalizeCountryForWorldMap(item.name);
      const val = metric === 'uv' ? item.uv : item.pv;
      const existing = merged.get(mapName);
      if (existing) {
        existing.value += val;
        existing.pv += item.pv;
        existing.uv += item.uv;
        existing.dau += item.dau;
        existing.percentage = Number((existing.percentage + item.percentage).toFixed(1));
        if (!existing.zhNames.includes(item.name)) {
          existing.zhNames.push(item.name);
        }
      } else {
        merged.set(mapName, {
          name: mapName,
          zhNames: [item.name],
          value: val,
          pv: item.pv,
          uv: item.uv,
          dau: item.dau,
          percentage: item.percentage,
        });
      }
    }

    return Array.from(merged.values()).map((entry) => ({
      name: entry.name,
      zhName: entry.zhNames.join(' / '),
      value: entry.value,
      pv: entry.pv,
      uv: entry.uv,
      dau: entry.dau,
      percentage: entry.percentage,
    }));
  }, [chinaProvinceDistribution, metric, resolvedCountries, scope]);

  const microPinData = useMemo(() => {
    if (scope !== 'world') return [];
    const pins: Array<{
      name: string;
      zhName: string;
      value: [number, number, number];
      pv: number;
      uv: number;
      dau: number;
      percentage: number;
    }> = [];
    for (const item of resolvedCountries) {
      const coords = MICRO_REGION_COORDS[item.name];
      if (!coords) continue;
      const val = metric === 'uv' ? item.uv : item.pv;
      pins.push({
        name: item.name,
        zhName: item.name,
        value: [coords[0], coords[1], val],
        pv: item.pv,
        uv: item.uv,
        dau: item.dau,
        percentage: item.percentage,
      });
    }
    return pins;
  }, [metric, resolvedCountries, scope]);

  const maxMapValue = useMemo(() => {
    const vals = [
      ...mapData.map((item) => item.value),
      ...microPinData.map((item) => item.value[2]),
    ];
    return Math.max(1, ...vals);
  }, [mapData, microPinData]);

  const hasGeoData = mapData.length > 0 || microPinData.length > 0;

  useEffect(() => {
    if (!chartRef.current) return;
    ensureMapsRegistered();
    const chart = echarts.init(chartRef.current);
    instanceRef.current = chart;

    const resizeObserver = new ResizeObserver(() => {
      chart.resize();
    });
    resizeObserver.observe(chartRef.current);

    return () => {
      resizeObserver.disconnect();
      chart.dispose();
      instanceRef.current = null;
    };
  }, []);

  useEffect(() => {
    const chart = instanceRef.current;
    if (!chart) return;

    const option: echarts.EChartsCoreOption = {
      tooltip: {
        trigger: 'item',
        backgroundColor: 'rgba(15, 23, 42, 0.92)',
        borderColor: 'rgba(148, 163, 184, 0.25)',
        textStyle: { color: '#f8fafc', fontSize: 12 },
        formatter: (params: unknown) => {
          const item = params as { name?: string; data?: TooltipDatum };
          const d = item.data;
          const rawName = item.name || '';
          const displayName =
            d?.zhName || (scope === 'world' ? COUNTRY_EN_TO_ZH[rawName] || rawName : rawName) || '未知地区';
          if (!d || (d.pv === undefined && d.uv === undefined)) {
            return `<strong>${escapeHtml(displayName)}</strong><br/>暂无访问记录`;
          }
          return [
            `<strong>${escapeHtml(displayName)}</strong>`,
            `UV：${Number(d.uv || 0).toLocaleString()}`,
            `PV：${Number(d.pv || 0).toLocaleString()}`,
            `登录 DAU：${Number(d.dau || 0).toLocaleString()}`,
            `占比：${Number(d.percentage || 0).toFixed(1)}%`,
          ].join('<br/>');
        },
      },
      visualMap: {
        min: 0,
        max: maxMapValue,
        left: 12,
        bottom: 12,
        text: [`高 (${metric.toUpperCase()})`, '0'],
        calculable: false,
        inRange: {
          color: ['#e6f4ff', '#91caff', '#1677ff', '#003eb3'],
        },
        textStyle: {
          color: '#595959',
          fontSize: 11,
        },
      },
      geo: {
        map: scope,
        roam: true,
        zoom: scope === 'china' ? 1.15 : 1.08,
        center: undefined,
        itemStyle: {
          areaColor: '#f5f7fa',
          borderColor: '#d9dfe6',
          borderWidth: 0.7,
        },
        emphasis: {
          label: { show: false },
          itemStyle: {
            areaColor: '#bae0ff',
            borderColor: '#1677ff',
            borderWidth: 1,
          },
        },
        regions:
          scope === 'china'
            ? [
                {
                  name: '南海诸岛',
                  itemStyle: { areaColor: '#f5f7fa', borderColor: '#d9dfe6' },
                  emphasis: { disabled: true },
                },
              ]
            : undefined,
      },
      series: [
        {
          name: scope === 'china' ? '国内省份' : '国家/地区',
          type: 'map',
          geoIndex: 0,
          data: mapData,
        },
        ...(scope === 'world' && microPinData.length > 0
          ? [
              {
                name: '地区标记',
                type: 'scatter' as const,
                coordinateSystem: 'geo' as const,
                geoIndex: 0,
                symbolSize: (val: number[]) => {
                  const v = Array.isArray(val) ? Number(val[2] || 0) : 0;
                  return Math.max(9, Math.min(20, 8 + Math.sqrt(v) * 2));
                },
                itemStyle: {
                  color: '#1677ff',
                  borderColor: '#ffffff',
                  borderWidth: 1.5,
                  shadowBlur: 6,
                  shadowColor: 'rgba(22, 119, 255, 0.45)',
                },
                data: microPinData,
              },
            ]
          : []),
      ],
    };

    chart.setOption(option, true);
  }, [mapData, maxMapValue, metric, microPinData, resetTick, scope]);

  const handleScopeChange = (val: string | number) => {
    const nextScope = val as MapScope;
    setScope(nextScope);
    if (nextScope === 'world' && activeTab === 'province') {
      setActiveTab('country');
    } else if (nextScope === 'china' && activeTab === 'country') {
      setActiveTab('province');
    }
  };

  const handleTabChange = (key: string) => {
    const nextTab = key as RankTabKey;
    setActiveTab(nextTab);
    if (nextTab === 'country') setScope('world');
    if (nextTab === 'province') setScope('china');
  };

  const rankColumns: ColumnsType<TrafficDimensionMetric> = useMemo(
    () => [
      {
        title: '#',
        key: 'rank',
        width: 44,
        render: (_value, _record, index) => (
          <Typography.Text type={index < 3 ? undefined : 'secondary'} strong={index < 3}>
            {index + 1}
          </Typography.Text>
        ),
      },
      {
        title: activeTab === 'country' ? '国家/地区' : activeTab === 'province' ? '省份' : '城市',
        dataIndex: 'name',
        ellipsis: true,
        render: (value: string) => {
          if (value === '未知' || value === '内网') {
            return <Tag>{value}</Tag>;
          }
          return value;
        },
      },
      {
        title: 'UV',
        dataIndex: 'uv',
        width: 66,
        align: 'right',
        sorter: (a, b) => a.uv - b.uv,
      },
      {
        title: 'PV',
        dataIndex: 'pv',
        width: 66,
        align: 'right',
        sorter: (a, b) => a.pv - b.pv,
      },
      {
        title: '占比',
        dataIndex: 'percentage',
        width: 96,
        render: (value: number) => (
          <Space size={6} style={{ width: '100%' }}>
            <Progress
              percent={Number(value || 0)}
              showInfo={false}
              size="small"
              strokeColor="#1677ff"
              style={{ width: 42, marginBottom: 0 }}
            />
            <Typography.Text type="secondary" style={{ fontSize: 12 }}>
              {Number(value || 0).toFixed(1)}%
            </Typography.Text>
          </Space>
        ),
      },
    ],
    [activeTab],
  );

  const activeRankData =
    activeTab === 'country'
      ? countryDistribution || []
      : activeTab === 'province'
        ? chinaProvinceDistribution || []
        : topCities || [];

  const specialSummaryText = useMemo(() => {
    if (!specialCountries.length) return '';
    return specialCountries
      .map((item) => `${item.name} ${item.uv} UV / ${item.pv} PV`)
      .join(' · ');
  }, [specialCountries]);

  return (
    <Card
      title="访客地域分布"
      style={{ marginTop: 16 }}
      loading={loading && !countryDistribution?.length && !chinaProvinceDistribution?.length}
      extra={
        <Space size={8} wrap>
          <Segmented
            size="small"
            value={scope}
            options={[
              { label: '全球地图', value: 'world' },
              { label: '中国各省', value: 'china' },
            ]}
            onChange={handleScopeChange}
          />
          <Segmented
            size="small"
            value={metric}
            options={[
              { label: '按 UV', value: 'uv' },
              { label: '按 PV', value: 'pv' },
            ]}
            onChange={(val) => setMetric(val as MetricKey)}
          />
          <Button
            size="small"
            icon={<ReloadOutlined />}
            onClick={() => setResetTick((tick) => tick + 1)}
          >
            重置视角
          </Button>
        </Space>
      }
    >
      <Row gutter={[16, 16]}>
        <Col xs={24} lg={14} xl={15}>
          <div style={{ position: 'relative' }}>
            {!hasGeoData && (
              <Alert
                type="info"
                showIcon
                message="暂无已解析的访客地区数据，新访问记录进入后自动展示在地图上。"
                style={{ marginBottom: 8 }}
              />
            )}
            <div
              ref={chartRef}
              aria-label="访客地域分布地图"
              style={{ width: '100%', height: 430, minHeight: 360 }}
            />
          </div>
        </Col>
        <Col xs={24} lg={10} xl={9}>
          <Tabs
            size="small"
            activeKey={activeTab}
            onChange={handleTabChange}
            items={[
              {
                key: 'country',
                label: `国家/地区（${countryDistribution?.length || 0}）`,
              },
              {
                key: 'province',
                label: `国内省份（${chinaProvinceDistribution?.length || 0}）`,
              },
              {
                key: 'city',
                label: `热门城市（${topCities?.length || 0}）`,
              },
            ]}
          />
          <Table<TrafficDimensionMetric>
            rowKey="name"
            size="small"
            columns={rankColumns}
            dataSource={activeRankData}
            pagination={{ pageSize: 8, size: 'small', hideOnSinglePage: true }}
            scroll={{ x: 340 }}
          />
          {specialSummaryText && (
            <Typography.Text type="secondary" style={{ display: 'block', marginTop: 8, fontSize: 12 }}>
              未归属公开地域（含测试/代理或 IPv6）：{specialSummaryText}
            </Typography.Text>
          )}
        </Col>
      </Row>
    </Card>
  );
}
