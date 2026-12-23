package com.yupi.springbootinit.controller;

import com.baomidou.mybatisplus.core.conditions.query.QueryWrapper;
import com.baomidou.mybatisplus.extension.plugins.pagination.Page;
import com.yupi.springbootinit.annotation.AuthCheck;
import com.yupi.springbootinit.annotation.OperationLog;
import cn.hutool.core.collection.CollUtil;
import com.yupi.springbootinit.common.BatchDeleteRequest;
import com.yupi.springbootinit.common.BaseResponse;
import com.yupi.springbootinit.common.DeleteRequest;
import com.yupi.springbootinit.common.ErrorCode;
import com.yupi.springbootinit.common.ResultUtils;
import com.yupi.springbootinit.constant.UserConstant;
import com.yupi.springbootinit.exception.BusinessException;
import com.yupi.springbootinit.model.dto.artwork.ArtworkAddRequest;
import com.yupi.springbootinit.model.dto.artwork.ArtworkBatchMemberOnlyRequest;
import com.yupi.springbootinit.model.dto.artwork.ArtworkFavoriteRequest;
import com.yupi.springbootinit.model.dto.artwork.ArtworkQueryRequest;
import com.yupi.springbootinit.model.dto.artwork.ArtworkUpdateRequest;
import com.yupi.springbootinit.model.dto.artwork.StyleBoardExportRequest;
import com.yupi.springbootinit.model.entity.Artwork;
import com.yupi.springbootinit.model.entity.User;
import com.yupi.springbootinit.model.vo.artwork.ArtworkListVO;
import com.yupi.springbootinit.model.vo.artwork.ArtworkDetailVO;
import com.yupi.springbootinit.model.vo.artwork.ArtworkDeconstructionVO;
import com.yupi.springbootinit.model.vo.artwork.ArtworkHomeOverviewVO;
import com.yupi.springbootinit.model.vo.artwork.ArtworkVO;
import com.yupi.springbootinit.model.vo.artwork.VisualReferenceSpecVO;
import com.yupi.springbootinit.config.CosClientConfig;
import com.yupi.springbootinit.manager.CosManager;
import com.yupi.springbootinit.manager.PublicContentAntiCrawlerManager;
import com.yupi.springbootinit.service.ArtworkService;
import com.yupi.springbootinit.service.ContentApiKeyService;
import com.yupi.springbootinit.service.ContentDraftPublishService;
import com.yupi.springbootinit.service.ContentExternalService;
import com.yupi.springbootinit.service.ContentModuleDraftBridgeService;
import com.yupi.springbootinit.service.MemberDeliveryAuditService;
import com.yupi.springbootinit.service.UserService;
import com.yupi.springbootinit.service.VisualReferenceSpecService;
import org.springframework.beans.factory.annotation.Autowired;
import com.yupi.springbootinit.utils.ArtworkPreviewBridgeInjector;
import cn.hutool.http.HttpUtil;
import io.swagger.annotations.Api;
import io.swagger.annotations.ApiOperation;
import java.io.File;
import java.io.IOException;
import java.io.ByteArrayInputStream;
import java.io.FileOutputStream;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.util.HashMap;
import java.util.Map;
import java.util.UUID;
import java.util.stream.Collectors;
import java.util.regex.Matcher;
import java.util.regex.Pattern;
import java.util.zip.ZipEntry;
import java.util.zip.ZipOutputStream;
import jakarta.annotation.Resource;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import lombok.extern.slf4j.Slf4j;
import org.apache.commons.lang3.StringUtils;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestPart;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.multipart.MultipartFile;
import org.springframework.transaction.annotation.Transactional;

/**
 * 艺术作品接口 Artwork Controller
 */
@RestController
@RequestMapping("/artwork")
@Api(tags = "Artwork")
@Slf4j
public class ArtworkController {
    @Resource
    private com.yupi.springbootinit.service.ResourceDownloadService resourceDownloadService;

    @Resource
    private ArtworkService artworkService;

    @Resource
    private UserService userService;

    @Resource
    private CosManager cosManager;

    @Resource
    private CosClientConfig cosClientConfig;

    @Resource
    private ContentApiKeyService contentApiKeyService;

    @Resource
    private ContentDraftPublishService contentDraftPublishService;

    @Resource
    private ContentModuleDraftBridgeService contentModuleDraftBridgeService;

    @Resource
    private PublicContentAntiCrawlerManager publicContentAntiCrawlerManager;

    @Autowired(required = false)
    private MemberDeliveryAuditService memberDeliveryAuditService;

    @Autowired(required = false)
    private VisualReferenceSpecService visualReferenceSpecService;

    /**
     * 管理员添加艺术作品 Admin add artwork
     */
    @PostMapping("/add")
    @OperationLog(module = "artwork", action = "add_artwork")
    @ApiOperation("管理员添加艺术作品 Admin add artwork")
    public BaseResponse<Long> addArtwork(@RequestBody ArtworkAddRequest artworkAddRequest, HttpServletRequest request) {
        boolean keyRequest = contentApiKeyService.validateRequestKey(
                artworkAddRequest == null ? null : artworkAddRequest.getApiSecret(), request,
                ContentApiKeyService.SCOPE_ARTWORK_ADD);
        User operator = keyRequest ? getDefaultAdminUser() : requireAdmin(request);
        if (keyRequest && artworkAddRequest != null) {
            artworkAddRequest.setStatus(com.yupi.springbootinit.model.enums.ArtworkStatusEnum.DRAFT.getValue());
        }
        return ResultUtils.success(artworkService.addArtwork(artworkAddRequest, operator));
    }

    private User requireAdmin(HttpServletRequest request) {
        User loginUser = userService.getLoginUser(request);
        if (!userService.isAdmin(loginUser)) {
            throw new BusinessException(ErrorCode.NO_AUTH_ERROR);
        }
        return loginUser;
    }

    private User getDefaultAdminUser() {
        User adminUser = userService.getOne(new QueryWrapper<User>()
                .eq("userRole", UserConstant.ADMIN_ROLE)
                .eq("isDelete", 0)
                .orderByAsc("id")
                .last("LIMIT 1"));
        if (adminUser == null) {
            throw new BusinessException(ErrorCode.OPERATION_ERROR, "Default admin user not found");
        }
        return adminUser;
    }

    /**
     * 管理员更新艺术作品 Admin update artwork
     */
    @PostMapping("/update")
    @OperationLog(module = "artwork", action = "update_artwork")
    @ApiOperation("管理员更新艺术作品 Admin update artwork")
    public BaseResponse<Boolean> updateArtwork(@RequestBody ArtworkUpdateRequest artworkUpdateRequest,
            HttpServletRequest request) {
        boolean keyRequest = contentApiKeyService.validateRequestKey(
                artworkUpdateRequest == null ? null : artworkUpdateRequest.getApiSecret(), request,
                ContentApiKeyService.SCOPE_ARTWORK_UPDATE);
        User operator = keyRequest ? getDefaultAdminUser() : requireAdmin(request);
        if (keyRequest && artworkUpdateRequest != null) {
            Artwork existing = artworkService.getById(artworkUpdateRequest.getId());
            if (existing == null) throw new BusinessException(ErrorCode.NOT_FOUND_ERROR, "作品不存在");
            artworkUpdateRequest.setStatus(com.yupi.springbootinit.model.enums.ArtworkStatusEnum.DRAFT.getValue());
        }
        if (artworkUpdateRequest != null && contentModuleDraftBridgeService.findByDraft(
                com.yupi.springbootinit.service.ContentExternalService.ARTWORK, artworkUpdateRequest.getId()) != null) {
            artworkUpdateRequest.setStatus(com.yupi.springbootinit.model.enums.ArtworkStatusEnum.DRAFT.getValue());
        }
        return ResultUtils.success(artworkService.updateArtwork(artworkUpdateRequest, operator));
    }

    /**
     * 管理员批量删除艺术作品 Admin batch delete artwork
     */
    @PostMapping("/delete/batch")
    @AuthCheck(mustRole = UserConstant.ADMIN_ROLE)
    @OperationLog(module = "artwork", action = "batch_delete_artwork")
    @ApiOperation("管理员批量删除艺术作品 Admin batch delete artwork")
    @Transactional(rollbackFor = Exception.class)
    public BaseResponse<Boolean> deleteArtworkBatch(@RequestBody BatchDeleteRequest batchDeleteRequest) {
        if (batchDeleteRequest == null || CollUtil.isEmpty(batchDeleteRequest.getIds())) {
            throw new BusinessException(ErrorCode.PARAMS_ERROR);
        }
        for (Long id : batchDeleteRequest.getIds()) {
            artworkService.deleteArtwork(id);
        }
        contentModuleDraftBridgeService.removeByResources(ContentExternalService.ARTWORK, batchDeleteRequest.getIds());
        return ResultUtils.success(true);
    }

    /**
     * 管理员删除艺术作品 Admin delete artwork
     */
    @PostMapping("/publish/batch")
    @AuthCheck(mustRole = UserConstant.ADMIN_ROLE)
    @OperationLog(module = "artwork", action = "batch_publish_artwork")
    @ApiOperation("Admin batch publish artworks")
    public BaseResponse<Boolean> publishArtworkBatch(@RequestBody BatchDeleteRequest batchDeleteRequest,
            HttpServletRequest request) {
        if (batchDeleteRequest == null || CollUtil.isEmpty(batchDeleteRequest.getIds())) {
            throw new BusinessException(ErrorCode.PARAMS_ERROR);
        }
        return ResultUtils.success(contentDraftPublishService.publishArtwork(batchDeleteRequest.getIds(),
                userService.getLoginUser(request)));
    }

    /**
     * 管理员批量下架艺术作品 Admin batch offline artworks
     */
    @PostMapping("/offline/batch")
    @AuthCheck(mustRole = UserConstant.ADMIN_ROLE)
    @OperationLog(module = "artwork", action = "batch_offline_artwork")
    @ApiOperation("管理员批量下架艺术作品 Admin batch offline artworks")
    public BaseResponse<Boolean> offlineArtworkBatch(@RequestBody BatchDeleteRequest batchDeleteRequest) {
        if (batchDeleteRequest == null || CollUtil.isEmpty(batchDeleteRequest.getIds())) {
            throw new BusinessException(ErrorCode.PARAMS_ERROR);
        }
        return ResultUtils.success(artworkService.offlineArtworkBatch(batchDeleteRequest.getIds()));
    }

    /**
     * 管理员批量设置作品会员专享状态 Admin batch update artwork membership access
     */
    @PostMapping("/member-only/batch")
    @AuthCheck(mustRole = UserConstant.ADMIN_ROLE)
    @OperationLog(module = "artwork", action = "batch_update_artwork_member_only")
    @ApiOperation("管理员批量设置作品会员专享状态 Admin batch update artwork membership access")
    public BaseResponse<Boolean> updateArtworkMemberOnlyBatch(
            @RequestBody ArtworkBatchMemberOnlyRequest batchRequest) {
        if (batchRequest == null || CollUtil.isEmpty(batchRequest.getIds())) {
            throw new BusinessException(ErrorCode.PARAMS_ERROR);
        }
        return ResultUtils.success(artworkService.updateArtworkMemberOnlyBatch(
                batchRequest.getIds(), batchRequest.getMemberOnly()));
    }

    @PostMapping("/delete")
    @AuthCheck(mustRole = UserConstant.ADMIN_ROLE)
    @OperationLog(module = "artwork", action = "delete_artwork")
    @ApiOperation("管理员删除艺术作品 Admin delete artwork")
    @Transactional(rollbackFor = Exception.class)
    public BaseResponse<Boolean> deleteArtwork(@RequestBody DeleteRequest deleteRequest) {
        if (deleteRequest == null || deleteRequest.getId() <= 0) {
            throw new BusinessException(ErrorCode.PARAMS_ERROR);
        }
        boolean deleted = artworkService.deleteArtwork(deleteRequest.getId());
        if (deleted) contentModuleDraftBridgeService.removeByResources(
                ContentExternalService.ARTWORK, java.util.Collections.singletonList(deleteRequest.getId()));
        return ResultUtils.success(deleted);
    }

    /**
     * 获取作品HTML预览内容 Get artwork HTML preview
     */
    @GetMapping("/preview/{id}")
    @ApiOperation("获取作品HTML预览内容 Get artwork HTML preview")
    public void previewHtml(@PathVariable Long id, HttpServletResponse response) throws IOException {
        Artwork artwork = artworkService.getById(id);
        if (artwork == null || StringUtils.isBlank(artwork.getHtmlUrl())) {
            response.setStatus(HttpServletResponse.SC_NOT_FOUND);
            return;
        }
        String htmlContent = HttpUtil.get(artwork.getHtmlUrl());
        if (StringUtils.isBlank(htmlContent)) {
            response.setStatus(HttpServletResponse.SC_NOT_FOUND);
            return;
        }
        String baseDir = artwork.getHtmlUrl().substring(0, artwork.getHtmlUrl().lastIndexOf('/') + 1);
        htmlContent = resolveHtmlUrls(htmlContent, baseDir);
        response.setContentType("text/html; charset=utf-8");
        response.getWriter().write(htmlContent);
    }

    private String resolveHtmlUrls(String htmlContent, String baseDir) {
        Matcher srcMatcher = Pattern.compile("src=\"([^\"]*)\"").matcher(htmlContent);
        StringBuffer sb = new StringBuffer();
        while (srcMatcher.find()) {
            srcMatcher.appendReplacement(sb, "src=\"" + Matcher.quoteReplacement(resolveUrl(baseDir, srcMatcher.group(1))) + "\"");
        }
        srcMatcher.appendTail(sb);
        htmlContent = sb.toString();

        Matcher hrefMatcher = Pattern.compile("href=\"([^\"]*)\"").matcher(htmlContent);
        sb = new StringBuffer();
        while (hrefMatcher.find()) {
            hrefMatcher.appendReplacement(sb, "href=\"" + Matcher.quoteReplacement(resolveUrl(baseDir, hrefMatcher.group(1))) + "\"");
        }
        hrefMatcher.appendTail(sb);
        htmlContent = sb.toString();

        Matcher urlMatcher = Pattern.compile("url\\((['\"]?)([^)'\"]+)\\1\\)").matcher(htmlContent);
        sb = new StringBuffer();
        while (urlMatcher.find()) {
            String replacement = "url(" + urlMatcher.group(1) + Matcher.quoteReplacement(resolveUrl(baseDir, urlMatcher.group(2))) + urlMatcher.group(1) + ")";
            urlMatcher.appendReplacement(sb, replacement);
        }
        urlMatcher.appendTail(sb);
        return sb.toString();
    }

    private String resolveUrl(String baseDir, String url) {
        if (StringUtils.isBlank(url)) {
            return url;
        }
        String trimmed = url.trim();
        if (trimmed.startsWith("http://") || trimmed.startsWith("https://")
                || trimmed.startsWith("//") || trimmed.startsWith("mailto:")
                || trimmed.startsWith("tel:") || trimmed.startsWith("data:")) {
            return trimmed;
        }
        if (trimmed.startsWith("#")) {
            return trimmed;
        }
        if (trimmed.startsWith("./")) {
            trimmed = trimmed.substring(2);
        }
        if (trimmed.startsWith("/")) {
            trimmed = trimmed.substring(1);
        }
        return baseDir + trimmed;
    }

    /**
     * 获取已解锁作品的提示词 Get unlocked artwork prompt
     */
    @GetMapping("/get/vo")
    @ApiOperation("获取已解锁作品的提示词 Get unlocked artwork prompt")
    public BaseResponse<String> getArtworkVOById(long id, HttpServletRequest request) {
        User loginUser = userService.getLoginUserPermitNull(request);
        String prompt = artworkService.getArtworkPromptContent(id, loginUser);
        if (memberDeliveryAuditService != null && loginUser != null) {
            memberDeliveryAuditService.checkAndRecord(loginUser, id, MemberDeliveryAuditService.CHANNEL_PROMPT_COPY, request);
        }
        return ResultUtils.success(prompt);
    }

    @GetMapping("/detail")
    @ApiOperation("作品详情和当前账号解锁状态")
    public BaseResponse<ArtworkDetailVO> getArtworkDetail(@RequestParam("id") long id,
            HttpServletRequest request, HttpServletResponse response) {
        response.setHeader("Cache-Control", "private, no-store");
        User loginUser = userService.getLoginUserPermitNull(request);
        if (loginUser == null && StringUtils.isNotBlank(request.getHeader("User-Agent")) && com.yupi.springbootinit.utils.AnalyticsBotDetector.isBotUserAgent(request.getHeader("User-Agent"))) {
            return ResultUtils.success(artworkService.getPublicArtworkSnapshot(id));
        }
        return ResultUtils.success(artworkService.getArtworkDetail(id,
                loginUser, false));
    }

    @GetMapping("/deconstruction")
    @ApiOperation("获取作品深度解构工作台数据")
    public BaseResponse<ArtworkDeconstructionVO> getArtworkDeconstruction(@RequestParam("id") long id,
            HttpServletRequest request, HttpServletResponse response) {
        response.setHeader("Cache-Control", "private, no-store");
        User loginUser = userService.getLoginUserPermitNull(request);
        boolean adminView = loginUser != null && userService.isAdmin(loginUser);
        ArtworkDeconstructionVO vo = artworkService.getArtworkDeconstruction(id, loginUser, adminView);
        if (memberDeliveryAuditService != null && loginUser != null && !adminView) {
            memberDeliveryAuditService.checkAndRecord(loginUser, id, MemberDeliveryAuditService.CHANNEL_DECONSTRUCTION, request);
        }
        return ResultUtils.success(vo);
    }

    /**
     * Download a source package after checking login and member/permanent/free access.
     */
    @GetMapping("/source/download")
    @ApiOperation("下载作品源码 ZIP Download artwork source ZIP")
    public void downloadArtworkSource(@RequestParam("id") long id, HttpServletRequest request,
            HttpServletResponse response) throws IOException {
        User loginUser = userService.getLoginUser(request);
        String verifiedSourceUrl = artworkService.getArtworkSourceZipUrl(id, loginUser);
        if (memberDeliveryAuditService != null) {
            memberDeliveryAuditService.checkAndRecord(loginUser, id, MemberDeliveryAuditService.CHANNEL_SOURCE_DOWNLOAD, request);
        }
        resourceDownloadService.download("artwork", id, null, loginUser,
                () -> verifiedSourceUrl, "artwork-" + id + "-source", response);
    }

    @GetMapping("/design-spec")
    @ApiOperation("获取视觉参考 DESIGN.md 规范")
    public BaseResponse<VisualReferenceSpecVO> getVisualReferenceSpec(
            @RequestParam("id") long id,
            @RequestParam(value = "locale", required = false) String locale,
            HttpServletRequest request,
            HttpServletResponse response) {
        response.setHeader("Cache-Control", "private, no-store");
        if (visualReferenceSpecService == null) {
            throw new BusinessException(ErrorCode.OPERATION_ERROR, "Visual reference spec service unavailable");
        }
        User loginUser = userService.getLoginUserPermitNull(request);
        return ResultUtils.success(visualReferenceSpecService.buildVisualReferenceSpec(id, loginUser, locale, request));
    }

    @PostMapping("/style-board/export")
    @ApiOperation("合并导出多图风格板 DESIGN.md")
    public BaseResponse<VisualReferenceSpecVO> exportStyleBoard(
            @RequestBody StyleBoardExportRequest body,
            HttpServletRequest request,
            HttpServletResponse response) {
        response.setHeader("Cache-Control", "private, no-store");
        if (visualReferenceSpecService == null || body == null) {
            throw new BusinessException(ErrorCode.PARAMS_ERROR, "Invalid style board request");
        }
        User loginUser = userService.getLoginUserPermitNull(request);
        return ResultUtils.success(visualReferenceSpecService.buildStyleBoardSpec(
                body.getArtworkIds(), body.getProjectGoal(), loginUser, body.getLocale(), request));
    }



    /**
     * 获取作品统计 Get artwork statistics
     */
    @GetMapping("/stats")
    @ApiOperation("获取作品统计 Get artwork statistics")
    public BaseResponse<Map<String, Long>> getArtworkStats() {
        long total = artworkService.count();
        Map<String, Long> result = new HashMap<>();
        result.put("total", total);
        return ResultUtils.success(result);
    }

    /**
     * 获取前台作品首页概览 Get frontend artwork home overview
     */
    @GetMapping("/home/overview")
    @ApiOperation("获取前台作品首页概览 Get frontend artwork home overview")
    public BaseResponse<ArtworkHomeOverviewVO> getArtworkHomeOverview(HttpServletRequest request) {
        User loginUser = userService.getLoginUserPermitNull(request);
        return ResultUtils.success(artworkService.getHomeOverview(loginUser));
    }

    /**
     * 分页查询艺术作品列表（前台） Page query artwork list for frontend
     */
    @PostMapping("/list/page/vo")
    @ApiOperation("分页查询艺术作品列表（前台） Page query artwork list for frontend")
    public BaseResponse<Page<ArtworkListVO>> listArtworkVOByPage(@RequestBody ArtworkQueryRequest artworkQueryRequest,
            HttpServletRequest request) {
        User loginUser = userService.getLoginUserPermitNull(request);
        publicContentAntiCrawlerManager.checkRequest(artworkQueryRequest, loginUser, request);
        Page<ArtworkVO> artworkPage = artworkService.listArtworkVOByPage(artworkQueryRequest, loginUser, false);
        Page<ArtworkListVO> listPage = new Page<>(artworkPage.getCurrent(), artworkPage.getSize(), artworkPage.getTotal());
        listPage.setRecords(artworkPage.getRecords().stream().map(artworkVO -> {
            ArtworkListVO artworkListVO = new ArtworkListVO();
            artworkListVO.setId(artworkVO.getId());
            artworkListVO.setTitle(artworkVO.getTitle());
            artworkListVO.setTitleEn(artworkVO.getTitleEn());
            artworkListVO.setSummaryEn(artworkVO.getSummaryEn());
            artworkListVO.setCategoryNameEn(artworkVO.getCategoryNameEn());
            artworkListVO.setTagNamesEn(artworkVO.getTagNamesEn());
            artworkListVO.setCoverUrl(artworkVO.getCoverUrl());
            artworkListVO.setVideoUrl(artworkVO.getVideoUrl());
            artworkListVO.setCategory(artworkVO.getCategory());
            artworkListVO.setTagList(artworkVO.getTagList());
            artworkListVO.setImageWidth(artworkVO.getImageWidth());
            artworkListVO.setImageHeight(artworkVO.getImageHeight());
            artworkListVO.setImageAspectRatio(artworkVO.getImageAspectRatio());
            artworkListVO.setMemberOnly(artworkVO.getMemberOnly());
            artworkListVO.setCanAccess(artworkVO.getCanAccessPrompt());
            artworkListVO.setPermanentlyUnlocked(artworkVO.getPermanentlyUnlocked());
            artworkListVO.setPointsPrice(artworkVO.getPointsPrice());
            artworkListVO.setFavorited(artworkVO.getFavorited());
            artworkListVO.setFavoriteCount(artworkVO.getFavoriteCount());
            artworkListVO.setHasSourceCode(artworkVO.getHasSourceCode());
            artworkListVO.setIsDeconstructed(Integer.valueOf(1).equals(artworkVO.getIsDeconstructed()));
            return artworkListVO;
        }).collect(Collectors.toList()));
        return ResultUtils.success(listPage);
    }

    @PostMapping("/favorite/add")
    @OperationLog(module = "artwork", action = "favorite_artwork")
    @ApiOperation("Favorite artwork")
    public BaseResponse<Boolean> addFavorite(@RequestBody ArtworkFavoriteRequest favoriteRequest,
            HttpServletRequest request) {
        User loginUser = userService.getLoginUser(request);
        return ResultUtils.success(artworkService.addFavorite(favoriteRequest, loginUser));
    }

    @PostMapping("/favorite/cancel")
    @OperationLog(module = "artwork", action = "cancel_favorite_artwork")
    @ApiOperation("Cancel artwork favorite")
    public BaseResponse<Boolean> cancelFavorite(@RequestBody ArtworkFavoriteRequest favoriteRequest,
            HttpServletRequest request) {
        User loginUser = userService.getLoginUser(request);
        return ResultUtils.success(artworkService.cancelFavorite(favoriteRequest, loginUser));
    }

    @GetMapping("/favorite/check")
    @ApiOperation("Check artwork favorite status")
    public BaseResponse<Boolean> checkFavorite(Long artworkId, HttpServletRequest request) {
        User loginUser = userService.getLoginUser(request);
        return ResultUtils.success(artworkService.isFavorited(artworkId, loginUser));
    }

    @PostMapping("/favorite/my/list/page")
    @ApiOperation("Page query my favorite artworks")
    public BaseResponse<Page<ArtworkListVO>> listMyFavoriteArtworks(@RequestBody ArtworkQueryRequest queryRequest,
            HttpServletRequest request) {
        User loginUser = userService.getLoginUser(request);
        return ResultUtils.success(artworkService.listMyFavoriteArtworkVOByPage(queryRequest, loginUser));
    }

    /**
     * 管理员分页查询艺术作品列表 Admin page query artwork list
     */
    @PostMapping("/admin/list/page/vo")
    @AuthCheck(mustRole = UserConstant.ADMIN_ROLE)
    @ApiOperation("管理员分页查询艺术作品列表 Admin page query artwork list")
    public BaseResponse<Page<ArtworkVO>> listArtworkVOByPageForAdmin(@RequestBody ArtworkQueryRequest artworkQueryRequest,
            HttpServletRequest request) {
        User loginUser = userService.getLoginUser(request);
        Page<ArtworkVO> page = artworkService.listArtworkVOByPage(artworkQueryRequest, loginUser, true);
        contentModuleDraftBridgeService.annotateAdminResources(ContentExternalService.ARTWORK, page.getRecords());
        return ResultUtils.success(page);
    }

    /**
     * 上传单文件 HTML 原型。托管预览自动注入 postMessage 桥接，原始 HTML 自动封装为源码 ZIP。
     */
    @PostMapping("/upload/html")
    @AuthCheck(mustRole = UserConstant.ADMIN_ROLE)
    @ApiOperation("上传独立 HTML 原型 Upload standalone HTML prototype")
    public BaseResponse<Map<String, String>> uploadStandaloneHtml(@RequestPart("file") MultipartFile multipartFile) {
        String filename = multipartFile.getOriginalFilename();
        if (filename == null || !filename.toLowerCase().endsWith(".html")) {
            throw new BusinessException(ErrorCode.PARAMS_ERROR, "仅支持 HTML 文件");
        }
        if (multipartFile.getSize() > 50 * 1024 * 1024) {
            throw new BusinessException(ErrorCode.PARAMS_ERROR, "文件大小不能超过 50MB");
        }

        String uuid = UUID.randomUUID().toString().replace("-", "");
        File previewHtmlFile = null;
        File sourceZipFile = null;

        try {
            byte[] originalHtmlBytes = multipartFile.getBytes();
            String originalHtml = new String(originalHtmlBytes, StandardCharsets.UTF_8);
            if (StringUtils.isBlank(originalHtml)) {
                throw new BusinessException(ErrorCode.PARAMS_ERROR, "HTML 文件不能为空");
            }

            // Keep the downloadable source pristine while injecting the bridge only into the hosted preview.
            previewHtmlFile = File.createTempFile("artwork-preview-", ".html");
            Files.write(previewHtmlFile.toPath(),
                    ArtworkPreviewBridgeInjector.inject(originalHtml).getBytes(StandardCharsets.UTF_8));

            sourceZipFile = File.createTempFile("artwork-source-", ".zip");
            try (ZipOutputStream output = new ZipOutputStream(new FileOutputStream(sourceZipFile))) {
                output.putNextEntry(new ZipEntry("index.html"));
                try (ByteArrayInputStream input = new ByteArrayInputStream(originalHtmlBytes)) {
                    byte[] buffer = new byte[8192];
                    int length;
                    while ((length = input.read(buffer)) != -1) {
                        output.write(buffer, 0, length);
                    }
                }
                output.closeEntry();
            }

            String htmlKey = "artwork/html/" + uuid + "/index.html";
            String sourceKey = "artwork/source/" + uuid + ".zip";
            cosManager.putObject(sourceKey, sourceZipFile, "application/zip");
            cosManager.putObject(htmlKey, previewHtmlFile, "text/html; charset=utf-8");

            Map<String, String> result = new HashMap<>();
            result.put("htmlUrl", cosClientConfig.getHost() + "/" + htmlKey);
            result.put("sourceZipUrl", cosClientConfig.getHost() + "/" + sourceKey);
            return ResultUtils.success(result);
        } catch (BusinessException e) {
            throw e;
        } catch (Exception e) {
            log.error("upload standalone html error", e);
            throw new BusinessException(ErrorCode.SYSTEM_ERROR, "上传失败: " + e.getMessage());
        } finally {
            if (previewHtmlFile != null) {
                try {
                    Files.deleteIfExists(previewHtmlFile.toPath());
                } catch (IOException e) {
                    log.warn("Could not delete temporary preview HTML {}", previewHtmlFile, e);
                }
            }
            if (sourceZipFile != null) {
                try {
                    Files.deleteIfExists(sourceZipFile.toPath());
                } catch (IOException e) {
                    log.warn("Could not delete temporary source ZIP {}", sourceZipFile, e);
                }
            }
        }
    }
}
