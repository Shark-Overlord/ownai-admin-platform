-- 2026-11-27: 收敛至纯会员三档体系（月费 ¥29 / 年费 ¥128 / 永久 ¥298），关闭前台积分充值包（保留历史订单与已解锁权限）

UPDATE member_price_config
SET cashPrice = 29.00, updateTime = CURRENT_TIMESTAMP
WHERE memberLevel = 'member' AND planType = 'month' AND isDelete = 0;

UPDATE member_price_config
SET cashPrice = 128.00, updateTime = CURRENT_TIMESTAMP
WHERE memberLevel = 'member' AND planType = 'year' AND isDelete = 0;

UPDATE member_price_config
SET cashPrice = 298.00, updateTime = CURRENT_TIMESTAMP
WHERE memberLevel = 'member' AND planType = 'lifetime' AND isDelete = 0;

UPDATE point_recharge_config
SET status = 0, updateTime = CURRENT_TIMESTAMP
WHERE status = 1;
