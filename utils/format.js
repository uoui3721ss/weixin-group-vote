// ============================================================
//  utils/format.js —— 纯函数工具，不依赖任何 wx API（可用 Node 直接测试）
// ============================================================

const MINUTE = 60 * 1000;
const HOUR = 60 * MINUTE;
const DAY = 24 * HOUR;

function pad2(value) {
  const number = Number(value) || 0;
  return number < 10 ? '0' + number : String(number);
}

// 生成带前缀的短 ID，例如 createId('u') => 'u_lq3k9x1a'
function createId(prefix) {
  const head = prefix ? prefix + '_' : '';
  return head + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
}

// 2026-01-08
function formatDate(timestamp) {
  if (!timestamp) {
    return '';
  }
  const date = new Date(timestamp);
  return date.getFullYear() + '-' + pad2(date.getMonth() + 1) + '-' + pad2(date.getDate());
}

// 01-08 18:30
function formatShortDateTime(timestamp) {
  if (!timestamp) {
    return '';
  }
  const date = new Date(timestamp);
  return pad2(date.getMonth() + 1) + '-' + pad2(date.getDate()) +
    ' ' + pad2(date.getHours()) + ':' + pad2(date.getMinutes());
}

// 2026-01-08 18:30
function formatDateTime(timestamp) {
  if (!timestamp) {
    return '';
  }
  return formatDate(timestamp) + ' ' + formatShortDateTime(timestamp).slice(6);
}

// 截止时间的展示文案
function formatDeadline(deadline) {
  if (!deadline) {
    return '不限期';
  }
  return formatShortDateTime(deadline) + ' 截止';
}

// 剩余时长展示文案
function formatRemaining(deadline, now) {
  if (!deadline) {
    return '不限期';
  }
  const current = typeof now === 'number' ? now : Date.now();
  const diff = Number(deadline) - current;
  if (!isFinite(diff) || diff <= 0) {
    return '已结束';
  }
  const days = Math.floor(diff / DAY);
  const hours = Math.floor((diff % DAY) / HOUR);
  const minutes = Math.floor((diff % HOUR) / MINUTE);
  if (days > 0) {
    return '剩 ' + days + ' 天 ' + hours + ' 小时';
  }
  if (hours > 0) {
    return '剩 ' + hours + ' 小时 ' + minutes + ' 分';
  }
  if (minutes > 0) {
    return '剩 ' + minutes + ' 分钟';
  }
  return '即将结束';
}

// 票数占比，返回 0-100 的整数
function toPercent(count, total) {
  const value = Number(count) || 0;
  const sum = Number(total) || 0;
  if (sum <= 0) {
    return 0;
  }
  return Math.round((value / sum) * 100);
}

// 按字符截断，超出补省略号
function truncate(text, maxLength) {
  const value = String(text == null ? '' : text);
  const limit = Number(maxLength) || 0;
  if (limit <= 0 || value.length <= limit) {
    return value;
  }
  return value.slice(0, limit) + '…';
}

// 把 '2026-01-08' + '18:30' 转成本地毫秒时间戳（避免 iOS 无法解析带 T 的字符串）
function toTimestamp(dateText, timeText) {
  const dateParts = String(dateText || '').split('-').map(Number);
  const timeParts = String(timeText || '00:00').split(':').map(Number);
  if (dateParts.length !== 3 || dateParts.some((item) => !item)) {
    return 0;
  }
  const stamp = new Date(
    dateParts[0],
    dateParts[1] - 1,
    dateParts[2],
    timeParts[0] || 0,
    timeParts[1] || 0,
    0,
    0
  ).getTime();
  return isFinite(stamp) ? stamp : 0;
}

module.exports = {
  pad2,
  createId,
  formatDate,
  formatShortDateTime,
  formatDateTime,
  formatDeadline,
  formatRemaining,
  toPercent,
  truncate,
  toTimestamp,
};
