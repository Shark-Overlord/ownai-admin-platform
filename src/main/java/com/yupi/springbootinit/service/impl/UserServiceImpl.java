package com.yupi.springbootinit.service.impl;

import static com.yupi.springbootinit.constant.UserConstant.USER_LOGIN_STATE;

import cn.hutool.core.collection.CollUtil;
import com.baomidou.mybatisplus.core.conditions.query.QueryWrapper;
import com.baomidou.mybatisplus.extension.service.impl.ServiceImpl;
import com.yupi.springbootinit.common.ErrorCode;
import com.yupi.springbootinit.constant.CommonConstant;
import com.yupi.springbootinit.exception.BusinessException;
import com.yupi.springbootinit.mapper.UserMapper;
import com.yupi.springbootinit.model.dto.user.UserQueryRequest;
import com.yupi.springbootinit.model.entity.User;
import com.yupi.springbootinit.model.enums.MemberLevelEnum;
import com.yupi.springbootinit.model.enums.MemberPlanTypeEnum;
import com.yupi.springbootinit.model.enums.UserRoleEnum;
import java.util.Date;
import com.yupi.springbootinit.model.vo.LoginUserVO;
import com.yupi.springbootinit.model.vo.UserVO;
import com.yupi.springbootinit.service.UserService;
import com.yupi.springbootinit.utils.JwtUtils;
import com.yupi.springbootinit.utils.SqlUtils;
import io.jsonwebtoken.Claims;
import java.util.ArrayList;
import java.util.List;
import java.util.Locale;
import java.util.UUID;
import java.util.stream.Collectors;
import jakarta.servlet.http.HttpServletRequest;
import lombok.extern.slf4j.Slf4j;
import me.chanjar.weixin.common.bean.WxOAuth2UserInfo;
import org.apache.commons.lang3.StringUtils;
import org.springframework.beans.BeanUtils;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.dao.DuplicateKeyException;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.util.DigestUtils;

@Service
@Slf4j
public class UserServiceImpl extends ServiceImpl<UserMapper, User> implements UserService {

    public static final String SALT = "yupi";

    @Autowired(required = false)
    private JdbcTemplate jdbcTemplate;

    @Override
    public long userRegister(String userAccount, String userPassword, String checkPassword) {
        if (StringUtils.isAnyBlank(userAccount, userPassword, checkPassword)) {
            throw new BusinessException(ErrorCode.PARAMS_ERROR, "参数为空");
        }
        if (userAccount.length() < 4) {
            throw new BusinessException(ErrorCode.PARAMS_ERROR, "账号长度不能小于 4");
        }
        if (userPassword.length() < 8 || checkPassword.length() < 8) {
            throw new BusinessException(ErrorCode.PARAMS_ERROR, "密码长度不能小于 8");
        }
        if (!userPassword.equals(checkPassword)) {
            throw new BusinessException(ErrorCode.PARAMS_ERROR, "两次输入的密码不一致");
        }
        synchronized (userAccount.intern()) {
            QueryWrapper<User> queryWrapper = new QueryWrapper<>();
            queryWrapper.eq("userAccount", userAccount);
            long count = this.baseMapper.selectCount(queryWrapper);
            if (count > 0) {
                throw new BusinessException(ErrorCode.PARAMS_ERROR, "账号已存在");
            }
            String encryptPassword = DigestUtils.md5DigestAsHex((SALT + userPassword).getBytes());
            User user = new User();
            user.setUserAccount(userAccount);
            user.setUserPassword(encryptPassword);
            user.setUserRole(UserRoleEnum.USER.getValue());
            user.setMemberLevel(MemberLevelEnum.NORMAL.getValue());
            user.setPointBalance(0);
            boolean saveResult = this.save(user);
            if (!saveResult) {
                throw new BusinessException(ErrorCode.SYSTEM_ERROR, "注册失败");
            }
            return user.getId();
        }
    }

    @Override
    public long userRegisterByEmail(String userEmail, String userPassword, String checkPassword) {
        String normalizedEmail = StringUtils.trimToEmpty(userEmail).toLowerCase();
        if (StringUtils.isAnyBlank(normalizedEmail, userPassword, checkPassword)) {
            throw new BusinessException(ErrorCode.PARAMS_ERROR, "Params are empty");
        }
        if (!normalizedEmail.matches("^[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\\.[A-Za-z]{2,}$")) {
            throw new BusinessException(ErrorCode.PARAMS_ERROR, "Invalid email");
        }
        if (userPassword.length() < 8 || checkPassword.length() < 8) {
            throw new BusinessException(ErrorCode.PARAMS_ERROR, "Password must be at least 8 characters");
        }
        if (!userPassword.equals(checkPassword)) {
            throw new BusinessException(ErrorCode.PARAMS_ERROR, "Passwords do not match");
        }
        synchronized (normalizedEmail.intern()) {
            QueryWrapper<User> queryWrapper = new QueryWrapper<>();
            queryWrapper.eq("userEmail", normalizedEmail).or().eq("userAccount", normalizedEmail);
            long count = this.baseMapper.selectCount(queryWrapper);
            if (count > 0) {
                throw new BusinessException(ErrorCode.PARAMS_ERROR, "Email already registered");
            }
            String encryptPassword = DigestUtils.md5DigestAsHex((SALT + userPassword).getBytes());
            User user = new User();
            user.setUserAccount(normalizedEmail);
            user.setUserEmail(normalizedEmail);
            user.setUserPassword(encryptPassword);
            user.setUserName(normalizedEmail.substring(0, normalizedEmail.indexOf("@")));
            user.setUserRole(UserRoleEnum.USER.getValue());
            user.setMemberLevel(MemberLevelEnum.NORMAL.getValue());
            user.setPointBalance(0);
            boolean saveResult = this.save(user);
            if (!saveResult) {
                throw new BusinessException(ErrorCode.SYSTEM_ERROR, "Register failed");
            }
            return user.getId();
        }
    }

    @Override
    public LoginUserVO userLoginOrRegisterByEmail(String userEmail) {
        String normalizedEmail = StringUtils.trimToEmpty(userEmail).toLowerCase(Locale.ROOT);
        if (StringUtils.isBlank(normalizedEmail)
                || !normalizedEmail.matches("^[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\\.[A-Za-z]{2,}$")) {
            throw new BusinessException(ErrorCode.PARAMS_ERROR, "Invalid email");
        }
        synchronized (normalizedEmail.intern()) {
            User user = findByEmailOrAccount(normalizedEmail);
            if (user != null) {
                if (UserRoleEnum.BAN.getValue().equals(user.getUserRole())) {
                    throw new BusinessException(ErrorCode.FORBIDDEN_ERROR, "账号已被封禁");
                }
                if (StringUtils.isBlank(user.getUserEmail())) {
                    User patch = new User();
                    patch.setId(user.getId());
                    patch.setUserEmail(normalizedEmail);
                    this.updateById(patch);
                    user.setUserEmail(normalizedEmail);
                }
                checkAndExpireMember(user);
                return toLoginUserWithToken(user);
            }

            User created = new User();
            created.setUserAccount(resolveAvailableUserAccount(normalizedEmail, "otp"));
            created.setUserEmail(isRawColumnValueUnused("userEmail", normalizedEmail) ? normalizedEmail : null);
            created.setUserPassword("!otp!" + UUID.randomUUID().toString().replace("-", ""));
            created.setUserName(normalizedEmail.substring(0, normalizedEmail.indexOf("@")));
            created.setUserRole(UserRoleEnum.USER.getValue());
            created.setMemberLevel(MemberLevelEnum.NORMAL.getValue());
            created.setPointBalance(0);
            if (!saveUserWithUniqueFallback(created, "otp")) {
                throw new BusinessException(ErrorCode.SYSTEM_ERROR, "Login failed");
            }
            return toLoginUserWithToken(created);
        }
    }

    @Override
    public LoginUserVO userRegisterAndLoginByEmail(String userEmail, String userPassword, String checkPassword) {
        long userId = userRegisterByEmail(userEmail, userPassword, checkPassword);
        User user = this.getById(userId);
        if (user == null) {
            throw new BusinessException(ErrorCode.SYSTEM_ERROR, "Register failed");
        }
        return toLoginUserWithToken(user);
    }

    @Override
    public User findOrCreateGuestCheckoutUser(String userEmail) {
        String normalizedEmail = StringUtils.trimToEmpty(userEmail).toLowerCase(Locale.ROOT);
        if (StringUtils.isBlank(normalizedEmail)
                || !normalizedEmail.matches("^[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\\.[A-Za-z]{2,}$")) {
            throw new BusinessException(ErrorCode.PARAMS_ERROR, "Please enter a valid email address");
        }
        synchronized (normalizedEmail.intern()) {
            User existing = findByEmailOrAccount(normalizedEmail);
            if (existing != null) {
                if (UserRoleEnum.BAN.getValue().equals(existing.getUserRole())) {
                    throw new BusinessException(ErrorCode.FORBIDDEN_ERROR, "This account is suspended");
                }
                if (StringUtils.isBlank(existing.getUserEmail())
                        && isRawColumnValueUnused("userEmail", normalizedEmail)) {
                    User patch = new User();
                    patch.setId(existing.getId());
                    patch.setUserEmail(normalizedEmail);
                    this.updateById(patch);
                    existing.setUserEmail(normalizedEmail);
                }
                checkAndExpireMember(existing);
                return existing;
            }

            User created = new User();
            created.setUserAccount(resolveAvailableUserAccount(normalizedEmail, "guest"));
            created.setUserEmail(isRawColumnValueUnused("userEmail", normalizedEmail) ? normalizedEmail : null);
            created.setUserPassword("!guest!" + UUID.randomUUID().toString().replace("-", ""));
            created.setUserName(normalizedEmail.substring(0, normalizedEmail.indexOf("@")));
            created.setUserRole(UserRoleEnum.USER.getValue());
            created.setMemberLevel(MemberLevelEnum.NORMAL.getValue());
            created.setPointBalance(0);
            if (!saveUserWithUniqueFallback(created, "guest")) {
                throw new BusinessException(ErrorCode.SYSTEM_ERROR, "Failed to prepare guest checkout account");
            }
            return created;
        }
    }

    @Override
    public LoginUserVO buildLoginUserWithToken(User user) {
        if (user == null) {
            throw new BusinessException(ErrorCode.NOT_FOUND_ERROR, "User not found");
        }
        checkAndExpireMember(user);
        return toLoginUserWithToken(user);
    }

    @Override
    public LoginUserVO upsertOAuthUser(
            String provider,
            String providerId,
            String verifiedEmail,
            String displayName,
            String avatarUrl) {
        if (!"google".equals(provider) && !"github".equals(provider)) {
            throw new BusinessException(ErrorCode.PARAMS_ERROR, "Unsupported OAuth provider");
        }
        String safeProviderId = StringUtils.trimToNull(providerId);
        if (safeProviderId == null) {
            throw new BusinessException(ErrorCode.PARAMS_ERROR, "Missing provider identity");
        }
        String normalizedEmail = StringUtils.trimToNull(verifiedEmail);
        if (normalizedEmail != null) {
            normalizedEmail = normalizedEmail.toLowerCase(Locale.ROOT);
        }
        String safeDisplayName = StringUtils.trimToNull(displayName);
        String safeAvatarUrl = StringUtils.trimToNull(avatarUrl);
        if (safeAvatarUrl != null && safeAvatarUrl.length() > 1024) {
            safeAvatarUrl = safeAvatarUrl.substring(0, 1024);
        }

        String lockKey = (provider + ":" + safeProviderId).intern();
        synchronized (lockKey) {
            String providerColumn = "google".equals(provider) ? "googleSub" : "githubId";
            User user = this.getOne(new QueryWrapper<User>().eq(providerColumn, safeProviderId));

            if (user == null && normalizedEmail != null) {
                user = findByEmailOrAccount(normalizedEmail);
                if (user != null) {
                    if (UserRoleEnum.BAN.getValue().equals(user.getUserRole())) {
                        throw new BusinessException(ErrorCode.FORBIDDEN_ERROR, "账号已被封禁");
                    }
                    User linkPatch = new User();
                    linkPatch.setId(user.getId());
                    if ("google".equals(provider)) {
                        linkPatch.setGoogleSub(safeProviderId);
                        user.setGoogleSub(safeProviderId);
                    } else {
                        linkPatch.setGithubId(safeProviderId);
                        user.setGithubId(safeProviderId);
                    }
                    if (StringUtils.isBlank(user.getUserEmail())
                            && isRawColumnValueUnused("userEmail", normalizedEmail)) {
                        linkPatch.setUserEmail(normalizedEmail);
                        user.setUserEmail(normalizedEmail);
                    }
                    if (StringUtils.isBlank(user.getUserName()) && safeDisplayName != null) {
                        String trimmedName = StringUtils.left(safeDisplayName, 256);
                        linkPatch.setUserName(trimmedName);
                        user.setUserName(trimmedName);
                    }
                    if (StringUtils.isBlank(user.getUserAvatar()) && safeAvatarUrl != null) {
                        linkPatch.setUserAvatar(safeAvatarUrl);
                        user.setUserAvatar(safeAvatarUrl);
                    }
                    this.updateById(linkPatch);
                }
            }

            if (user != null) {
                if (UserRoleEnum.BAN.getValue().equals(user.getUserRole())) {
                    throw new BusinessException(ErrorCode.FORBIDDEN_ERROR, "账号已被封禁");
                }
                checkAndExpireMember(user);
                return toLoginUserWithToken(user);
            }

            User created = new User();
            String preferredAccount = normalizedEmail != null ? normalizedEmail : provider + "_" + safeProviderId;
            created.setUserAccount(resolveAvailableUserAccount(preferredAccount, provider));
            if (normalizedEmail != null && isRawColumnValueUnused("userEmail", normalizedEmail)) {
                created.setUserEmail(normalizedEmail);
            }
            created.setUserPassword("!oauth!" + UUID.randomUUID().toString().replace("-", ""));
            if ("google".equals(provider)) {
                created.setGoogleSub(safeProviderId);
            } else {
                created.setGithubId(safeProviderId);
            }
            String fallbackName = normalizedEmail != null && normalizedEmail.contains("@")
                    ? normalizedEmail.substring(0, normalizedEmail.indexOf("@"))
                    : provider + "_" + StringUtils.left(safeProviderId, 6);
            created.setUserName(StringUtils.left(safeDisplayName != null ? safeDisplayName : fallbackName, 256));
            created.setUserAvatar(safeAvatarUrl);
            created.setUserRole(UserRoleEnum.USER.getValue());
            created.setMemberLevel(MemberLevelEnum.NORMAL.getValue());
            created.setPointBalance(0);
            if (!saveUserWithUniqueFallback(created, provider)) {
                throw new BusinessException(ErrorCode.SYSTEM_ERROR, "OAuth sign-in failed");
            }
            return toLoginUserWithToken(created);
        }
    }

    private User findByEmailOrAccount(String normalizedEmail) {
        return this.getOne(new QueryWrapper<User>()
                .eq("userEmail", normalizedEmail)
                .or()
                .eq("userAccount", normalizedEmail));
    }

    private LoginUserVO toLoginUserWithToken(User user) {
        LoginUserVO loginUserVO = this.getLoginUserVO(user);
        loginUserVO.setToken(JwtUtils.generateToken(user));
        return loginUserVO;
    }

    private String resolveAvailableUserAccount(String preferredAccount, String prefix) {
        String candidate = StringUtils.left(preferredAccount, 240);
        if (isRawColumnValueUnused("userAccount", candidate)) {
            return candidate;
        }
        for (int i = 0; i < 5; i++) {
            String fallback = StringUtils.left(prefix + "_" + UUID.randomUUID().toString().replace("-", ""), 32);
            if (isRawColumnValueUnused("userAccount", fallback)) {
                return fallback;
            }
        }
        return prefix + "_" + System.currentTimeMillis();
    }

    private boolean isRawColumnValueUnused(String columnName, String value) {
        if (StringUtils.isBlank(value)) {
            return false;
        }
        if (jdbcTemplate != null) {
            try {
                Integer count = jdbcTemplate.queryForObject(
                        "SELECT COUNT(*) FROM `user` WHERE `" + columnName + "` = ?",
                        Integer.class, value);
                return count == null || count == 0;
            } catch (Exception e) {
                log.debug("Raw user uniqueness lookup skipped for {}: {}", columnName, e.getMessage());
            }
        }
        return this.count(new QueryWrapper<User>().eq(columnName, value)) == 0;
    }

    private boolean saveUserWithUniqueFallback(User created, String prefix) {
        try {
            return this.save(created);
        } catch (DuplicateKeyException duplicate) {
            created.setUserAccount(prefix + "_" + UUID.randomUUID().toString().replace("-", "").substring(0, 12));
            if (created.getUserEmail() != null && !isRawColumnValueUnused("userEmail", created.getUserEmail())) {
                created.setUserEmail(null);
            }
            return this.save(created);
        }
    }

    @Override
    public LoginUserVO userLogin(String userAccount, String userPassword, HttpServletRequest request) {
        if (StringUtils.isAnyBlank(userAccount, userPassword)) {
            throw new BusinessException(ErrorCode.PARAMS_ERROR, "参数为空");
        }
        if (userAccount.length() < 4) {
            throw new BusinessException(ErrorCode.PARAMS_ERROR, "账号错误");
        }
        if (userPassword.length() < 8) {
            throw new BusinessException(ErrorCode.PARAMS_ERROR, "密码错误");
        }
        String encryptPassword = DigestUtils.md5DigestAsHex((SALT + userPassword).getBytes());
        QueryWrapper<User> queryWrapper = new QueryWrapper<>();
        queryWrapper.eq("userAccount", userAccount);
        queryWrapper.eq("userPassword", encryptPassword);
        User user = this.baseMapper.selectOne(queryWrapper);
        if (user == null) {
            log.info("user login failed, account or password not match");
            throw new BusinessException(ErrorCode.PARAMS_ERROR, "账号或密码错误");
        }
        LoginUserVO loginUserVO = this.getLoginUserVO(user);
        loginUserVO.setToken(JwtUtils.generateToken(user));
        return loginUserVO;
    }

    @Override
    public LoginUserVO userLoginByMpOpen(WxOAuth2UserInfo wxOAuth2UserInfo, HttpServletRequest request) {
        String unionId = wxOAuth2UserInfo.getUnionId();
        String mpOpenId = wxOAuth2UserInfo.getOpenid();
        synchronized (unionId.intern()) {
            QueryWrapper<User> queryWrapper = new QueryWrapper<>();
            queryWrapper.eq("unionId", unionId);
            User user = this.getOne(queryWrapper);
            if (user != null && UserRoleEnum.BAN.getValue().equals(user.getUserRole())) {
                throw new BusinessException(ErrorCode.FORBIDDEN_ERROR, "账号已被封禁");
            }
            if (user == null) {
                user = new User();
                user.setUnionId(unionId);
                user.setMpOpenId(mpOpenId);
                user.setUserAvatar(wxOAuth2UserInfo.getHeadImgUrl());
                user.setUserName(wxOAuth2UserInfo.getNickname());
                user.setUserRole(UserRoleEnum.USER.getValue());
                user.setMemberLevel(MemberLevelEnum.NORMAL.getValue());
                user.setPointBalance(0);
                boolean result = this.save(user);
                if (!result) {
                    throw new BusinessException(ErrorCode.SYSTEM_ERROR, "登录失败");
                }
            }
            LoginUserVO loginUserVO = getLoginUserVO(user);
            loginUserVO.setToken(JwtUtils.generateToken(user));
            return loginUserVO;
        }
    }

    @Override
    public User getLoginUser(HttpServletRequest request) {
        String token = JwtUtils.getTokenFromRequest(request);
        Claims claims = JwtUtils.parseToken(token);
        String userIdStr = claims.getSubject();
        if (StringUtils.isBlank(userIdStr)) {
            throw new BusinessException(ErrorCode.NOT_LOGIN_ERROR);
        }
        User currentUser = this.getById(Long.valueOf(userIdStr));
        if (currentUser == null) {
            throw new BusinessException(ErrorCode.NOT_LOGIN_ERROR);
        }
        checkAndExpireMember(currentUser);
        return currentUser;
    }

    @Override
    public User getLoginUserPermitNull(HttpServletRequest request) {
        try {
            String token = JwtUtils.getTokenFromRequest(request);
            Claims claims = JwtUtils.parseToken(token);
            String userIdStr = claims.getSubject();
            if (StringUtils.isBlank(userIdStr)) {
                return null;
            }
            User user = this.getById(Long.valueOf(userIdStr));
            if (user != null) {
                checkAndExpireMember(user);
            }
            return user;
        } catch (Exception e) {
            return null;
        }
    }

    @Override
    public boolean isAdmin(HttpServletRequest request) {
        User user = getLoginUser(request);
        return isAdmin(user);
    }

    @Override
    public boolean isAdmin(User user) {
        return user != null && UserRoleEnum.ADMIN.getValue().equals(user.getUserRole());
    }

    @Override
    public boolean userLogout(HttpServletRequest request) {
        // JWT 无状态，前端清除 token 即可，后端无需额外操作
        return true;
    }

    @Override
    public LoginUserVO getLoginUserVO(User user) {
        if (user == null) {
            return null;
        }
        LoginUserVO loginUserVO = new LoginUserVO();
        BeanUtils.copyProperties(user, loginUserVO);
        return loginUserVO;
    }

    @Override
    public UserVO getUserVO(User user) {
        if (user == null) {
            return null;
        }
        UserVO userVO = new UserVO();
        BeanUtils.copyProperties(user, userVO);
        return userVO;
    }

    @Override
    public List<UserVO> getUserVO(List<User> userList) {
        if (CollUtil.isEmpty(userList)) {
            return new ArrayList<>();
        }
        return userList.stream().map(this::getUserVO).collect(Collectors.toList());
    }

    @Override
    public boolean checkAndExpireMember(User user) {
        if (user == null || MemberLevelEnum.NORMAL.getValue().equals(user.getMemberLevel())) {
            return false;
        }
        Date expireTime = user.getMemberExpireTime();
        if (expireTime == null) {
            return false;
        }
        if (expireTime.after(new Date())) {
            return false;
        }
        // 已过期，降级为普通用户
        User updateUser = new User();
        updateUser.setId(user.getId());
        updateUser.setMemberLevel(MemberLevelEnum.NORMAL.getValue());
        updateUser.setMemberPlanType(null);
        updateUser.setMemberExpireTime(null);
        boolean updated = this.updateById(updateUser);
        if (updated) {
            user.setMemberLevel(MemberLevelEnum.NORMAL.getValue());
            user.setMemberPlanType(null);
            user.setMemberExpireTime(null);
        }
        return updated;
    }

    @Override
    public QueryWrapper<User> getQueryWrapper(UserQueryRequest userQueryRequest) {
        if (userQueryRequest == null) {
            throw new BusinessException(ErrorCode.PARAMS_ERROR, "请求参数为空");
        }
        QueryWrapper<User> queryWrapper = new QueryWrapper<>();
        queryWrapper.eq(userQueryRequest.getId() != null, "id", userQueryRequest.getId());
        queryWrapper.eq(StringUtils.isNotBlank(userQueryRequest.getUnionId()), "unionId", userQueryRequest.getUnionId());
        queryWrapper.eq(StringUtils.isNotBlank(userQueryRequest.getMpOpenId()), "mpOpenId", userQueryRequest.getMpOpenId());
        queryWrapper.eq(StringUtils.isNotBlank(userQueryRequest.getUserRole()), "userRole", userQueryRequest.getUserRole());
        queryWrapper.eq(StringUtils.isNotBlank(userQueryRequest.getMemberLevel()), "memberLevel",
                userQueryRequest.getMemberLevel());
        queryWrapper.eq(StringUtils.isNotBlank(userQueryRequest.getMemberPlanType()), "memberPlanType",
                userQueryRequest.getMemberPlanType());
        if (Boolean.TRUE.equals(userQueryRequest.getActiveMemberOnly())) {
            // Capture once so pagination count and records share the same validity boundary.
            Date now = new Date();
            queryWrapper.eq("memberLevel", MemberLevelEnum.MEMBER.getValue())
                    .and(active -> active.nested(finite -> finite
                                    .in("memberPlanType", MemberPlanTypeEnum.MONTH.getValue(),
                                            MemberPlanTypeEnum.YEAR.getValue())
                                    .gt("memberExpireTime", now))
                            .or(lifetime -> lifetime
                                    .eq("memberPlanType", MemberPlanTypeEnum.LIFETIME.getValue())
                                    .isNull("memberExpireTime")));
        }
        queryWrapper.like(StringUtils.isNotBlank(userQueryRequest.getUserAccount()), "userAccount",
                userQueryRequest.getUserAccount());
        queryWrapper.like(StringUtils.isNotBlank(userQueryRequest.getUserEmail()), "userEmail",
                userQueryRequest.getUserEmail());
        queryWrapper.like(StringUtils.isNotBlank(userQueryRequest.getUserProfile()), "userProfile",
                userQueryRequest.getUserProfile());
        queryWrapper.like(StringUtils.isNotBlank(userQueryRequest.getUserName()), "userName", userQueryRequest.getUserName());
        String sortField = userQueryRequest.getSortField();
        String sortOrder = userQueryRequest.getSortOrder();
        queryWrapper.orderBy(SqlUtils.validSortField(sortField),
                CommonConstant.SORT_ORDER_ASC.equals(sortOrder), sortField);
        return queryWrapper;
    }
}
