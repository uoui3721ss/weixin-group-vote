// ============================================================
//  components/vote-card —— 纯展示型投票卡片
// ============================================================
Component({
  properties: {
    title: { type: String, value: '' },
    desc: { type: String, value: '' },
    statusText: { type: String, value: '进行中' },
    statusType: { type: String, value: 'open' },
    metaText: { type: String, value: '' },
  },
});
