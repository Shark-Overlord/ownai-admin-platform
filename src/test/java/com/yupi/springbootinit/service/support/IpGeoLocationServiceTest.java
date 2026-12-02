package com.yupi.springbootinit.service.support;

import static org.junit.jupiter.api.Assertions.assertEquals;

import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;

class IpGeoLocationServiceTest {

    private IpGeoLocationService service;

    @BeforeEach
    void setUp() {
        service = new IpGeoLocationService();
        service.init();
    }

    @AfterEach
    void tearDown() {
        service.destroy();
    }

    @Test
    void shouldResolvePublicChineseAndForeignIpsFromBundledXdb() {
        IpGeoLocationService.GeoLocation cnJiangsu = service.resolve("114.114.114.114");
        assertEquals("中国", cnJiangsu.getCountry());
        assertEquals("江苏省", cnJiangsu.getProvince());

        IpGeoLocationService.GeoLocation cnZhejiang = service.resolve("223.5.5.5");
        assertEquals("中国", cnZhejiang.getCountry());
        assertEquals("浙江省", cnZhejiang.getProvince());

        IpGeoLocationService.GeoLocation us = service.resolve("8.8.8.8");
        assertEquals("美国", us.getCountry());
    }

    @Test
    void shouldHandleIntranetInvalidAndIpv6Cleanly() {
        assertEquals(IpGeoLocationService.GeoLocation.INTRANET, service.resolve("127.0.0.1"));
        assertEquals(IpGeoLocationService.GeoLocation.INTRANET, service.resolve("192.168.1.1"));
        assertEquals(IpGeoLocationService.GeoLocation.UNKNOWN, service.resolve(null));
        assertEquals(IpGeoLocationService.GeoLocation.UNKNOWN, service.resolve("unknown"));
        assertEquals(IpGeoLocationService.GeoLocation.UNKNOWN, service.resolve("240e:3b7:3272:d8d0::1"));
    }

    @Test
    void shouldParseFourAndFivePartFormatsAndNormalizeChinaProvinces() {
        assertEquals(
                new IpGeoLocationService.GeoLocation("中国", "北京市", "北京市"),
                IpGeoLocationService.parseRegion("中国|华北|北京|北京市|电信"));
        assertEquals(
                new IpGeoLocationService.GeoLocation("中国", "香港特别行政区", ""),
                IpGeoLocationService.parseRegion("中国|香港|0|电讯盈科"));
        assertEquals(
                new IpGeoLocationService.GeoLocation("中国", "广西壮族自治区", "南宁市"),
                IpGeoLocationService.parseRegion("中国|华南|广西|南宁市|联通"));
        assertEquals(
                new IpGeoLocationService.GeoLocation("中国", "广东省", "深圳市"),
                IpGeoLocationService.parseRegion("中国|广东|深圳市|电信"));
        assertEquals(
                IpGeoLocationService.GeoLocation.INTRANET,
                IpGeoLocationService.parseRegion("0|0|0|内网IP|内网IP"));
    }
}
