// ============================================================
//  pages/mine —— 我发起的 / 我参与的
// ============================================================
const voteStore = require('../../services/vote-store');
const format = require('../../utils/format');

Page({
  data: {
    mode: voteStore.mode,
    tab: 'created',
    loading: true,
    error: '',
    created: [],
    joined: [],
    list: [],
    nickname: '',
    voterId: '',
  },

  onLoad() {
    const app = getApp();
    this.setData({
      nickname: app.getVoterName(),
      voterId: app.getVoterId(),
    });
    this.fetchVotes();
  },

  onShow() {
    if (!this.data.loading) {
      this.fetchVotes();
    }
  },

  onPullDownRefresh() {
    this.fetchVotes().then(function () {
      wx.stopPullDownRefresh();
    });
  },

  onRetry() {
    this.fetchVotes();
  },

  onSwitchTab(event) {
    const tab = event.currentTarget.dataset.tab === 'joined' ? 'joined' : 'created';
    this.setData({
      tab: tab,
      list: tab === 'created' ? this.data.created : this.data.joined,
    });
  },

  onNicknameInput(event) {
    const nickname = getApp().setVoterName(event.detail.value);
    this.setData({ nickname: nickname });
  },

  onOpenDetail(event) {
    const id = event.currentTarget.dataset.id;
    if (!id) {
      return;
    }
    wx.navigateTo({ url: '/pages/detail/detail?id=' + encodeURIComponent(id) });
  },

  onGoCreate() {
    wx.navigateTo({ url: '/pages/create/create' });
  },

  fetchVotes() {
    const that = this;
    this.setData({ loading: true, error: '' });
    return voteStore
      .myVotes()
      .then(function (result) {
        const created = (result.created || []).map(that.toCardItem);
        const joined = (result.joined || []).map(that.toCardItem);
        that.setData({
          loading: false,
          error: '',
          created: created,
          joined: joined,
          list: that.data.tab === 'created' ? created : joined,
        });
      })
      .catch(function (error) {
        console.error('[我的] 加载失败：', error);
        that.setData({
          loading: false,
          error: (error && error.message) || '加载失败，请下拉重试',
        });
      });
  },

  toCardItem(vote) {
    const parts = [vote.voterCount + ' 人参与'];
    parts.push(vote.isExpired ? format.formatDeadline(vote.deadline) : format.formatRemaining(vote.deadline));
    if (vote.multiple) {
      parts.push('多选最多 ' + vote.maxChoices + ' 项');
    }
    if (vote.hasVoted) {
      parts.push('你已投票');
    }
    return {
      id: vote.id,
      title: vote.title,
      desc: format.truncate(vote.desc, 40),
      statusText: vote.isExpired ? '已结束' : '进行中',
      metaText: parts.join(' · '),
    };
  },
});
