// ============================================================
//  pages/detail —— 投票详情：投票 / 看结果 / 分享 / 结束
// ============================================================
const voteStore = require('../../services/vote-store');
const format = require('../../utils/format');

Page({
  data: {
    id: '',
    loading: true,
    error: '',
    vote: null,
    selectedIds: [],
    selectedMap: {},
    showResult: false,
    submitting: false,
    nickname: '',
  },

  onLoad(query) {
    const id = decodeURIComponent((query && query.id) || '');
    this.setData({
      id: id,
      nickname: getApp().getVoterName(),
    });
    if (!id) {
      this.setData({ loading: false, error: '缺少投票 ID，请从列表重新进入' });
      return;
    }
    this.fetchVote();
  },

  onShow() {
    if (this.data.vote && !this.data.loading) {
      this.fetchVote();
    }
  },

  onPullDownRefresh() {
    this.fetchVote().then(function () {
      wx.stopPullDownRefresh();
    });
  },

  onNicknameInput(event) {
    this.setData({ nickname: event.detail.value });
  },

  onSelectOption(event) {
    this.toggleOption((event.detail && event.detail.id) || '');
  },

  onSubmit() {
    if (this.data.submitting) {
      return;
    }
    if (!this.data.selectedIds.length) {
      wx.showToast({ title: '请先选择选项', icon: 'none' });
      return;
    }

    const nickname = getApp().setVoterName(this.data.nickname);
    const that = this;
    this.setData({ submitting: true });

    voteStore
      .submitVote(this.data.id, this.data.selectedIds.slice(), nickname)
      .then(function (vote) {
        that.setData({ submitting: false });
        that.applyVote(vote);
        wx.showToast({ title: '投票成功', icon: 'success' });
      })
      .catch(function (error) {
        console.error('[详情] 提交投票失败：', error);
        that.setData({ submitting: false });
        wx.showToast({
          title: (error && error.message) || '投票失败，请重试',
          icon: 'none',
        });
      });
  },

  onClose() {
    const vote = this.data.vote;
    if (!vote || vote.isClosed) {
      return;
    }
    const that = this;
    wx.showModal({
      title: '结束投票',
      content: '结束后所有人都不能再投，确定结束吗？',
      confirmText: '结束',
      confirmColor: '#fa5151',
      success(result) {
        if (!result.confirm) {
          return;
        }
        voteStore
          .closeVote(that.data.id)
          .then(function (updated) {
            that.applyVote(updated);
            wx.showToast({ title: '投票已结束', icon: 'success' });
          })
          .catch(function (error) {
            console.error('[详情] 结束投票失败：', error);
            wx.showToast({
              title: (error && error.message) || '操作失败',
              icon: 'none',
            });
          });
      },
    });
  },

  onShareAppMessage() {
    const vote = this.data.vote;
    return {
      title: vote ? '邀请你投票：' + vote.title : '群投票',
      path: '/pages/detail/detail?id=' + encodeURIComponent(this.data.id),
    };
  },

  onShareTimeline() {
    const vote = this.data.vote;
    return {
      title: vote ? '邀请你投票：' + vote.title : '群投票',
      query: 'id=' + encodeURIComponent(this.data.id),
    };
  },

  fetchVote() {
    const that = this;
    this.setData({ loading: true, error: '' });
    return voteStore
      .getVote(this.data.id)
      .then(function (vote) {
        that.applyVote(vote);
      })
      .catch(function (error) {
        console.error('[详情] 加载投票失败：', error);
        that.setData({
          loading: false,
          error: (error && error.message) || '加载失败，请下拉重试',
        });
      });
  },

  // 把数据层返回的视图对象转成页面展示所需的文案与选中映射
  applyVote(vote) {
    const showResult = vote.hasVoted || vote.isExpired;
    const keptIds = showResult
      ? vote.myOptionIds.slice()
      : this.data.selectedIds.filter(function (optionId) {
          return vote.options.some(function (option) {
            return option.id === optionId;
          });
        });
    const selectedMap = {};
    keptIds.forEach(function (optionId) {
      selectedMap[optionId] = true;
    });

    this.setData({
      loading: false,
      error: '',
      vote: Object.assign({}, vote, {
        deadlineText: format.formatDeadline(vote.deadline),
        remainingText: format.formatRemaining(vote.deadline),
        createdText: format.formatDateTime(vote.createdAt),
        statusText: vote.isClosed ? '已结束' : (vote.isExpired ? '已截止' : '进行中'),
        ruleText: vote.multiple ? '多选，最多选 ' + vote.maxChoices + ' 项' : '单选',
      }),
      showResult: showResult,
      selectedIds: keptIds,
      selectedMap: selectedMap,
    });
  },

  toggleOption(optionId) {
    const vote = this.data.vote;
    if (!optionId || !vote || this.data.showResult || this.data.submitting) {
      return;
    }

    let selected = this.data.selectedIds.slice();
    const position = selected.indexOf(optionId);

    if (vote.multiple) {
      if (position >= 0) {
        selected.splice(position, 1);
      } else {
        if (selected.length >= vote.maxChoices) {
          wx.showToast({ title: '最多只能选 ' + vote.maxChoices + ' 项', icon: 'none' });
          return;
        }
        selected.push(optionId);
      }
    } else {
      selected = position >= 0 ? [] : [optionId];
    }

    const selectedMap = {};
    selected.forEach(function (id) {
      selectedMap[id] = true;
    });
    this.setData({ selectedIds: selected, selectedMap: selectedMap });
  },
});
