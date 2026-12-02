package com.yupi.springbootinit.model.entity;

import com.baomidou.mybatisplus.annotation.IdType;
import com.baomidou.mybatisplus.annotation.TableField;
import com.baomidou.mybatisplus.annotation.TableId;
import com.baomidou.mybatisplus.annotation.TableLogic;
import com.baomidou.mybatisplus.annotation.TableName;
import java.io.Serializable;
import java.util.Date;
import lombok.Data;

@TableName(value = "user")
@Data
public class User implements Serializable {

    @TableId(type = IdType.ASSIGN_ID)
    private Long id;

    private String userAccount;

    private String userEmail;

    private String userPassword;

    private String unionId;

    private String mpOpenId;

    private String googleSub;

    private String githubId;

    private String userName;

    private String userAvatar;

    private String userProfile;

    private String userRole;

    private String memberLevel;

    private String memberPlanType;

    private Integer pointBalance;

    private Date memberExpireTime;

    private Date lastCheckInDate;

    private Date createTime;

    private Date updateTime;

    @TableLogic
    private Integer isDelete;

    @TableField(exist = false)
    private static final long serialVersionUID = 1L;
}
