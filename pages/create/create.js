// ============================================================
//  pages/create —— 创建投票
// ============================================================
const { LIMITS } = require('../../config');
const voteStore = require('../../services/vote-store');
const format = require('../../utils/format');

function buildOption(text) {
  return { key: format.createId('k'), text: text || '' };
}

Page({
  data: {
    title: '',
    desc: '',
    options: [],
    multiple: false,
    maxChoices: LIMITS.DEFAULT_MAX_CHOICES,
    maxChoiceRange: [],
    maxChoiceIndex: 0,
    anonymous: false,
    useDeadline: false,
    deadlineDate: '',
    deadlineTime: '18:00',
    todayText: '',
    creatorName: '',
    submitting: false,
    limits: LIMITS,
  },

  onLoad() {
    const app = getApp();
    const options = [buildOption(''), buildOption('')];
    this.setData({
      options: options,
      maxChoiceRange: this.buildMaxChoiceRange(options.length),
      maxChoiceIndex: 0,
      deadlineDate: format.formatDate(Date.now() + 24 * 60 * 60 * 1000),
      todayText: format.formatDate(Date.now()),
      creatorName: app.getVoterName(),
    });
  },

  buildMaxChoiceRange(optionCount) {
    const range = [];
    for (let count = 2; count <= optionCount; count += 1) {
      range.push(count + ' 项');
    }
    return range.length ? range : ['2 项'];
  },

  syncOptionDependentState(options, maxChoices) {
    const range = this.buildMaxChoiceRange(options.length);
    const wanted = Math.min(Math.max(maxChoices, 2), options.length || 2);
    const index = Math.max(range.indexOf(wanted + ' 项'), 0);
    this.setData({
      maxChoiceRange: range,
      maxChoiceIndex: index,
      maxChoices: index + 2,
    });
  },

  onTitleInput(event) {
    this.setData({ title: event.detail.value });
  },

  onDescInput(event) {
    this.setData({ desc: event.detail.value });
  },

  onNicknameInput(event) {
    this.setData({ creatorName: event.detail.value });
  },

  onOptionInput(event) {
    const index = Number(event.currentTarget.dataset.index);
    const options = this.data.options.slice();
    if (!options[index]) {
      return;
    }
    options[index] = Object.assign({}, options[index], { text: event.detail.value });
    this.setData({ options: options });
  },

  onAddOption() {
    if (this.data.options.length >= LIMITS.OPTION_MAX) {
      wx.showToast({ title: '最多 ' + LIMITS.OPTION_MAX + ' 个选项', icon: 'none' });
      return;
    }
    const options = this.data.options.concat([buildOption('')]);
    this.setData({ options: options });
    this.syncOptionDependentState(options, this.data.maxChoices);
  },

  onRemoveOption(event) {
    if (this.data.options.length <= LIMITS.OPTION_MIN) {
      wx.showToast({ title: '至少保留 ' + LIMITS.OPTION_MIN + ' 个选项', icon: 'none' });
      return;
    }
    const index = Number(event.currentTarget.dataset.index);
    const options = this.data.options.filter(function (item, position) {
      return position !== index;
    });
    this.setData({ options: options });
    this.syncOptionDependentState(options, this.data.maxChoices);
  },

  onToggleMultiple(event) {
    const multiple = event.detail.value;
    this.setData({
      multiple: multiple,
      maxChoices: multiple ? Math.max(this.data.maxChoices, 2) : 1,
    });
  },

  onMaxChoiceChange(event) {
    const index = Number(event.detail.value) || 0;
    this.setData({ maxChoiceIndex: index, maxChoices: index + 2 });
  },

  onToggleAnonymous(event) {
    this.setData({ anonymous: event.detail.value });
  },

  onToggleDeadline(event) {
    this.setData({ useDeadline: event.detail.value });
  },

  onDateChange(event) {
    this.setData({ deadlineDate: event.detail.value });
  },

  onTimeChange(event) {
    this.setData({ deadlineTime: event.detail.value });
  },

  onSubmit() {
    if (this.data.submitting) {
      return;
    }

    const title = String(this.data.title || '').trim();
    if (!title) {
      wx.showToast({ title: '请填写投票标题', icon: 'none' });
      return;
    }

    const optionTexts = this.data.options
      .map(function (item) {
        return String(item.text || '').trim();
      })
      .filter(function (text) {
        return !!text;
      });
    if (optionTexts.length < LIMITS.OPTION_MIN) {
      wx.showToast({ title: '至少填写 ' + LIMITS.OPTION_MIN + ' 个选项', icon: 'none' });
      return;
    }

    let deadline = null;
    if (this.data.useDeadline) {
      deadline = format.toTimestamp(this.data.deadlineDate, this.data.deadlineTime);
      if (!deadline) {
        wx.showToast({ title: '请选择有效的截止时间', icon: 'none' });
        return;
      }
      if (deadline <= Date.now()) {
        wx.showToast({ title: '截止时间需晚于当前时间', icon: 'none' });
        return;
      }
    }

    const app = getApp();
    const creatorName = app.setVoterName(this.data.creatorName);
    const that = this;
    this.setData({ submitting: true });

    voteStore
      .createVote({
        title: title,
        desc: String(this.data.desc || '').trim(),
        options: optionTexts,
        multiple: this.data.multiple,
        maxChoices: this.data.multiple ? this.data.maxChoices : 1,
        anonymous: this.data.anonymous,
        deadline: deadline,
        creatorName: creatorName,
      })
      .then(function (vote) {
        that.setData({ submitting: false });
        wx.showToast({ title: '创建成功', icon: 'success' });
        wx.redirectTo({
          url: '/pages/detail/detail?id=' + encodeURIComponent(vote.id) + '&created=1',
        });
      })
      .catch(function (error) {
        console.error('[创建] 创建投票失败：', error);
        that.setData({ submitting: false });
        wx.showToast({
          title: (error && error.message) || '创建失败，请重试',
          icon: 'none',
        });
      });
  },
});
