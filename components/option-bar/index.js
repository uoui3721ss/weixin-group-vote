// ============================================================
//  components/option-bar —— 选项行：投票时可选中，看结果时显示票数与占比
// ============================================================
const { toPercent } = require('../../utils/format');

Component({
  properties: {
    optionId: { type: String, value: '' },
    text: { type: String, value: '' },
    count: { type: Number, value: 0 },
    total: { type: Number, value: 0 },
    selected: { type: Boolean, value: false },
    showResult: { type: Boolean, value: false },
    disabled: { type: Boolean, value: false },
  },

  data: {
    percent: 0,
  },

  lifetimes: {
    attached: function () {
      this.setData({ percent: toPercent(this.data.count, this.data.total) });
    },
  },

  observers: {
    'count, total': function (count, total) {
      this.setData({ percent: toPercent(count, total) });
    },
  },

  methods: {
    onTap: function () {
      if (this.data.disabled) {
        return;
      }
      this.triggerEvent('select', { id: this.data.optionId });
    },
  },
});
