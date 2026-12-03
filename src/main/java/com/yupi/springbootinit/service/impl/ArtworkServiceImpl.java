package com.yupi.springbootinit.service.impl;

import cn.hutool.core.collection.CollUtil;
import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.baomidou.mybatisplus.core.conditions.query.QueryWrapper;
import com.baomidou.mybatisplus.core.conditions.update.UpdateWrapper;
import com.baomidou.mybatisplus.extension.plugins.pagination.Page;
import com.baomidou.mybatisplus.extension.service.impl.ServiceImpl;
import com.yupi.springbootinit.common.ErrorCode;
import com.yupi.springbootinit.constant.CommonConstant;
import com.yupi.springbootinit.exception.BusinessException;
import com.yupi.springbootinit.exception.ThrowUtils;
import com.yupi.springbootinit.mapper.ArtworkAccessMapper;
import com.yupi.springbootinit.mapper.ArtworkFavoriteMapper;
import com.yupi.springbootinit.mapper.ArtworkMapper;
import com.yupi.springbootinit.mapper.ArtworkTagMapper;
import com.yupi.springbootinit.mapper.CategoryMapper;
import com.yupi.springbootinit.mapper.CategoryTagMapper;
import com.yupi.springbootinit.mapper.TagMapper;
import com.yupi.springbootinit.model.dto.artwork.ArtworkAddRequest;
import com.yupi.springbootinit.model.dto.artwork.ArtworkFavoriteRequest;
import com.yupi.springbootinit.model.dto.artwork.ArtworkQueryRequest;
import com.yupi.springbootinit.model.dto.artwork.ArtworkUpdateRequest;
import com.yupi.springbootinit.model.entity.Artwork;
import com.yupi.springbootinit.model.entity.ArtworkAccess;
import com.yupi.springbootinit.model.entity.ArtworkFavorite;
import com.yupi.springbootinit.model.entity.ArtworkTag;
import com.yupi.springbootinit.model.entity.Category;
import com.yupi.springbootinit.model.entity.CategoryTag;
import com.yupi.springbootinit.model.entity.Tag;
import com.yupi.springbootinit.model.entity.User;
import com.yupi.springbootinit.model.enums.ArtworkStatusEnum;
import com.yupi.springbootinit.model.enums.MemberLevelEnum;
import com.yupi.springbootinit.model.vo.CategoryVO;
import com.yupi.springbootinit.model.vo.TagVO;
import com.yupi.springbootinit.model.vo.artwork.ArtworkDetailVO;
import com.yupi.springbootinit.model.vo.artwork.ArtworkDeconstructionVO;
import com.yupi.springbootinit.model.vo.artwork.ArtworkHomeOverviewVO;
import com.yupi.springbootinit.model.vo.artwork.ArtworkListVO;
import com.yupi.springbootinit.model.vo.artwork.ArtworkVO;
import com.yupi.springbootinit.service.ArtworkService;
import com.yupi.springbootinit.service.UserService;
import com.yupi.springbootinit.utils.SqlUtils;
import com.yupi.springbootinit.utils.ImageDimensionUtils;
import java.math.BigDecimal;
import java.util.ArrayList;
import java.util.Calendar;
import java.util.Collections;
import java.util.Date;
import java.util.HashMap;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.stream.Collectors;
import jakarta.annotation.Resource;
import org.apache.commons.lang3.StringUtils;
import org.springframework.beans.BeanUtils;
import org.springframework.dao.DuplicateKeyException;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import lombok.extern.slf4j.Slf4j;

@Service
@Slf4j
public class ArtworkServiceImpl extends ServiceImpl<ArtworkMapper, Artwork> implements ArtworkService {

    private static final Set<String> DEVICE_FRAMES = new LinkedHashSet<>(
            java.util.Arrays.asList("app", "website", "none"));

    @Resource
    private CategoryMapper categoryMapper;

    @Resource
    private CategoryTagMapper categoryTagMapper;

    @Resource
    private TagMapper tagMapper;

    @Resource
    private ArtworkTagMapper artworkTagMapper;

    @Resource
    private ArtworkAccessMapper artworkAccessMapper;

    @Resource
    private ArtworkFavoriteMapper artworkFavoriteMapper;

    @Resource
    private UserService userService;

    private final ObjectMapper objectMapper = new ObjectMapper();

    @Override
    @Transactional(rollbackFor = Exception.class)
    public long addArtwork(ArtworkAddRequest artworkAddRequest, User loginUser) {
        ThrowUtils.throwIf(artworkAddRequest == null, ErrorCode.PARAMS_ERROR);
        String externalKey = StringUtils.trimToNull(artworkAddRequest.getExternalKey());
        artworkAddRequest.setExternalKey(externalKey);
        if (externalKey != null) {
            Artwork existingArtwork = this.lambdaQuery()
                    .eq(Artwork::getExternalKey, externalKey)
                    .one();
            if (existingArtwork != null) {
                return existingArtwork.getId();
            }
        }
        Artwork artwork = new Artwork();
        BeanUtils.copyProperties(artworkAddRequest, artwork);
        artwork.setIsDeconstructed(artwork.getIsDeconstructed() == null ? 0 : artwork.getIsDeconstructed());
        artwork.setDeviceFrame(StringUtils.defaultIfBlank(artwork.getDeviceFrame(), "website").toLowerCase());
        artwork.setPointsPrice(artwork.getPointsPrice() == null ? 100 : artwork.getPointsPrice());
        fillArtworkImageDimensions(artwork);
        validateArtwork(artwork, artworkAddRequest.getTagIdList());
        validateArtworkDeconstruction(artwork, null);
        artwork.setUserId(loginUser.getId());
        artwork.setViewCount(0);
        artwork.setSort(artwork.getSort() == null ? 0 : artwork.getSort());
        artwork.setStatus(artwork.getStatus() == null ? ArtworkStatusEnum.DRAFT.getValue() : artwork.getStatus());
        artwork.setMemberOnly(artwork.getMemberOnly() == null ? 0 : artwork.getMemberOnly());
        boolean result;
        try {
            result = this.save(artwork);
        } catch (DuplicateKeyException e) {
            if (externalKey == null) {
                throw e;
            }
            Artwork existingArtwork = this.lambdaQuery()
                    .eq(Artwork::getExternalKey, externalKey)
                    .one();
            if (existingArtwork == null) {
                throw e;
            }
            return existingArtwork.getId();
        }
        ThrowUtils.throwIf(!result, ErrorCode.OPERATION_ERROR, "作品创建失败");
        saveArtworkTags(artwork.getId(), artworkAddRequest.getTagIdList());
        return artwork.getId();
    }

    @Override
    @Transactional(rollbackFor = Exception.class)
    public boolean updateArtwork(ArtworkUpdateRequest artworkUpdateRequest, User loginUser) {
        ThrowUtils.throwIf(artworkUpdateRequest == null || artworkUpdateRequest.getId() == null, ErrorCode.PARAMS_ERROR);
        Artwork oldArtwork = this.getById(artworkUpdateRequest.getId());
        ThrowUtils.throwIf(oldArtwork == null, ErrorCode.NOT_FOUND_ERROR, "作品不存在");
        Artwork artwork = new Artwork();
        BeanUtils.copyProperties(artworkUpdateRequest, artwork);
        // Artwork follows a single-row lifecycle. Any edit requires an explicit republish.
        artwork.setStatus(ArtworkStatusEnum.DRAFT.getValue());
        boolean coverChanged = StringUtils.isNotBlank(artwork.getCoverUrl())
                && !StringUtils.equals(artwork.getCoverUrl(), oldArtwork.getCoverUrl());
        boolean needsDimensions = coverChanged
                || oldArtwork.getImageWidth() == null || oldArtwork.getImageHeight() == null
                || oldArtwork.getImageWidth() <= 0 || oldArtwork.getImageHeight() <= 0;
        boolean dimensionsResolved = !needsDimensions || fillArtworkImageDimensions(artwork);
        validateArtwork(artwork, artworkUpdateRequest.getTagIdList());
        validateArtworkDeconstruction(artwork, oldArtwork);
        boolean result = this.updateById(artwork);
        ThrowUtils.throwIf(!result, ErrorCode.OPERATION_ERROR, "作品更新失败");
        if (coverChanged && !dimensionsResolved) {
            this.lambdaUpdate().eq(Artwork::getId, artwork.getId())
                    .set(Artwork::getImageWidth, null)
                    .set(Artwork::getImageHeight, null)
                    .update();
        }
        artworkTagMapper.delete(new QueryWrapper<ArtworkTag>().eq("artworkId", artwork.getId()));
        saveArtworkTags(artwork.getId(), artworkUpdateRequest.getTagIdList());
        return true;
    }

    @Override
    @Transactional(rollbackFor = Exception.class)
    public boolean deleteArtwork(long id) {
        ThrowUtils.throwIf(id <= 0, ErrorCode.PARAMS_ERROR);
        boolean result = this.removeById(id);
        ThrowUtils.throwIf(!result, ErrorCode.OPERATION_ERROR, "作品删除失败");
        artworkTagMapper.delete(new QueryWrapper<ArtworkTag>().eq("artworkId", id));
        return true;
    }

    @Override
    public Boolean publishArtworkBatch(List<Long> ids) {
        if (CollUtil.isEmpty(ids)) {
            throw new BusinessException(ErrorCode.PARAMS_ERROR);
        }
        List<Long> distinctIds = ids.stream()
                .filter(id -> id != null && id > 0)
                .distinct()
                .collect(Collectors.toList());
        if (CollUtil.isEmpty(distinctIds)) {
            throw new BusinessException(ErrorCode.PARAMS_ERROR);
        }
        for (Long id : distinctIds) {
            Artwork updateArtwork = new Artwork();
            updateArtwork.setId(id);
            updateArtwork.setStatus(ArtworkStatusEnum.PUBLISHED.getValue());
            updateArtwork.setUpdateTime(new Date());
            this.updateById(updateArtwork);
        }
        return true;
    }

    @Override
    @Transactional(rollbackFor = Exception.class)
    public Boolean offlineArtworkBatch(List<Long> ids) {
        List<Long> distinctIds = normalizeBatchArtworkIds(ids);
        boolean result = this.lambdaUpdate()
                .in(Artwork::getId, distinctIds)
                .set(Artwork::getStatus, ArtworkStatusEnum.DRAFT.getValue())
                .set(Artwork::getUpdateTime, new Date())
                .update();
        ThrowUtils.throwIf(!result, ErrorCode.OPERATION_ERROR, "作品批量下架失败");
        return true;
    }

    @Override
    @Transactional(rollbackFor = Exception.class)
    public Boolean updateArtworkMemberOnlyBatch(List<Long> ids, Integer memberOnly) {
        ThrowUtils.throwIf(memberOnly == null || (memberOnly != 0 && memberOnly != 1),
                ErrorCode.PARAMS_ERROR, "memberOnly 只能为 0 或 1");
        List<Long> distinctIds = normalizeBatchArtworkIds(ids);
        boolean result = this.lambdaUpdate()
                .in(Artwork::getId, distinctIds)
                .set(Artwork::getMemberOnly, memberOnly)
                .set(Artwork::getUpdateTime, new Date())
                .update();
        ThrowUtils.throwIf(!result, ErrorCode.OPERATION_ERROR, "作品会员权限批量更新失败");
        return true;
    }

    private List<Long> normalizeBatchArtworkIds(List<Long> ids) {
        if (CollUtil.isEmpty(ids)) {
            throw new BusinessException(ErrorCode.PARAMS_ERROR);
        }
        List<Long> distinctIds = ids.stream()
                .filter(id -> id != null && id > 0)
                .distinct()
                .collect(Collectors.toList());
        if (CollUtil.isEmpty(distinctIds)) {
            throw new BusinessException(ErrorCode.PARAMS_ERROR);
        }
        return distinctIds;
    }

    @Override
    public Page<ArtworkVO> listArtworkVOByPage(ArtworkQueryRequest artworkQueryRequest, User loginUser, boolean adminView) {
        ArtworkQueryRequest safeRequest = artworkQueryRequest == null ? new ArtworkQueryRequest() : artworkQueryRequest;
        QueryWrapper<Artwork> queryWrapper = buildArtworkQueryWrapper(safeRequest, adminView);
        if (queryWrapper == null) {
            return new Page<>(safeRequest.getCurrent(), safeRequest.getPageSize(), 0);
        }
        Page<Artwork> artworkPage = this.page(new Page<>(safeRequest.getCurrent(), safeRequest.getPageSize()), queryWrapper);
        Page<ArtworkVO> artworkVOPage = new Page<>(safeRequest.getCurrent(), safeRequest.getPageSize(),
                artworkPage.getTotal());
        artworkVOPage.setRecords(buildArtworkVOList(artworkPage.getRecords(), loginUser));
        if (!adminView) {
            artworkVOPage.getRecords().forEach(item -> {
                item.setSourceZipUrl(null);
                if (!Boolean.TRUE.equals(item.getCanAccessPrompt())) item.setPromptContent(null);
            });
        }
        return artworkVOPage;
    }

    @Override
    @Transactional(rollbackFor = Exception.class)
    public Boolean addFavorite(ArtworkFavoriteRequest request, User loginUser) {
        Long artworkId = normalizeFavoriteArtworkId(request);
        getPublishedArtwork(artworkId);
        Date now = new Date();

        ArtworkFavorite existing = getFavoriteRecord(loginUser.getId(), artworkId);
        if (existing != null) {
            if (existing.getIsDelete() == null || existing.getIsDelete() == 0) {
                return true;
            }
            boolean restored = artworkFavoriteMapper.restoreByUserAndArtwork(loginUser.getId(), artworkId) > 0;
            ThrowUtils.throwIf(!restored, ErrorCode.OPERATION_ERROR);
            return true;
        }

        ArtworkFavorite favorite = new ArtworkFavorite();
        favorite.setUserId(loginUser.getId());
        favorite.setArtworkId(artworkId);
        favorite.setCreateTime(now);
        favorite.setUpdateTime(now);
        favorite.setIsDelete(0);
        boolean result;
        try {
            result = artworkFavoriteMapper.insert(favorite) > 0;
        } catch (DuplicateKeyException e) {
            result = artworkFavoriteMapper.restoreByUserAndArtwork(loginUser.getId(), artworkId) > 0;
        }
        ThrowUtils.throwIf(!result, ErrorCode.OPERATION_ERROR);
        return true;
    }

    @Override
    @Transactional(rollbackFor = Exception.class)
    public Boolean cancelFavorite(ArtworkFavoriteRequest request, User loginUser) {
        Long artworkId = normalizeFavoriteArtworkIdForCancel(request);
        artworkFavoriteMapper.update(null, new UpdateWrapper<ArtworkFavorite>()
                .eq("userId", loginUser.getId())
                .eq("artworkId", artworkId)
                .eq("isDelete", 0)
                .set("isDelete", 1)
                .set("updateTime", new Date()));
        return true;
    }

    @Override
    public Boolean isFavorited(Long artworkId, User loginUser) {
        if (artworkId == null || artworkId <= 0) {
            throw new BusinessException(ErrorCode.PARAMS_ERROR);
        }
        return isFavoritedByUser(artworkId, loginUser.getId());
    }

    @Override
    public Page<ArtworkListVO> listMyFavoriteArtworkVOByPage(ArtworkQueryRequest request, User loginUser) {
        ArtworkQueryRequest safeRequest = request == null ? new ArtworkQueryRequest() : request;
        long current = Math.max(safeRequest.getCurrent(), 1);
        long pageSize = Math.min(Math.max(safeRequest.getPageSize(), 1), 50);
        QueryWrapper<Artwork> queryWrapper = buildArtworkQueryWrapper(safeRequest, false);
        if (queryWrapper == null) {
            return new Page<>(current, pageSize, 0);
        }
        queryWrapper.inSql("id", "SELECT artworkId FROM artwork_favorite WHERE userId = "
                + loginUser.getId() + " AND isDelete = 0");
        Page<Artwork> page = this.page(new Page<>(current, pageSize), queryWrapper);
        Page<ArtworkListVO> voPage = new Page<>(current, pageSize, page.getTotal());
        voPage.setRecords(toArtworkListVOList(buildArtworkVOList(page.getRecords(), loginUser)));
        return voPage;
    }

    private static final int HOME_OVERVIEW_MIN_ITEMS = 12;
    private static final int HOME_OVERVIEW_FALLBACK_LIMIT = 24;
    private static final String[] ARTWORK_LIST_SELECT_COLUMNS = {
            "id", "externalKey", "title", "titleEn", "summary", "summaryEn", "description",
            "coverUrl", "videoUrl", "imageWidth", "imageHeight", "promptContent", "categoryId",
            "cashPrice", "pointsPrice", "memberOnly", "status", "htmlUrl", "sourceZipUrl",
            "isDeconstructed", "deviceFrame", "userId", "viewCount", "sort",
            "createTime", "updateTime", "isDelete"
    };

    @Override
    public ArtworkHomeOverviewVO getHomeOverview(User loginUser) {
        Date recentThreeDaysStart = getRecentThreeDaysStart();
        QueryWrapper<Artwork> publishedWrapper = new QueryWrapper<Artwork>()
                .eq("status", ArtworkStatusEnum.PUBLISHED.getValue())
                .eq("isDelete", 0);
        QueryWrapper<Artwork> recentWrapper = new QueryWrapper<Artwork>()
                .select(ARTWORK_LIST_SELECT_COLUMNS)
                .eq("status", ArtworkStatusEnum.PUBLISHED.getValue())
                .eq("isDelete", 0)
                .ge("createTime", recentThreeDaysStart)
                .orderByDesc("createTime", "id");

        List<Artwork> recentArtworks = this.list(recentWrapper);
        long recentThreeDaysCount = recentArtworks == null ? 0L : recentArtworks.size();
        List<Artwork> displayArtworks = recentArtworks;
        if (recentThreeDaysCount < HOME_OVERVIEW_MIN_ITEMS) {
            QueryWrapper<Artwork> fallbackWrapper = new QueryWrapper<Artwork>()
                    .select(ARTWORK_LIST_SELECT_COLUMNS)
                    .eq("status", ArtworkStatusEnum.PUBLISHED.getValue())
                    .eq("isDelete", 0)
                    .orderByDesc("createTime", "id")
                    .last("LIMIT " + HOME_OVERVIEW_FALLBACK_LIMIT);
            List<Artwork> fallbackArtworks = this.list(fallbackWrapper);
            if (CollUtil.isNotEmpty(fallbackArtworks)) {
                displayArtworks = fallbackArtworks;
            }
        }

        List<ArtworkListVO> recentItems = toArtworkListVOList(buildArtworkVOList(displayArtworks, loginUser));

        ArtworkHomeOverviewVO overview = new ArtworkHomeOverviewVO();
        overview.setTotalCount(this.count(publishedWrapper));
        overview.setRecentThreeDaysCount(recentThreeDaysCount);
        overview.setRecentItems(recentItems);
        return overview;
    }

    private Date getRecentThreeDaysStart() {
        Calendar calendar = Calendar.getInstance();
        calendar.set(Calendar.HOUR_OF_DAY, 0);
        calendar.set(Calendar.MINUTE, 0);
        calendar.set(Calendar.SECOND, 0);
        calendar.set(Calendar.MILLISECOND, 0);
        calendar.add(Calendar.DATE, -2);
        return calendar.getTime();
    }

    private QueryWrapper<Artwork> buildArtworkQueryWrapper(ArtworkQueryRequest safeRequest, boolean adminView) {
        QueryWrapper<Artwork> queryWrapper = new QueryWrapper<>();
        queryWrapper.select(ARTWORK_LIST_SELECT_COLUMNS);
        if (!adminView) {
            queryWrapper.eq("status", ArtworkStatusEnum.PUBLISHED.getValue());
        } else if (safeRequest.getStatus() != null) {
            queryWrapper.eq("status", safeRequest.getStatus());
        }
        queryWrapper.eq(safeRequest.getCategoryId() != null, "categoryId", safeRequest.getCategoryId());
        queryWrapper.eq(safeRequest.getMemberOnly() != null, "memberOnly", safeRequest.getMemberOnly());
        if (StringUtils.isNotBlank(safeRequest.getSearchText())) {
            queryWrapper.and(wrapper -> wrapper.like("title", safeRequest.getSearchText())
                    .or()
                    .like("titleEn", safeRequest.getSearchText())
                    .or()
                    .like("summary", safeRequest.getSearchText())
                    .or()
                    .like("summaryEn", safeRequest.getSearchText())
                    .or()
                    .like("description", safeRequest.getSearchText()));
        }
        if (CollUtil.isNotEmpty(safeRequest.getTagIdList())) {
            List<ArtworkTag> artworkTagList = artworkTagMapper.selectList(
                    new QueryWrapper<ArtworkTag>().in("tagId", safeRequest.getTagIdList()));
            if (CollUtil.isEmpty(artworkTagList)) {
                return null;
            }
            List<Long> artworkIdList = artworkTagList.stream().map(ArtworkTag::getArtworkId).distinct()
                    .collect(Collectors.toList());
            queryWrapper.in("id", artworkIdList);
        }
        if (StringUtils.isNotBlank(safeRequest.getTagName())) {
            List<Tag> tagList = tagMapper.selectList(
                    new QueryWrapper<Tag>().like("name", safeRequest.getTagName()));
            if (CollUtil.isEmpty(tagList)) {
                return null;
            }
            List<Long> tagIdList = tagList.stream().map(Tag::getId).collect(Collectors.toList());
            List<ArtworkTag> artworkTagList = artworkTagMapper.selectList(
                    new QueryWrapper<ArtworkTag>().in("tagId", tagIdList));
            if (CollUtil.isEmpty(artworkTagList)) {
                return null;
            }
            List<Long> artworkIdList = artworkTagList.stream().map(ArtworkTag::getArtworkId).distinct()
                    .collect(Collectors.toList());
            queryWrapper.in("id", artworkIdList);
        }
        if ("hot".equals(safeRequest.getSortField())) {
            queryWrapper.last(com.yupi.springbootinit.service.ResourceAnalyticsService.hotOrder("artwork", safeRequest.getHotDays()));
            return queryWrapper;
        }
        String sortField = safeRequest.getSortField();
        String sortOrder = safeRequest.getSortOrder();
        queryWrapper.orderBy(SqlUtils.validSortField(sortField),
                CommonConstant.SORT_ORDER_ASC.equals(sortOrder), sortField);
        queryWrapper.orderByDesc("sort", "id");
        return queryWrapper;
    }

    @Override
    public ArtworkDetailVO getArtworkDetail(Long artworkId, User loginUser, boolean adminView) {
        ArtworkDetailVO artworkDetailVO = buildArtworkDetail(artworkId, loginUser, adminView);
        this.lambdaUpdate().eq(Artwork::getId, artworkId)
                .setSql("viewCount = IFNULL(viewCount, 0) + 1")
                .update();
        return artworkDetailVO;
    }

    @Override
    public ArtworkDetailVO getPublicArtworkSnapshot(Long artworkId) {
        return buildArtworkDetail(artworkId, null, false);
    }

    private ArtworkDetailVO buildArtworkDetail(Long artworkId, User loginUser, boolean adminView) {
        ThrowUtils.throwIf(artworkId == null || artworkId <= 0, ErrorCode.PARAMS_ERROR);
        Artwork artwork = this.getById(artworkId);
        ThrowUtils.throwIf(artwork == null, ErrorCode.NOT_FOUND_ERROR, "作品不存在");
        if (!adminView && !ArtworkStatusEnum.PUBLISHED.getValue().equals(artwork.getStatus())) {
            throw new BusinessException(ErrorCode.NO_AUTH_ERROR, "作品未发布");
        }
        ArtworkDetailVO artworkDetailVO = new ArtworkDetailVO();
        BeanUtils.copyProperties(buildArtworkVO(artwork, loginUser), artworkDetailVO);
        artworkDetailVO.setDescription(artwork.getDescription());
        boolean canAccess = Boolean.TRUE.equals(artworkDetailVO.getCanAccessPrompt());
        artworkDetailVO.setPromptContent(canAccess ? artwork.getPromptContent() : null);
        if (!adminView) artworkDetailVO.setSourceZipUrl(null);
        artworkDetailVO.setAccessReason(Boolean.TRUE.equals(artworkDetailVO.getPermanentlyUnlocked())
                ? "permanent_unlock" : resolveAccessReason(artwork, loginUser, canAccess));
        return artworkDetailVO;
    }

    @Override
    public ArtworkDeconstructionVO getArtworkDeconstruction(Long artworkId, User loginUser, boolean adminView) {
        ThrowUtils.throwIf(artworkId == null || artworkId <= 0, ErrorCode.PARAMS_ERROR);
        Artwork artwork = this.getById(artworkId);
        ThrowUtils.throwIf(artwork == null, ErrorCode.NOT_FOUND_ERROR, "作品不存在");
        if (!adminView) {
            ThrowUtils.throwIf(!ArtworkStatusEnum.PUBLISHED.getValue().equals(artwork.getStatus()),
                    ErrorCode.NO_AUTH_ERROR, "作品未发布");
            ThrowUtils.throwIf(!Integer.valueOf(1).equals(artwork.getIsDeconstructed()),
                    ErrorCode.NOT_FOUND_ERROR, "该作品暂未发布深度解构");
            ThrowUtils.throwIf(!hasArtworkAccess(artworkId, loginUser), ErrorCode.NO_AUTH_ERROR,
                    "请先解锁该作品后查看深度解构");
        }
        ArtworkDeconstructionVO result = new ArtworkDeconstructionVO();
        result.setId(artwork.getId());
        result.setTitle(artwork.getTitle());
        result.setIsDeconstructed(artwork.getIsDeconstructed());
        result.setDeviceFrame(StringUtils.defaultIfBlank(artwork.getDeviceFrame(), "website"));
        result.setDeconstructedPrompt(artwork.getDeconstructedPrompt());
        result.setPromptData(parseJson(artwork.getPromptData(), "promptData"));
        result.setPartsData(parseJson(artwork.getPartsData(), "partsData"));
        result.setAssetsData(parseJson(artwork.getAssetsData(), "assetsData"));
        result.setHtmlUrl(artwork.getHtmlUrl());
        result.setStandaloneHtml(artwork.getStandaloneHtml());
        return result;
    }

    @Override
    public String getArtworkPromptContent(Long artworkId, User loginUser) {
        ThrowUtils.throwIf(artworkId == null || artworkId <= 0, ErrorCode.PARAMS_ERROR);
        Artwork artwork = this.getById(artworkId);
        ThrowUtils.throwIf(artwork == null, ErrorCode.NOT_FOUND_ERROR, "作品不存在");
        ThrowUtils.throwIf(!ArtworkStatusEnum.PUBLISHED.getValue().equals(artwork.getStatus()),
                ErrorCode.NO_AUTH_ERROR, "作品未发布");
        ThrowUtils.throwIf(!hasArtworkAccess(artworkId, loginUser), ErrorCode.NO_AUTH_ERROR,
                "请开通会员解锁该作品");
        this.lambdaUpdate().eq(Artwork::getId, artworkId)
                .setSql("viewCount = IFNULL(viewCount, 0) + 1")
                .update();
        return artwork.getPromptContent();
    }

    @Override
    public String getArtworkSourceZipUrl(Long artworkId, User loginUser) {
        ThrowUtils.throwIf(artworkId == null || artworkId <= 0, ErrorCode.PARAMS_ERROR);
        Artwork artwork = this.getById(artworkId);
        ThrowUtils.throwIf(artwork == null, ErrorCode.NOT_FOUND_ERROR, "作品不存在");
        ThrowUtils.throwIf(!ArtworkStatusEnum.PUBLISHED.getValue().equals(artwork.getStatus()),
                ErrorCode.NO_AUTH_ERROR, "作品未发布");
        ThrowUtils.throwIf(StringUtils.isBlank(artwork.getSourceZipUrl()), ErrorCode.NOT_FOUND_ERROR,
                "该作品暂未提供源码");
        ThrowUtils.throwIf(!hasArtworkAccess(artworkId, loginUser), ErrorCode.NO_AUTH_ERROR,
                "请开通会员解锁该作品");
        return artwork.getSourceZipUrl();
    }

    @Override
    public boolean hasArtworkAccess(Long artworkId, User loginUser) {
        if (artworkId == null) {
            return false;
        }
        Artwork artwork = this.getById(artworkId);
        if (artwork == null || !ArtworkStatusEnum.PUBLISHED.getValue().equals(artwork.getStatus())
                || Integer.valueOf(1).equals(artwork.getIsDelete())) {
            return false;
        }
        if (artwork.getMemberOnly() == null || artwork.getMemberOnly() == 0) {
            return true;
        }
        if (loginUser == null) {
            return false;
        }
        return hasMemberAccess(artwork, loginUser)
                || !artworkAccessMapper.selectPermanentArtworkIds(loginUser.getId(),
                        Collections.singletonList(artworkId)).isEmpty();
    }

    @Override
    @Transactional(rollbackFor = Exception.class)
    public void grantArtworkAccess(Long artworkId, Long userId, Long orderId, String accessType) {
        Long count = artworkAccessMapper.selectCount(new QueryWrapper<ArtworkAccess>()
                .eq("artworkId", artworkId)
                .eq("userId", userId));
        if (count != null && count > 0) {
            return;
        }
        ArtworkAccess artworkAccess = new ArtworkAccess();
        artworkAccess.setArtworkId(artworkId);
        artworkAccess.setUserId(userId);
        artworkAccess.setOrderId(orderId);
        artworkAccess.setAccessType(accessType);
        ThrowUtils.throwIf(artworkAccessMapper.insert(artworkAccess) != 1,
                ErrorCode.OPERATION_ERROR, "作品授权失败");
    }

    private void validateArtwork(Artwork artwork, List<Long> tagIdList) {
        ThrowUtils.throwIf(artwork == null, ErrorCode.PARAMS_ERROR);
        ThrowUtils.throwIf(StringUtils.isBlank(artwork.getTitle()), ErrorCode.PARAMS_ERROR, "作品标题不能为空");
        ThrowUtils.throwIf(StringUtils.length(artwork.getTitle()) > 128, ErrorCode.PARAMS_ERROR, "作品标题过长");
        ThrowUtils.throwIf(artwork.getCategoryId() == null, ErrorCode.PARAMS_ERROR, "分类不能为空");
        Category category = categoryMapper.selectById(artwork.getCategoryId());
        ThrowUtils.throwIf(category == null, ErrorCode.PARAMS_ERROR, "分类不存在");
        ThrowUtils.throwIf(StringUtils.length(artwork.getExternalKey()) > 128, ErrorCode.PARAMS_ERROR,
                "外部幂等标识不能超过 128 个字符");
        if (artwork.getCashPrice() != null) {
            ThrowUtils.throwIf(artwork.getCashPrice().compareTo(BigDecimal.ZERO) < 0, ErrorCode.PARAMS_ERROR,
                    "现金价格不能小于 0");
        }
        if (artwork.getPointsPrice() != null) {
            ThrowUtils.throwIf(artwork.getPointsPrice() < 0, ErrorCode.PARAMS_ERROR, "积分价格不能小于 0");
        }
        ThrowUtils.throwIf(CollUtil.isEmpty(tagIdList), ErrorCode.PARAMS_ERROR, "二级标签不能为空");
        Set<Long> distinctTagIds = new LinkedHashSet<>(tagIdList);
        ThrowUtils.throwIf(distinctTagIds.size() != 1, ErrorCode.PARAMS_ERROR, "作品只能选择一个二级标签");
        List<Tag> tagList = tagMapper.selectBatchIds(distinctTagIds);
        ThrowUtils.throwIf(tagList.size() != distinctTagIds.size(), ErrorCode.PARAMS_ERROR, "标签不存在");
        Long relationCount = categoryTagMapper.selectCount(new QueryWrapper<CategoryTag>()
                .eq("categoryId", artwork.getCategoryId())
                .in("tagId", distinctTagIds));
        ThrowUtils.throwIf(relationCount == null || relationCount != distinctTagIds.size(),
                ErrorCode.PARAMS_ERROR, "二级标签不属于当前分类");
    }

    private void validateArtworkDeconstruction(Artwork artwork, Artwork existing) {
        Integer enabled = firstNonNull(artwork.getIsDeconstructed(),
                existing == null ? null : existing.getIsDeconstructed());
        String deviceFrame = firstNonBlank(artwork.getDeviceFrame(),
                existing == null ? null : existing.getDeviceFrame());
        ThrowUtils.throwIf(enabled != null && enabled != 0 && enabled != 1,
                ErrorCode.PARAMS_ERROR, "isDeconstructed 只能为 0 或 1");
        if (StringUtils.isNotBlank(deviceFrame)) {
            deviceFrame = deviceFrame.trim().toLowerCase();
            ThrowUtils.throwIf(!DEVICE_FRAMES.contains(deviceFrame), ErrorCode.PARAMS_ERROR,
                    "deviceFrame 只能为 app、website 或 none");
            if (StringUtils.isNotBlank(artwork.getDeviceFrame())) artwork.setDeviceFrame(deviceFrame);
        }

        String promptData = firstNonBlank(artwork.getPromptData(), existing == null ? null : existing.getPromptData());
        String partsData = firstNonBlank(artwork.getPartsData(), existing == null ? null : existing.getPartsData());
        String assetsData = firstNonBlank(artwork.getAssetsData(), existing == null ? null : existing.getAssetsData());
        validateJson(promptData, "promptData");
        validateJson(partsData, "partsData");
        validateJson(assetsData, "assetsData");

        if (Integer.valueOf(1).equals(enabled)) {
            ThrowUtils.throwIf(StringUtils.isBlank(firstNonBlank(artwork.getDeconstructedPrompt(),
                    existing == null ? null : existing.getDeconstructedPrompt())), ErrorCode.PARAMS_ERROR,
                    "启用深度解构前必须填写完整解构 Prompt");
            ThrowUtils.throwIf(StringUtils.isBlank(promptData), ErrorCode.PARAMS_ERROR,
                    "启用深度解构前必须填写设计令牌");
            ThrowUtils.throwIf(StringUtils.isBlank(partsData), ErrorCode.PARAMS_ERROR,
                    "启用深度解构前必须填写核心零件");
            ThrowUtils.throwIf(StringUtils.isBlank(assetsData), ErrorCode.PARAMS_ERROR,
                    "启用深度解构前必须填写设计资产");
            String htmlUrl = firstNonBlank(artwork.getHtmlUrl(), existing == null ? null : existing.getHtmlUrl());
            String legacyStandaloneHtml = firstNonBlank(artwork.getStandaloneHtml(),
                    existing == null ? null : existing.getStandaloneHtml());
            ThrowUtils.throwIf(StringUtils.isBlank(htmlUrl) && StringUtils.isBlank(legacyStandaloneHtml),
                    ErrorCode.PARAMS_ERROR, "启用深度解构前必须上传独立 HTML");
        }
    }

    private void validateJson(String value, String fieldName) {
        if (StringUtils.isBlank(value)) return;
        try {
            objectMapper.readTree(value);
        } catch (Exception exception) {
            throw new BusinessException(ErrorCode.PARAMS_ERROR, fieldName + " 必须是合法 JSON");
        }
    }

    private JsonNode parseJson(String value, String fieldName) {
        if (StringUtils.isBlank(value)) return null;
        try {
            return objectMapper.readTree(value);
        } catch (Exception exception) {
            log.error("Invalid artwork deconstruction JSON in {}", fieldName, exception);
            throw new BusinessException(ErrorCode.SYSTEM_ERROR, "作品解构数据格式错误");
        }
    }

    private <T> T firstNonNull(T value, T fallback) {
        return value == null ? fallback : value;
    }

    private String firstNonBlank(String value, String fallback) {
        return StringUtils.isBlank(value) ? fallback : value;
    }

    private void saveArtworkTags(Long artworkId, List<Long> tagIdList) {
        if (artworkId == null || CollUtil.isEmpty(tagIdList)) {
            return;
        }
        Set<Long> distinctTagIds = new LinkedHashSet<>(tagIdList);
        for (Long tagId : distinctTagIds) {
            ArtworkTag artworkTag = new ArtworkTag();
            artworkTag.setArtworkId(artworkId);
            artworkTag.setTagId(tagId);
            artworkTagMapper.insert(artworkTag);
        }
    }

    private List<ArtworkVO> buildArtworkVOList(List<Artwork> artworkList, User loginUser) {
        if (CollUtil.isEmpty(artworkList)) {
            return new ArrayList<>();
        }
        List<Long> categoryIds = artworkList.stream().map(Artwork::getCategoryId).distinct().collect(Collectors.toList());
        List<Long> artworkIds = artworkList.stream().map(Artwork::getId).collect(Collectors.toList());
        Map<Long, CategoryVO> categoryMap = buildCategoryMap(categoryIds);
        Map<Long, List<TagVO>> artworkTagMap = buildArtworkTagMap(artworkIds);
        Set<Long> unlockedIds = loginUser == null ? Collections.emptySet()
                : new LinkedHashSet<>(artworkAccessMapper.selectPermanentArtworkIds(loginUser.getId(), artworkIds));
        List<ArtworkVO> artworkVOList = artworkList.stream().map(artwork -> {
            ArtworkVO artworkVO = new ArtworkVO();
            BeanUtils.copyProperties(artwork, artworkVO);
            fillArtworkAspectRatio(artworkVO);
            CategoryVO categoryVO = categoryMap.get(artwork.getCategoryId());
            List<TagVO> tags = artworkTagMap.getOrDefault(artwork.getId(), Collections.emptyList());
            artworkVO.setCategory(categoryVO);
            artworkVO.setTagList(tags);
            boolean canAccess = ArtworkStatusEnum.PUBLISHED.getValue().equals(artwork.getStatus())
                    && !Integer.valueOf(1).equals(artwork.getIsDelete())
                    && (artwork.getMemberOnly() == null || artwork.getMemberOnly() == 0
                    || hasMemberAccess(artwork, loginUser) || unlockedIds.contains(artwork.getId()));
            artworkVO.setCanAccessPrompt(canAccess);
            artworkVO.setPermanentlyUnlocked(unlockedIds.contains(artwork.getId()));
            boolean hasSourceCode = StringUtils.isNotBlank(artwork.getSourceZipUrl());
            artworkVO.setHasSourceCode(hasSourceCode);

            String rawCategoryName = categoryVO == null ? null : categoryVO.getName();
            String primaryTagName = tags.isEmpty() ? null : tags.get(0).getName();
            List<String> tagNames = tags.stream().map(TagVO::getName).collect(Collectors.toList());
            String resolvedTitleEn = StringUtils.isNotBlank(artwork.getTitleEn())
                    ? artwork.getTitleEn().trim()
                    : com.yupi.springbootinit.seo.ArtworkEnglishSeoHelper.resolveTitleEn(
                            artwork.getId(), artwork.getTitle(), rawCategoryName, primaryTagName);
            String resolvedSummaryEn = StringUtils.isNotBlank(artwork.getSummaryEn())
                    ? artwork.getSummaryEn().trim()
                    : com.yupi.springbootinit.seo.ArtworkEnglishSeoHelper.resolveSummaryEn(
                            artwork.getId(),
                            resolvedTitleEn,
                            rawCategoryName,
                            primaryTagName,
                            hasSourceCode,
                            Integer.valueOf(1).equals(artwork.getIsDeconstructed()),
                            artwork.getMemberOnly() == null || artwork.getMemberOnly() == 0);
            artworkVO.setTitleEn(resolvedTitleEn);
            artworkVO.setSummaryEn(resolvedSummaryEn);
            artworkVO.setCategoryNameEn(
                    com.yupi.springbootinit.seo.ArtworkEnglishSeoHelper.translateCategoryName(rawCategoryName));
            artworkVO.setTagNamesEn(
                    com.yupi.springbootinit.seo.ArtworkEnglishSeoHelper.translateTagNames(tagNames));
            return artworkVO;
        }).collect(Collectors.toList());
        fillFavoriteInfo(artworkVOList, loginUser == null ? null : loginUser.getId());
        return artworkVOList;
    }

    private List<ArtworkListVO> toArtworkListVOList(List<ArtworkVO> artworkVOList) {
        if (CollUtil.isEmpty(artworkVOList)) {
            return new ArrayList<>();
        }
        return artworkVOList.stream().map(artworkVO -> {
            ArtworkListVO item = new ArtworkListVO();
            item.setId(artworkVO.getId());
            item.setTitle(artworkVO.getTitle());
            item.setTitleEn(artworkVO.getTitleEn());
            item.setSummaryEn(artworkVO.getSummaryEn());
            item.setCategoryNameEn(artworkVO.getCategoryNameEn());
            item.setTagNamesEn(artworkVO.getTagNamesEn());
            item.setCoverUrl(artworkVO.getCoverUrl());
            item.setVideoUrl(artworkVO.getVideoUrl());
            item.setCategory(artworkVO.getCategory());
            item.setTagList(artworkVO.getTagList());
            item.setImageWidth(artworkVO.getImageWidth());
            item.setImageHeight(artworkVO.getImageHeight());
            item.setImageAspectRatio(artworkVO.getImageAspectRatio());
            item.setMemberOnly(artworkVO.getMemberOnly());
            item.setCanAccess(artworkVO.getCanAccessPrompt());
            item.setPermanentlyUnlocked(artworkVO.getPermanentlyUnlocked());
            item.setPointsPrice(artworkVO.getPointsPrice());
            item.setFavorited(artworkVO.getFavorited());
            item.setFavoriteCount(artworkVO.getFavoriteCount());
            item.setHasSourceCode(artworkVO.getHasSourceCode());
            item.setIsDeconstructed(Integer.valueOf(1).equals(artworkVO.getIsDeconstructed()));
            return item;
        }).collect(Collectors.toList());
    }

    private ArtworkVO buildArtworkVO(Artwork artwork, User loginUser) {
        List<ArtworkVO> artworkVOList = buildArtworkVOList(Collections.singletonList(artwork), loginUser);
        return artworkVOList.isEmpty() ? null : artworkVOList.get(0);
    }

    private Map<Long, CategoryVO> buildCategoryMap(List<Long> categoryIds) {
        if (CollUtil.isEmpty(categoryIds)) {
            return new HashMap<>();
        }
        return categoryMapper.selectBatchIds(categoryIds).stream().collect(Collectors.toMap(Category::getId, category -> {
            CategoryVO categoryVO = new CategoryVO();
            BeanUtils.copyProperties(category, categoryVO);
            return categoryVO;
        }));
    }

    private Map<Long, List<TagVO>> buildArtworkTagMap(List<Long> artworkIds) {
        if (CollUtil.isEmpty(artworkIds)) {
            return new HashMap<>();
        }
        List<ArtworkTag> artworkTagList = artworkTagMapper.selectList(new QueryWrapper<ArtworkTag>().in("artworkId", artworkIds));
        if (CollUtil.isEmpty(artworkTagList)) {
            return new HashMap<>();
        }
        List<Long> tagIds = artworkTagList.stream().map(ArtworkTag::getTagId).distinct().collect(Collectors.toList());
        Map<Long, TagVO> tagMap = tagMapper.selectBatchIds(tagIds).stream().collect(Collectors.toMap(Tag::getId, tag -> {
            TagVO tagVO = new TagVO();
            BeanUtils.copyProperties(tag, tagVO);
            return tagVO;
        }));
        Map<Long, List<TagVO>> resultMap = new HashMap<>();
        for (ArtworkTag artworkTag : artworkTagList) {
            resultMap.computeIfAbsent(artworkTag.getArtworkId(), key -> new ArrayList<>());
            TagVO tagVO = tagMap.get(artworkTag.getTagId());
            if (tagVO != null) {
                resultMap.get(artworkTag.getArtworkId()).add(tagVO);
            }
        }
        return resultMap;
    }

    private boolean fillArtworkImageDimensions(Artwork artwork) {
        if (artwork == null || StringUtils.isBlank(artwork.getCoverUrl())) {
            return false;
        }
        try {
            int[] dimensions = ImageDimensionUtils.readFromUrl(artwork.getCoverUrl());
            if (dimensions == null) {
                return false;
            }
            artwork.setImageWidth(dimensions[0]);
            artwork.setImageHeight(dimensions[1]);
            return true;
        } catch (Exception e) {
            log.warn("Unable to read artwork cover dimensions, url={}", artwork.getCoverUrl(), e);
            return false;
        }
    }

    private void fillArtworkAspectRatio(ArtworkVO artworkVO) {
        if (artworkVO == null || artworkVO.getImageWidth() == null || artworkVO.getImageHeight() == null
                || artworkVO.getImageWidth() <= 0 || artworkVO.getImageHeight() <= 0) {
            return;
        }
        artworkVO.setImageAspectRatio(
                artworkVO.getImageWidth().doubleValue() / artworkVO.getImageHeight().doubleValue());
    }

    private Long normalizeFavoriteArtworkId(ArtworkFavoriteRequest request) {
        if (request == null || request.getArtworkId() == null || request.getArtworkId() <= 0) {
            throw new BusinessException(ErrorCode.PARAMS_ERROR);
        }
        return request.getArtworkId();
    }

    private Long normalizeFavoriteArtworkIdForCancel(ArtworkFavoriteRequest request) {
        if (request == null) {
            throw new BusinessException(ErrorCode.PARAMS_ERROR);
        }
        Long artworkId = request.getArtworkId() != null ? request.getArtworkId() : request.getId();
        if (artworkId == null || artworkId <= 0) {
            throw new BusinessException(ErrorCode.PARAMS_ERROR);
        }
        return artworkId;
    }

    private ArtworkFavorite getFavoriteRecord(Long userId, Long artworkId) {
        return artworkFavoriteMapper.selectByUserAndArtworkIncludingDeleted(userId, artworkId);
    }

    private boolean isFavoritedByUser(Long artworkId, Long userId) {
        if (userId == null || artworkId == null) {
            return false;
        }
        Long count = artworkFavoriteMapper.selectCount(new QueryWrapper<ArtworkFavorite>()
                .eq("userId", userId)
                .eq("artworkId", artworkId)
                .eq("isDelete", 0));
        return count != null && count > 0;
    }

    private void fillFavoriteInfo(List<ArtworkVO> records, Long userId) {
        if (CollUtil.isEmpty(records)) {
            return;
        }
        List<Long> artworkIds = records.stream()
                .map(ArtworkVO::getId)
                .filter(id -> id != null && id > 0)
                .distinct()
                .collect(Collectors.toList());
        if (CollUtil.isEmpty(artworkIds)) {
            return;
        }
        List<ArtworkFavorite> favoriteList = artworkFavoriteMapper.selectList(
                new QueryWrapper<ArtworkFavorite>()
                        .in("artworkId", artworkIds)
                        .eq("isDelete", 0));
        Map<Long, Long> countMap = favoriteList.stream().collect(Collectors.groupingBy(
                ArtworkFavorite::getArtworkId,
                Collectors.counting()));
        Set<Long> myFavoriteIds = userId == null ? Collections.emptySet() : favoriteList.stream()
                .filter(item -> userId.equals(item.getUserId()))
                .map(ArtworkFavorite::getArtworkId)
                .collect(Collectors.toSet());
        for (ArtworkVO record : records) {
            Long artworkId = record.getId();
            record.setFavoriteCount(countMap.getOrDefault(artworkId, 0L).intValue());
            record.setFavorited(myFavoriteIds.contains(artworkId));
        }
    }

    private Artwork getPublishedArtwork(Long id) {
        if (id == null || id <= 0) {
            throw new BusinessException(ErrorCode.PARAMS_ERROR);
        }
        Artwork artwork = this.getOne(new QueryWrapper<Artwork>()
                .eq("id", id)
                .eq("status", ArtworkStatusEnum.PUBLISHED.getValue())
                .eq("isDelete", 0)
                .last("LIMIT 1"));
        if (artwork == null) {
            throw new BusinessException(ErrorCode.NOT_FOUND_ERROR, "Artwork not found");
        }
        return artwork;
    }

    private boolean hasMemberAccess(Artwork artwork, User loginUser) {
        if (loginUser == null || artwork.getMemberOnly() == null || artwork.getMemberOnly() == 0) {
            return false;
        }
        MemberLevelEnum memberLevelEnum = MemberLevelEnum.getEnumByValue(loginUser.getMemberLevel());
        if (memberLevelEnum == null || !memberLevelEnum.canAccessMemberContent()) {
            return false;
        }
        Date memberExpireTime = loginUser.getMemberExpireTime();
        return memberExpireTime == null || memberExpireTime.after(new Date());
    }

    private String resolveAccessReason(Artwork artwork, User loginUser, boolean canAccess) {
        if (canAccess) {
            return artwork.getMemberOnly() != null && artwork.getMemberOnly() == 1 ? "member" : "public";
        }
        return "member_required";
    }
}
