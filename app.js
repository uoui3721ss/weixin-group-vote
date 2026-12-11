// ============================================================
//  app.js —— 启动：云开发初始化（仅云模式）、本机投票人标识
// ============================================================
const config = require('./config');
const { createId } = require('./utils/format');

const VOTER_ID_KEY = 'gv_voter_id';
const VOTER_NAME_KEY = 'gv_voter_name';

App({
  globalData: {
    voterId: '',
    voterName: '',
  },

  onLaunch() {
    this.ensureVoterId();
    this.globalData.voterName = this.readVoterName();

    if (!config.USE_CLOUD) {
      return;
    }
    if (!wx.cloud) {
      console.error('[群投票] 当前基础库不支持云开发，请升级基础库，或把 config.USE_CLOUD 改回 false');
      return;
    }
    if (!config.CLOUD_ENV) {
      console.warn('[群投票] USE_CLOUD 为 true 但 CLOUD_ENV 为空，将使用默认云环境');
    }
    wx.cloud.init({
      env: config.CLOUD_ENV || undefined,
      traceUser: true,
    });
  },

  onError(error) {
    console.error('[群投票] 未捕获异常：', error);
  },

  // 本机投票人标识：本地模式下用于判断“是否已投票”
  ensureVoterId() {
    if (this.globalData.voterId) {
      return this.globalData.voterId;
    }
    let voterId = '';
    try {
      voterId = wx.getStorageSync(VOTER_ID_KEY) || '';
      if (!voterId) {
        voterId = createId('u');
        wx.setStorageSync(VOTER_ID_KEY, voterId);
      }
    } catch (error) {
      console.error('[群投票] 读取本机投票人标识失败：', error);
      voterId = createId('u');
    }
    this.globalData.voterId = voterId;
    return voterId;
  },

  getVoterId() {
    return this.ensureVoterId();
  },

  readVoterName() {
    try {
      return wx.getStorageSync(VOTER_NAME_KEY) || '';
    } catch (error) {
      console.error('[群投票] 读取昵称失败：', error);
      return '';
    }
  },

  getVoterName() {
    return this.globalData.voterName || this.readVoterName();
  },

  setVoterName(name) {
    const value = String(name || '').trim().slice(0, 12);
    this.globalData.voterName = value;
    try {
      wx.setStorageSync(VOTER_NAME_KEY, value);
    } catch (error) {
      console.error('[群投票] 保存昵称失败：', error);
    }
    return value;
  },
});
