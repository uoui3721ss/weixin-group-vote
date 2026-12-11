// ============================================================
//  services/cloud-store.js —— 微信云开发实现
//  所有读写都经云函数完成，小程序端不直接访问数据库。
// ============================================================
const config = require('../config');

function call(action, payload) {
  if (!wx.cloud) {
    return Promise.reject(new Error('当前环境不支持云开发，请把 config.USE_CLOUD 改回 false'));
  }
  return new Promise(function (resolve, reject) {
    wx.cloud.callFunction({
      name: config.CLOUD_FUNCTION_NAME,
      data: { action: action, payload: payload || {} },
      success: function (res) {
        const result = res && res.result;
        if (!result || result.ok !== true) {
          const message = (result && result.error) || '云函数返回异常';
          console.warn('[cloud-store] ' + action + ' 失败：', result);
          reject(new Error(message));
          return;
        }
        resolve(result.data);
      },
      fail: function (error) {
        console.error('[cloud-store] 调用云函数失败：', error);
        reject(new Error('网络异常，请稍后重试'));
      },
    });
  });
}

module.exports = {
  listVotes: function () {
    return call('list');
  },

  getVote: function (id) {
    return call('get', { id: id });
  },

  createVote: function (input) {
    return call('create', input || {});
  },

  submitVote: function (id, optionIds, voterName) {
    return call('submit', { id: id, optionIds: optionIds, voterName: voterName });
  },

  closeVote: function (id) {
    return call('close', { id: id });
  },

  myVotes: function () {
    return call('myVotes');
  },
};
