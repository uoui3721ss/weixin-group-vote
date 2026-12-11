// ============================================================
//  config.js —— 全局配置：数据模式开关与业务限制
// ============================================================

// 业务限制集中在这里，页面与数据层引用同一份，避免两处不一致。
// 注意：cloudfunctions/vote/index.js 无法引用小程序端文件，
// 云函数内保留了一份相同的 LIMITS 副本，修改时需同步。
const LIMITS = {
  TITLE_MAX_LENGTH: 30,
  DESC_MAX_LENGTH: 120,
  OPTION_MIN: 2,
  OPTION_MAX: 10,
  OPTION_MAX_LENGTH: 20,
  DEFAULT_MAX_CHOICES: 2,
};

module.exports = {
  // false：数据保存在本机 Storage，可完整演示但不能跨设备共享
  // true：调用微信云开发云函数，群里所有人共用同一份投票数据
  USE_CLOUD: false,

  // 云开发环境 ID，USE_CLOUD = true 时必填
  CLOUD_ENV: '',

  // 云函数名称，需与 cloudfunctions/ 下的目录名一致
  CLOUD_FUNCTION_NAME: 'vote',

  LIMITS,
};
