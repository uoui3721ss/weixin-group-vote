// ============================================================
//  services/vote-store.js —— 数据访问门面
//  页面只调用这里；根据 config.USE_CLOUD 路由到本地或云端实现。
//  两种实现的签名必须一致，切换数据源不改页面代码。
// ============================================================
const config = require('../config');
const localStore = require('./local-store');
const cloudStore = require('./cloud-store');

const delegate = config.USE_CLOUD ? cloudStore : localStore;

// 把同步抛错与 Promise reject 统一成 Promise，页面只需 catch 一次
function run(action) {
  return new Promise((resolve) => {
    resolve(action());
  });
}

module.exports = {
  mode: config.USE_CLOUD ? 'cloud' : 'local',

  listVotes() {
    return run(() => delegate.listVotes());
  },

  getVote(id) {
    return run(() => delegate.getVote(id));
  },

  createVote(input) {
    return run(() => delegate.createVote(input));
  },

  submitVote(id, optionIds, voterName) {
    return run(() => delegate.submitVote(id, optionIds, voterName));
  },

  closeVote(id) {
    return run(() => delegate.closeVote(id));
  },

  myVotes() {
    return run(() => delegate.myVotes());
  },
};
