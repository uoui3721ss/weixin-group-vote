// ============================================================
//  pages/index —— 投票列表（进行中 / 已结束）
// ============================================================
const voteStore = require('../../services/vote-store');
const format = require('../../utils/format');

Page({
  data: {
    mode: voteStore.mode,
    loading: true,
    error: '',
    openVotes: [],
    closedVotes: [],
  },

  onLoad() {
    this.fetchVotes();
  },

  onShow() {
    // 从创建页 / 详情页返回时刷新；首次加载由 onLoad 负责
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

  onCreate() {
    wx.navigateTo({ url: '/pages/create/create' });
  },

  onOpenDetail(event) {
    const id = event.currentTarget.dataset.id;
    if (!id) {
      return;
    }
    wx.navigateTo({ url: '/pages/detail/detail?id=' + encodeURIComponent(id) });
  },

  onShareAppMessage() {
    return {
      title: '群投票：发起一个投票，拉上群里的人一起选',
      path: '/pages/index/index',
    };
  },

  fetchVotes() {
    const that = this;
    this.setData({ loading: true, error: '' });
    return voteStore
      .listVotes()
      .then(function (votes) {
        const openVotes = [];
        const closedVotes = [];
        votes.forEach(function (vote) {
          const item = that.toCardItem(vote);
          if (vote.isExpired) {
            closedVotes.push(item);
          } else {
            openVotes.push(item);
          }
        });
        that.setData({
          loading: false,
          error: '',
          openVotes: openVotes,
          closedVotes: closedVotes,
        });
      })
      .catch(function (error) {
        console.error('[首页] 加载投票失败：', error);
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
