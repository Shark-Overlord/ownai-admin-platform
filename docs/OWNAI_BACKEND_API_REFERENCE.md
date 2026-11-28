# OwnAI 后端功能接口文档

更新时间：2026-09-06

本文档是常用业务接口的人工维护索引，不保证覆盖每个管理或内部接口。
接口实现、权限注解和 DTO 以 `src/main/java/.../controller` 及当前代码为准。
社区、内容上传和教程的详细契约分别见
[`COMMUNITY_BACKEND_ADMIN_GUIDE.md`](COMMUNITY_BACKEND_ADMIN_GUIDE.md)、
[`CONTENT_UPLOAD_BOUNDARY.md`](CONTENT_UPLOAD_BOUNDARY.md) 和
[`BLOG_FRONTEND_API_GUIDE.md`](BLOG_FRONTEND_API_GUIDE.md)。
外部 Agent 和导入脚本统一使用 [`CONTENT_API_V1.md`](CONTENT_API_V1.md)：只使用内容 API 密钥写入各模块草稿，不使用管理员 Token，也不提供发布接口。

## 通用约定

| 项目 | 说明 |
|---|---|
| 接口前缀 | 生产环境经 Nginx 转发到 `/api`，文档路径通常省略域名，实际调用示例：`https://ownai.icu/api/user/login` |
| 返回格式 | 统一返回 `BaseResponse<T>`：`{"code":0,"data":...,"message":"ok"}` |
| 分页返回 | `Page<T>`：`records` 数据列表，`total` 总数，`current` 当前页，`size` 每页数量，`pages` 总页数 |
| 登录凭证 | 登录后从 `LoginUserVO.token` 读取 JWT，前端后续请求放入请求头，通常为 `Authorization: Bearer <token>` |
| 管理员 | 后台管理接口要求当前登录用户 `userRole=admin`，部分内容上传接口也支持 `apiSecret` 密钥免登录调用 |
| 通用分页入参 | `{ "current": 1, "pageSize": 20, "sortField": "createTime", "sortOrder": "descend" }` |

## 用户与登录

| 接口 | 登录 | 功能描述 | 入参 | 出参 |
|---|---|---|---|---|
| `GET /user/login/captcha` | 否 | 获取登录图形验证码 | 无 | `{ captchaId, imageBase64, imageUrl }` |
| `POST /user/login` | 否 | 账号密码登录，返回 JWT | `{ userAccount, userPassword, captchaId, captchaCode }` | `LoginUserVO`：`{ id, userAccount, userName, userAvatar, userRole, memberLevel, token, pointBalance }` |
| `POST /user/register/email/code` | 否 | 发送邮箱注册验证码 | `{ userEmail }` | `true` |
| `POST /user/register/email` | 否 | 邮箱注册 | `{ userEmail, emailCode, userPassword, checkPassword }` | 新用户 ID |
| `POST /user/register` | 否 | 普通账号注册 | `{ userAccount, userPassword, checkPassword }` | 新用户 ID |
| `POST /user/logout` | 是 | 退出登录 | 无 | `true` |
| `GET /user/get/login` | 是 | 获取当前登录用户信息 | 无 | `LoginUserVO` |
| `POST /user/update/my` | 是 | 修改当前用户资料 | `{ userName, userAvatar, userProfile }` | `true` |
| `GET /user/stats` | 否 | 获取用户统计 | 无 | `{ total }` |
| `POST /user/add` | 管理员 | 新增用户 | `UserAddRequest`：`{ userAccount, userName, userAvatar, userRole, memberLevel, pointBalance }` | 新用户 ID |
| `POST /user/update` | 管理员 | 更新用户 | `UserUpdateRequest`：`{ id, userName, userAvatar, userRole, memberLevel, pointBalance, ... }` | `true` |
| `POST /user/delete` | 管理员 | 删除用户 | `{ id }` | `true` |
| `POST /user/delete/batch` | 管理员 | 批量删除用户 | `{ ids: [] }` | `true` |
| `GET /user/get` | 管理员 | 获取用户实体详情 | `id` query | `User` |
| `GET /user/get/vo` | 管理员 | 获取用户 VO 详情 | `id` query | `UserVO` |
| `POST /user/list/page` | 管理员 | 用户分页列表 | `UserQueryRequest` | `Page<User>` |
| `POST /user/list/page/vo` | 管理员 | 用户分页 VO 列表 | `UserQueryRequest` | `Page<UserVO>` |

## Prompt 资产库

| 接口 | 登录 | 功能描述 | 入参 | 出参 |
|---|---|---|---|---|
| `POST /promptAsset/list/page/vo` | 否 | 前台 Prompt 资产分页查询，支持分类、二级场景标签、资产标签、精选/最新/最热筛选 | `PromptAssetQueryRequest`：`{ current, pageSize, assetType, categoryId, searchText, sceneTagIdList, assetTagIdList, tagIdList, displayType, sortField, sortOrder }` | `Page<PromptAssetVO>`，含 `sceneTagList`、`assetTagList`、`tagList`、`imageWidth`、`imageHeight` |
| `GET /promptAsset/home/overview` | 是 | 前台 Prompt 首页概览，返回总量、近 3 天新增、近 3 天内容 | 无 | `{ totalCount, recentThreeDaysCount, latestItems: PromptAssetVO[] }` |
| `GET /promptAsset/get/vo` | 否 | 获取已发布 Prompt 详情 | `id` query | `PromptAssetVO` |
| `POST /promptAsset/favorite/add` | 是 | 收藏 Prompt 资产 | `{ promptAssetId }` | `true` |
| `POST /promptAsset/favorite/cancel` | 是 | 取消收藏 Prompt 资产 | `{ promptAssetId }` | `true` |
| `GET /promptAsset/favorite/check` | 是 | 查询当前用户是否收藏指定 Prompt | `promptAssetId` query | `true/false` |
| `POST /promptAsset/favorite/my/list/page` | 是 | 我的 Prompt 收藏分页 | `PromptAssetQueryRequest` | `Page<PromptAssetVO>` |
| `POST /promptAsset/admin/list/page/vo` | 管理员 | 后台 Prompt 资产分页，含草稿/发布状态 | `PromptAssetQueryRequest` | `Page<PromptAssetVO>` |
| `GET /promptAsset/admin/get/vo` | 管理员 | 后台 Prompt 资产详情 | `id` query | `PromptAssetVO` |
| `POST /promptAsset/admin/add` | 管理员或密钥 | 新增 Prompt 资产 | `PromptAssetAddRequest`：`{ apiSecret, assetType, categoryId, title, summary, promptContent, promptCn, coverUrl, previewMediaUrl, status, memberOnly, sort, sceneTagIdList, assetTagIdList }` | 新资产 ID |
| `POST /promptAsset/admin/update` | 管理员或密钥 | 更新 Prompt 资产基础内容 | `PromptAssetUpdateRequest`：`{ apiSecret, id, title, summary, promptContent, promptCn, coverUrl, previewMediaUrl, status, memberOnly, sort, isFeatured, featuredSort }` | `true` |
| `POST /promptAsset/admin/update/tags` | 管理员或密钥 | 更新 Prompt 资产标签 | `{ apiSecret, id, sceneTagIdList, assetTagIdList }` | `true` |
| `POST /promptAsset/admin/delete` | 管理员 | 删除 Prompt 资产 | `{ id }` | `true` |
| `POST /promptAsset/admin/delete/batch` | 管理员 | 批量删除 Prompt 资产 | `{ ids: [] }` | `true` |
| `POST /promptAsset/admin/publish/batch` | 管理员 | 批量发布 Prompt 资产 | `{ ids: [] }` | `true` |
| `POST /promptAsset/admin/sync/image/cos` | 管理员 | 批量同步 Prompt 图片到 COS | `{ ids: [] }` | `PromptAssetImageSyncResultVO` |
| `POST /promptAsset/admin/import/visual-prompt-db` | 管理员 | 导入 visual_prompt_library SQLite | `multipart/form-data`：`file, dryRun, assetType, categoryId, syncTagsToCategory, uploadImagesToCos` | `PromptAssetImportResultVO`：`{ batchId, total, insertCount, updateCount, skipCount, errorCount, errors }` |
| `POST /promptAsset/admin/import/meigen-excel` | 管理员 | 导入美感 Prompt Excel | `multipart/form-data`：`file, dryRun, categoryId, syncTagsToCategory` | `PromptAssetImportResultVO` |
| `POST /promptAsset/admin/import/batch/list/page` | 管理员 | 查询导入批次 | `PageRequest` | `Page<PromptAssetImportBatch>` |

## 作品库

| 接口 | 登录 | 功能描述 | 入参 | 出参 |
|---|---|---|---|---|
| `POST /artwork/list/page/vo` | 否 | 前台作品分页列表，支持分类、标签和权限筛选 | `ArtworkQueryRequest` | `Page<ArtworkListVO>`，包含 `pointsPrice`、`permanentlyUnlocked`、`canAccess` |
| `GET /artwork/home/overview` | 是 | 前台作品首页概览，返回已发布作品总数、近 3 天新增数及近 3 天新增作品；按 `createTime DESC, id DESC` 排序 | 无 | `{ totalCount, recentThreeDaysCount, recentItems: ArtworkListVO[] }` |
| `GET /artwork/detail` | 否 | 获取公开详情及当前账号权限；未授权时不返回完整提示词和源码地址 | `id` query | `ArtworkVO`，含 `pointsPrice`、`canAccessPrompt`、`permanentlyUnlocked`、`accessReason` |
| `GET /artwork/get/vo` | 否 | 兼容旧调用的提示词接口；无权限时返回业务码 `40101` | `id` query | `String`：作品提示词 |
| `GET /artwork/source/download` | 是 | 代理下载源码 ZIP，重新校验会员、免费或永久积分解锁权限 | `id` query | 文件流 `application/zip` |
| `GET /artwork/preview/{id}` | 否 | 代理读取 COS HTML 并以可嵌入的 `text/html` 返回；用于普通预览及解构 iframe，规避 COS 默认域名强制下载 | path：`id` | HTML 文本 |
| `GET /artwork/stats` | 否 | 获取作品数量统计 | 无 | `{ total }` |
| `POST /artwork/favorite/add` | 是 | 收藏作品 | `{ artworkId }` | `true` |
| `POST /artwork/favorite/cancel` | 是 | 取消收藏作品 | `{ artworkId }` | `true` |
| `GET /artwork/favorite/check` | 是 | 查询当前用户是否收藏作品 | `artworkId` query | `true/false` |
| `POST /artwork/favorite/my/list/page` | 是 | 我的作品收藏分页 | `ArtworkQueryRequest` | `Page<ArtworkListVO>` |
| `POST /artwork/add` | 管理员或密钥 | 新增作品 | `ArtworkAddRequest`：`{ apiSecret, title, summary, description, coverUrl, videoUrl, htmlUrl, sourceZipUrl, promptContent, categoryId, tagIdList, memberOnly, status, sort, isDeconstructed, deviceFrame, deconstructedPrompt, promptData, partsData, assetsData, standaloneHtml }` | 新作品 ID |
| `POST /artwork/update` | 管理员或密钥 | 更新作品 | `ArtworkUpdateRequest`：字段同新增作品并增加 `id`；解构 JSON 字段必须是合法 JSON，启用 `isDeconstructed=1` 前必须补齐所有解构内容 | `true` |
| `GET /artwork/deconstruction?id=<作品ID>` | 作品访问权限；管理员可预览草稿 | 获取独立解构工作台数据；新作品使用上传 HTML 后生成的 `htmlUrl`，旧数据缺失时兼容回退 `standaloneHtml` | 无 | `{ id, title, isDeconstructed, deviceFrame, deconstructedPrompt, promptData, partsData, assetsData, htmlUrl, standaloneHtml }` |
| `POST /artwork/publish/batch` | 管理员 | 批量发布作品 | `{ ids: [] }` | `true` |
| `POST /artwork/offline/batch` | 管理员 | 批量下架作品，只把 `status` 设为 `0`，不删除作品数据 | `{ ids: number[] }` | `true` |
| `POST /artwork/member-only/batch` | 管理员 | 批量设置或取消会员专享 | `{ ids: number[], memberOnly: 0 \| 1 }`，`1` 为会员专享，`0` 为普通作品 | `true` |
| `POST /artwork/delete` | 管理员 | 删除作品 | `{ id }` | `true` |
| `POST /artwork/delete/batch` | 管理员 | 批量删除作品 | `{ ids: [] }` | `true` |
| `POST /artwork/admin/list/page/vo` | 管理员 | 后台作品分页列表 | `ArtworkQueryRequest` | `Page<ArtworkVO>` |
| `POST /artwork/upload/html` | 管理员 | 上传单个独立 `.html`；原始内容自动封装为源码 ZIP，托管预览会注入受控 `postMessage` 零件高亮桥接后上传 COS | `multipart/form-data`：`file`（HTML，最大 50MB） | `{ htmlUrl, sourceZipUrl }` |

## 图片生成

| 接口 | 登录 | 功能描述 | 入参 | 出参 |
|---|---|---|---|---|
| `POST /image/generation/create` | 是 | 创建图片生成任务，会写入同一轮对话消息；支持 API / 人工模式 | `ImageGenerationCreateRequest`：`{ generationMode:"api|manual", conversationId, prompt, aspectRatio, referenceImageUrl, sourcePromptAssetId, modelCode, imageSize, imageCount }` | `{ conversationId, messageId, assistantMessageId, taskId, status, generationMode, pointCost, apiCostCny, manualCostCny }` |
| `POST /image/generation/config/quote` | 是 | 根据模型规格、比例、张数预估积分和成本 | `{ generationMode, modelCode, imageSize, aspectRatio, imageCount, referenceImageUrl }` | `{ providerCode, modelCode, sizeCode, vendorSize, pointCost, totalPointCost, apiCostCny, manualCostCny }` |
| `GET /image/generation/conversation/current` | 是 | 获取当前用户最近一轮图片生成对话 | 无 | `ImageGenerationConversationVO` |
| `GET /image/generation/conversation/get` | 是 | 获取指定 conversationId 的完整对话 | `conversationId` query | `ImageGenerationConversationVO` |
| `POST /image/generation/conversation/list/page` | 是 | 当前用户图片生成会话分页 | `ImageGenerationMessageQueryRequest` | `Page<ImageGenerationConversationSummaryVO>` |
| `GET /image/generation/canvas/get` | 是 | 获取图片生成无限画布布局 | `conversationId` query | `{ id, userId, conversationId, layoutJson, viewportJson, createTime, updateTime }` |
| `POST /image/generation/canvas/save` | 是 | 保存图片生成无限画布布局 | `{ conversationId, layoutJson, viewportJson }` | `true` |
| `POST /image/generation/admin/message/list/page` | 管理员 | 后台图片生成消息分页 | `ImageGenerationMessageQueryRequest` | `Page<ImageGenerationMessageVO>` |
| `GET /image/generation/admin/message/get/vo` | 管理员 | 后台图片生成消息详情 | `id` query | `ImageGenerationMessageVO` |
| `POST /image/generation/admin/monitor/overview` | 管理员 | 图片生成监控概览 | `{ startTime, endTime, generationMode }` | `{ totalTasks, successTasks, failedTasks, pendingTasks, runningTasks, totalImages, totalPointCost, totalApiCostCny, totalManualCostCny, dailyTrend }` |
| `POST /image/generation/admin/conversation/list/page` | 管理员 | 后台图片生成会话分页 | `ImageGenerationMessageQueryRequest` | `Page<ImageGenerationConversationSummaryVO>` |
| `GET /image/generation/admin/conversation/get` | 管理员 | 后台图片生成会话详情 | `conversationId, userId` query | `ImageGenerationConversationVO` |
| `POST /image/generation/admin/task/pending/page` / `POST /image/generation/worker/task/pending/page` | Worker Token | 拉取 pending API 生图任务 | `{ current, pageSize }`，Header：`X-Worker-Token` | `Page<ImageGenerationWorkerTaskVO>` |
| `POST /image/generation/admin/task/update` / `POST /image/generation/worker/task/update` | Worker Token | 更新生图任务状态 | `{ taskId, status:"running|success|failed", resultImageUrls, responsePayload, errorMessage }` | `true` |
| `POST /image/generation/admin/task/manual-complete` | 管理员 | 人工上传结果完成任务 | `{ taskId, resultImageUrls }` | `true` |

## 图片生成配置

| 接口 | 登录 | 功能描述 | 入参 | 出参 |
|---|---|---|---|---|
| `GET /image/generation/config/admin/provider/list` | 管理员 | 查询生图厂商配置 | 无 | `List<ImageGenerationProviderConfigVO>` |
| `POST /image/generation/config/admin/provider/add` | 管理员 | 新增生图厂商 | `{ providerCode, providerName, baseUrl, generationPath, editPath, authType, apiKey, status, isDefault, timeoutSeconds, requestSchema }` | 新配置 ID |
| `POST /image/generation/config/admin/provider/update` | 管理员 | 更新生图厂商 | `{ id, providerName, baseUrl, generationPath, editPath, authType, apiKey, status, isDefault, timeoutSeconds, requestSchema }` | `true` |
| `POST /image/generation/config/admin/provider/set-default` | 管理员 | 设置默认厂商 | `{ id }` | `true` |
| `POST /image/generation/config/admin/provider/delete` | 管理员 | 删除厂商配置 | `{ id }` | `true` |
| `POST /image/generation/config/admin/provider/test` | 管理员 | 测试厂商配置连通性 | `{ id }` | `{ success, httpStatus, elapsedMs, message }` |
| `GET /image/generation/config/admin/model/list` | 管理员 | 查询模型规格配置 | 可选 query：`providerCode, modelCode` | `List<ImageGenerationModelConfigVO>` |
| `POST /image/generation/config/admin/model/add` | 管理员 | 新增模型规格 | `{ providerCode, modelCode, sizeCode, aspectRatio, vendorSize, pointCost, manualPointCost, apiInputCostCny, apiOutputCostCny, manualCostCny, supportsReferenceImage, status, sortOrder }` | 新配置 ID |
| `POST /image/generation/config/admin/model/update` | 管理员 | 更新模型规格 | 同新增，增加 `id` | `true` |
| `POST /image/generation/config/admin/model/batch-update-size` | 管理员 | 按 1K/2K/4K 批量更新同级别价格 | `{ providerCode, modelCode, sizeCode, pointCost, manualPointCost, apiInputCostCny, apiOutputCostCny, manualCostCny, supportsReferenceImage, status }` | `true` |
| `GET /image/generation/worker/provider/config` | Worker Token | Worker 获取厂商密钥和请求配置 | Header：`X-Worker-Token`，query：`providerCode` | 厂商配置，含解密后的 API Key |

## 分类与标签

| 接口 | 登录 | 功能描述 | 入参 | 出参 |
|---|---|---|---|---|
| `GET /category/tree` | 否 | 获取分类树 | 无 | `List<CategoryVO>` |
| `GET /category/tags` | 否 | 获取某分类下二级标签 | `categoryId` query | `List<TagVO>` |
| `GET /category/list` | 否 | 获取分类列表 | 无 | `List<CategoryVO>` |
| `GET /category/get/vo` | 否 | 获取分类详情 | `id` query | `CategoryVO` |
| `POST /category/list/page` | 管理员 | 分类分页 | `CategoryQueryRequest` | `Page<Category>` |
| `POST /category/add` | 管理员 | 新增分类 | `{ name, parentId, description, sort }` | 新分类 ID |
| `POST /category/update` | 管理员 | 更新分类 | `{ id, name, parentId, description, sort }` | `true` |
| `POST /category/delete` | 管理员 | 删除分类 | `{ id }` | `true` |
| `POST /category/tag/add` | 管理员 | 在分类下新增并绑定标签 | `{ categoryId, name, description, sort }` | 新标签 ID |
| `POST /category/tag/bind` | 管理员 | 绑定已有标签到分类 | `{ categoryId, tagId }` | `true` |
| `POST /category/tag/unbind` | 管理员 | 解绑分类标签 | `{ categoryId, tagId }` | `true` |
| `GET /tag/list` | 否 | 获取全局标签列表 | 无 | `List<TagVO>` |
| `GET /tag/get/vo` | 否 | 获取标签详情 | `id` query | `TagVO` |
| `POST /tag/list/page` | 管理员 | 标签分页 | `TagQueryRequest` | `Page<Tag>` |
| `POST /tag/add` | 管理员 | 新增标签 | `{ name, description, sort }` | 新标签 ID |
| `POST /tag/update` | 管理员 | 更新标签 | `{ id, name, description, sort }` | `true` |
| `POST /tag/delete` | 管理员 | 删除标签 | `{ id }` | `true` |

## 积分

| 接口 | 登录 | 功能描述 | 入参 | 出参 |
|---|---|---|---|---|
| `GET /point/me` | 是 | 查询我的积分余额 | 无 | `{ pointBalance }` |
| `POST /point/record/list/page` | 是 | 查询当前用户积分流水 | `{ current, pageSize, changeType, startTime, endTime }` | `Page<PointRecordVO>` |
| `POST /point/admin/adjust` | 管理员 | 人工加减用户积分 | `{ userId, operation:"grant|deduct", amount, description }` | `{ userId, pointBalance }` |
| `POST /point/admin/record/list/page` | 管理员 | 后台积分流水分页 | `{ current, pageSize, userId, changeType, startTime, endTime }` | `Page<PointRecordVO>` |
| `GET /point/recharge-config` | 否 | 获取当前积分充值单价、每份积分、单笔上限和启用状态 | 无 | `PointRechargeConfig` |
| `POST /point/recharge-config/update` | 管理员 | 更新积分充值配置 | `{ unitPrice, pointsPerUnit, maxQuantity, status }` | 更新后的配置 |

## 会员与会员价格

| 接口 | 登录 | 功能描述 | 入参 | 出参 |
|---|---|---|---|---|
| `GET /member-price-config/plans` | 否 | 前台可购买会员套餐，含人民币与美元双币种元数据 | 无 | `List<MemberPriceConfig>`，含 `price`（CNY）、`usdPrice`（USD）、`creemProductId`、`creemEnabled` |
| `POST /member/payment/create` | 是 | 创建会员（支付宝 / Creem 海外支付）或积分充值订单；客户端使用固定 `requestId` 保证重试幂等 | 会员 `{ planType:"month\|year\|lifetime", paymentChannel?:"alipay\|creem", requestId }`；充值 `{ planType:"points", quantity, expectedUnitPrice, expectedPointsPerUnit, requestId }` | `MemberPaymentCreateVO`（`alipay` 返回 `formHtml`；`creem` 返回 `checkoutUrl`） |
| `POST /member/payment/resume` | 是 | 继续当前用户已有待支付订单（自动按原订单 `paymentChannel` 分发支付宝或 Creem） | `{ orderNo }` | `MemberPaymentCreateVO` |
| `GET /member/payment/status` | 是 | 查询当前用户会员/充值订单状态（待支付时主动向支付宝或 Creem 对账） | `orderNo` query | `MemberPaymentStatusVO` |
| `POST /payment/creem/webhook` | 否（验签） | Creem 海外支付异步通知回调，基于原始字节流校验 `creem-signature`（HMAC-SHA256），处理 `checkout.completed` 幂等开通会员并校验 `productId` 防篡改 | Header：`creem-signature`；Body：原始 JSON 字节 | `{ "received": true }`（验签或关键字段失败返回 HTTP 400） |
| `GET /payment/creem/result/status` | 否（签名令牌） | Creem 支付回跳页免会话状态轮询（校验短期 HMAC `resultToken`） | `orderNo, resultToken` query | `MemberPaymentStatusVO` |
| `POST /member/order/my/list/page` | 是 | 我的会员订单分页 | `PageRequest` | `Page<MemberOrderVO>` |
| `POST /member/cancel` | 是 | 用户取消自己的待支付订单（若第三方已完成支付则自动补单并拒绝取消） | `{ orderNo }` | `true` |
| `POST /member/order/list/page` | 管理员 | 后台会员订单分页 | `MemberOrderQueryRequest` | `Page<MemberOrderVO>` |
| `POST /member/admin/cancel` | 管理员 | 管理员取消待支付订单 | `{ orderNo }` | `true` |
| `POST /member/grant` | 管理员 | 后台赠送会员 | `{ userId, planType, durationDays, description }` | `MemberOrder` |
| `GET /member-price-config/list` | 管理员 | 查询所有会员价格配置 | 无 | `List<MemberPriceConfigVO>` |
| `POST /member-price-config/add` | 管理员 | 新增会员价格配置 | `{ memberLevel, durationType, price, points, status, sort }` | 新配置 ID |
| `POST /member-price-config/update` | 管理员 | 更新会员价格配置 | `{ id, memberLevel, durationType, price, points, status, sort }` | `true` |

## 作品订单

| 接口 | 登录 | 功能描述 | 入参 | 出参 |
|---|---|---|---|---|
| `POST /order/create` | 是 | 已下线的单作品积分兑换入口（现统一引导开通月费/年费/永久会员；历史 `artwork_access` 永久解锁记录永久保留） | `{ artworkId, orderType:"points", expectedPointsPrice }` | 返回业务拒绝错误 |
| `POST /order/my/list/page` | 是 | 我的作品订单分页 | `OrderQueryRequest` | `Page<OrderVO>` |
| `POST /order/cancel` | 是 | 用户取消自己的待处理作品订单 | `{ orderNo }` | `true` |
| `POST /order/pay/mock` | 是 | 已停用的作品模拟支付入口 | `{ orderNo }` | 返回无权限错误 |
| `POST /order/pay/callback` | 否 | 已停用的未验签作品支付回调 | 回调参数 | 不产生新授权 |
| `POST /order/list/page` | 管理员 | 后台作品订单分页 | `OrderQueryRequest` | `Page<OrderVO>` |
| `POST /order/admin/cancel` | 管理员 | 管理员取消作品订单 | `{ orderNo }` | `true` |

## 社区帖子与互动

| 接口 | 登录 | 功能描述 | 入参 | 出参 |
|---|---|---|---|---|
| `POST /community/post/list/page` | 否 | 公开帖子分页，支持分类、标签、关键词、最新和热门排序 | `CommunityRequests.Query` | 分页 Map，包含作者、置顶、摘要、预览媒体和互动数 |
| `GET /community/post/get` | 否 | 获取已发布帖子详情 | `id` query | 帖子详情 Map |
| `GET /community/taxonomy/{kind}` | 否 | 获取公开分类或标签 | `kind=category|tag` | 分类或标签列表 |
| `POST /community/comment/list/page` | 否 | 查询主评论或指定主楼回复 | `CommunityRequests.Query` | 评论分页 |
| `GET /community/comment/context` | 否 | 定位一条可见评论及主楼 | `postId,id` query | 评论上下文 |
| `POST /community/comment/add` | 是 | 发表评论或回复 | `{ postId, replyToId?, content, requestKey }` | 评论 ID |
| `POST /community/like` | 是 | 幂等设置帖子点赞状态 | `{ postId, liked }` | 当前点赞状态与数量 |
| `POST /community/report` | 是 | 举报评论 | `{ commentId, reason }` | 举报 ID |
| `POST /community/me/comments/list/page` | 是 | 我的评论和回复 | 分页条件 | 分页结果 |
| `POST /community/me/likes/list/page` | 是 | 我赞过的公开帖子 | 分页条件 | 分页结果 |
| `POST /community/admin/post/{action}` | 管理员 | `publish`、`offline`、`delete`、`pin` 或 `unpin` | `{ id, version }` | 状态结果或最新帖子信息 |

完整的草稿版本、分类标签、评论治理和举报接口见
[`COMMUNITY_BACKEND_ADMIN_GUIDE.md`](COMMUNITY_BACKEND_ADMIN_GUIDE.md)。

## 公开新闻与弹窗

| 接口 | 登录 | 功能描述 | 入参 | 出参 |
|---|---|---|---|---|
| `POST /news/list/page` | 否 | 公开新闻分页，不返回完整正文 | `AnnouncementQueryRequest` | `Page<PublicNewsVO>` |
| `GET /news/get` | 否 | 获取公开新闻详情 | `id` query | `PublicNewsVO` |
| `POST /news/popup/candidate` | 否 | 查询当前最优先的弹窗公告 | `{ ids:[] }` | `PublicNewsVO` 或 `null` |
| `POST /news/popup/dismiss` | 是 | 幂等同步当前账号关闭过的公告 | `{ ids:[] }` | `true` |

## 公告

| 接口 | 登录 | 功能描述 | 入参 | 出参 |
|---|---|---|---|---|
| `POST /announcement/list/page` | 是 | 前台公告分页，只返回已发布且未过期公告 | `{ current, pageSize, type }` | `Page<AnnouncementVO>`，含 `readStatus` |
| `GET /announcement/get` | 是 | 公告详情 | `id` query | `AnnouncementVO` |
| `POST /announcement/read` | 是 | 标记单条公告已读 | `{ id }` | `true` |
| `POST /announcement/read/all` | 是 | 标记全部公告已读 | 无 | `true` |
| `GET /announcement/unread/count` | 是 | 获取未读公告数量 | 无 | `number` |
| `POST /announcement/admin/add` | 管理员 | 新增公告 | `{ title, summary, content, type, status, publicVisible, popupEnabled, priority, publishTime, expireTime }` | 新公告 ID |
| `POST /announcement/admin/update` | 管理员 | 更新公告 | `{ id, title, summary, content, type, status, publicVisible, popupEnabled, priority, publishTime, expireTime }` | `true` |
| `POST /announcement/admin/delete` | 管理员 | 删除公告 | `{ id }` | `true` |
| `POST /announcement/admin/list/page` | 管理员 | 后台公告分页 | `AnnouncementQueryRequest` | `Page<AnnouncementVO>` |
| `POST /announcement/admin/publish` | 管理员 | 发布公告 | `{ id }` | `true` |
| `POST /announcement/admin/offline` | 管理员 | 下线公告 | `{ id }` | `true` |

## 文件与外部内容密钥

| 接口 | 登录 | 功能描述 | 入参 | 出参 |
|---|---|---|---|---|
| `POST /file/upload` | 管理员或密钥 | 上传文件到 COS；内容上传流程可用密钥免登录 | `multipart/form-data`：`file, biz, apiSecret` | 文件访问 URL |
| `POST /content-api-key/admin/add` | 管理员 | 创建外部内容密钥 | `{ name, scopes, expireTime, remark }` | `{ id, plainKey, keyPrefix }`，明文密钥只在创建时返回 |
| `POST /content-api-key/admin/update` | 管理员 | 更新外部内容密钥 | `{ id, name, scopes, status, expireTime, remark }` | `true` |
| `POST /content-api-key/admin/delete` | 管理员 | 删除外部内容密钥 | `{ id }` | `true` |
| `POST /content-api-key/admin/list/page` | 管理员 | 密钥分页列表 | `{ current, pageSize, name, scope, status }` | `Page<ContentApiKeyVO>` |

## 后台工作台与日志

| 接口 | 登录 | 功能描述 | 入参 | 出参 |
|---|---|---|---|---|
| `GET /dashboard/admin/overview` | 管理员 | 后台运营总览 | 无 | `{ user, content, commerce, point, imageGeneration, latestImportBatch }` |
| `POST /operation-log/list/page` | 管理员 | 操作日志分页 | `{ current, pageSize, module, action, userId, startTime, endTime }` | `Page<OperationLogVO>` |

## AI 标签重标注

| 接口 | 登录 | 功能描述 | 入参 | 出参 |
|---|---|---|---|---|
| `GET /promptAsset/admin/ai-tagging/config` | 管理员 | 获取 AI 标签重标注配置 | 无 | `PromptAssetAiTagConfigVO` |
| `POST /promptAsset/admin/ai-tagging/config/save` | 管理员 | 保存 AI 标签重标注配置 | `{ provider, baseUrl, apiKey, model, promptTemplate, maxBatchSize }` | 配置 ID |
| `POST /promptAsset/admin/ai-tagging/run` | 管理员 | 扫描 Prompt 并重标注资产描述标签 | `{ dryRun, onlyUnprocessed, status, categoryId, limit }` | `{ total, successCount, errorCount, items }` |

## 文档站语雀同步

| 接口 | 登录 | 功能描述 | 入参 | 出参 |
|---|---|---|---|---|
| `GET /docs/books` | 否 | 获取文档库列表 | 无 | `List<YuqueBookVO>` |
| `GET /docs/books/{bookSlug}/toc` | 否 | 获取文档库目录 | path：`bookSlug` | `List<YuqueDocVO>` |
| `GET /docs/search` | 否 | 搜索文档 | `keyword` query | `List<YuqueDocVO>` |
| `GET /docs/{bookSlug}/{docSlug}` | 否 | 获取文档详情 | path：`bookSlug, docSlug` | `YuqueDocVO` |
| `POST /docs/admin/books` | 管理员 | 新增/更新文档库配置 | `{ bookSlug, name, description, sort }` | `true` |
| `POST /docs/admin/books/delete` | 管理员 | 删除文档库配置 | `{ id }` | `true` |
| `POST /docs/admin/sync` | 管理员 | 同步单个文档库 | `{ bookSlug }` | 同步结果 |
| `POST /docs/admin/sync/all` | 管理员 | 同步全部文档库 | 无 | 同步结果 |
| `POST /docs/admin/docs/update` | 管理员 | 更新文档元信息 | `{ id, title, slug, sort, status }` | `true` |

## 常用 VO 结构摘要

| VO | 关键字段 |
|---|---|
| `PromptAssetVO` | `id, title, summary, promptCn, coverUrl, previewMediaUrl, imageWidth, imageHeight, imageAspectRatio, category, sceneTagList, assetTagList, tagList, memberOnly, status, isFeatured, favorited, favoriteCount` |
| `ArtworkListVO` | `id, title, coverUrl, videoUrl, category, tagList, imageWidth, imageHeight, imageAspectRatio, memberOnly, canAccess, permanentlyUnlocked, pointsPrice, favorited, favoriteCount, hasSourceCode` |
| `TagVO` | `id, name, description, sort, createTime` |
| `CategoryVO` | `id, parentId, name, description, sort, children, tags` |
| `LoginUserVO` | `id, userAccount, userName, userAvatar, userRole, memberLevel, token, pointBalance` |
| `AnnouncementVO` | `id, title, content, type, status, priority, publishTime, expireTime, readStatus, createTime` |

## 资源热度、下载统计与下载权限

部署新代码前，先在目标数据库执行增量脚本 `sql/resource_analytics.sql`。脚本只新增表，不回填历史下载或统一浏览数；已有收藏继续参与统计。回退代码时保留新增表与记录。数据库连接与业务日期均按北京时间使用；采集起点保存在 `resource_analytics_state`。

后台入口：`/resource-analytics`。包含资源排行、下载流量、账户排行、下载明细，可按日期筛选，账户可按昵称或 ID 搜索，操作记录可查看最近 100 次限制／恢复。不启用自动异常判定、自动限流或自动封禁。

以下路径均需加部署环境的 `/api` 前缀，沿用数值 `code` 的 `BaseResponse`，所有 ID 在前端按字符串处理。

| 方法与路径 | 权限 | 参数／行为 |
| --- | --- | --- |
| `POST /resource-analytics/track` | 浏览允许匿名；复制需登录 | `{resourceType, resourceId, action, visitorId, eventKey}`；类型为 `artwork / video_background / image_prompt`，动作为 `view / copy`，身份从登录态读取。`eventKey` 使用 UUID，同一次重试复用它 |
| `GET /resource-analytics/admin/resources` | 管理员 | `startDate, endDate, resourceType, sort, page, pageSize`；返回指标记录、总数、采集起点及最近汇总时间 |
| `GET /resource-analytics/admin/overview` | 管理员 | `startDate, endDate`；类型汇总、每日趋势；无下载日期补零 |
| `GET /resource-analytics/admin/accounts` | 管理员 | `startDate, endDate, sort, keyword, page, pageSize`；包括未下载账户，便于恢复历史限制 |
| `GET /resource-analytics/admin/downloads` | 管理员 | `startDate, endDate, userId, resourceType, resourceId, page, pageSize`；完成、失败及传输中记录 |
| `POST /resource-analytics/admin/download-permission` | 管理员 | `{userId, restricted, reason}`；原因必填，最多 500 字；操作与审计在同一事务写入 |
| `GET /resource-analytics/admin/download-permission/audit` | 管理员 | `userId`；最近 100 次操作，包含原因、操作人、时间 |
| `GET /promptAsset/source/download` | 登录且有资源访问权 | `id, mediaId?`；指定图片必须属于该资产；省略时取主图原文件，缺失时不会退回缩略图 |

作品和视频的 `/artwork/source/download`、`/videoBackground/source/download` 保持原路径，统一使用下载服务。每次请求在源文件读取前重新查询账户下载权限与整号封禁状态；限制立即影响已登录账户的新请求，已开始的传输继续执行。下载受限返回 `40310`，对应 `ErrorCode.DOWNLOAD_RESTRICTED`，文案为“下载受限，请联系管理员”。普通下载限制不改变角色、会员权益、登录、浏览、收藏或复制能力。恢复必须由管理员手动操作。

原文件只允许配置中的 HTTPS 存储来源，默认信任 `cos.client.host`，其他受控存储来源可通过 `resource.download.trusted-origins` 指定完整 origin（逗号分隔）。不跟随重定向；原文件地址由服务端根据资产解析，客户端不能提交下载 URL。公开预览与旧存储直链不在账户下载限制覆盖范围内。

三个公开分页接口沿用原有鉴权和字段脱敏：请求新增 `sortField: "hot", hotDays: 7 | 30`，默认热度窗口为 7 天；图片 Prompt 的既有 `listType: "hot"` 也采用统一公式。选择“默认”时保留原列表排序。热度相同按现有创建时间、ID 倒序排列（现有实体没有独立的发布时间字段）。

热度为 `5×有效下载 + 3×新增收藏 + 有效浏览 + 2×有效复制`。下载、复制按账户／资源／北京时间自然日去重；下载仅完成记录进入有效下载。浏览在详情实际打开后上报，30 分钟内按账户或匿名访客与资源去重，并通过数据库行锁防止并发重复计数。收藏使用当前有效收藏记录和首次收藏时间，反复取消、恢复不会生成新的收藏人数。客户端只上报浏览、复制，不能上报下载成功或流量；收藏也以服务端记录为准。

资源指标每 5 分钟聚合，展示 `updatedAt`；账户、下载明细和流量页查询实时记录。重复下载、失败前已传输的字节都保留，账户“重复请求数”为请求次数减去请求过的不同资源数。字节表示后端成功写入响应的数据，不等于云厂商的实际计费流量，也不包含公开预览或绕过应用接口的访问。浏览器成功写入剪贴板才记录复制；前端埋点不能证明真实人工行为，因此不用于自动处罚账户。

本地验证（JDK 17）：

```powershell
$env:JAVA_HOME = 'C:\Program Files\Java\jdk-17'
.\mvnw.cmd '-Dtest=ResourceAnalyticsServiceTest,ResourceDownloadServiceTest,PromptAssetDownloadControllerTest' test
.\mvnw.cmd '-Dtest=*Test,!CosManagerTest,!UserServiceTest' test
npm --prefix web-admin run build
npm --prefix web-frontend run build
```

第二条测试命令选择无需真实外部服务的 `*Test` 测试；`CosManagerTest` 为真实 COS 上传测试，`UserServiceTest` 使用完整应用默认配置，均不在此离线回归范围。真实联调使用独立本地 QA 数据库和测试账户，禁止将 QA 数据计入线上运营统计。
