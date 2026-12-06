package com.yupi.springbootinit.service.impl;

import com.baomidou.mybatisplus.core.conditions.query.QueryWrapper;
import com.baomidou.mybatisplus.extension.plugins.pagination.Page;
import com.baomidou.mybatisplus.extension.service.impl.ServiceImpl;
import com.yupi.springbootinit.common.ErrorCode;
import com.yupi.springbootinit.exception.BusinessException;
import com.yupi.springbootinit.exception.ThrowUtils;
import com.yupi.springbootinit.mapper.AnnouncementMapper;
import com.yupi.springbootinit.model.dto.announcement.AnnouncementAddRequest;
import com.yupi.springbootinit.model.dto.announcement.AnnouncementQueryRequest;
import com.yupi.springbootinit.model.dto.announcement.AnnouncementUpdateRequest;
import com.yupi.springbootinit.model.entity.Announcement;
import com.yupi.springbootinit.model.entity.AnnouncementRead;
import com.yupi.springbootinit.model.entity.User;
import com.yupi.springbootinit.model.vo.announcement.AnnouncementVO;
import com.yupi.springbootinit.service.AnnouncementReadService;
import com.yupi.springbootinit.service.AnnouncementService;
import com.yupi.springbootinit.service.UserService;
import com.yupi.springbootinit.utils.SqlUtils;
import java.util.ArrayList;
import java.util.Collections;
import java.util.Date;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.concurrent.ConcurrentHashMap;
import java.util.function.Function;
import java.util.stream.Collectors;
import jakarta.annotation.Resource;
import org.apache.commons.lang3.StringUtils;
import org.springframework.beans.BeanUtils;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
public class AnnouncementServiceImpl extends ServiceImpl<AnnouncementMapper, Announcement>
        implements AnnouncementService {

    private static final String STATUS_DRAFT = "draft";

    private static final String STATUS_PUBLISHED = "published";

    private static final String STATUS_OFFLINE = "offline";

    private static final String TYPE_SITE_UPDATE = "site_update";

    private static final long UNREAD_COUNT_CACHE_TTL_MILLIS = 30_000L;

    private static final int MAX_UNREAD_COUNT_CACHE_SIZE = 10_000;

    private final ConcurrentHashMap<Long, CachedUnreadCount> unreadCountCache = new ConcurrentHashMap<>();

    @Resource
    private AnnouncementReadService announcementReadService;

    @Resource
    private UserService userService;

    @Override
    public Long addAnnouncement(AnnouncementAddRequest request, User adminUser) {
        validateAnnouncement(request == null ? null : request.getTitle(), request == null ? null : request.getContent(),
                request == null ? null : request.getStatus(), request == null ? null : request.getExpireTime(),
                request == null ? null : request.getPublishTime());
        Announcement announcement = new Announcement();
        BeanUtils.copyProperties(request, announcement);
        normalizeAnnouncement(announcement);
        normalizePublicNews(announcement);
        announcement.setCreateUserId(adminUser == null ? null : adminUser.getId());
        boolean result = this.save(announcement);
        ThrowUtils.throwIf(!result, ErrorCode.OPERATION_ERROR);
        evictAllUnreadCountCache();
        return announcement.getId();
    }

    @Override
    @Transactional(rollbackFor = Exception.class)
    public Boolean updateAnnouncement(AnnouncementUpdateRequest request) {
        if (request == null || request.getId() == null || request.getId() <= 0) {
            throw new BusinessException(ErrorCode.PARAMS_ERROR);
        }
        validateAnnouncement(request.getTitle(), request.getContent(), request.getStatus(), request.getExpireTime(),
                request.getPublishTime());
        Announcement existing = getValidAnnouncement(request.getId());
        Announcement announcement = new Announcement();
        BeanUtils.copyProperties(request, announcement);
        // Old clients do not know the news fields: preserve them during edits.
        if (request.getPublicVisible() == null) announcement.setPublicVisible(existing.getPublicVisible());
        if (request.getPopupEnabled() == null) announcement.setPopupEnabled(existing.getPopupEnabled());
        if (request.getSummary() == null) announcement.setSummary(existing.getSummary());
        if (request.getActionLabel() == null) announcement.setActionLabel(existing.getActionLabel());
        if (request.getActionPath() == null) announcement.setActionPath(existing.getActionPath());
        normalizeAnnouncement(announcement);
        normalizePublicNews(announcement);
        announcement.setId(existing.getId());
        boolean result = this.updateById(announcement);
        ThrowUtils.throwIf(!result, ErrorCode.OPERATION_ERROR);
        if (request.getPublicVisible() != null) {
            // Explicit null clears the expiry in the new editor; sparse publish/offline updates remain safe.
            this.update(new com.baomidou.mybatisplus.core.conditions.update.UpdateWrapper<Announcement>()
                    .eq("id", existing.getId()).set("expireTime", request.getExpireTime())
                    .set("publishTime", announcement.getPublishTime()));
        }
        evictAllUnreadCountCache();
        return true;
    }

    @Override
    public Boolean deleteAnnouncement(Long id) {
        Announcement existing = getValidAnnouncement(id);
        boolean result = this.removeById(existing.getId());
        ThrowUtils.throwIf(!result, ErrorCode.OPERATION_ERROR);
        evictAllUnreadCountCache();
        return true;
    }

    @Override
    public Boolean publishAnnouncement(Long id) {
        Announcement existing = getValidAnnouncement(id);
        Date now = new Date();
        if (existing.getExpireTime() != null && !existing.getExpireTime().after(now)) {
            throw new BusinessException(ErrorCode.PARAMS_ERROR, "公告已过期，不能发布");
        }
        Announcement update = new Announcement();
        update.setId(existing.getId());
        update.setStatus(STATUS_PUBLISHED);
        update.setPublishTime(existing.getPublishTime() != null && existing.getPublishTime().after(now)
                ? existing.getPublishTime() : now);
        boolean result = this.updateById(update);
        ThrowUtils.throwIf(!result, ErrorCode.OPERATION_ERROR);
        evictAllUnreadCountCache();
        return true;
    }

    @Override
    public Boolean offlineAnnouncement(Long id) {
        Announcement existing = getValidAnnouncement(id);
        Announcement update = new Announcement();
        update.setId(existing.getId());
        update.setStatus(STATUS_OFFLINE);
        boolean result = this.updateById(update);
        ThrowUtils.throwIf(!result, ErrorCode.OPERATION_ERROR);
        evictAllUnreadCountCache();
        return true;
    }

    @Override
    public Page<AnnouncementVO> listAdminAnnouncementByPage(AnnouncementQueryRequest request) {
        AnnouncementQueryRequest safeRequest = request == null ? new AnnouncementQueryRequest() : request;
        QueryWrapper<Announcement> queryWrapper = new QueryWrapper<>();
        queryWrapper.eq("isDelete", 0);
        queryWrapper.like(StringUtils.isNotBlank(safeRequest.getTitle()), "title", safeRequest.getTitle());
        queryWrapper.eq(StringUtils.isNotBlank(safeRequest.getType()), "type", safeRequest.getType());
        queryWrapper.eq(StringUtils.isNotBlank(safeRequest.getStatus()), "status", safeRequest.getStatus());
        queryWrapper.ge(safeRequest.getStartTime() != null, "createTime", safeRequest.getStartTime());
        queryWrapper.le(safeRequest.getEndTime() != null, "createTime", safeRequest.getEndTime());
        if (SqlUtils.validSortField(safeRequest.getSortField())) {
            queryWrapper.orderBy(true, "ascend".equals(safeRequest.getSortOrder()), safeRequest.getSortField());
        }
        queryWrapper.orderByDesc("priority").orderByDesc("updateTime");
        Page<Announcement> page = this.page(new Page<>(safeRequest.getCurrent(), safeRequest.getPageSize()),
                queryWrapper);
        return toVOPage(page, Collections.emptyMap());
    }

    @Override
    public Page<AnnouncementVO> listUserAnnouncementByPage(AnnouncementQueryRequest request, User loginUser) {
        AnnouncementQueryRequest safeRequest = request == null ? new AnnouncementQueryRequest() : request;
        Page<Announcement> page = this.page(new Page<>(safeRequest.getCurrent(), safeRequest.getPageSize()),
                buildVisibleQueryWrapper(safeRequest));
        Map<Long, AnnouncementRead> readMap = getReadMap(page.getRecords(), loginUser.getId());
        return toVOPage(page, readMap);
    }

    @Override
    public AnnouncementVO getUserAnnouncementVO(Long id, User loginUser) {
        Announcement announcement = getVisibleAnnouncement(id);
        Map<Long, AnnouncementRead> readMap = getReadMap(Collections.singletonList(announcement), loginUser.getId());
        return toVO(announcement, readMap.get(announcement.getId()));
    }

    @Override
    @Transactional(rollbackFor = Exception.class)
    public Boolean markRead(Long id, User loginUser) {
        Announcement announcement = getVisibleAnnouncement(id);
        saveReadIfAbsent(announcement.getId(), loginUser.getId());
        unreadCountCache.remove(loginUser.getId());
        return true;
    }

    @Override
    @Transactional(rollbackFor = Exception.class)
    public Boolean markAllRead(User loginUser) {
        List<Announcement> visibleList = this.list(buildVisibleQueryWrapper(new AnnouncementQueryRequest())
                .select("id"));
        if (visibleList == null || visibleList.isEmpty()) {
            return true;
        }
        Set<Long> visibleIds = visibleList.stream().map(Announcement::getId).collect(Collectors.toSet());
        Set<Long> readIds = announcementReadService.list(new QueryWrapper<AnnouncementRead>()
                        .eq("userId", loginUser.getId())
                        .in("announcementId", visibleIds))
                .stream()
                .map(AnnouncementRead::getAnnouncementId)
                .collect(Collectors.toSet());
        List<AnnouncementRead> toSaveList = new ArrayList<>();
        for (Long announcementId : visibleIds) {
            if (!readIds.contains(announcementId)) {
                AnnouncementRead read = new AnnouncementRead();
                read.setAnnouncementId(announcementId);
                read.setUserId(loginUser.getId());
                read.setReadTime(new Date());
                toSaveList.add(read);
            }
        }
        if (!toSaveList.isEmpty()) {
            announcementReadService.saveBatch(toSaveList);
        }
        unreadCountCache.remove(loginUser.getId());
        return true;
    }

    @Override
    public Long getUnreadCount(User loginUser) {
        if (loginUser == null || loginUser.getId() == null) {
            return 0L;
        }
        long now = System.currentTimeMillis();
        CachedUnreadCount cached = unreadCountCache.get(loginUser.getId());
        if (cached != null && now < cached.expiresAtMillis) {
            return cached.count;
        }
        List<Announcement> visibleList = this.list(buildVisibleQueryWrapper(new AnnouncementQueryRequest())
                .select("id"));
        long count;
        if (visibleList == null || visibleList.isEmpty()) {
            count = 0L;
        } else {
            List<Long> visibleIds = visibleList.stream().map(Announcement::getId).collect(Collectors.toList());
            long readCount = announcementReadService.count(new QueryWrapper<AnnouncementRead>()
                    .eq("userId", loginUser.getId())
                    .in("announcementId", visibleIds));
            count = Math.max(0L, visibleIds.size() - readCount);
        }
        if (unreadCountCache.size() > MAX_UNREAD_COUNT_CACHE_SIZE) {
            unreadCountCache.clear();
        }
        unreadCountCache.put(loginUser.getId(),
                new CachedUnreadCount(count, now + UNREAD_COUNT_CACHE_TTL_MILLIS));
        return count;
    }

    private void evictAllUnreadCountCache() {
        unreadCountCache.clear();
    }

    private static final class CachedUnreadCount {
        private final long count;
        private final long expiresAtMillis;

        private CachedUnreadCount(long count, long expiresAtMillis) {
            this.count = count;
            this.expiresAtMillis = expiresAtMillis;
        }
    }

    private void validateAnnouncement(String title, String content, String status, Date expireTime, Date publishTime) {
        if (StringUtils.isBlank(title) || StringUtils.length(title.trim()) > 100) {
            throw new BusinessException(ErrorCode.PARAMS_ERROR, "公告标题不能为空且不能超过 100 字");
        }
        if (StringUtils.isBlank(content)) {
            throw new BusinessException(ErrorCode.PARAMS_ERROR, "公告内容不能为空");
        }
        String safeStatus = StringUtils.defaultIfBlank(status, STATUS_DRAFT);
        if (!STATUS_DRAFT.equals(safeStatus) && !STATUS_PUBLISHED.equals(safeStatus) && !STATUS_OFFLINE.equals(safeStatus)) {
            throw new BusinessException(ErrorCode.PARAMS_ERROR, "公告状态不合法");
        }
        if (expireTime != null && publishTime != null && expireTime.before(publishTime)) {
            throw new BusinessException(ErrorCode.PARAMS_ERROR, "过期时间不能早于发布时间");
        }
    }

    private void normalizePublicNews(Announcement announcement) {
        announcement.setPublicVisible(Boolean.TRUE.equals(announcement.getPublicVisible()));
        announcement.setPopupEnabled(Boolean.TRUE.equals(announcement.getPopupEnabled()));
        announcement.setSummary(StringUtils.trimToEmpty(announcement.getSummary()));
        announcement.setActionLabel(StringUtils.trimToEmpty(announcement.getActionLabel()));
        announcement.setActionPath(StringUtils.trimToEmpty(announcement.getActionPath()));
        if (announcement.getSummary().length() > 300 || announcement.getActionLabel().length() > 30
                || announcement.getActionPath().length() > 500) {
            throw new BusinessException(ErrorCode.PARAMS_ERROR, "摘要或按钮内容过长");
        }
        if (announcement.getPopupEnabled() && (!announcement.getPublicVisible()
                || StringUtils.isBlank(announcement.getSummary()))) {
            throw new BusinessException(ErrorCode.PARAMS_ERROR, "弹窗新闻必须公开并填写摘要");
        }
        boolean hasPath = StringUtils.isNotBlank(announcement.getActionPath());
        if (hasPath != StringUtils.isNotBlank(announcement.getActionLabel())) {
            throw new BusinessException(ErrorCode.PARAMS_ERROR, "按钮文字和站内路径需要同时填写");
        }
        if (hasPath) {
            try {
                String path = announcement.getActionPath();
                java.net.URI uri = new java.net.URI(path);
                String decodedPath = uri.getPath();
                if (!path.startsWith("/") || path.startsWith("//") || uri.getRawAuthority() != null
                        || decodedPath == null || decodedPath.startsWith("//")
                        || decodedPath.contains("\\") || decodedPath.chars().anyMatch(c -> c < 32)) {
                    throw new IllegalArgumentException();
                }
            } catch (Exception e) {
                throw new BusinessException(ErrorCode.PARAMS_ERROR, "按钮仅支持以 / 开头的站内路径");
            }
        }
    }

    private void normalizeAnnouncement(Announcement announcement) {
        announcement.setTitle(announcement.getTitle().trim());
        announcement.setType(StringUtils.defaultIfBlank(announcement.getType(), TYPE_SITE_UPDATE).trim());
        announcement.setStatus(StringUtils.defaultIfBlank(announcement.getStatus(), STATUS_DRAFT).trim());
        if (announcement.getPriority() == null) {
            announcement.setPriority(0);
        }
        if (STATUS_PUBLISHED.equals(announcement.getStatus()) && announcement.getPublishTime() == null) {
            announcement.setPublishTime(new Date());
        }
    }

    private Announcement getValidAnnouncement(Long id) {
        if (id == null || id <= 0) {
            throw new BusinessException(ErrorCode.PARAMS_ERROR);
        }
        Announcement announcement = this.getOne(new QueryWrapper<Announcement>()
                .eq("id", id)
                .eq("isDelete", 0)
                .last("LIMIT 1"));
        ThrowUtils.throwIf(announcement == null, ErrorCode.NOT_FOUND_ERROR);
        return announcement;
    }

    private Announcement getVisibleAnnouncement(Long id) {
        Announcement announcement = this.getOne(buildVisibleQueryWrapper(new AnnouncementQueryRequest())
                .eq("id", id)
                .last("LIMIT 1"));
        ThrowUtils.throwIf(announcement == null, ErrorCode.NOT_FOUND_ERROR);
        return announcement;
    }

    private QueryWrapper<Announcement> buildVisibleQueryWrapper(AnnouncementQueryRequest request) {
        Date now = new Date();
        QueryWrapper<Announcement> queryWrapper = new QueryWrapper<>();
        queryWrapper.eq("isDelete", 0)
                .eq("status", STATUS_PUBLISHED)
                .like(StringUtils.isNotBlank(request.getTitle()), "title", request.getTitle())
                .eq(StringUtils.isNotBlank(request.getType()), "type", request.getType())
                .and(wrapper -> wrapper.isNull("publishTime").or().le("publishTime", now))
                .and(wrapper -> wrapper.isNull("expireTime").or().gt("expireTime", now))
                .orderByDesc("priority")
                .orderByDesc("publishTime")
                .orderByDesc("id");
        return queryWrapper;
    }

    private Map<Long, AnnouncementRead> getReadMap(List<Announcement> announcementList, Long userId) {
        if (announcementList == null || announcementList.isEmpty()) {
            return Collections.emptyMap();
        }
        List<Long> ids = announcementList.stream().map(Announcement::getId).collect(Collectors.toList());
        return announcementReadService.list(new QueryWrapper<AnnouncementRead>()
                        .eq("userId", userId)
                        .in("announcementId", ids))
                .stream()
                .collect(Collectors.toMap(AnnouncementRead::getAnnouncementId, Function.identity(), (a, b) -> a));
    }

    private void saveReadIfAbsent(Long announcementId, Long userId) {
        AnnouncementRead existing = announcementReadService.getOne(new QueryWrapper<AnnouncementRead>()
                .eq("announcementId", announcementId)
                .eq("userId", userId)
                .last("LIMIT 1"));
        if (existing != null) {
            return;
        }
        AnnouncementRead read = new AnnouncementRead();
        read.setAnnouncementId(announcementId);
        read.setUserId(userId);
        read.setReadTime(new Date());
        announcementReadService.save(read);
    }

    private Page<AnnouncementVO> toVOPage(Page<Announcement> page, Map<Long, AnnouncementRead> readMap) {
        Page<AnnouncementVO> voPage = new Page<>(page.getCurrent(), page.getSize(), page.getTotal());
        Map<Long, User> authorMap = getAuthorMap(page.getRecords());
        voPage.setRecords(page.getRecords().stream()
                .map(announcement -> toVO(announcement, readMap.get(announcement.getId()),
                        authorMap.get(announcement.getCreateUserId())))
                .collect(Collectors.toList()));
        return voPage;
    }

    private AnnouncementVO toVO(Announcement announcement, AnnouncementRead read) {
        User author = announcement.getCreateUserId() == null ? null : userService.getById(announcement.getCreateUserId());
        return toVO(announcement, read, author);
    }

    private AnnouncementVO toVO(Announcement announcement, AnnouncementRead read, User author) {
        AnnouncementVO vo = new AnnouncementVO();
        BeanUtils.copyProperties(announcement, vo);
        if (author != null) {
            vo.setAuthorName(StringUtils.defaultIfBlank(author.getUserName(), author.getUserAccount()));
            vo.setAuthorAvatar(author.getUserAvatar());
            vo.setOfficial("admin".equals(author.getUserRole()));
        }
        vo.setReadStatus(read != null);
        vo.setReadTime(read == null ? null : read.getReadTime());
        return vo;
    }

    private Map<Long, User> getAuthorMap(List<Announcement> announcements) {
        Set<Long> authorIds = announcements.stream()
                .map(Announcement::getCreateUserId)
                .filter(java.util.Objects::nonNull)
                .collect(Collectors.toSet());
        if (authorIds.isEmpty()) {
            return Collections.emptyMap();
        }
        return userService.listByIds(authorIds).stream()
                .collect(Collectors.toMap(User::getId, Function.identity(), (a, b) -> a));
    }
}
